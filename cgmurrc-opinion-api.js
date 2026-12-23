// 청계면 도시재생 주민협의체(cgmurrc) 주민 의견 API.
//   GET  /api/cgmurrc/opinions         공개: 사업별 접수 건수 + 관리자가 공개한 의견과 답변
//   POST /api/cgmurrc/opinions         누구나 의견 제출(로그인 없음)
//   GET  /api/cgmurrc/opinions/admin   협의체 관리자: 전체 의견
//   POST /api/cgmurrc/opinions/admin   협의체 관리자: 공개·보류·답변·처리상태·삭제
//
// Invariants:
// - 이름·연락처를 받지 않는다. 본문에 전화번호·이메일·주민번호 모양이 있으면 저장하지 않고 돌려보낸다.
// - 관리자가 공개하기 전에는 어떤 의견도 공개 응답에 나오지 않는다.
// - 접속 주소는 저장하지 않는다. 도배 방지 해시는 하루짜리 무작위 값을 섞고, 의견 행과 연결하지 않는다.
// - 관리자 권한은 서버가 tenant `cgmurrc` 권한으로 판정한다. 로그에 의견 내용을 남기지 않는다.
import { resolveTenantAccessAuthority } from './tenant-access-authority.js';
import { sendOperatorPush } from './operator-push.js';

export const OPINION_API_PREFIX='/api/cgmurrc/opinions';
export const OPINION_MEETING='2026-12-23';
export const OPINION_TOPICS=Object.freeze({
  store:'두:드림 스토어',garden:'청계정원',dorim:'도림생활',street380:'380 맑으내길',
  waterlight:'청계물빛거리',yeongsan:'영산로 안심공간',program:'주민교육·주민제안사업',other:'그 밖의 의견',
});
const STANCES=['agree','improve','concern','question'];
const RELATIONS=['','resident','merchant','student','other'];
const HANDLINGS=['pending','forwarded','reflected','not_adopted'];
export const CLIENT_LIMIT=20,CLIENT_WINDOW_MS=10*60*1000,MAX_OPINIONS=5000,PUSH_QUIET_MS=10*60*1000;
const DAY=86400000,MAX_BODY=8192;

function json(data,status=200,extra={}){
  return new Response(JSON.stringify(data),{status,headers:{
    'content-type':'application/json; charset=utf-8','cache-control':'private, no-store',
    'x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-ekodi-route':'cgmurrc-opinions',...extra}});
}
const fail=(code,message,status=400,extra)=>json({ok:false,code,error:message},status,extra);
const iso=ms=>new Date(ms).toISOString();
const isObject=v=>Boolean(v)&&typeof v==='object'&&!Array.isArray(v);
const onlyKeys=(v,keys)=>Object.keys(v).every(k=>keys.includes(k));

async function readJson(request){
  if(Number(request.headers.get('content-length')||0)>MAX_BODY)return {tooLarge:true};
  const raw=await request.text();
  if(new TextEncoder().encode(raw).length>MAX_BODY)return {tooLarge:true};
  try{return {value:JSON.parse(raw)}}catch{return {value:null}}
}
function sameOriginWrite(request){
  const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
  return (!origin||origin==='https://ekodi.kr')&&(!site||['same-origin','none'].includes(site))&&request.headers.get('x-ekodi-intake-request')==='1';
}
export function hasPersonalData(text){
  return /(?:^|\D)0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/.test(text)||/\d{6}\s?-\s?[1-8]\d{6}/.test(text)||/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(text);
}

// ---------- public ----------
async function publicView(env){
  const [counts,list]=await Promise.all([
    env.DB.prepare('SELECT topic,COUNT(*) AS n FROM cgmurrc_opinions WHERE meeting=? GROUP BY topic').bind(OPINION_MEETING).all(),
    env.DB.prepare("SELECT topic,stance,relation,body,handling,reply,created_at FROM cgmurrc_opinions WHERE meeting=? AND status='published' ORDER BY created_at DESC LIMIT 200").bind(OPINION_MEETING).all(),
  ]);
  const byTopic={};let total=0;
  for(const r of counts?.results||[]){byTopic[r.topic]=Number(r.n);total+=Number(r.n)}
  return json({ok:true,meeting:OPINION_MEETING,total,by_topic:byTopic,
    opinions:(list?.results||[]).map(r=>({...r,created_at:undefined,date:iso(Date.parse(r.created_at)+9*3600000).slice(0,10)}))});
}
async function clientHash(request,env,now){
  const day=iso(now).slice(0,10);
  const fresh=[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');
  await env.DB.prepare('INSERT INTO cgmurrc_opinion_salts (day,salt) VALUES (?,?) ON CONFLICT(day) DO NOTHING').bind(day,fresh).run();
  await env.DB.prepare('DELETE FROM cgmurrc_opinion_salts WHERE day<?').bind(day).run();
  await env.DB.prepare('DELETE FROM cgmurrc_opinion_rate WHERE created_at<?').bind(iso(now-DAY)).run();
  const {salt}=await env.DB.prepare('SELECT salt FROM cgmurrc_opinion_salts WHERE day=?').bind(day).first();
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+':'+(request.headers.get('cf-connecting-ip')||'unknown').slice(0,64)));
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function submit(request,env,now,options){
  if(!sameOriginWrite(request))return fail('ORIGIN_FORBIDDEN','허용되지 않은 요청입니다.',403);
  const {value:v,tooLarge}=await readJson(request);
  if(tooLarge)return fail('BODY_TOO_LARGE','내용이 너무 깁니다.',413);
  if(!isObject(v)||!onlyKeys(v,['topic','stance','relation','body','submission_key','website'])||v.website)return fail('INVALID_BODY','요청 형식이 올바르지 않습니다.');
  if(typeof v.topic!=='string'||!Object.hasOwn(OPINION_TOPICS,v.topic))return fail('TOPIC_REQUIRED','어떤 사업에 대한 의견인지 골라 주세요.');
  if(!STANCES.includes(v.stance))return fail('STANCE_REQUIRED','의견의 성격을 골라 주세요.');
  const relation=v.relation??'';
  if(!RELATIONS.includes(relation))return fail('INVALID_BODY','요청 형식이 올바르지 않습니다.');
  if(typeof v.submission_key!=='string'||!/^[0-9a-f-]{36}$/.test(v.submission_key))return fail('INVALID_BODY','요청 형식이 올바르지 않습니다.');
  const body=typeof v.body==='string'?v.body.trim():'';
  if(body.length<5||body.length>1000)return fail('BODY_LENGTH','의견은 5자 이상 1,000자 이하로 적어 주세요.');
  if(hasPersonalData(body))return fail('PERSONAL_DATA','전화번호·이메일 같은 개인정보는 빼고 적어 주세요.');
  const known=await env.DB.prepare('SELECT id FROM cgmurrc_opinions WHERE submission_key=?').bind(v.submission_key).first();
  if(known)return json({ok:true,received:true},200);
  const hash=await clientHash(request,env,now);
  const recent=await env.DB.prepare('SELECT COUNT(*) AS n FROM cgmurrc_opinion_rate WHERE client_hash=? AND created_at>?').bind(hash,iso(now-CLIENT_WINDOW_MS)).first();
  if(Number(recent?.n)>=CLIENT_LIMIT)return fail('TOO_MANY','같은 곳에서 짧은 시간에 많은 의견이 접수되었습니다. 10분 뒤 다시 보내 주세요.',429,{'retry-after':'600'});
  const all=await env.DB.prepare('SELECT COUNT(*) AS n,MAX(created_at) AS latest FROM cgmurrc_opinions').first();
  if(Number(all?.n)>=MAX_OPINIONS)return fail('FULL','지금은 접수할 수 없습니다. 사무국 이메일로 보내 주세요.',503);
  await env.DB.prepare('INSERT INTO cgmurrc_opinion_rate (id,client_hash,created_at) VALUES (?,?,?)').bind(crypto.randomUUID(),hash,iso(now)).run();
  await env.DB.prepare(`INSERT INTO cgmurrc_opinions (id,submission_key,meeting,topic,stance,relation,body,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(submission_key) DO NOTHING`)
    .bind(crypto.randomUUID(),v.submission_key,OPINION_MEETING,v.topic,v.stance,relation,body,iso(now),iso(now)).run();
  // 휴대폰 알림에는 내용 없이 사업 이름만. 연달아 들어오면 10분에 한 번만 보낸다. 실패해도 접수는 유효하다.
  if(!all?.latest||Date.parse(all.latest)<now-PUSH_QUIET_MS){
    const push=Promise.resolve().then(()=>(options.sendPush||sendOperatorPush)(env,{title:'새 주민 의견이 들어왔습니다',
      body:`주민협의체 · ${OPINION_TOPICS[v.topic]}`,targetPath:'/cgmurrc/opinion/admin/'})).catch(()=>console.error('[cgmurrc-opinions] push failed'));
    if(options.ctx?.waitUntil)options.ctx.waitUntil(push);else await push;
  }
  return json({ok:true,received:true},201);
}

// ---------- administrator ----------
async function authorize(request,env,options,accessAction){
  const authority=await (options.resolveAuthority||resolveTenantAccessAuthority)(request,env,{tenantSlug:'cgmurrc',accessItem:'opinions',accessAction});
  if(authority?.ok&&['platform','tenant','tenant-delegated'].includes(authority.scope))return {authority};
  const status=[401,503].includes(authority?.status)?authority.status:403;
  return {error:status===401?fail('ADMIN_LOGIN_REQUIRED','주민협의체 관리자 로그인이 필요합니다.',401)
    :status===503?fail('UNAVAILABLE','권한을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.',503)
    :fail('ADMIN_FORBIDDEN','주민협의체 관리자 권한이 없습니다.',403)};
}
async function adminView(env,authority){
  const list=await env.DB.prepare('SELECT id,topic,stance,relation,body,status,handling,reply,created_at FROM cgmurrc_opinions ORDER BY created_at DESC').all();
  return json({ok:true,topics:OPINION_TOPICS,opinions:list?.results||[],viewer:{email:authority.email}});
}
async function adminWrite(request,env,now,options){
  if(!sameOriginWrite(request))return fail('ORIGIN_FORBIDDEN','허용되지 않은 요청입니다.',403);
  const {value:v,tooLarge}=await readJson(request);
  if(tooLarge)return fail('BODY_TOO_LARGE','요청이 너무 큽니다.',413);
  const action=isObject(v)?v.action:'';
  const {authority,error}=await authorize(request,env,options,action==='delete'?'delete':'write');
  if(error)return error;
  if(!isObject(v)||!onlyKeys(v,['action','id','reply','handling'])||typeof v.id!=='string')return fail('INVALID_BODY','요청 형식이 올바르지 않습니다.');
  const found=await env.DB.prepare('SELECT id FROM cgmurrc_opinions WHERE id=?').bind(v.id).first();
  if(!found)return fail('NOT_FOUND','의견을 찾을 수 없습니다.',404);
  const at=iso(now);
  if(action==='publish'||action==='hold')
    await env.DB.prepare('UPDATE cgmurrc_opinions SET status=?,updated_at=? WHERE id=?').bind(action==='publish'?'published':'held',at,v.id).run();
  else if(action==='answer'){
    const reply=typeof v.reply==='string'?v.reply.trim():null;
    if(reply===null||reply.length>1000||!HANDLINGS.includes(v.handling))return fail('INVALID_BODY','답변은 1,000자 이하로 적어 주세요.');
    await env.DB.prepare('UPDATE cgmurrc_opinions SET reply=?,handling=?,replied_at=?,updated_at=? WHERE id=?').bind(reply,v.handling,reply?at:null,at,v.id).run();
  }else if(action==='delete')await env.DB.prepare('DELETE FROM cgmurrc_opinions WHERE id=?').bind(v.id).run();
  else return fail('INVALID_ACTION','지원하지 않는 작업입니다.');
  await env.DB.prepare('INSERT INTO cgmurrc_opinion_audit (id,opinion_id,actor,action,created_at) VALUES (?,?,?,?,?)')
    .bind(crypto.randomUUID(),v.id,String(authority.email||'').toLowerCase(),action,at).run();
  return adminView(env,authority);
}

export function isOpinionApiPath(path){return path===OPINION_API_PREFIX||path.startsWith(OPINION_API_PREFIX+'/')}
export async function handleCgmurrcOpinions(request,env,options={}){
  const path=new URL(request.url).pathname;
  if(!isOpinionApiPath(path))return null;
  const sub=path.slice(OPINION_API_PREFIX.length).replace(/\/$/,'');
  if(sub!==''&&sub!=='/admin')return fail('NOT_FOUND','찾을 수 없습니다.',404);
  if(!['GET','POST'].includes(request.method))return fail('METHOD_NOT_ALLOWED','허용되지 않은 요청입니다.',405,{allow:'GET, POST'});
  if(!env?.DB)return fail('STORAGE_UNAVAILABLE','저장소를 사용할 수 없습니다.',503);
  const now=options.now?options.now():Date.now();
  try{
    if(sub==='')return request.method==='GET'?await publicView(env):await submit(request,env,now,options);
    if(request.method==='POST')return await adminWrite(request,env,now,options);
    const {authority,error}=await authorize(request,env,options,'read');
    return error||await adminView(env,authority);
  }catch(error){
    console.error('[cgmurrc-opinions] operation failed',error?.name||'Error');
    return fail('UNAVAILABLE','일시적인 오류로 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',503);
  }
}
