const CENTRAL_SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const CENTRAL_PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const CHURCH_SLUG='ekodi-church';
const ALLOWED_ORIGINS=new Set(['https://ekodi.kr','https://www.ekodi.kr']);

// SITE-AI-AUDITOR-001 (owner instruction 2026-12-07): the church site AI's system inspector
// (`site_ai_auditor`) may READ every church admin screen, 교적·재정 included, so its
// structure-only self inspection covers them. It is deliberately absent from WRITE_ROLES,
// and the inspector browser blocks every mutation request as a second line of defense.
const SITE_AI_AUDITOR='site_ai_auditor';
// EKODI-CHURCHES-003: ministry-area roles (미디어·교육·선교봉사) reach church events only — never
// members, registry, care, attendance, groups or finance.
const MINISTRY_ROLES=['church_media','church_education','church_mission'];
const READ_ROLES={
  church_staff:['senior_pastor','pastor','care_staff','staff','viewer',SITE_AI_AUDITOR],
  church_members:['senior_pastor','pastor','care_staff','staff','viewer',SITE_AI_AUDITOR],
  church_services:['senior_pastor','pastor','care_staff','staff','viewer',SITE_AI_AUDITOR],
  church_care_tasks:['senior_pastor','pastor','care_staff',SITE_AI_AUDITOR],
  church_events:['senior_pastor','pastor','care_staff','staff','viewer',SITE_AI_AUDITOR,...MINISTRY_ROLES],
  church_attendance:['senior_pastor','pastor','care_staff','staff',SITE_AI_AUDITOR],
  church_attendance_summary:['senior_pastor','pastor','care_staff','staff',SITE_AI_AUDITOR],
  church_groups:['senior_pastor','pastor','care_staff','staff',SITE_AI_AUDITOR],
  church_group_members:['senior_pastor','pastor','care_staff','staff',SITE_AI_AUDITOR],
  church_group_attendance:['senior_pastor','pastor','care_staff','staff',SITE_AI_AUDITOR],
  church_donors:['senior_pastor','church_treasurer','church_finance',SITE_AI_AUDITOR],
  church_offerings:['senior_pastor','church_treasurer','church_finance',SITE_AI_AUDITOR],
  church_ledger_entries:['senior_pastor','church_treasurer','church_finance',SITE_AI_AUDITOR],
  church_receipt_requests:['senior_pastor','church_treasurer','church_finance',SITE_AI_AUDITOR],
  // 교적부: 재정·조회 담당은 열람 불가(개인정보 최소권한). 사이트AI 점검자는 읽기만.
  church_registry:['senior_pastor','pastor','care_staff','staff',SITE_AI_AUDITOR],
  church_registry_events:['senior_pastor','pastor','care_staff','staff',SITE_AI_AUDITOR],
  // CHURCH-MEMBER-LINK-001: 예배위원 명부(사이트 관리자 메뉴).
  church_worship_committee:['senior_pastor','pastor','care_staff','staff','worship_admin',SITE_AI_AUDITOR],
};
const FINANCE_ACCESS_ROLES=new Set(['senior_pastor','church_treasurer','church_finance',SITE_AI_AUDITOR]);
// Worship-material edits are guarded by church tenant_admin RLS on
// church_worship_materials. A church_staff role alone does not grant edits.
// Keep this read-only capability projection exactly aligned with that policy.
const WRITE_ROLES={
  church_staff:['senior_pastor'],
  church_members:['senior_pastor','pastor','staff'],
  church_services:['senior_pastor','pastor','staff'],
  church_care_tasks:['senior_pastor','pastor','care_staff'],
  church_events:['senior_pastor','pastor','care_staff','staff',...MINISTRY_ROLES],
  church_attendance:['senior_pastor','pastor','staff'],
  church_groups:['senior_pastor','pastor','staff'],
  church_group_members:['senior_pastor','pastor','staff'],
  church_offerings:['senior_pastor','church_treasurer','church_finance'],
  church_ledger_entries:['senior_pastor','church_treasurer','church_finance'],
  church_receipt_requests:['senior_pastor','church_treasurer','church_finance'],
  church_registry:['senior_pastor','pastor','staff'],
  church_registry_events:['senior_pastor','pastor','care_staff','staff'],
  church_worship_committee:['senior_pastor','pastor','staff','worship_admin'],
};
const REGISTRY_FIELDS=['id','full_name','preferred_name','phone','email','household_name','household_role','gender','birth_date','birth_calendar','address','occupation','church_office','baptism_status','baptism_date','baptism_church','previous_church','referrer','registry_note','joined_on','left_on','status'];
const WRITE_FIELDS={
  church_members:['full_name','preferred_name','phone','email','household_name','status','joined_on'],
  church_services:['service_date','title','scripture','sermon_title','preacher','status'],
  church_care_tasks:['member_id','subject_name','care_type','next_action','due_on','status'],
  church_events:['title','event_date','event_time','location','category','status'],
  church_attendance:['service_id','member_id','attendance_state','check_in_at','source','note'],
  church_groups:['id','parent_group_id','name','group_type','description','active'],
  church_group_members:['group_id','member_id','role','joined_on','left_on','active'],
  church_offerings:['member_id','donor_name','offering_type','amount','offered_on','method','reference_no','anonymous','note'],
  church_ledger_entries:['entry_date','direction','account_code','account_name','amount','counterparty','memo','evidence_ref','status'],
  church_receipt_requests:['id','status','note'],
  church_registry:REGISTRY_FIELDS,
  church_registry_events:['member_id','event_type','event_date','summary'],
  church_worship_committee:['service_date','role','person_name','member_id','sort_order'],
};
// 교인이 마이페이지에서 직접 등록·수정하는 항목(교적 상태·직분·등록일·비고는 관리자만).
const MEMBER_SELF_FIELDS=['full_name','phone','gender','birth_date','address','baptism_status','baptism_date','baptism_church','previous_church'];
const MEMBER_SELF_ERRORS=new Set(['name_required','phone_required','invalid_date','invalid_gender','invalid_baptism','too_long','identity_required']);
const DATE_RE=/^\d{4}-\d{2}-\d{2}$/;
const REGISTRY_EVENT_TYPES=['registered','newcomer','baptism','office','transfer_in','transfer_out','deceased','status_change','info_update','other'];

function cors(origin){
  const h={'access-control-allow-headers':'authorization,content-type,apikey,prefer','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS','access-control-expose-headers':'content-range','access-control-max-age':'86400','vary':'Origin'};
  if(origin&&ALLOWED_ORIGINS.has(origin))h['access-control-allow-origin']=origin;
  return h;
}
function json(data,status,origin){return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...cors(origin)}});}
function bearer(req){const v=String(req.headers.get('authorization')||'');return v.toLowerCase().startsWith('bearer ')?v.slice(7).trim():'';}
async function centralIdentity(req){
  const token=bearer(req);if(!token||token.length>8192)return null;
  const r=await fetch(`${CENTRAL_SUPABASE_URL}/auth/v1/user`,{headers:{apikey:CENTRAL_PUBLISHABLE_KEY,authorization:`Bearer ${token}`},cache:'no-store'});
  if(!r.ok)return null;const u=await r.json().catch(()=>null);if(!u?.id||!u?.email||!u?.email_confirmed_at)return null;
  // The EKODI account's verified email identifies the person, whichever login path issued
  // this session (a Naver/Kakao-only session carries an internal alias email).
  let email=String(u.email).toLowerCase();
  try{
    const account=await ekodiAccount(String(u.id));
    const verified=Array.isArray(account?.verified_emails)?account.verified_emails.map(e=>String(e).toLowerCase()):[];
    if(verified.length&&!verified.includes(email))email=verified[0];
  }catch(error){console.error('ekodi account lookup',error?.message||error);}
  return{id:String(u.id),email};
}
function centralConfig(){
  const url=(Deno.env.get('SUPABASE_URL')||'').replace(/\/+$/,'');
  const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
  if(!url||!key)throw new Error('CHURCH_DB_CONFIG_MISSING');
  if(url!==CENTRAL_SUPABASE_URL)throw new Error('CHURCH_DB_NOT_CANONICAL');
  return{url,key};
}
async function rpc(name,body){
  const {url,key}=centralConfig();
  return fetch(`${url}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:key,authorization:`Bearer ${key}`,'content-type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
}
const PERMANENT_SUPER_ADMINS=new Set(['topmaster.joseph@gmail.com','joseph@ekodi.kr']);
// Any login path linked to the same EKODI account counts (Google, Naver, Kakao …):
// the account must hold this email as a verified identity email.
async function ekodiAccount(userId){
  const r=await rpc('ekodi_account_for_auth_user',{p_auth_user_id:userId});
  if(!r.ok)throw new Error('EKODI_ACCOUNT_LOOKUP_FAILED');
  const data=await r.json().catch(()=>null);
  return data&&typeof data==='object'?data:null;
}
async function provenGoogleIdentity(userId,email){
  const account=await ekodiAccount(userId);
  const target=String(email||'').toLowerCase();
  return Boolean(target)&&Array.isArray(account?.verified_emails)&&account.verified_emails.some(e=>String(e).toLowerCase()===target);
}
async function staffFor(userId,email,{allowRegistryFallback=true}={}){
  const r=await rpc('church_pastor_staff_for_user',{p_church_slug:CHURCH_SLUG,p_user_id:userId});
  if(!r.ok)throw new Error(`CHURCH_STAFF_LOOKUP_FAILED:${r.status}`);
  const stored=await r.json().catch(()=>null);
  if(!allowRegistryFallback)return stored;
  // An existing local role cannot accidentally demote either owner-designated
  // platform super administrator. A verified EKODI account email is still required.
  const normalizedEmail=String(email||'').toLowerCase();
  if(PERMANENT_SUPER_ADMINS.has(normalizedEmail)&&await provenGoogleIdentity(userId,normalizedEmail))
    return{user_id:userId,email:normalizedEmail,display_name:'EKODI 최고관리자',role:'senior_pastor',active:true,source:'platform_super_admin'};
  if(stored&&normalizedEmail!=='ekodichurch@gmail.com')return stored;
  // The additional church manager also requires a verified EKODI account email
  // and an explicit church-scoped registration.
  if(!await provenGoogleIdentity(userId,normalizedEmail))return stored||null;
  const {url,key}=centralConfig();
  const lookup=new URL(url+'/rest/v1/site_access_registry');
  lookup.search=new URLSearchParams({
    email:'eq.'+normalizedEmail,site_key:'eq.church',role:'eq.tenant_admin',
    status:'eq.active',select:'source',limit:'10'
  }).toString();
  const response=await fetch(lookup,{headers:{apikey:key,authorization:'Bearer '+key},cache:'no-store'});
  if(!response.ok)throw new Error('CHURCH_REGISTRY_LOOKUP_FAILED');
  const grants=await response.json().catch(()=>[]);
  const accepted=new Set(['church_google_additional_admin','super_admin_vacant_site_bootstrap']);
  return Array.isArray(grants)&&grants.some(row=>accepted.has(row.source))
    ?{user_id:userId,email:normalizedEmail,display_name:'에코디교회 관리자',role:'pastor',active:true,source:'verified_registry_admin'}
    :stored||null;
}
function allowed(role,list){return Array.isArray(list)&&list.includes(role);}
function eqValue(value){const v=String(value||'').trim();return v.startsWith('eq.')?v.slice(3):v;}
function uuidOrNull(value){const v=eqValue(value);return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)?v:null;}
function yearOrCurrent(value){const year=Number.parseInt(String(value||''),10);const current=new Date().getUTCFullYear();return Number.isInteger(year)&&year>=2000&&year<=current?year:current;}
function listArgs(table,url,staff,identity){
  const rawLimit=Number(url.searchParams.get('limit')||100);
  const p_limit=Number.isFinite(rawLimit)?Math.max(1,Math.min(Math.trunc(rawLimit),250)):100;
  return{
    p_table:table,
    p_church_slug:CHURCH_SLUG,
    p_requester_user_id:identity.id,
    p_is_senior:staff.role==='senior_pastor',
    p_status:eqValue(url.searchParams.get('status'))||null,
    p_id:uuidOrNull(url.searchParams.get('id')),
    p_order:String(url.searchParams.get('order')||'')||null,
    p_limit,
  };
}
function cleanPayload(table,input){
  const body={};
  for(const key of WRITE_FIELDS[table]||[]){if(Object.prototype.hasOwnProperty.call(input||{},key)){const value=input[key];body[key]=typeof value==='string'?value.trim():value;}}
  if(table==='church_members'&&!body.full_name)throw new Error('NAME_REQUIRED');
  if(table==='church_registry'){
    if(!body.full_name)throw new Error('NAME_REQUIRED');
    for(const key of ['birth_date','baptism_date','joined_on','left_on'])if(body[key]&&!DATE_RE.test(String(body[key])))throw new Error('INVALID_DATE');
    if(body.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email)))throw new Error('INVALID_EMAIL');
    if(body.id&&!uuidOrNull(body.id))throw new Error('INVALID_ID');
    for(const key of Object.keys(body))if(typeof body[key]==='string'&&body[key].length>1000)throw new Error('FIELD_TOO_LONG');
  }
  if(table==='church_registry_events'&&(!uuidOrNull(body.member_id)||!REGISTRY_EVENT_TYPES.includes(String(body.event_type||'other'))||(body.event_date&&!DATE_RE.test(String(body.event_date)))))throw new Error('REGISTRY_EVENT_REQUIRED');
  if(table==='church_worship_committee'&&(!DATE_RE.test(String(body.service_date||''))||!body.role||String(body.role).length>20||String(body.person_name||'').length>60||(body.member_id&&!uuidOrNull(body.member_id))))throw new Error('COMMITTEE_REQUIRED');
  if(table==='church_services'&&(!body.service_date||!body.title))throw new Error('SERVICE_REQUIRED');
  if(table==='church_care_tasks'&&!body.subject_name)throw new Error('CARE_SUBJECT_REQUIRED');
  if(table==='church_events'&&(!body.event_date||!body.title))throw new Error('EVENT_REQUIRED');
  if(table==='church_attendance'&&(!uuidOrNull(body.service_id)||!uuidOrNull(body.member_id)||!['present','late','online','absent','excused'].includes(String(body.attendance_state||''))))throw new Error('ATTENDANCE_REQUIRED');
  if(table==='church_groups'&&(!body.name||!['small_group','department','ministry_team','class','other'].includes(String(body.group_type||'small_group'))))throw new Error('GROUP_REQUIRED');
  if(table==='church_group_members'&&(!uuidOrNull(body.group_id)||!uuidOrNull(body.member_id)||!['leader','member','teacher','volunteer','staff'].includes(String(body.role||'member'))))throw new Error('GROUP_MEMBER_REQUIRED');
  if(table==='church_offerings'&&(!body.offered_on||Number(body.amount)<=0))throw new Error('OFFERING_REQUIRED');
  if(table==='church_ledger_entries'&&(!body.entry_date||Number(body.amount)<=0||!body.account_name))throw new Error('LEDGER_REQUIRED');
  return body;
}
function proxyResponse(upstream,origin){
  const headers={'content-type':upstream.headers.get('content-type')||'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...cors(origin)};
  const range=upstream.headers.get('content-range');if(range)headers['content-range']=range;
  return new Response(upstream.body,{status:upstream.status,headers});
}
function jsonWithCount(rows,total,origin){
  const end=rows.length?rows.length-1:0;
  const range=rows.length?`0-${end}/${total}`:`*/${total}`;
  return new Response(JSON.stringify(rows),{status:200,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','content-range':range,...cors(origin)}});
}

Deno.serve(async req=>{
  const origin=req.headers.get('origin')||'';
  if(origin&&!ALLOWED_ORIGINS.has(origin))return json({error:'ORIGIN_NOT_ALLOWED'},403,origin);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors(origin)});
  if(!['GET','POST','PATCH','DELETE'].includes(req.method))return json({error:'METHOD_NOT_ALLOWED'},405,origin);
  const identity=await centralIdentity(req);if(!identity)return json({error:'AUTH_REQUIRED'},401,origin);
  const url=new URL(req.url);
  // CHURCH-MEMBER-LINK-001 (2026-12-20): 교인정보 연결 — 로그인한 본인의 교적만 조회·등록·수정한다(관리자 권한 불필요).
  // 이름·인증된 계정 이메일·휴대폰이 모두 있으면 즉시 연결하고, 관리자는 나중에 합치기·수정·삭제한다.
  if(url.searchParams.get('scope')==='member-self'){
    if(req.method!=='GET'&&req.method!=='POST')return json({error:'METHOD_NOT_ALLOWED'},405,origin);
    let upstream;
    try{
      if(req.method==='GET')upstream=await rpc('church_member_self_get',{p_church_slug:CHURCH_SLUG,p_user_id:identity.id,p_email:identity.email});
      else{
        let input={};try{input=await req.json();}catch{return json({error:'INVALID_JSON'},400,origin);}
        const payload={};for(const key of MEMBER_SELF_FIELDS)if(input[key]!==undefined&&input[key]!==null)payload[key]=String(input[key]).slice(0,300);
        upstream=await rpc('church_member_self_link',{p_church_slug:CHURCH_SLUG,p_user_id:identity.id,p_email:identity.email,p_payload:payload});
      }
    }catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!upstream.ok){
      const e=await upstream.json().catch(()=>({}));const m=String(e?.message||'');
      return json({error:MEMBER_SELF_ERRORS.has(m)?m:'MEMBER_LINK_FAILED'},m==='identity_required'?403:422,origin);
    }
    return json(await upstream.json().catch(()=>({})),200,origin);
  }
  let staff=null;try{staff=await staffFor(identity.id,identity.email,{allowRegistryFallback:url.searchParams.get('scope')!=='worship-access'});}catch(error){return json({error:String(error?.message||error)},503,origin);}
  if(url.searchParams.get('scope')==='worship-access'){
    if(req.method!=='GET')return json({error:'METHOD_NOT_ALLOWED'},405,origin);
    // church_worship_materials INSERT/UPDATE/DELETE policies allow only active
    // church tenant_admin for Sunday records. Check the identical user-scoped
    // registry, even if the user also holds a church_staff row.
    const lookup=new URL(CENTRAL_SUPABASE_URL+'/rest/v1/site_access_registry');
    lookup.search=new URLSearchParams({site_key:'eq.church',role:'eq.tenant_admin',status:'eq.active',select:'site_key,role',limit:'1'}).toString();
    const proof=await fetch(lookup,{headers:{apikey:CENTRAL_PUBLISHABLE_KEY,authorization:'Bearer '+bearer(req),accept:'application/json'},cache:'no-store'}).catch(()=>null);
    const rows=proof?.ok?await proof.json().catch(()=>[]):[];
    const permitted=Array.isArray(rows)&&rows.some(row=>row.site_key==='church'&&row.role==='tenant_admin');
    if(!permitted)return json({error:'ROLE_NOT_ALLOWED'},403,origin);
    return json({ok:true,permissions:{worship:true},churchSlug:CHURCH_SLUG},200,origin);
  }
  if(!staff)return json({error:'CHURCH_STAFF_REQUIRED'},403,origin);
  if(url.searchParams.get('scope')==='staff-access'){
    if(req.method!=='GET')return json({error:'METHOD_NOT_ALLOWED'},405,origin);
    return json({ok:true,role:staff.role,display_name:staff.display_name||'',email:identity.email,churchSlug:CHURCH_SLUG},200,origin);
  }
  if(url.searchParams.get('scope')==='finance-access'){
    if(!FINANCE_ACCESS_ROLES.has(staff.role))return json({error:'ROLE_NOT_ALLOWED'},403,origin);
    return json({ok:true,role:staff.role,email:identity.email,userId:identity.id,churchSlug:CHURCH_SLUG},200,origin);
  }
  const table=String(url.searchParams.get('table')||'');
  if(!Object.prototype.hasOwnProperty.call(READ_ROLES,table))return json({error:'TABLE_NOT_ALLOWED'},404,origin);
  if(req.method==='GET'){
    if(!allowed(staff.role,READ_ROLES[table]))return json({error:'ROLE_NOT_ALLOWED'},403,origin);
    if(table==='church_registry'||table==='church_registry_events'){
      const id=uuidOrNull(url.searchParams.get('id')||url.searchParams.get('member_id'));
      let reg;
      try{
        reg=id
          ?await rpc('church_registry_get',{p_church_slug:CHURCH_SLUG,p_id:id,p_actor:identity.id})
          :await rpc('church_registry_list',{p_church_slug:CHURCH_SLUG,p_query:String(url.searchParams.get('q')||'').slice(0,80)||null,p_status:eqValue(url.searchParams.get('status'))||null,p_limit:Number(url.searchParams.get('limit')||500)});
      }catch(error){return json({error:String(error?.message||error)},503,origin);}
      if(!reg.ok)return proxyResponse(reg,origin);
      const data=await reg.json().catch(()=>null);
      if(id)return json(table==='church_registry_events'?(data?.events||[]):data,200,origin);
      if(table==='church_registry_events')return json({error:'MEMBER_ID_REQUIRED'},400,origin);
      return json(Array.isArray(data)?data:[],200,origin);
    }
    if(table==='church_worship_committee'){
      const day=v=>DATE_RE.test(String(v||''))?String(v):null;
      let list;try{list=await rpc('church_worship_committee_list',{p_church_slug:CHURCH_SLUG,p_from:day(url.searchParams.get('from')),p_to:day(url.searchParams.get('to'))});}catch(error){return json({error:String(error?.message||error)},503,origin);}
      if(!list.ok)return proxyResponse(list,origin);
      const rows=await list.json().catch(()=>[]);return json(Array.isArray(rows)?rows:[],200,origin);
    }
    const financeTable=['church_donors','church_offerings','church_ledger_entries','church_receipt_requests'].includes(table);
    const attendanceTable=table==='church_attendance';
    const attendanceSummaryTable=table==='church_attendance_summary';
    const groupTable=table==='church_groups';
    const groupMemberTable=table==='church_group_members';
    const groupAttendanceTable=table==='church_group_attendance';
    let upstream;
    try{
      upstream=financeTable
        ?await rpc('church_finance_list',{p_table:table,p_church_slug:CHURCH_SLUG,p_status:eqValue(url.searchParams.get('status'))||null,p_limit:Number(url.searchParams.get('limit')||100)})
        :attendanceTable
          ?await rpc('church_attendance_list',{p_church_slug:CHURCH_SLUG,p_member_id:uuidOrNull(url.searchParams.get('member_id')),p_limit:Number(url.searchParams.get('limit')||250)})
          :attendanceSummaryTable
            ?await rpc('church_attendance_member_summaries',{p_church_slug:CHURCH_SLUG,p_year:yearOrCurrent(url.searchParams.get('year'))})
            :groupTable
              ?await rpc('church_group_list',{p_church_slug:CHURCH_SLUG,p_active_only:true})
              :groupMemberTable
                ?await rpc('church_group_member_list',{p_church_slug:CHURCH_SLUG,p_group_id:uuidOrNull(url.searchParams.get('group_id')),p_active_only:true})
                :groupAttendanceTable
                  ?await rpc('church_group_attendance_summaries',{p_church_slug:CHURCH_SLUG,p_year:yearOrCurrent(url.searchParams.get('year'))})
                  :await rpc('church_pastor_list',listArgs(table,url,staff,identity));
    }catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!upstream.ok)return proxyResponse(upstream,origin);
    let rows=await upstream.json().catch(()=>[]);if(!Array.isArray(rows))rows=[];
    if(table==='church_staff'&&staff.role==='senior_pastor'){
      const requested=uuidOrNull(url.searchParams.get('user_id'));if(requested)rows=rows.filter(row=>String(row?.user_id||'')===requested);
    }
    if((attendanceSummaryTable||groupTable||groupMemberTable||groupAttendanceTable)&&String(req.headers.get('prefer')||'').toLowerCase().includes('count=exact'))return jsonWithCount(rows,rows.length,origin);
    if(String(req.headers.get('prefer')||'').toLowerCase().includes('count=exact')){
      let counted;
      try{
        counted=financeTable
          ?await rpc('church_finance_count',{p_table:table,p_church_slug:CHURCH_SLUG,p_status:eqValue(url.searchParams.get('status'))||null})
          :attendanceTable
            ?await rpc('church_attendance_count',{p_church_slug:CHURCH_SLUG,p_member_id:uuidOrNull(url.searchParams.get('member_id'))})
            :await rpc('church_pastor_count',{p_table:table,p_church_slug:CHURCH_SLUG,p_requester_user_id:identity.id,p_is_senior:staff.role==='senior_pastor',p_status:eqValue(url.searchParams.get('status'))||null});
      }catch(error){return json({error:String(error?.message||error)},503,origin);}
      if(!counted.ok)return proxyResponse(counted,origin);
      const total=Number(await counted.json().catch(()=>0))||0;
      return jsonWithCount(rows,total,origin);
    }
    return json(rows,200,origin);
  }
  if(!allowed(staff.role,WRITE_ROLES[table]))return json({error:'ROLE_NOT_ALLOWED'},403,origin);
  // CHURCH-STAFF-MANAGE-001 (2027-01-03): 담당자 목록 수정·삭제. 담임목회자만. 본인·시스템 계정 보호와 감사기록은 DB 함수가 지킨다.
  if(table==='church_staff'){
    if(staff.role!=='senior_pastor')return json({error:'ROLE_NOT_ALLOWED'},403,origin);
    if(req.method!=='PATCH'&&req.method!=='DELETE')return json({error:'METHOD_NOT_ALLOWED'},405,origin);
    const id=uuidOrNull(url.searchParams.get('id'));if(!id)return json({error:'STAFF_ID_REQUIRED'},400,origin);
    const change={};
    if(req.method==='PATCH'){
      let input={};try{input=await req.json();}catch{return json({error:'INVALID_JSON'},400,origin);}
      if(typeof input?.display_name==='string')change.display_name=input.display_name.trim();
      if(typeof input?.role==='string')change.role=input.role;
      if(typeof input?.active==='boolean')change.active=input.active;
    }
    let managed;try{managed=await rpc('church_staff_manage',{p_church_slug:CHURCH_SLUG,p_id:id,p_action:req.method==='PATCH'?'update':'delete',p_payload:change,p_actor:identity.id});}catch(error){return json({error:String(error?.message||error)},503,origin);}
    const out=await managed.json().catch(()=>null);
    if(!managed.ok){const code=String(out?.message||'');return json({error:/^staff_[a-z_]+$/.test(code)?code.toUpperCase():'STAFF_MANAGE_FAILED'},409,origin);}
    return json(req.method==='PATCH'?[out]:out,200,origin);
  }
  // 교회 일정만 수정·삭제를 허용한다(id는 쿼리 ?id=<uuid>).
  if(req.method==='DELETE'&&table==='church_registry'){
    // 헌금·출결 등 기록이 있는 교적은 지우지 않고(합치기로 정리) 기록 없는 교적만 삭제한다.
    const id=uuidOrNull(url.searchParams.get('id'));if(!id)return json({error:'MEMBER_ID_REQUIRED'},400,origin);
    let removed;try{removed=await rpc('church_registry_delete',{p_church_slug:CHURCH_SLUG,p_id:id,p_actor:identity.id});}catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!removed.ok){const e=await removed.json().catch(()=>({}));return json({error:String(e?.message||'')==='member_has_records'?'MEMBER_HAS_RECORDS':'REGISTRY_DELETE_FAILED'},409,origin);}
    return json({ok:true,id},200,origin);
  }
  if(req.method==='POST'&&table==='church_registry'&&url.searchParams.get('action')==='merge'){
    // 중복 교적 합치기: 원본(source)의 헌금·출결 등 모든 기록을 대상(target)으로 옮기고 원본을 지운다.
    let input={};try{input=await req.json();}catch{return json({error:'INVALID_JSON'},400,origin);}
    const source=uuidOrNull(input.source),target=uuidOrNull(input.target);
    if(!source||!target||source===target)return json({error:'MERGE_PAIR_INVALID'},400,origin);
    let merged;try{merged=await rpc('church_registry_merge',{p_church_slug:CHURCH_SLUG,p_source:source,p_target:target,p_actor:identity.id});}catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!merged.ok){const e=await merged.json().catch(()=>({}));return json({error:String(e?.message||'')==='merge_two_accounts'?'MERGE_TWO_ACCOUNTS':'REGISTRY_MERGE_FAILED'},409,origin);}
    return json(await merged.json().catch(()=>({})),200,origin);
  }
  if(req.method==='DELETE'){
    if(table!=='church_events')return json({error:'DELETE_NOT_ALLOWED'},405,origin);
    const id=uuidOrNull(url.searchParams.get('id'));if(!id)return json({error:'EVENT_ID_REQUIRED'},400,origin);
    let removed;try{removed=await rpc('church_event_delete',{p_church_slug:CHURCH_SLUG,p_id:id,p_actor:identity.id});}catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!removed.ok)return proxyResponse(removed,origin);
    return json({ok:true,id},200,origin);
  }
  let input={};try{input=await req.json();}catch{return json({error:'INVALID_JSON'},400,origin);}
  let payload;try{payload=cleanPayload(table,input);}catch(error){return json({error:String(error?.message||error)},400,origin);}
  if(req.method==='PATCH'&&table==='church_events'){
    const id=uuidOrNull(url.searchParams.get('id'));if(!id)return json({error:'EVENT_ID_REQUIRED'},400,origin);
    let updated;try{updated=await rpc('church_event_update',{p_church_slug:CHURCH_SLUG,p_id:id,p_payload:payload,p_actor:identity.id});}catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!updated.ok)return proxyResponse(updated,origin);
    const row=await updated.json().catch(()=>null);return json(row?[row]:[],200,origin);
  }
  if(table==='church_registry'){
    if(req.method==='PATCH'){const id=uuidOrNull(url.searchParams.get('id'));if(!id)return json({error:'MEMBER_ID_REQUIRED'},400,origin);payload.id=id;}
    else if(req.method==='POST')delete payload.id;
    let saved;try{saved=await rpc('church_registry_upsert',{p_church_slug:CHURCH_SLUG,p_payload:payload,p_actor:identity.id});}catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!saved.ok)return proxyResponse(saved,origin);
    const row=await saved.json().catch(()=>null);return json(row?[row]:[],req.method==='POST'?201:200,origin);
  }
  if(table==='church_worship_committee'){
    if(req.method!=='POST')return json({error:'METHOD_NOT_ALLOWED'},405,origin);
    let set;try{set=await rpc('church_worship_committee_set',{p_church_slug:CHURCH_SLUG,p_payload:payload,p_actor:identity.id});}catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!set.ok)return proxyResponse(set,origin);
    return json(await set.json().catch(()=>({})),200,origin);
  }
  if(table==='church_registry_events'){
    if(req.method!=='POST')return json({error:'METHOD_NOT_ALLOWED'},405,origin);
    let added;try{added=await rpc('church_registry_event_add',{p_church_slug:CHURCH_SLUG,p_payload:payload,p_actor:identity.id});}catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!added.ok)return proxyResponse(added,origin);
    const row=await added.json().catch(()=>null);return json(row?[row]:[],201,origin);
  }
  if(req.method==='PATCH'){
    if(table!=='church_receipt_requests')return json({error:'PATCH_NOT_ALLOWED'},405,origin);
    const id=uuidOrNull(payload.id);if(!id)return json({error:'RECEIPT_ID_REQUIRED'},400,origin);
    const status=String(payload.status||'').trim();
    let patched;try{patched=await rpc('church_receipt_status_update',{p_church_slug:CHURCH_SLUG,p_id:id,p_status:status,p_note:String(payload.note||''),p_actor:identity.id});}catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!patched.ok)return proxyResponse(patched,origin);
    const row=await patched.json().catch(()=>null);return json(row?[row]:[],200,origin);
  }
  if(table==='church_receipt_requests')return json({error:'POST_NOT_ALLOWED'},405,origin);
  if(table==='church_attendance'){
    let attendance;try{attendance=await rpc('church_attendance_upsert',{p_church_slug:CHURCH_SLUG,p_payload:payload,p_actor:identity.id});}catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!attendance.ok)return proxyResponse(attendance,origin);
    const row=await attendance.json().catch(()=>null);return json(row?[row]:[],201,origin);
  }
  if(table==='church_groups'){
    let group;try{group=await rpc('church_group_upsert',{p_church_slug:CHURCH_SLUG,p_payload:payload,p_actor:identity.id});}catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!group.ok)return proxyResponse(group,origin);
    const row=await group.json().catch(()=>null);return json(row?[row]:[],201,origin);
  }
  if(table==='church_group_members'){
    let membership;try{membership=await rpc('church_group_membership_upsert',{p_church_slug:CHURCH_SLUG,p_payload:payload,p_actor:identity.id});}catch(error){return json({error:String(error?.message||error)},503,origin);}
    if(!membership.ok)return proxyResponse(membership,origin);
    const row=await membership.json().catch(()=>null);return json(row?[row]:[],201,origin);
  }
  const financeTable=['church_offerings','church_ledger_entries'].includes(table);
  let upstream;try{
    upstream=financeTable
      ?await rpc('church_finance_create',{p_table:table,p_church_slug:CHURCH_SLUG,p_payload:payload,p_actor:identity.id})
      :await rpc('church_pastor_create',{p_table:table,p_church_slug:CHURCH_SLUG,p_payload:payload,p_actor:identity.id});
  }catch(error){return json({error:String(error?.message||error)},503,origin);}
  if(!upstream.ok)return proxyResponse(upstream,origin);
  const row=await upstream.json().catch(()=>null);return json(row?[row]:[],201,origin);
});
