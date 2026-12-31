'use strict';

window.HierarchyCloud = (() => {
  const cfg = window.HIERARCHY_SUPABASE_CONFIG || {};
  const allowedMimes = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
  };
  const safeHttpsUrl = url => typeof url === 'string' && /^https:\/\/[^\s"'()<>\\]+$/i.test(url);
  const SIGNED_TTL = 3600;
  const INVITE_KEY = 'hierarchy.pending.invite';

  let client = null;
  let channel = null;
  let user = null;
  let role = null; // 'owner' | 'contributor' | null
  let status = 'connecting';
  let settings = null;
  let lastSync = null;
  let pendingCounts = { changes: 0, access: 0 };
  let remoteTimer = null;
  let signRefreshTimer = null;
  let listeners = {};
  let ignoringRemoteUntil = 0;

  // Capture ?invite=<token> immediately so it survives email login / confirmation redirects.
  try {
    const params = new URLSearchParams(window.location.search);
    const tok = params.get('invite');
    if (tok && tok.trim().length >= 16) sessionStorage.setItem(INVITE_KEY, tok.trim());
  } catch {}

  function configured() {
    return Boolean(cfg.url && cfg.publishableKey && window.supabase?.createClient);
  }

  function getPendingInvite() {
    try { return sessionStorage.getItem(INVITE_KEY) || ''; } catch { return ''; }
  }

  function clearPendingInvite() {
    try { sessionStorage.removeItem(INVITE_KEY); } catch {}
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('invite')) {
        url.searchParams.delete('invite');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {}
  }

  function emit(name, payload) {
    const fn = listeners[name];
    if (typeof fn === 'function') fn(payload);
  }

  function canView() { return Boolean(client && user && role); }
  function isOwner() { return Boolean(client && user && role === 'owner'); }
  function canEdit() { return isOwner(); }
  function canContribute() { return Boolean(client && user && (role === 'owner' || role === 'contributor')); }

  function getState() {
    return {
      configured: configured(),
      status,
      user,
      role,
      canView: canView(),
      isOwner: isOwner(),
      isEditor: canEdit(),
      canContribute: canContribute(),
      pendingCounts,
      pendingInvite: Boolean(getPendingInvite()),
      settings,
      lastSync,
      bucket: cfg.bucket || 'portraits',
      projectRef: cfg.projectRef || '',
    };
  }

  function markLocalWrite() { ignoringRemoteUntil = Date.now() + 900; }

  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function randomToken() {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  async function signPaths(paths) {
    const bucket = cfg.bucket || 'portraits';
    const unique = [...new Set((paths || []).filter(p => typeof p === 'string' && /^(members|requests)\//.test(p)))];
    const urlMap = new Map();
    if (!unique.length || !client) return urlMap;
    const { data, error } = await client.storage.from(bucket).createSignedUrls(unique, SIGNED_TTL);
    if (error) {
      console.warn('Could not sign portrait URLs:', error.message);
      return urlMap;
    }
    for (const item of data || []) {
      if (item?.path && safeHttpsUrl(item.signedUrl)) urlMap.set(item.path, item.signedUrl);
    }
    return urlMap;
  }

  function mapRows(memberRows, relRows, urlMap) {
    const parentsByChild = new Map();
    for (const rel of relRows || []) {
      if (!parentsByChild.has(rel.child_id)) parentsByChild.set(rel.child_id, []);
      parentsByChild.get(rel.child_id).push(rel.parent_id);
    }
    return (memberRows || []).map(row => ({
      id: row.id,
      name: row.name,
      role: row.role || 'Member',
      gen: row.gen,
      birth: row.birth || '',
      death: row.death || '',
      terms: row.terms || '',
      location: row.location || '',
      bio: row.bio || '',
      photoUrl: row.photo_path ? (urlMap.get(row.photo_path) || '') : '',
      photoPath: row.photo_path || '',
      connectionColor: typeof row.connection_color === 'string' && /^#[0-9a-f]{6}$/i.test(row.connection_color)
        ? row.connection_color : undefined,
      spouse: row.spouse_id || undefined,
      sortOrder: Number.isInteger(row.sort_order) ? row.sort_order : 0,
      parents: parentsByChild.get(row.id) || [],
    }));
  }

  function toDbRow(p, index, includeSpouse = true) {
    return {
      id: p.id,
      name: String(p.name || '').trim(),
      role: String(p.role || 'Member').trim().slice(0, 80) || 'Member',
      gen: Number(p.gen),
      birth: String(p.birth || '').trim().slice(0, 12),
      death: String(p.death || '').trim().slice(0, 12),
      terms: ['m', 'f', 'n', ''].includes(p.terms) ? p.terms : '',
      location: String(p.location || '').trim().slice(0, 100),
      bio: String(p.bio || '').trim().slice(0, 500),
      photo_path: p.photoPath && /^members\/[A-Za-z0-9._-]+$/.test(p.photoPath) ? p.photoPath : null,
      connection_color: typeof p.connectionColor === 'string' && /^#[0-9a-f]{6}$/i.test(p.connectionColor)
        ? p.connectionColor : null,
      spouse_id: includeSpouse ? (p.spouse || null) : null,
      sort_order: Number.isInteger(p.sortOrder) ? p.sortOrder : index,
    };
  }

  async function refreshPendingCounts() {
    if (!client || !canView()) {
      pendingCounts = { changes: 0, access: 0 };
      emit('counts', pendingCounts);
      return pendingCounts;
    }
    try {
      const qChanges = client.from('change_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending');
      const [cRes, aRes] = await Promise.all([
        qChanges,
        isOwner()
          ? client.from('access_requests').select('user_id', { count: 'exact', head: true }).eq('status', 'pending')
          : Promise.resolve({ count: 0 }),
      ]);
      pendingCounts = { changes: cRes.count || 0, access: aRes.count || 0 };
      emit('counts', pendingCounts);
    } catch {}
    return pendingCounts;
  }

  async function tryRedeemPendingInvite() {
    const tok = getPendingInvite();
    if (!tok || !client || !user) return null;
    try {
      const { data, error } = await client.rpc('redeem_invite', { invite_token: tok });
      if (!error && data) {
        clearPendingInvite();
        return data;
      }
      if (error) {
        console.warn('Invite redemption failed:', error.message);
        emit('inviteError', error.message);
      }
    } catch (err) {
      console.warn('Invite redemption error:', err);
    }
    return null;
  }

  async function refreshRole() {
    if (!client || !user) {
      role = null;
      pendingCounts = { changes: 0, access: 0 };
      emit('auth', getState());
      return null;
    }
    let { data, error } = await client
      .from('workspace_members')
      .select('role')
      .eq('user_id', user.id)
      .maybeSingle();
    if (!error && !data && getPendingInvite()) {
      await tryRedeemPendingInvite();
      ({ data, error } = await client
        .from('workspace_members')
        .select('role')
        .eq('user_id', user.id)
        .maybeSingle());
    }
    role = error ? null : (data?.role || null);
    if (role) await refreshPendingCounts();
    emit('auth', getState());
    return role;
  }

  function stopRealtime() {
    clearTimeout(remoteTimer);
    clearInterval(signRefreshTimer);
    signRefreshTimer = null;
    if (channel && client) {
      client.removeChannel(channel);
      channel = null;
    }
  }

  async function fetchAll() {
    if (!client) throw new Error('Supabase is not configured.');
    if (!canView()) throw new Error('Sign in with an authorized account to load Hierarchy.');
    const [mRes, rRes, sRes] = await Promise.all([
      client
        .from('family_members')
        .select('id,name,role,gen,birth,death,terms,location,bio,photo_path,connection_color,spouse_id,sort_order,created_at')
        .order('gen', { ascending: true })
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      client.from('family_relationships').select('parent_id,child_id'),
      client.from('tree_settings').select('id,family_title,default_theme,default_palette,updated_at').eq('id', 1).maybeSingle(),
    ]);
    if (mRes.error) throw mRes.error;
    if (rRes.error) throw rRes.error;
    if (sRes.error) throw sRes.error;
    const urlMap = await signPaths((mRes.data || []).map(r => r.photo_path));
    settings = sRes.data || null;
    status = 'live';
    lastSync = new Date().toISOString();
    return { members: mapRows(mRes.data, rRes.data, urlMap), settings };
  }

  function subscribeRealtime() {
    if (!client || !canView() || channel) return;
    const scheduleTree = () => {
      if (Date.now() < ignoringRemoteUntil) return;
      clearTimeout(remoteTimer);
      remoteTimer = setTimeout(async () => {
        if (!canView()) return;
        try {
          const data = await fetchAll();
          emit('remote', data);
          emit('status', getState());
        } catch {
          status = 'offline';
          emit('status', getState());
        }
      }, 280);
    };
    const scheduleAdmin = () => {
      refreshPendingCounts().then(() => emit('adminChanged', pendingCounts));
    };
    channel = client
      .channel('hierarchy-private-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'family_members' }, scheduleTree)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'family_relationships' }, scheduleTree)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tree_settings' }, scheduleTree)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'change_requests' }, scheduleAdmin)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'access_requests' }, scheduleAdmin)
      .subscribe(st => {
        if (st === 'SUBSCRIBED') status = 'live';
        else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') status = 'offline';
        emit('status', getState());
      });
    clearInterval(signRefreshTimer);
    signRefreshTimer = setInterval(() => {
      if (canView() && !document.hidden) scheduleTree();
    }, 50 * 60 * 1000);
  }

  async function init(callbacks = {}) {
    listeners = callbacks || {};
    if (!configured()) {
      status = 'unconfigured';
      emit('status', getState());
      return { loaded: false, state: getState() };
    }
    client = window.supabase.createClient(cfg.url, cfg.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });

    client.auth.onAuthStateChange(async (event, session) => {
      const nextUser = session?.user || null;
      const changedUser = nextUser?.id !== user?.id;
      user = nextUser;
      if (!user) {
        role = null;
        stopRealtime();
        emit('auth', getState());
        return;
      }
      if (changedUser || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        await refreshRole();
        if (canView()) {
          try {
            const data = await fetchAll();
            subscribeRealtime();
            emit('ready', data);
          } catch (err) {
            console.warn('Could not load private workspace:', err);
          }
        }
      }
    });

    try {
      const { data: { session } } = await client.auth.getSession();
      user = session?.user || null;
      if (!user) {
        status = 'live';
        emit('status', getState());
        return { loaded: false, state: getState() };
      }
      await refreshRole();
      if (!canView()) {
        status = 'live';
        emit('status', getState());
        return { loaded: false, state: getState() };
      }
      const data = await fetchAll();
      subscribeRealtime();
      emit('status', getState());
      return { loaded: true, ...data, state: getState() };
    } catch (err) {
      console.warn('Initial Hierarchy load failed:', err);
      status = 'offline';
      emit('status', getState());
      return { loaded: false, error: err, state: getState() };
    }
  }

  async function signIn(email, password) {
    if (!client) throw new Error('Supabase is not configured yet.');
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    user = data.user || null;
    await refreshRole();
    if (canView()) {
      const loaded = await fetchAll();
      subscribeRealtime();
      emit('ready', loaded);
    }
    return getState();
  }

  async function signUp(email, password) {
    if (!client) throw new Error('Supabase is not configured yet.');
    const redirectTo = window.location.origin + window.location.pathname;
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: redirectTo },
    });
    if (error) throw error;
    user = data.session?.user || null;
    if (user) {
      await refreshRole();
      if (canView()) {
        const loaded = await fetchAll();
        subscribeRealtime();
        emit('ready', loaded);
      }
    }
    return { needsConfirmation: !data.session, state: getState() };
  }

  async function resetPassword(email) {
    if (!client) throw new Error('Supabase is not configured yet.');
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
  }

  async function signOut() {
    stopRealtime();
    if (client) {
      const { error } = await client.auth.signOut();
      if (error) throw error;
    }
    user = null;
    role = null;
    settings = null;
    pendingCounts = { changes: 0, access: 0 };
    emit('auth', getState());
  }

  // --- Access Requests (no invite link) ---
  async function getOwnAccessRequest() {
    if (!client || !user) return null;
    const { data } = await client.from('access_requests').select('*').eq('user_id', user.id).maybeSingle();
    return data || null;
  }

  async function submitAccessRequest(note) {
    if (!client || !user) throw new Error('Sign in first.');
    const { error } = await client.from('access_requests').upsert(
      { user_id: user.id, email: (user.email || '').toLowerCase(), note: String(note || '').trim().slice(0, 300), status: 'pending' },
      { onConflict: 'user_id' }
    );
    if (error) throw error;
  }

  async function listAccessRequests() {
    if (!isOwner()) return [];
    const { data, error } = await client.from('access_requests').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  }

  async function approveAccessRequest(userId, email) {
    if (!isOwner()) throw new Error('Owner access required.');
    const { error: e1 } = await client
      .from('workspace_members')
      .upsert({ user_id: userId, email: String(email || 'contributor').toLowerCase(), role: 'contributor' }, { onConflict: 'user_id' });
    if (e1) throw e1;
    const { error: e2 } = await client.from('access_requests').update({ status: 'approved' }).eq('user_id', userId);
    if (e2) throw e2;
    await refreshPendingCounts();
  }

  async function rejectAccessRequest(userId) {
    if (!isOwner()) throw new Error('Owner access required.');
    const { error } = await client.from('access_requests').update({ status: 'rejected' }).eq('user_id', userId);
    if (error) throw error;
    await refreshPendingCounts();
  }

  async function listWorkspaceMembers() {
    if (!isOwner()) return [];
    const { data, error } = await client.from('workspace_members').select('user_id,email,role,created_at').order('created_at', { ascending: true });
    if (error) throw error;
    return data || [];
  }

  async function removeContributor(userId) {
    if (!isOwner()) throw new Error('Owner access required.');
    const { error } = await client.from('workspace_members').delete().eq('user_id', userId).eq('role', 'contributor');
    if (error) throw error;
  }

  // --- Shareable Invite Links (hashed in DB) ---
  async function createInviteLink({ label, maxUses, expiresDays }) {
    if (!isOwner()) throw new Error('Owner access required.');
    const token = randomToken();
    const tokenHash = await sha256Hex(token);
    const expiresAt = expiresDays ? new Date(Date.now() + Number(expiresDays) * 86400 * 1000).toISOString() : null;
    const { data, error } = await client
      .from('invite_links')
      .insert({
        label: String(label || 'Family invite').trim().slice(0, 80),
        token_hash: tokenHash,
        active: true,
        max_uses: maxUses ? Number(maxUses) : null,
        expires_at: expiresAt,
        created_by: user.id,
      })
      .select()
      .single();
    if (error) throw error;
    const shareUrl = `${window.location.origin}${window.location.pathname}?invite=${encodeURIComponent(token)}`;
    return { invite: data, shareUrl };
  }

  async function listInviteLinks() {
    if (!isOwner()) return [];
    const { data, error } = await client.from('invite_links').select('id,label,active,max_uses,uses_count,expires_at,created_at').order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  }

  async function toggleInviteLink(id, active) {
    if (!isOwner()) throw new Error('Owner access required.');
    const { error } = await client.from('invite_links').update({ active }).eq('id', id);
    if (error) throw error;
  }

  async function deleteInviteLink(id) {
    if (!isOwner()) throw new Error('Owner access required.');
    const { error } = await client.from('invite_links').delete().eq('id', id);
    if (error) throw error;
  }

  // --- Storage Uploads ---
  async function uploadPortrait(memberId, file, folder = 'members') {
    if (folder === 'members' && !isOwner()) throw new Error('Only the owner can upload live portraits.');
    if (!canContribute()) throw new Error('Sign in to upload a portrait.');
    const ext = allowedMimes[file.type];
    if (!ext) throw new Error('Please select a PNG, JPEG, WebP or GIF.');
    if (file.size > 700 * 1024) throw new Error('Please select a portrait under 700 KB.');
    const safeId = String(memberId || 'entry').replace(/[^A-Za-z0-9_-]/g, '');
    const path = folder === 'requests'
      ? `requests/${user.id}/${safeId}-${Date.now()}.${ext}`
      : `members/${safeId}-${Date.now()}.${ext}`;
    const bucket = cfg.bucket || 'portraits';
    const { error } = await client.storage.from(bucket).upload(path, file, {
      contentType: file.type,
      cacheControl: '3600',
      upsert: false,
    });
    if (error) throw error;
    const { data } = await client.storage.from(bucket).createSignedUrl(path, SIGNED_TTL);
    return { photoUrl: data?.signedUrl || '', photoPath: path };
  }

  async function deletePortrait(photoPath) {
    if (!client || !photoPath) return;
    if (photoPath.startsWith('members/') && !isOwner()) return;
    if (!photoPath.startsWith('members/') && !photoPath.startsWith('requests/')) return;
    const bucket = cfg.bucket || 'portraits';
    const { error } = await client.storage.from(bucket).remove([photoPath]);
    if (error) console.warn('Could not remove portrait:', error.message);
  }

  async function promoteRequestPortrait(reqPhotoPath, targetId) {
    if (!isOwner() || !reqPhotoPath || !reqPhotoPath.startsWith('requests/')) return reqPhotoPath || '';
    const ext = reqPhotoPath.split('.').pop().replace(/[^A-Za-z0-9]/g, '') || 'png';
    const dest = `members/${String(targetId).replace(/[^A-Za-z0-9_-]/g, '')}-${Date.now()}.${ext}`;
    const bucket = cfg.bucket || 'portraits';
    const { error } = await client.storage.from(bucket).copy(reqPhotoPath, dest);
    if (error) throw error;
    await client.storage.from(bucket).remove([reqPhotoPath]);
    return dest;
  }

  // --- Owner Live CRUD ---
  async function createMemberWithLinks({ member, allMembers, type, anchorId, shiftGens, includePartner }) {
    if (!isOwner()) throw new Error('Only the owner can edit the live tree.');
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
      const { error: spErr } = await client.from('family_members').update({ spouse_id: member.id }).eq('id', anchorId);
      if (spErr) throw spErr;
      await Promise.all(
        allMembers.filter(m => m.gen === member.gen).map((m, i) =>
          client.from('family_members').update({ sort_order: allMembers.indexOf(m) >= 0 ? allMembers.indexOf(m) : i }).eq('id', m.id)
        )
      );
    } else if (type === 'parent') {
      const { error: relErr } = await client.from('family_relationships').insert({ parent_id: member.id, child_id: anchorId });
      if (relErr) throw relErr;
    } else if (type === 'child') {
      const anchor = allMembers.find(m => m.id === anchorId);
      const parentIds = [anchorId];
      if (includePartner && anchor?.spouse) parentIds.push(anchor.spouse);
      const { error: relErr } = await client.from('family_relationships').insert(parentIds.map(parent_id => ({ parent_id, child_id: member.id })));
      if (relErr) throw relErr;
    }
    return fetchAll();
  }

  async function linkExistingRelation({ anchorId, targetId, type, includePartner, partnerId, allMembers, targetTerms, targetRole }) {
    if (!isOwner()) throw new Error('Only the owner can link live members.');
    markLocalWrite();
    if (type === 'partner') {
      const { error: e1 } = await client.from('family_members').update({ spouse_id: targetId }).eq('id', anchorId);
      if (e1) throw e1;
      const { error: e2 } = await client.from('family_members').update({ spouse_id: anchorId }).eq('id', targetId);
      if (e2) throw e2;
      await Promise.all(allMembers.map((m, i) => client.from('family_members').update({ sort_order: i }).eq('id', m.id)));
    } else {
      const parentId = type === 'parent' ? targetId : anchorId;
      const childId = type === 'parent' ? anchorId : targetId;
      const edges = [{ parent_id: parentId, child_id: childId }];
      if (type === 'child' && includePartner && partnerId) edges.push({ parent_id: partnerId, child_id: childId });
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

  async function saveMember({ member, isNew, oldSpouseId, allMembers }) {
    if (!isOwner()) throw new Error('Only the owner can save live changes.');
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
    if (member.spouse) {
      const { error } = await client.from('family_members').update({ spouse_id: member.id }).eq('id', member.spouse);
      if (error) throw error;
    }
    const { error: delErr } = await client.from('family_relationships').delete().eq('child_id', member.id);
    if (delErr) throw delErr;
    const parentIds = [...new Set(member.parents || [])];
    if (parentIds.length) {
      const { error: insErr } = await client.from('family_relationships').insert(parentIds.map(parent_id => ({ parent_id, child_id: member.id })));
      if (insErr) throw insErr;
    }
    return fetchAll();
  }

  async function deleteMember(id, photoPath) {
    if (!isOwner()) throw new Error('Only the owner can delete members.');
    markLocalWrite();
    const { error } = await client.from('family_members').delete().eq('id', id);
    if (error) throw error;
    await deletePortrait(photoPath);
    return fetchAll();
  }

  async function updateColor(id, color) {
    if (!isOwner()) return false;
    markLocalWrite();
    const { error } = await client.from('family_members').update({ connection_color: color || null }).eq('id', id);
    if (error) throw error;
    return true;
  }

  async function replaceAllMembers(list) {
    if (!isOwner()) throw new Error('Only the owner can import data.');
    markLocalWrite();
    const { data: existing, error: exErr } = await client.from('family_members').select('id');
    if (exErr) throw exErr;
    const keepIds = new Set(list.map(m => m.id));
    const removeIds = (existing || []).map(r => r.id).filter(id => !keepIds.has(id));
    const rows = list.map((m, i) => toDbRow(m, i, false));
    if (rows.length) {
      const { error: upErr } = await client.from('family_members').upsert(rows, { onConflict: 'id' });
      if (upErr) throw upErr;
    }
    const { error: clrRelErr } = await client.from('family_relationships').delete().not('parent_id', 'is', null);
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
    await Promise.all(
      list.map(m =>
        client.from('family_members').update({ spouse_id: m.spouse && keepIds.has(m.spouse) && m.spouse !== m.id ? m.spouse : null }).eq('id', m.id)
      )
    );
    if (removeIds.length) {
      const { error: delErr } = await client.from('family_members').delete().in('id', removeIds);
      if (delErr) throw delErr;
    }
    return fetchAll();
  }

  // --- Change Request Queue (Contributors submit; Owner approves/rejects) ---
  async function submitChangeRequest({ action, targetMemberId, payload, note }) {
    if (!canContribute()) throw new Error('Sign in to submit a request.');
    const { data, error } = await client
      .from('change_requests')
      .insert({
        submitted_by: user.id,
        submitted_email: (user.email || '').toLowerCase(),
        action,
        target_member_id: targetMemberId || null,
        payload,
        submitter_note: String(note || '').trim().slice(0, 300),
        status: 'pending',
      })
      .select()
      .single();
    if (error) throw error;
    await refreshPendingCounts();
    return data;
  }

  async function listChangeRequests() {
    if (!canView()) return [];
    const { data, error } = await client
      .from('change_requests')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    const paths = (data || []).map(r => r.payload?.photoPath).filter(Boolean);
    const urlMap = await signPaths(paths);
    return (data || []).map(r => ({
      ...r,
      previewUrl: r.payload?.photoPath ? (urlMap.get(r.payload.photoPath) || '') : '',
    }));
  }

  async function withdrawChangeRequest(id, photoPath) {
    const { error } = await client.from('change_requests').delete().eq('id', id);
    if (error) throw error;
    if (photoPath && photoPath.startsWith('requests/')) await deletePortrait(photoPath);
    await refreshPendingCounts();
  }

  async function reviewChangeRequest(req, decision, reviewerNote, currentMembers) {
    if (!isOwner()) throw new Error('Owner access required.');
    let fresh = null;
    if (decision === 'approved') {
      const p = req.payload || {};
      if (req.action === 'add_member') {
        const id = p.id || crypto.randomUUID();
        const photoPath = p.photoPath ? await promoteRequestPortrait(p.photoPath, id) : '';
        const newMember = {
          id,
          name: p.name,
          role: p.role || 'Member',
          gen: Number(p.gen ?? 0),
          birth: p.birth || '',
          death: p.death || '',
          terms: p.terms || '',
          location: p.location || '',
          bio: p.bio || '',
          photoPath,
          parents: Array.isArray(p.parents) ? p.parents : [],
          spouse: p.spouse || undefined,
          sortOrder: currentMembers.length,
        };
        if (p.anchorId && p.linkType) {
          if (p.shiftGens) {
            await client.rpc('shift_generations_up');
          }
          const copy = [...currentMembers];
          const anchor = copy.find(m => m.id === p.anchorId);
          if (p.linkType === 'partner' && anchor) copy.splice(copy.indexOf(anchor) + 1, 0, newMember);
          else copy.push(newMember);
          fresh = await createMemberWithLinks({
            member: newMember,
            allMembers: copy,
            type: p.linkType,
            anchorId: p.anchorId,
            shiftGens: false,
            includePartner: Boolean(p.includePartner),
          });
        } else {
          fresh = await saveMember({
            member: newMember,
            isNew: true,
            oldSpouseId: null,
            allMembers: [...currentMembers, newMember],
          });
        }
      } else if (req.action === 'edit_member') {
        const target = currentMembers.find(m => m.id === req.target_member_id);
        if (!target) throw new Error('Target member no longer exists.');
        const oldPhoto = target.photoPath || '';
        const photoPath = p.photoPath ? await promoteRequestPortrait(p.photoPath, target.id) : oldPhoto;
        const next = {
          ...target,
          name: p.name ?? target.name,
          role: p.role ?? target.role,
          gen: p.gen !== undefined ? Number(p.gen) : target.gen,
          birth: p.birth ?? target.birth,
          death: p.death ?? target.death,
          terms: p.terms ?? target.terms,
          location: p.location ?? target.location,
          bio: p.bio ?? target.bio,
          parents: Array.isArray(p.parents) ? p.parents : target.parents,
          spouse: p.spouse === '' ? undefined : (p.spouse ?? target.spouse),
          photoPath,
        };
        fresh = await saveMember({
          member: next,
          isNew: false,
          oldSpouseId: target.spouse || null,
          allMembers: currentMembers.map(m => m.id === target.id ? next : m),
        });
        if (p.photoPath && oldPhoto && oldPhoto !== photoPath) await deletePortrait(oldPhoto);
      } else if (req.action === 'link_relation') {
        const anchor = currentMembers.find(m => m.id === p.anchorId);
        const target = currentMembers.find(m => m.id === p.targetId);
        if (!anchor || !target) throw new Error('One of the linked members no longer exists.');
        const copy = [...currentMembers];
        if (p.linkType === 'partner') {
          const i = copy.findIndex(m => m.id === target.id);
          if (i >= 0) copy.splice(i, 1);
          copy.splice(copy.findIndex(m => m.id === anchor.id) + 1, 0, target);
        }
        fresh = await linkExistingRelation({
          anchorId: p.anchorId,
          targetId: p.targetId,
          type: p.linkType,
          includePartner: Boolean(p.includePartner),
          partnerId: anchor.spouse || null,
          allMembers: copy,
          targetTerms: p.targetTerms,
          targetRole: p.targetRole,
        });
      } else if (req.action === 'delete_member') {
        const target = currentMembers.find(m => m.id === req.target_member_id);
        if (target) fresh = await deleteMember(target.id, target.photoPath);
      }
    } else if (req.payload?.photoPath && req.payload.photoPath.startsWith('requests/')) {
      await deletePortrait(req.payload.photoPath);
    }

    const { error } = await client
      .from('change_requests')
      .update({
        status: decision,
        reviewer_note: String(reviewerNote || '').trim().slice(0, 300),
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', req.id);
    if (error) throw error;
    await refreshPendingCounts();
    return fresh;
  }

  return {
    init,
    getState,
    getPendingInvite,
    clearPendingInvite,
    canView,
    isOwner,
    canEdit,
    canContribute,
    fetchAll,
    refreshRole,
    refreshPendingCounts,
    signIn,
    signUp,
    resetPassword,
    signOut,
    getOwnAccessRequest,
    submitAccessRequest,
    listAccessRequests,
    approveAccessRequest,
    rejectAccessRequest,
    listWorkspaceMembers,
    removeContributor,
    createInviteLink,
    listInviteLinks,
    toggleInviteLink,
    deleteInviteLink,
    uploadPortrait,
    deletePortrait,
    createMemberWithLinks,
    linkExistingRelation,
    saveMember,
    deleteMember,
    updateColor,
    replaceAllMembers,
    submitChangeRequest,
    listChangeRequests,
    withdrawChangeRequest,
    reviewChangeRequest,
  };
})();
