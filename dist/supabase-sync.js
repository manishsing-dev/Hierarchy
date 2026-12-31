'use strict';

window.FamilyCloud = (() => {
  const cfg = window.TIWARI_SUPABASE_CONFIG || {};
  const allowedMimes = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
  };
  const safeHttpsUrl = url => typeof url === 'string' && /^https:\/\/[^\s"'()<>\\]+$/i.test(url);

  let client = null;
  let channel = null;
  let user = null;
  let isEditor = false;
  let editorRole = null;
  let status = 'connecting'; // 'connecting' | 'live' | 'offline'
  let settings = null;
  let lastSync = null;
  let remoteTimer = null;
  let listeners = {};
  let ignoringRemoteUntil = 0;

  function configured() {
    return Boolean(cfg.url && cfg.publishableKey && window.supabase?.createClient);
  }

  function emit(name, payload) {
    const fn = listeners[name];
    if (typeof fn === 'function') fn(payload);
  }

  function getState() {
    return {
      configured: configured(),
      status,
      user,
      isEditor,
      editorRole,
      settings,
      lastSync,
      url: cfg.url || '',
      bucket: cfg.bucket || 'portraits',
      projectRef: cfg.projectRef || '',
    };
  }

  function canEdit() {
    return Boolean(client && user && isEditor);
  }

  function markLocalWrite() {
    // Briefly skip our own immediate echo event so local optimistic UI doesn't flicker.
    ignoringRemoteUntil = Date.now() + 900;
  }

  function mapRows(memberRows, relRows) {
    const parentsByChild = new Map();
    for (const rel of relRows || []) {
      if (!parentsByChild.has(rel.child_id)) parentsByChild.set(rel.child_id, []);
      parentsByChild.get(rel.child_id).push(rel.parent_id);
    }
    return (memberRows || []).map(row => ({
      id: row.id,
      name: row.name,
      role: row.role || 'Family member',
      gen: row.gen,
      birth: row.birth || '',
      death: row.death || '',
      terms: row.terms || '',
      location: row.location || '',
      bio: row.bio || '',
      photoUrl: safeHttpsUrl(row.photo_url) ? row.photo_url : '',
      photoPath: row.photo_path || '',
      crop: Array.isArray(row.crop) && row.crop.length === 3 ? row.crop : undefined,
      connectionColor: typeof row.connection_color === 'string' && /^#[0-9a-f]{6}$/i.test(row.connection_color)
        ? row.connection_color
        : undefined,
      spouse: row.spouse_id || undefined,
      sortOrder: Number.isInteger(row.sort_order) ? row.sort_order : 0,
      parents: parentsByChild.get(row.id) || [],
    }));
  }

  function toDbRow(p, index, includeSpouse = true) {
    return {
      id: p.id,
      name: String(p.name || '').trim(),
      role: String(p.role || 'Family member').trim().slice(0, 80) || 'Family member',
      gen: Number(p.gen),
      birth: String(p.birth || '').trim().slice(0, 12),
      death: String(p.death || '').trim().slice(0, 12),
      terms: ['m', 'f', 'n', ''].includes(p.terms) ? p.terms : '',
      location: String(p.location || '').trim().slice(0, 100),
      bio: String(p.bio || '').trim().slice(0, 500),
      photo_url: safeHttpsUrl(p.photoUrl) ? p.photoUrl : null,
      photo_path: p.photoPath ? String(p.photoPath).slice(0, 200) : null,
      crop: Array.isArray(p.crop) && p.crop.length === 3 && p.crop.every(Number.isFinite) ? p.crop : null,
      connection_color: typeof p.connectionColor === 'string' && /^#[0-9a-f]{6}$/i.test(p.connectionColor)
        ? p.connectionColor
        : null,
      spouse_id: includeSpouse ? (p.spouse || null) : null,
      sort_order: Number.isInteger(p.sortOrder) ? p.sortOrder : index,
    };
  }

  async function refreshEditorRole() {
    if (!client || !user) {
      isEditor = false;
      editorRole = null;
      emit('auth', getState());
      return { isEditor, editorRole };
    }
    const { data, error } = await client
      .from('family_editors')
      .select('role')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) {
      console.warn('Could not check editor membership:', error.message);
      isEditor = false;
      editorRole = null;
    } else {
      isEditor = Boolean(data);
      editorRole = data?.role || null;
    }
    emit('auth', getState());
    return { isEditor, editorRole };
  }

  async function fetchAll() {
    if (!client) throw new Error('Supabase client is not configured.');
    const [mRes, rRes, sRes] = await Promise.all([
      client
        .from('family_members')
        .select('id,name,role,gen,birth,death,terms,location,bio,photo_url,photo_path,crop,connection_color,spouse_id,sort_order,created_at')
        .order('gen', { ascending: true })
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      client
        .from('family_relationships')
        .select('parent_id,child_id'),
      client
        .from('tree_settings')
        .select('id,family_title,default_theme,default_palette,updated_at')
        .eq('id', 1)
        .maybeSingle(),
    ]);
    if (mRes.error) throw mRes.error;
    if (rRes.error) throw rRes.error;
    if (sRes.error) throw sRes.error;
    settings = sRes.data || null;
    status = 'live';
    lastSync = new Date().toISOString();
    return {
      members: mapRows(mRes.data, rRes.data),
      settings,
    };
  }

  function subscribeRealtime() {
    if (!client || channel) return;
    const schedule = () => {
      if (Date.now() < ignoringRemoteUntil) return;
      clearTimeout(remoteTimer);
      remoteTimer = setTimeout(async () => {
        try {
          const data = await fetchAll();
          emit('remote', data);
          emit('status', getState());
        } catch (err) {
          console.warn('Realtime refresh failed:', err);
          status = 'offline';
          emit('status', getState());
        }
      }, 280);
    };
    channel = client
      .channel('family-tree-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'family_members' }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'family_relationships' }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tree_settings' }, schedule)
      .subscribe(state => {
        if (state === 'SUBSCRIBED') {
          status = 'live';
        } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
          status = 'offline';
        }
        emit('status', getState());
      });
  }

  async function init(callbacks = {}) {
    listeners = callbacks || {};
    if (!configured()) {
      status = 'offline';
      emit('status', getState());
      return { loaded: false, state: getState() };
    }
    client = window.supabase.createClient(cfg.url, cfg.publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });

    client.auth.onAuthStateChange(async (_event, session) => {
      user = session?.user || null;
      await refreshEditorRole();
    });

    try {
      const { data: { session } } = await client.auth.getSession();
      user = session?.user || null;
      if (user) {
        await refreshEditorRole();
      }
      const data = await fetchAll();
      subscribeRealtime();
      emit('status', getState());
      return { loaded: true, ...data, state: getState() };
    } catch (err) {
      console.warn('Initial Supabase sync failed:', err);
      status = 'offline';
      emit('status', getState());
      return { loaded: false, error: err, state: getState() };
    }
  }

  async function signIn(email, password) {
    if (!client) throw new Error('Supabase is unavailable.');
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    user = data.user || null;
    await refreshEditorRole();
    return getState();
  }

  async function signUp(email, password) {
    if (!client) throw new Error('Supabase is unavailable.');
    const redirectTo = window.location.origin + window.location.pathname;
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: redirectTo },
    });
    if (error) throw error;
    user = data.session?.user || null;
    if (user) await refreshEditorRole();
    return { needsConfirmation: !data.session, state: getState() };
  }

  async function resetPassword(email) {
    if (!client) throw new Error('Supabase is unavailable.');
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
  }

  async function signOut() {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) throw error;
    user = null;
    isEditor = false;
    editorRole = null;
    emit('auth', getState());
  }

  async function uploadPortrait(memberId, file) {
    if (!canEdit()) throw new Error('Sign in with an authorized editor account to upload portraits.');
    const ext = allowedMimes[file.type];
    if (!ext) throw new Error('Please select a PNG, JPEG, WebP or GIF.');
    if (file.size > 700 * 1024) throw new Error('Please select a portrait under 700 KB.');
    const safeId = String(memberId).replace(/[^A-Za-z0-9_-]/g, '');
    const path = `members/${safeId}-${Date.now()}.${ext}`;
    const bucket = cfg.bucket || 'portraits';
    const { error } = await client.storage.from(bucket).upload(path, file, {
      contentType: file.type,
      cacheControl: '31536000',
      upsert: false,
    });
    if (error) throw error;
    const { data } = client.storage.from(bucket).getPublicUrl(path);
    return { photoUrl: data.publicUrl, photoPath: path };
  }

  async function deletePortrait(photoPath) {
    if (!canEdit() || !photoPath || !photoPath.startsWith('members/')) return;
    const bucket = cfg.bucket || 'portraits';
    const { error } = await client.storage.from(bucket).remove([photoPath]);
    if (error) console.warn('Could not remove old portrait:', error.message);
  }

  async function createMemberWithLinks({ member, allMembers, type, anchorId, shiftGens, includePartner }) {
    if (!canEdit()) throw new Error('Sign in with an authorized editor account to add members.');
    markLocalWrite();

    if (shiftGens) {
      const { error } = await client.rpc('shift_generations_up');
      if (error) throw error;
    }

    const idx = allMembers.findIndex(m => m.id === member.id);
    const row = toDbRow(member, idx >= 0 ? idx : allMembers.length, type === 'partner');
    const { error: insertErr } = await client.from('family_members').insert(row);
    if (insertErr) throw insertErr;

    if (type === 'partner') {
      const anchor = allMembers.find(m => m.id === anchorId);
      const { error: spErr } = await client
        .from('family_members')
        .update({ spouse_id: member.id })
        .eq('id', anchorId);
      if (spErr) throw spErr;
      // Keep sort_order aligned so partners render side-by-side.
      const orderUpdates = allMembers.map((m, i) => ({ id: m.id, sort_order: i }));
      await Promise.all(
        orderUpdates
          .filter(o => o.id === member.id || o.id === anchor?.id || o.sort_order !== undefined)
          .map(o => client.from('family_members').update({ sort_order: o.sort_order }).eq('id', o.id))
      );
    } else if (type === 'parent') {
      const { error: relErr } = await client
        .from('family_relationships')
        .insert({ parent_id: member.id, child_id: anchorId });
      if (relErr) throw relErr;
    } else if (type === 'child') {
      const anchor = allMembers.find(m => m.id === anchorId);
      const parentIds = [anchorId];
      if (includePartner && anchor?.spouse) parentIds.push(anchor.spouse);
      const { error: relErr } = await client
        .from('family_relationships')
        .insert(parentIds.map(parent_id => ({ parent_id, child_id: member.id })));
      if (relErr) throw relErr;
    }
    return fetchAll();
  }

  async function linkExistingRelation({ anchorId, targetId, type, includePartner, partnerId, allMembers, targetTerms, targetRole }) {
    if (!canEdit()) throw new Error('Sign in with an authorized editor account to link members.');
    markLocalWrite();

    if (type === 'partner') {
      const { error: e1 } = await client.from('family_members').update({ spouse_id: targetId }).eq('id', anchorId);
      if (e1) throw e1;
      const { error: e2 } = await client.from('family_members').update({ spouse_id: anchorId }).eq('id', targetId);
      if (e2) throw e2;
      // Sync sort_order so partners sit side-by-side.
      await Promise.all(
        allMembers.map((m, i) => client.from('family_members').update({ sort_order: i }).eq('id', m.id))
      );
    } else {
      const parentId = type === 'parent' ? targetId : anchorId;
      const childId = type === 'parent' ? anchorId : targetId;
      const edges = [{ parent_id: parentId, child_id: childId }];
      if (type === 'child' && includePartner && partnerId) {
        edges.push({ parent_id: partnerId, child_id: childId });
      }
      const { error: relErr } = await client
        .from('family_relationships')
        .upsert(edges, { onConflict: 'parent_id,child_id', ignoreDuplicates: true });
      if (relErr) throw relErr;
    }

    const meta = {};
    if (targetTerms !== undefined) meta.terms = targetTerms;
    if (targetRole !== undefined) meta.role = targetRole;
    if (Object.keys(meta).length) {
      const { error: mErr } = await client.from('family_members').update(meta).eq('id', targetId);
      if (mErr) throw mErr;
    }
    return fetchAll();
  }

  async function saveMember({ member, isNew, oldSpouseId, oldSpouseOfNewSpouseId, allMembers }) {
    if (!canEdit()) throw new Error('Sign in with an authorized editor account to save changes.');
    markLocalWrite();

    const idx = allMembers.findIndex(m => m.id === member.id);
    const row = toDbRow(member, idx >= 0 ? idx : allMembers.length, true);
    if (isNew) {
      const { error } = await client.from('family_members').insert(row);
      if (error) throw error;
    } else {
      const { error } = await client.from('family_members').update(row).eq('id', member.id);
      if (error) throw error;
    }

    if (oldSpouseId && oldSpouseId !== member.spouse) {
      await client.from('family_members').update({ spouse_id: null }).eq('id', oldSpouseId);
    }
    if (oldSpouseOfNewSpouseId && oldSpouseOfNewSpouseId !== member.id) {
      await client.from('family_members').update({ spouse_id: null }).eq('id', oldSpouseOfNewSpouseId);
    }
    if (member.spouse) {
      const { error } = await client
        .from('family_members')
        .update({ spouse_id: member.id })
        .eq('id', member.spouse);
      if (error) throw error;
    }

    // Replace parent edges for this child cleanly.
    const { error: delErr } = await client
      .from('family_relationships')
      .delete()
      .eq('child_id', member.id);
    if (delErr) throw delErr;
    const parentIds = [...new Set(member.parents || [])];
    if (parentIds.length) {
      const { error: insErr } = await client
        .from('family_relationships')
        .insert(parentIds.map(parent_id => ({ parent_id, child_id: member.id })));
      if (insErr) throw insErr;
    }
    return fetchAll();
  }

  async function deleteMember(id, photoPath) {
    if (!canEdit()) throw new Error('Sign in with an authorized editor account to delete members.');
    markLocalWrite();
    const { error } = await client.from('family_members').delete().eq('id', id);
    if (error) throw error;
    await deletePortrait(photoPath);
    return fetchAll();
  }

  async function updateColor(id, color) {
    if (!canEdit()) return false;
    markLocalWrite();
    const { error } = await client
      .from('family_members')
      .update({ connection_color: color || null })
      .eq('id', id);
    if (error) throw error;
    return true;
  }

  async function replaceAllMembers(list) {
    if (!canEdit()) throw new Error('Sign in with an authorized editor account to replace the family tree.');
    markLocalWrite();

    const { data: existing, error: exErr } = await client.from('family_members').select('id');
    if (exErr) throw exErr;
    const keepIds = new Set(list.map(m => m.id));
    const removeIds = (existing || []).map(r => r.id).filter(id => !keepIds.has(id));

    // Upsert rows with spouse_id null first so FK checks never fail on ordering.
    const rows = list.map((m, i) => toDbRow(m, i, false));
    if (rows.length) {
      const { error: upErr } = await client.from('family_members').upsert(rows, { onConflict: 'id' });
      if (upErr) throw upErr;
    }

    // Clear removed relationships, then insert current ones.
    const { error: clrRelErr } = await client
      .from('family_relationships')
      .delete()
      .not('parent_id', 'is', null);
    if (clrRelErr) throw clrRelErr;

    const edges = [];
    for (const m of list) {
      for (const pid of [...new Set(m.parents || [])]) {
        if (keepIds.has(pid) && pid !== m.id) edges.push({ parent_id: pid, child_id: m.id });
      }
    }
    if (edges.length) {
      const { error: insRelErr } = await client.from('family_relationships').insert(edges);
      if (insRelErr) throw insRelErr;
    }

    // Link spouses after all rows exist.
    await Promise.all(
      list.map(m =>
        client
          .from('family_members')
          .update({ spouse_id: m.spouse && keepIds.has(m.spouse) && m.spouse !== m.id ? m.spouse : null })
          .eq('id', m.id)
      )
    );

    if (removeIds.length) {
      const { error: delErr } = await client.from('family_members').delete().in('id', removeIds);
      if (delErr) throw delErr;
    }

    return fetchAll();
  }

  return {
    init,
    getState,
    canEdit,
    fetchAll,
    refreshEditorRole,
    signIn,
    signUp,
    resetPassword,
    signOut,
    uploadPortrait,
    deletePortrait,
    createMemberWithLinks,
    linkExistingRelation,
    saveMember,
    deleteMember,
    updateColor,
    replaceAllMembers,
  };
})();
