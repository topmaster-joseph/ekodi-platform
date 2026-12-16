/* EKODI GONGBANG phase 2: signed-in member requests and partner applications.
   Talks to the RLS-scoped Supabase tables directly with the member's own EKODI session
   (same pattern as EKODI Print). Members see only their own rows; platform admins
   additionally see every row through admin-only RPCs. No payment, no price confirmation. */
(() => {
  'use strict';
  const API = 'https://renzehysxirjilvdxacv.supabase.co';
  const KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const SESSION = 'sb-renzehysxirjilvdxacv-auth-token';
  const REQUEST_TERMS = 'gongbang-request-2026-12';
  const PARTNER_TERMS = 'gongbang-partner-2026-12';
  const MODULES = ['craft','digital','goods','food','class','ai','startup'];
  const LEVELS = ['basic','standard','premium'];
  const PARTNER_TYPES = ['studio','artist','fabricator','instructor'];
  const STAFF_STATUS = { requests:['received','reviewing','answered','closed','cancelled'], partners:['pending','approved','rejected','withdrawn'] };
  const uuid = (v) => /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(String(v || ''));
  const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const cleanText = (v, n) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, n);

  function session(){
    try {
      const raw = JSON.parse(localStorage.getItem(SESSION) || 'null');
      const s = raw?.currentSession || raw?.session || raw;
      if(!uuid(s?.user?.id) || !s?.access_token || Number(s.expires_at || 0) * 1000 < Date.now() + 30000) return null;
      return { id:s.user.id, token:s.access_token, email:String(s.user.email || '') };
    } catch { return null; }
  }
  // Login handoff: EKODI login returns with a one-time '#ekodi_token' fragment (also used by the
  // EKODI authenticated browser). Exchange it once for a session, store it in the shared EKODI key,
  // and remove it from the address bar. Expired sessions are refreshed with their refresh token.
  async function exchange(path, body){
    const r = await fetch(API + path, { method:'POST', cache:'no-store', headers:{ apikey:KEY, 'content-type':'application/json' }, body:JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if(!r.ok || !d.access_token || !uuid(d.user?.id)) return null;
    const next = { ...d, expires_at:Number(d.expires_at) || Math.floor(Date.now() / 1000) + Number(d.expires_in || 3600) };
    try { localStorage.setItem(SESSION, JSON.stringify(next)); } catch {}
    return next;
  }
  async function prepare(){
    try {
      const params = new URLSearchParams(location.hash.startsWith('#') ? location.hash.slice(1) : '');
      const hash = params.get('ekodi_token');
      if(hash){
        history.replaceState(null, '', location.pathname + location.search);
        if(/^[A-Za-z0-9_-]{20,256}$/.test(hash)){
          const type = /^(magiclink|email|signup|recovery|invite)$/.test(params.get('ekodi_type') || '') ? params.get('ekodi_type') : 'email';
          await exchange('/auth/v1/verify', { token_hash:hash, type });
        }
        return;
      }
      if(session()) return;
      const raw = JSON.parse(localStorage.getItem(SESSION) || 'null');
      const s = raw?.currentSession || raw?.session || raw;
      if(s?.refresh_token) await exchange('/auth/v1/token?grant_type=refresh_token', { refresh_token:s.refresh_token });
    } catch {}
  }
  const ready = prepare();

  function loginUrl(returnPath){
    const target = 'https://ekodi.kr' + (String(returnPath || '/gongbang/').startsWith('/gongbang/') ? returnPath : '/gongbang/');
    // 'gongbang' login realm (auth-site/client-auth.js) returns to this exact page.
    return '/auth/?site=gongbang&return_to=' + encodeURIComponent(target);
  }
  async function req(path, options = {}){
    const a = session(); if(!a) throw new Error('login');
    const r = await fetch(API + path, { ...options, cache:'no-store', headers:{ apikey:KEY, authorization:'Bearer ' + a.token, ...(options.headers || {}) } });
    if(r.status === 401) throw new Error('login');
    return r;
  }
  async function errorCode(r){
    try { const j = await r.json(); const m = String(j?.message || j?.hint || ''); if(/DAILY_LIMIT/.test(m)) return 'limit'; if(/duplicate key/.test(m)) return 'duplicate'; } catch {}
    return 'failed';
  }

  async function submitRequest(plan){
    const a = session(); if(!a) throw new Error('login');
    if(!MODULES.includes(plan.module) || !LEVELS.includes(plan.level)) throw new Error('invalid');
    const quantity = Number(plan.quantity);
    if(!Number.isInteger(quantity) || quantity < 1 || quantity > 10000) throw new Error('invalid');
    const min = Number.isInteger(plan.min) && plan.min >= 0 ? plan.min : null;
    const max = Number.isInteger(plan.max) && plan.max >= (min ?? 0) ? plan.max : null;
    const row = { request_key:crypto.randomUUID(), owner_id:a.id, module_key:plan.module, item:clean(plan.item, 60) || '맞춤 제작',
      quantity, finish_level:plan.level, idea:cleanText(plan.idea, 1000), reference_min_krw:min, reference_max_krw:max, terms_version:REQUEST_TERMS };
    const r = await req('/rest/v1/gongbang_requests?select=id,created_at,status', { method:'POST', headers:{ 'content-type':'application/json', prefer:'return=representation' }, body:JSON.stringify(row) });
    if(!r.ok) throw new Error(await errorCode(r));
    const [saved] = await r.json();
    if(!uuid(saved?.id)) throw new Error('failed');
    return saved;
  }
  async function myRequests(){
    const a = session(); if(!a) return [];
    const r = await req('/rest/v1/gongbang_requests?select=id,created_at,status,module_key,item,quantity,finish_level,reference_min_krw,reference_max_krw,staff_note&owner_id=eq.' + a.id + '&order=created_at.desc&limit=50');
    return r.ok ? r.json() : [];
  }
  async function cancelRequest(id){
    if(!uuid(id)) throw new Error('invalid');
    const r = await req('/rest/v1/gongbang_requests?id=eq.' + id + '&status=eq.received', { method:'PATCH', headers:{ 'content-type':'application/json', prefer:'return=representation' }, body:JSON.stringify({ status:'cancelled' }) });
    if(!r.ok) throw new Error('failed');
    return (await r.json()).length === 1;
  }
  async function applyPartner(form){
    const a = session(); if(!a) throw new Error('login');
    if(!PARTNER_TYPES.includes(form.type)) throw new Error('invalid');
    const url = clean(form.portfolio, 300);
    if(url && !/^https:\/\/[^\s<>"']{3,}$/.test(url)) throw new Error('url');
    const row = { owner_id:a.id, partner_type:form.type, display_name:clean(form.name, 60), region:clean(form.region, 60), crafts:clean(form.crafts, 200),
      intro:cleanText(form.intro, 1000), portfolio_url:url, terms_version:PARTNER_TERMS };
    if(row.display_name.length < 2 || row.region.length < 2 || row.crafts.length < 2) throw new Error('invalid');
    const r = await req('/rest/v1/gongbang_partner_applications?select=id,status', { method:'POST', headers:{ 'content-type':'application/json', prefer:'return=representation' }, body:JSON.stringify(row) });
    if(!r.ok) throw new Error(await errorCode(r));
    return (await r.json())[0];
  }
  async function myPartner(){
    const a = session(); if(!a) return null;
    const r = await req('/rest/v1/gongbang_partner_applications?select=id,created_at,status,partner_type,display_name,region,crafts,staff_note&owner_id=eq.' + a.id + '&limit=1');
    return r.ok ? ((await r.json())[0] || null) : null;
  }
  async function withdrawPartner(id){
    if(!uuid(id)) throw new Error('invalid');
    const r = await req('/rest/v1/gongbang_partner_applications?id=eq.' + id + '&status=eq.pending', { method:'PATCH', headers:{ 'content-type':'application/json', prefer:'return=representation' }, body:JSON.stringify({ status:'withdrawn' }) });
    return r.ok && (await r.json()).length === 1;
  }
  // Admin: the RPC itself refuses non-admins (EKODI_GONGBANG_ADMIN_REQUIRED), so a failure simply means "not staff".
  async function adminList(kind){
    const fn = kind === 'partners' ? 'gongbang_admin_partners' : 'gongbang_admin_requests';
    try {
      const r = await req('/rest/v1/rpc/' + fn, { method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ p_limit:200 }) });
      return r.ok ? r.json() : null;
    } catch { return null; }
  }
  async function adminUpdate(kind, id, status, note){
    const table = kind === 'partners' ? 'gongbang_partner_applications' : 'gongbang_requests';
    if(!uuid(id) || !STAFF_STATUS[kind === 'partners' ? 'partners' : 'requests'].includes(status)) throw new Error('invalid');
    const r = await req('/rest/v1/' + table + '?id=eq.' + id, { method:'PATCH', headers:{ 'content-type':'application/json', prefer:'return=representation' }, body:JSON.stringify({ status, staff_note:cleanText(note, 1000) }) });
    if(!r.ok) throw new Error('failed');
    return (await r.json()).length === 1;
  }
  // Staff appointment: platform admins only (the RPCs refuse everyone else).
  async function staffList(){
    try { const r = await req('/rest/v1/rpc/gongbang_staff_list', { method:'POST', headers:{ 'content-type':'application/json' }, body:'{}' }); return r.ok ? r.json() : null; }
    catch { return null; }
  }
  async function staffSet(email, active){
    const e = clean(email, 254).toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error('email');
    const r = await req('/rest/v1/rpc/gongbang_staff_set', { method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ p_email:e, p_active:!!active }) });
    if(!r.ok){ const j = await r.json().catch(() => ({})); throw new Error(/NOT_FOUND/.test(String(j?.message || '')) ? 'notfound' : 'failed'); }
    return true;
  }
  window.EKODIGongbangMember = Object.freeze({ staffList, staffSet, ready, session, loginUrl, submitRequest, myRequests, cancelRequest, applyPartner, myPartner, withdrawPartner, adminList, adminUpdate, STAFF_STATUS });
})();
