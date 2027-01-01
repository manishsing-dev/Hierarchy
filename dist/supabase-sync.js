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

  async function decodeSnapshot(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.members) || !Array.isArray(snapshot.relationships)) {
      throw new Error('Hierarchy response was incomplete. Refresh before retrying.');
    }
    let urlMap = new Map();
    try { urlMap = await signPaths(snapshot.members.map(r => r.photo_path)); }
    catch (err) { console.warn('Portrait refresh failed:', err?.message || 'Network error'); }
    settings = snapshot.settings || null;
    status = 'live';
    lastSync = new Date().toISOString();
    return { members: mapRows(snapshot.members, snapshot.relationships, urlMap), settings };
  }

  async function fetchAll() {
    if (!client) throw new Error('Supabase is not configured.');
    if (!canView()) throw new Error('Sign in with an authorized account to load Hierarchy.');
    const { data, error } = await client.rpc('hierarchy_snapshot');
    if (error) throw error;
    return decodeSnapshot(data);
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
      .upsert({ user_id: userId, email: String(email || 'contributor').toLowerCase(), role: 'contributor' }, { onConflict: 'user_id', ignoreDuplicates: true });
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
    if (file.size > 1024 * 1024) throw new Error('Please select a portrait under 1 MB.');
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
  async function createMemberWithLinks({ member, allMembers, type, anchorId, includePartner }) {
    if (!isOwner()) throw new Error('Only the owner can edit the live tree.');
    markLocalWrite();
    const idx = allMembers.findIndex(m => m.id === member.id);
    const { data, error } = await client.rpc('hierarchy_save_member', {
      p_member: toDbRow(member, idx >= 0 ? idx : allMembers.length, false),
      p_parents: [], p_is_new: true, p_anchor: anchorId, p_type: type,
      p_include_partner: Boolean(includePartner),
    });
    if (error) throw error;
    return decodeSnapshot(data);
  }

  async function linkExistingRelation({ anchorId, targetId, type, includePartner, targetTerms, targetRole }) {
    if (!isOwner()) throw new Error('Only the owner can link live members.');
    markLocalWrite();
    const { data, error } = await client.rpc('hierarchy_link_members', {
      p_anchor: anchorId, p_target: targetId, p_type: type,
      p_include_partner: Boolean(includePartner), p_target_terms: targetTerms ?? null,
      p_target_role: targetRole ?? null,
    });
    if (error) throw error;
    return decodeSnapshot(data);
  }

  async function saveMember({ member, isNew, allMembers }) {
    if (!isOwner()) throw new Error('Only the owner can save live changes.');
    markLocalWrite();
    const idx = allMembers.findIndex(m => m.id === member.id);
    const { data, error } = await client.rpc('hierarchy_save_member', {
      p_member: toDbRow(member, idx >= 0 ? idx : allMembers.length, true),
      p_parents: [...new Set(member.parents || [])], p_is_new: Boolean(isNew),
    });
    if (error) throw error;
    return decodeSnapshot(data);
  }

  async function deleteMember(id, photoPath) {
    if (!isOwner()) throw new Error('Only the owner can delete members.');
    markLocalWrite();
    const { data, error } = await client.rpc('hierarchy_remove_member', { p_id: id });
    if (error) throw error;
    await deletePortrait(photoPath);
    return decodeSnapshot(data);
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
    const { data, error } = await client.rpc('hierarchy_restore_members', {
      p_entries: list.map((m, i) => ({ member: toDbRow(m, i), parents: [...new Set(m.parents || [])] })),
    });
    if (error) throw error;
    return decodeSnapshot(data);
  }

  async function listHistory(before=null,limit=30) {
    if (!isOwner()) throw new Error('Owner access required.');
    const { data,error }=await client.rpc('hierarchy_history_list',{p_before:before,p_limit:limit});
    if(error) throw error;
    return data;
  }
  async function undoHistory(id) {
    if (!isOwner()) throw new Error('Owner access required.');
    markLocalWrite();
    const { data,error }=await client.rpc('hierarchy_history_undo',{p_event_id:String(id)});
    if(error) throw error;
    return decodeSnapshot(data);
  }
  async function listFamilyEvents() {
    if (!canView()) throw new Error('Member access required.');
    const { data,error,count }=await client.from('family_events')
      .select('id,member_id,kind,title,event_date,repeats_annual',{count:'exact'})
      .order('event_date',{ascending:true}).order('id',{ascending:true}).range(0,999);
    if(error) throw error;
    return {events:data||[],total:count??data?.length??0};
  }
  async function saveFamilyEvent(event) {
    if (!isOwner()) throw new Error('Owner access required.');
    const row={member_id:event.member_id,kind:event.kind,title:event.title,event_date:event.event_date,repeats_annual:Boolean(event.repeats_annual)};
    const table=client.from('family_events');
    const query=event.id?table.update(row).eq('id',event.id):table.insert(row);
    const { data,error }=await query.select('id,member_id,kind,title,event_date,repeats_annual').single();
    if(error) throw error;
    return data;
  }
  async function removeFamilyEvent(id) {
    if (!isOwner()) throw new Error('Owner access required.');
    const {data,error}=await client.from('family_events').delete().eq('id',id).select('id').single();
    if(error) throw error;
    return data;
  }
  async function listFormerPartnerships(id) {
    if (!canView()) throw new Error('Member access required.');
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new Error('Invalid member.');
    const {data,error}=await client.from('family_former_partnerships').select('id,member_a,member_b,status,ended_on,recorded_at')
      .or('member_a.eq.'+id+',member_b.eq.'+id).order('recorded_at',{ascending:false});
    if(error) throw error;
    return data||[];
  }
  async function endPartnership(person,partner,status,date) {
    if (!isOwner()) throw new Error('Owner access required.');
    markLocalWrite();
    const {data,error}=await client.rpc('hierarchy_end_partnership',{p_person:person,p_partner:partner,p_status:status,p_ended_on:date});
    if(error) throw error;
    return decodeSnapshot(data);
  }
  async function mergeDuplicates(keep,duplicate) {
    if (!isOwner()) throw new Error('Owner access required.');
    markLocalWrite();
    const {data,error}=await client.rpc('hierarchy_merge_duplicates',{p_keep:keep,p_duplicate:duplicate});
    if(error) throw error;
    return decodeSnapshot(data);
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
      const p = { ...(req.payload || {}) };
      if (p.includePartner && p.expectedPartnerId) {
        currentMembers=(await fetchAll()).members;
        const anchor=currentMembers.find(m=>m.id===p.anchorId);
        if(anchor?.spouse!==p.expectedPartnerId)throw new Error('The shared parent has changed. Review this connection again.');
      }
      if (p.smartSibling && (req.action === 'add_member' || req.action === 'edit_member')) {
        currentMembers=(await fetchAll()).members;
        const plan=window.HierarchyRelationships.siblingPlan(currentMembers,p.smartSibling.anchorId,p.smartSibling.selectedParents,req.action==='edit_member'?req.target_member_id:null);
        if (!plan.ok) throw new Error(plan.reason || 'The shared parents have changed. Review the request again.');
        p.parents=plan.parents;
      }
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
          const copy = [...currentMembers];
          const anchor = copy.find(m => m.id === p.anchorId);
          if (p.linkType === 'partner' && anchor) copy.splice(copy.indexOf(anchor) + 1, 0, newMember);
          else copy.push(newMember);
          fresh = await createMemberWithLinks({
            member: newMember,
            allMembers: copy,
            type: p.linkType,
            anchorId: p.anchorId,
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
        const photoPath = p.photoPath ? await promoteRequestPortrait(p.photoPath, target.id) : (p.photoPath === '' ? '' : oldPhoto);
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
        if ((p.photoPath || p.photoPath === '') && oldPhoto && oldPhoto !== photoPath) await deletePortrait(oldPhoto);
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
    listHistory, undoHistory, listFamilyEvents, saveFamilyEvent, removeFamilyEvent, mergeDuplicates, listFormerPartnerships, endPartnership,
    submitChangeRequest,
    listChangeRequests,
    withdrawChangeRequest,
    reviewChangeRequest,
  };
})();
