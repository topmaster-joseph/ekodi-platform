// EKODI Mission Trips — space worker routes (issue #12047).
// Public:   GET /mission/mission-trip, /mission/mission-trip/<slug>     (page shell, same-origin)
//           GET /mission/api/mission-trip, /mission/api/mission-trip/<slug> (public projection)
// Member:   POST /mission/api/mission-trip/<slug> {action:...} with the EKODI ID bearer token.
// Every write is re-authorized in Supabase (security definer RPC + auth.uid()); this worker never decides permission.
import {MISSION_TRIP_SEEDS} from './space/mission-trip-2027-fukuoka.data.js';
import {isMissionTripSlug,publicMissionTripPlan,missionTripPostError,missionTripApplicationError,sanitizeMissionTripPlan,MISSION_TRIP_INTEREST_LEVELS,tripText} from './mission-trip-core.js';
import {runWorkersAi} from './ekodi-workers-ai.js';

export const MISSION_TRIP_PAGE_ROOT='/ekodimission/mission-trip';
export const MISSION_TRIP_API_ROOT='/ekodimission/api/mission-trip';
const PAGE_ASSET='/ekodimission-mission-trip.page';
const PAGE_RE=/^\/ekodimission\/mission-trip(?:\/([a-z0-9-]{3,48}))?$/;
const API_RE=/^\/ekodimission\/api\/mission-trip(?:\/([a-z0-9-]{3,48}))?$/;
export const MISSION_TRIP_AI_MODEL='@cf/meta/llama-3.1-8b-instruct-fast';

const KNOWN_ERRORS={
  MISSION_TRIP_AUTH_REQUIRED:401,MISSION_TRIP_FORBIDDEN:403,TRIP_NOT_FOUND:404,POLL_NOT_FOUND:404,POST_NOT_FOUND:404,APPLICATION_NOT_FOUND:404,WORKSPACE_NOT_FOUND:404,
  APPLICATION_CLOSED:409,PLAN_REVISION_CONFLICT:409,TRIP_SLUG_TAKEN:409,POST_RATE_LIMITED:429,GUEST_RATE_LIMIT:429,
  PRIVACY_CONSENT_REQUIRED:400,NAME_REQUIRED:400,PHONE_INVALID:400,EMAIL_INVALID:400,TYPE_INVALID:400,ROOM_INVALID:400,COMPANIONS_INVALID:400,
  POST_KIND_INVALID:400,POST_BODY_INVALID:400,POST_TARGET_INVALID:400,POST_PARENT_INVALID:400,POLL_OPTION_INVALID:400,POLL_SINGLE_CHOICE:400,
  INTEREST_LEVEL_INVALID:400,PLAN_INVALID:400,POST_STATUS_INVALID:400,APPLICATION_STATUS_INVALID:400,PUBLICATION_INVALID:400,
  COHOST_ROLE_INVALID:400,COHOST_IS_HOST:400,TRIP_SLUG_INVALID:400,TRIP_TITLE_INVALID:400,TRIP_FIELDS_INVALID:400,TRIP_DATES_INVALID:400
};

export function missionTripPageSlug(pathname=''){const m=PAGE_RE.exec(pathname);return m?(m[1]||''):null}
export function missionTripApiSlug(pathname=''){const m=API_RE.exec(pathname);return m?(m[1]||''):null}

function seedSnapshot(slug){
  const seed=MISSION_TRIP_SEEDS[slug];if(!seed)return null;
  return{ok:true,source:'bundled-seed',writable:false,slug,revision:0,status:'published',registrationOpen:false,capacity:seed.basic?.capacity??null,
    plan:publicMissionTripPlan(seed),stats:{interest:{},applications:0,confirmed:0,waitlist:0,seats:0,votes:{}},posts:[],
    notice:'온라인 의견·신청 저장소를 연결하는 중입니다. 지금은 공개 계획안만 열람할 수 있습니다.'};
}
function seedList(){
  return Object.entries(MISSION_TRIP_SEEDS).map(([slug,p])=>({slug,title:p.basic.title,theme:p.basic.theme,dateLabel:p.basic.dateLabel,startDate:p.basic.startDate,endDate:p.basic.endDate,city:p.basic.city,scope:p.basic.scope,stage:p.basic.stage,stageLabel:p.basic.stageLabel,status:'published'}));
}

export async function missionTripRpc(env,name,args,{authorization='',fetchImpl=fetch}={}){
  if(env.DATA_ENABLED!=='true'||!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return{ok:false,status:503,unavailable:true,data:{}};
  const headers={apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json','cache-control':'no-store'};
  if(authorization)headers.authorization=authorization;
  try{
    const upstream=await fetchImpl(`${env.SUPABASE_URL}/rest/v1/rpc/${encodeURIComponent(name)}`,{method:'POST',headers,body:JSON.stringify(args||{})});
    const raw=await upstream.text();let data={};try{data=raw?JSON.parse(raw):{}}catch{data={}}
    // PGRST202 = function not in schema cache (migration not applied yet) → treat as unavailable.
    const missing=upstream.status===404&&String(data?.code||'')==='PGRST202';
    return{ok:upstream.ok,status:upstream.status,unavailable:missing||upstream.status>=500,data};
  }catch{return{ok:false,status:503,unavailable:true,data:{}}}
}

function errorCode(data){const text=`${data?.message||''} ${data?.details||''} ${data?.hint||''}`;return Object.keys(KNOWN_ERRORS).find(code=>text.includes(code))||''}

function respondRpc(h,result,okMap=d=>d){
  if(result.ok)return h.json(okMap(result.data),200);
  if(result.unavailable)return h.json({ok:false,error:'mission_trip_unavailable',message:'선교여행 저장소에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'},503);
  const code=errorCode(result.data);
  if(code)return h.json({ok:false,error:code},KNOWN_ERRORS[code]);
  if(result.status===401||result.status===403)return h.json({ok:false,error:'MISSION_TRIP_AUTH_REQUIRED'},401);
  return h.json({ok:false,error:'mission_trip_request_failed'},400);
}

async function readJson(request,limit){
  if(!String(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))return{error:'invalid_content_type',status:415};
  const length=Number(request.headers.get('content-length')||0);if(length>limit)return{error:'payload_too_large',status:413};
  let raw='';try{raw=await request.text()}catch{return{error:'invalid_json',status:400}}
  if(raw.length>limit)return{error:'payload_too_large',status:413};
  try{const body=JSON.parse(raw);return body&&typeof body==='object'&&!Array.isArray(body)?{body}:{error:'invalid_json',status:400}}catch{return{error:'invalid_json',status:400}}
}

export function buildMissionTripAiPrompt(plan={},posts=[]){
  const title=tripText(plan?.basic?.title,'ko')||'선교여행';
  const lines=(Array.isArray(posts)?posts:[]).filter(p=>!p.hidden&&!p.official&&p.kind!=='notice').slice(0,120)
    .map((p,i)=>`${i+1}. [${p.kind}${p.target?`/${p.target}`:''}] ${String(p.body||'').replace(/\s+/g,' ').slice(0,300)}`);
  return[
    {role:'system',content:'당신은 에코디선교회 소통 에이전트입니다. 참가자 의견을 요약하고 비슷한 의견을 묶은 뒤, 관리자가 검토할 대안을 제안합니다. 결정은 관리자가 합니다. 개인 이름이나 연락처는 쓰지 않습니다. 한국어로, 1) 주요 의견 묶음 2) 중복 의견 3) 관리자 검토용 대안 4) 답변이 필요한 질문 순서로 짧게 씁니다.'},
    {role:'user',content:`선교여행: ${title}\n의견 ${lines.length}건:\n${lines.join('\n')||'(의견 없음)'}`}
  ];
}

async function handleAction(request,env,h,slug,fetchImpl){
  const url=new URL(request.url),origin=String(request.headers.get('origin')||'');
  if(url.hostname==='ekodi.kr'&&origin!=='https://ekodi.kr')return h.json({ok:false,error:'origin_not_allowed'},403);
  const authorization=String(request.headers.get('authorization')||'');
  const member=/^Bearer [A-Za-z0-9._~+\/=-]{20,}$/.test(authorization);
  // MISSION-TRIP-GUEST-APPLY-001 (2026-12-27): a new application is the only action open to visitors without a login.
  const parsed=await readJson(request,member?460000:16384);if(parsed.error)return h.json({ok:false,error:parsed.error},parsed.status);
  if(!member&&(authorization||parsed.body.action!=='apply'||parsed.body.cancel===true))return h.json({ok:false,error:'MISSION_TRIP_AUTH_REQUIRED'},401);
  const b=parsed.body,action=String(b.action||'');const call=(name,args)=>missionTripRpc(env,name,{...args,p_workspace:'ekodimission'},{authorization,fetchImpl});
  if(action==='me')return respondRpc(h,await call('mission_trip_my_state',{p_slug:slug}));
  if(action==='post'){
    const input={kind:String(b.kind||''),body:String(b.body||''),target:String(b.target||'')};
    const err=b.kind==='notice'?(String(b.body||'').trim().length<2?'POST_BODY_INVALID':''):missionTripPostError(input);if(err)return h.json({ok:false,error:err},400);
    const parent=b.parentId==null||b.parentId===''?null:String(b.parentId);if(parent&&!/^[0-9a-f-]{36}$/.test(parent))return h.json({ok:false,error:'POST_PARENT_INVALID'},400);
    return respondRpc(h,await call('mission_trip_submit_post',{p_slug:slug,p_kind:input.kind,p_target:input.target,p_body:input.body.trim(),p_parent:parent}));
  }
  if(action==='vote'){
    const options=Array.isArray(b.options)?b.options.map(String):[];
    if(!/^[a-z0-9_-]{1,40}$/.test(String(b.poll||''))||options.length>12||!options.every(o=>/^[a-z0-9_-]{1,40}$/.test(o)))return h.json({ok:false,error:'POLL_OPTION_INVALID'},400);
    return respondRpc(h,await call('mission_trip_vote',{p_slug:slug,p_poll:String(b.poll),p_options:[...new Set(options)]}));
  }
  if(action==='interest'){
    if(b.clear!==true&&!MISSION_TRIP_INTEREST_LEVELS.includes(String(b.level||'')))return h.json({ok:false,error:'INTEREST_LEVEL_INVALID'},400);
    return respondRpc(h,await call('mission_trip_set_interest',{p_slug:slug,p_level:String(b.level||'want'),p_note:String(b.note||'').slice(0,500),p_clear:b.clear===true}));
  }
  if(action==='apply'){
    const form=b.form&&typeof b.form==='object'?b.form:{};const cancel=b.cancel===true;
    const err=missionTripApplicationError({...form,cancel});if(err)return h.json({ok:false,error:err},400);
    const clean={name:String(form.name||'').trim(),phone:String(form.phone||'').trim(),email:String(form.email||'').trim(),church:String(form.church||'').slice(0,80),
      type:String(form.type||'participant'),room:String(form.room||'any'),companions:Number(form.companions||0),role:String(form.role||'participant').slice(0,40),
      roleWish:String(form.roleWish||'').slice(0,80),diet:String(form.diet||'').slice(0,300),note:String(form.note||'').slice(0,500),consent:form.consent===true};
    if(!member){
      if(String(form.website||'').trim())return h.json({ok:true,guest:true},200);
      return respondRpc(h,await call('mission_trip_guest_apply',{p_slug:slug,p_form:clean}));
    }
    return respondRpc(h,await call('mission_trip_apply',{p_slug:slug,p_form:cancel?{}:clean,p_cancel:cancel}));
  }
  if(action==='admin_state')return respondRpc(h,await call('mission_trip_admin_state',{p_slug:slug}));
  if(action==='admin_update_plan'){
    let plan;try{plan=sanitizeMissionTripPlan(b.plan)}catch(error){return h.json({ok:false,error:String(error?.message||'PLAN_INVALID')},400)}
    const priv=b.private==null?null:(typeof b.private==='object'&&!Array.isArray(b.private)?b.private:undefined);if(priv===undefined)return h.json({ok:false,error:'PLAN_INVALID'},400);
    return respondRpc(h,await call('mission_trip_admin_update_plan',{p_slug:slug,p_plan:plan,p_expected_revision:Number(b.expectedRevision||0),p_summary:String(b.summary||'').slice(0,300),p_private:priv}));
  }
  if(action==='admin_moderate'){
    if(!/^[0-9a-f-]{36}$/.test(String(b.postId||'')))return h.json({ok:false,error:'POST_NOT_FOUND'},400);
    return respondRpc(h,await call('mission_trip_admin_moderate_post',{p_slug:slug,p_post:String(b.postId),p_status:b.status??null,p_hidden:typeof b.hidden==='boolean'?b.hidden:null,p_adopted:typeof b.adopted==='boolean'?b.adopted:null}));
  }
  if(action==='admin_application'){
    if(!/^[0-9a-f-]{36}$/.test(String(b.id||'')))return h.json({ok:false,error:'APPLICATION_NOT_FOUND'},400);
    return respondRpc(h,await call('mission_trip_admin_set_application',{p_slug:slug,p_participation:String(b.id),p_status:String(b.status||'')}));
  }
  if(action==='admin_cohost'){
    const org=String(b.org||'');if(!/^[a-z0-9][a-z0-9-]{1,40}$/.test(org))return h.json({ok:false,error:'WORKSPACE_NOT_FOUND'},400);
    return respondRpc(h,await call('mission_trip_admin_set_cohost',{p_slug:slug,p_cohost:org,p_active:b.active===true,p_role:b.role==='partner'?'partner':'cohost'}));
  }
  if(action==='admin_publication')return respondRpc(h,await call('mission_trip_admin_set_publication',{p_slug:slug,p_visibility:String(b.visibility||''),p_status:String(b.status||''),p_registration_open:b.registrationOpen===true}));
  if(action==='admin_create'){
    const newSlug=String(b.slug||'');if(!isMissionTripSlug(newSlug))return h.json({ok:false,error:'TRIP_SLUG_INVALID'},400);
    const date=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))?String(v):null;
    return respondRpc(h,await call('mission_trip_admin_create',{p_slug:newSlug,p_title:String(b.title||'').slice(0,120),p_clone_from:b.cloneFrom?String(b.cloneFrom):null,
      p_start:date(b.start),p_end:date(b.end),p_capacity:Number(b.capacity||10),p_country:String(b.country||'').slice(0,8),p_city:String(b.city||'').slice(0,60),p_scope:b.scope==='domestic'?'domestic':'international'}));
  }
  if(action==='ai_summary'){
    // Operator check happens in Supabase first; the AI only proposes, it never writes a decision.
    const state=await call('mission_trip_admin_state',{p_slug:slug});if(!state.ok)return respondRpc(h,state);
    if(!env.AI?.run)return h.json({ok:false,error:'ai_unavailable',message:'에코디 AI 연결을 사용할 수 없습니다.'},503);
    try{
      const result=await runWorkersAi(env,MISSION_TRIP_AI_MODEL,{messages:buildMissionTripAiPrompt(state.data.plan,state.data.posts),max_tokens:700},{capability:'mission-trip-community',module:'mission-trip'});
      const text=String(result?.response||'').trim().slice(0,6000);
      if(!text)return h.json({ok:false,error:'ai_empty'},502);
      return h.json({ok:true,proposal:{kind:'ai_proposal',agent:'community',model:MISSION_TRIP_AI_MODEL,generatedAt:new Date().toISOString(),approved:false,text,postCount:(state.data.posts||[]).length}},200);
    }catch{return h.json({ok:false,error:'ai_failed',message:'에코디 AI 요약을 만들지 못했습니다.'},502)}
  }
  return h.json({ok:false,error:'invalid_action'},400);
}

export async function routeMissionTripApi(request,env,pathname,h,{fetchImpl=fetch}={}){
  const slug=missionTripApiSlug(pathname);if(slug==null)return null;
  const finish=response=>{response.headers.set('cache-control','no-store');response.headers.set('x-ekodi-route','mission-trip-api');return response};
  if(!slug){
    if(!['GET','HEAD'].includes(request.method))return finish(h.json({ok:false,error:'method_not_allowed'},405));
    const result=await missionTripRpc(env,'mission_trip_public_list',{p_workspace:'ekodimission'},{fetchImpl});
    if(result.ok&&result.data?.ok)return finish(h.json({...result.data,source:'database'},200));
    return finish(h.json({ok:true,source:'bundled-seed',trips:seedList()},200));
  }
  if(!isMissionTripSlug(slug))return finish(h.json({ok:false,error:'TRIP_NOT_FOUND'},404));
  if(request.method==='POST')return finish(await handleAction(request,env,h,slug,fetchImpl));
  if(!['GET','HEAD'].includes(request.method))return finish(h.json({ok:false,error:'method_not_allowed'},405));
  const result=await missionTripRpc(env,'mission_trip_public_snapshot',{p_slug:slug,p_workspace:'ekodimission'},{fetchImpl});
  if(result.ok&&result.data?.ok)return finish(h.json({...result.data,writable:true},200));
  // Fall back to the reviewed seed only when the store is unreachable — never when an operator unpublished the trip.
  if(!result.ok&&result.unavailable){const seed=seedSnapshot(slug);if(seed)return finish(h.json(seed,200));}
  return finish(h.json({ok:false,error:'TRIP_NOT_FOUND'},404));
}

function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}

export async function routeMissionTripPage(request,env,pathname,{finalize=html=>html,respond}){
  const slug=missionTripPageSlug(pathname);if(slug==null)return null;
  if(!['GET','HEAD'].includes(request.method))return respond(new Response('Method Not Allowed',{status:405}));
  if(slug&&!isMissionTripSlug(slug))return respond(new Response('Not Found',{status:404,headers:{'content-type':'text/plain; charset=utf-8'}}));
  const target=new URL(request.url);target.pathname=PAGE_ASSET;target.search='';
  const asset=await env.ASSETS.fetch(new Request(target.toString(),request));
  if(!asset.ok)return respond(new Response('Not Found',{status:404,headers:{'content-type':'text/plain; charset=utf-8'}}));
  let html=await asset.text();const seed=slug?MISSION_TRIP_SEEDS[slug]:null;
  const title=slug?(seed?tripText(seed.basic.title,'ko'):'선교여행'):'선교여행 · 국내외 선교여행 통합';
  const desc=seed?`${tripText(seed.basic.theme,'ko')} · ${tripText(seed.basic.dateLabel,'ko')} · 기획안·의견수렴 중`:'에코디선교회·에코디교회 국내외 선교여행 제안서·일정·참가신청·의견수렴';
  const canonical=`https://ekodi.kr/mission/mission-trip${slug?`/${slug}`:''}`;
  html=html.replace('<title>선교여행 · 에코디선교회</title>',`<title>${esc(title)} · 에코디선교회</title>`)
    .replace('content="__MISSION_TRIP_DESCRIPTION__"',`content="${esc(desc)}"`)
    .replace(/__MISSION_TRIP_CANONICAL__/g,esc(canonical))
    .replace('data-mission-trip-slug=""',`data-mission-trip-slug="${esc(slug)}"`)
    .replace('content="__MISSION_TRIP_OG_TITLE__"',`content="${esc(title)}"`);
  const headers=new Headers(asset.headers);headers.set('content-type','text/html; charset=utf-8');headers.set('cache-control','no-store');headers.delete('content-length');
  const response=respond(new Response(request.method==='HEAD'?null:finalize(html),{status:200,headers}));
  // Real map: OpenStreetMap embed only on this page; every other mission page keeps the locked frame policy.
  const csp=String(response.headers.get('content-security-policy')||'');
  if(csp&&!/frame-src/.test(csp))response.headers.set('content-security-policy',csp.replace("object-src 'none';","object-src 'none'; frame-src https://www.openstreetmap.org;"));
  response.headers.set('x-ekodi-route','mission-trip-page');
  return response;
}
