// EKODI Presence: private administrator API for church and mission onsite attendance.
// Auth is verified against the current Supabase project; service key is never sent to clients.
const ALLOWED_ORIGINS = new Set(['https://ekodi.kr']);
const TENANTS = new Set(['ekodi-church','ekodimission','cheonggye','ekodibiz','mnubiz','jubilee','open']);
const ACTIONS = new Set(['open_session','register_person','observe','record_headcount','check_in','resolve','unlink','close_session']);
// EKODI-PRESENCE-QR-001/002: member self check-in requests (any signed-in confirmed account), their own
// attendance, open meetings; staff QR console and approval of check-in requests.
const UUID_RE = /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const QR_TOKEN_RE = /^[0-9a-f]{40}$/;
const QR_ERRORS = new Set(['qr_invalid','qr_session_not_open','qr_outside_window','identity_required']);
// EKODI-PRESENCE-WORSHIP-QR-001: the weekly 주보 QR carries its Sunday (YYYY-MM-DD).
const WORSHIP_DATE_RE = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const WORSHIP_ERRORS = new Set(['worship_date_invalid','worship_not_today','qr_session_not_open','identity_required','person_required']);
const CHURCH_BOARD_ME = 'https://ekodi.kr/ekodichurch/board/api/me';
// 교회 등록회원 is kept by the church board (EKODI sign-in → board membership). Ask it with the caller's
// own token; any failure simply means "not confirmed by the board" (the roster still counts).
async function churchBoardMember(req: Request) {
  const token=bearer(req);
  if(!token) return false;
  try {
    const res=await fetch(CHURCH_BOARD_ME,{headers:{authorization:`Bearer ${token}`,accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(5000)});
    if(!res.ok) return false;
    const me=await res.json().catch(()=>null);
    return me?.authenticated===true && (me?.boardMember===true || me?.tier==='member' || me?.tier==='minister');
  } catch { return false; }
}
// EKODI-PRESENCE-SUPERADMIN-001: 최고관리자의 모임·출석자 등록·수정·삭제. The database decides who is 최고관리자.
const ADMIN_OPS: Record<string,string> = {admin_session_save:'session_save',admin_session_delete:'session_delete',admin_attendance_save:'attendance_save'};
const ADMIN_ERRORS = new Set(['superadmin_required','session_not_found','invalid_session','invalid_status','attendance_not_found','name_required','name_ambiguous']);
function headers(origin: string) {
  const h: Record<string,string> = {
    'access-control-allow-headers':'authorization,apikey,content-type',
    'access-control-allow-methods':'GET,POST,OPTIONS',
    'vary':'Origin',
    'cache-control':'no-store',
    'x-content-type-options':'nosniff'
  };
  if(origin && ALLOWED_ORIGINS.has(origin)) h['access-control-allow-origin'] = origin;
  return h;
}
function reply(body: unknown,status: number,origin: string) {
  return new Response(JSON.stringify(body),{status,headers:{...headers(origin),'content-type':'application/json; charset=utf-8'}});
}
function bearer(req: Request) {
  const v=req.headers.get('authorization')||'';
  return /^Bearer\s/i.test(v) ? v.slice(7).trim() : '';
}
async function identity(req: Request, url: string, publicKey: string) {
  const token=bearer(req);
  if(!token || token.length>8192) return null;
  const res=await fetch(`${url}/auth/v1/user`,{headers:{apikey:publicKey,authorization:`Bearer ${token}`},cache:'no-store'});
  if(!res.ok) return null;
  const user=await res.json().catch(()=>null);
  if(!user?.id || !user?.email_confirmed_at) return null;
  return {id:String(user.id)};
}
function statusForRpc(result: unknown,status: number) {
  const code=String((result as {code?:string})?.code||'');
  const message=String((result as {message?:string})?.message||'');
  if(code==='42501')return 403;
  if(code==='23505')return 409;
  if(code==='22023'||code==='22P02'||code==='P0002')return 422;
  if(status===404||code==='42883'||code==='42P01')return 503;
  if(message.includes('tenant_staff_required'))return 403;
  return 502;
}
Deno.serve(async (req:Request) => {
  const origin=req.headers.get('origin')||'';
  if(origin&&!ALLOWED_ORIGINS.has(origin)) return reply({error:'ORIGIN_NOT_ALLOWED'},403,origin);
  if(req.method==='OPTIONS') return new Response(null,{status:204,headers:headers(origin)});
  if(!['GET','POST'].includes(req.method)) return reply({error:'METHOD_NOT_ALLOWED'},405,origin);
  const url=(Deno.env.get('SUPABASE_URL')||'').replace(/\/+$/,'');
  const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
  const anonKey=Deno.env.get('SUPABASE_ANON_KEY')||'';
  if(!url||!serviceKey||!anonKey) return reply({error:'SERVER_NOT_CONFIGURED'},503,origin);
  let actor;
  try { actor=await identity(req,url,anonKey); }catch{return reply({error:'IDENTITY_UNAVAILABLE'},503,origin);}
  if(!actor) return reply({error:'AUTH_REQUIRED'},401,origin);
  const location=new URL(req.url);
  const tenant=location.searchParams.get('tenant')||'';
  if(!TENANTS.has(tenant)) return reply({error:'TENANT_NOT_ALLOWED'},404,origin);
  let name: string, payload:Record<string,unknown>;
  if(req.method==='GET') {
    const sessionParam=location.searchParams.get('session_id')||null;
    if(location.searchParams.get('overview')==='1') {
      // EKODI-PARTICIPATION-001: one site's 참여관리 summary for its managers (and 최고관리자).
      name='presence_qr_overview';
      payload={p_tenant_slug:tenant,p_actor:actor.id};
    } else if(location.searchParams.get('admin')==='1') {
      name='presence_admin_state';
      payload={p_tenant_slug:tenant,p_actor:actor.id};
    } else if(location.searchParams.get('open')==='1') {
      name='presence_open_sessions';
      payload={p_tenant_slug:tenant,p_actor:actor.id};
    } else if(location.searchParams.get('attendees')==='1') {
      // EKODI-PRESENCE-MANAGE-001: one session's attendees (checked and unchecked) for its managers.
      if(!sessionParam||!UUID_RE.test(sessionParam)) return reply({error:'INVALID_SESSION'},400,origin);
      name='presence_session_attendees';
      payload={p_tenant_slug:tenant,p_actor:actor.id,p_session:sessionParam};
    } else if(location.searchParams.get('mine')==='1') {
      name='presence_my_attendance';
      payload={p_tenant_slug:tenant,p_actor:actor.id};
    } else if(location.searchParams.get('qr')==='1') {
      if(!sessionParam||!UUID_RE.test(sessionParam)) return reply({error:'INVALID_SESSION'},400,origin);
      name='presence_qr_admin';
      payload={p_tenant_slug:tenant,p_actor:actor.id,p_session:sessionParam,p_rotate:false};
    } else {
      name='presence_snapshot';
      payload={p_tenant_slug:tenant,p_actor:actor.id,p_session:sessionParam,p_search:location.searchParams.get('search')||null};
    }
  } else {
    if(Number(req.headers.get('content-length')||0)>16384) return reply({error:'BODY_TOO_LARGE'},413,origin);
    const body=await req.json().catch(()=>null);
    if(body && typeof body==='object' && !Array.isArray(body) && body.action==='worship_check_in') {
      const data=(body.data&&typeof body.data==='object'&&!Array.isArray(body.data))?body.data:{};
      const date=String(data.date||'');
      if(tenant!=='ekodi-church'||!WORSHIP_DATE_RE.test(date)) return reply({error:'worship_date_invalid'},422,origin);
      name='presence_worship_check_in';
      payload={p_tenant_slug:tenant,p_actor:actor.id,p_date:date,p_board_member:await churchBoardMember(req)};
    } else if(body && typeof body==='object' && !Array.isArray(body) && Object.hasOwn(ADMIN_OPS,String(body.action))) {
      const data=(body.data&&typeof body.data==='object'&&!Array.isArray(body.data))?body.data:{};
      const clean:Record<string,string>={};
      for(const k of ['session_id','attendance_id']) if(data[k]!=null&&data[k]!=='') {
        if(!UUID_RE.test(String(data[k]))) return reply({error:'INVALID_BODY'},400,origin);
        clean[k]=String(data[k]);
      }
      for(const k of ['title','starts_at','status','name']) if(data[k]!=null) {
        if(typeof data[k]!=='string'||data[k].length>200) return reply({error:'INVALID_BODY'},400,origin);
        clean[k]=data[k];
      }
      if(clean.starts_at&&Number.isNaN(Date.parse(clean.starts_at))) return reply({error:'invalid_session'},422,origin);
      name='presence_admin_apply';
      payload={p_tenant_slug:tenant,p_actor:actor.id,p_op:ADMIN_OPS[String(body.action)],p_data:clean};
    } else if(body && typeof body==='object' && !Array.isArray(body) && body.action==='attendance_manage') {
      // EKODI-PRESENCE-MANAGE-001: 관리자 체크해제(uncheck)·체크선택(check)·삭제(delete).
      const data=(body.data&&typeof body.data==='object'&&!Array.isArray(body.data))?body.data:{};
      const items=Array.isArray(data.items)?data.items:[];
      if(!items.length||items.length>200||!items.every((it:any)=>it&&typeof it==='object'&&UUID_RE.test(String(it.attendance_id||''))&&['uncheck','check','delete'].includes(it.op)))
        return reply({error:'INVALID_BODY'},400,origin);
      name='presence_attendance_manage';
      payload={p_tenant_slug:tenant,p_actor:actor.id,p_items:items.map((it:any)=>({attendance_id:it.attendance_id,op:it.op}))};
    } else if(body && typeof body==='object' && !Array.isArray(body) && (body.action==='qr_check_in'||body.action==='rotate_qr'||body.action==='qr_review')) {
      const data=(body.data&&typeof body.data==='object'&&!Array.isArray(body.data))?body.data:{};
      const sessionId=String(data.session_id||'');
      if(body.action==='qr_review') {
        const items=Array.isArray(data.items)?data.items:[];
        if(!items.length||items.length>200||!items.every((it:any)=>it&&typeof it==='object'&&UUID_RE.test(String(it.observation_id||''))&&(it.decision==='approve'||it.decision==='reject')&&(it.person_id==null||UUID_RE.test(String(it.person_id)))))
          return reply({error:'INVALID_BODY'},400,origin);
        name='presence_qr_review';
        payload={p_tenant_slug:tenant,p_actor:actor.id,p_items:items.map((it:any)=>({observation_id:it.observation_id,decision:it.decision,
          ...(it.person_id?{person_id:it.person_id}:{}),...(it.confirm_new===true?{confirm_new:true}:{}),
          ...(typeof it.display_name==='string'?{display_name:it.display_name.slice(0,120)}:{})}))};
      } else if(!UUID_RE.test(sessionId)) {
        return reply({error:'INVALID_BODY'},400,origin);
      } else if(body.action==='qr_check_in') {
        // Live on-screen QR carries a token; the shared 주보 QR has none. Approval is the gate for both.
        const token=data.token==null||data.token===''?null:String(data.token);
        if(token!==null&&!QR_TOKEN_RE.test(token)) return reply({error:'qr_invalid'},422,origin);
        name='presence_qr_check_in';
        payload={p_tenant_slug:tenant,p_actor:actor.id,p_session:sessionId,p_token:token};
      } else {
        name='presence_qr_admin';
        payload={p_tenant_slug:tenant,p_actor:actor.id,p_session:sessionId,p_rotate:true};
      }
    } else {
    if(!body || typeof body!=='object'||Array.isArray(body) ||!ACTIONS.has(body.action)
      ||typeof body.request_id!=='string' ||!/^\w{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(body.request_id)
      ||typeof body.data!=='object' ||body.data===null ||Array.isArray(body.data)) {
      return reply({error:'INVALID_BODY'},400,origin);
    }
    name='presence_apply';
    payload={p_tenant_slug:tenant,p_actor:actor.id,p_action:body.action,p_data:body.data,p_request_id:body.request_id};
    }
  }
  let upstream;
  try {
    upstream=await fetch(`${url}/rest/v1/rpc/${name}`,{
      method:'POST',headers:{apikey:serviceKey,authorization:`Bearer ${serviceKey}`,'content-type':'application/json'},
      body:JSON.stringify(payload),cache:'no-store'
    });
  }catch {return reply({error:'DATABASE_UNAVAILABLE'},503,origin);}
  const response=await upstream.json().catch(()=>({code:'UPSTREAM_INVALID_RESPONSE'}));
  if(!upstream.ok) {
    const code=String(response?.code||'REQUEST_FAILED');
    const qrMessage=String(response?.message||'');
    if(name==='presence_qr_check_in' && QR_ERRORS.has(qrMessage)) return reply({error:qrMessage},qrMessage==='identity_required'?403:422,origin);
    if(name==='presence_worship_check_in' && WORSHIP_ERRORS.has(qrMessage)) return reply({error:qrMessage},qrMessage==='identity_required'?403:422,origin);
    if(name==='presence_admin_apply' && ADMIN_ERRORS.has(qrMessage)) return reply({error:qrMessage},qrMessage==='superadmin_required'?403:422,origin);
    // Avoid reflecting backend SQL messages or sensitive row details to browsers.
    return reply({error:code},statusForRpc(response,upstream.status),origin);
  }
  return reply(response,200,origin);
});