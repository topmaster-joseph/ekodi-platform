// 전문교육 교육·출강 요청 접수 (EDU-PRO-REQUESTS-20261208).
// Public:   POST /pro/api/requests                       → consented request stored server-side, receipt no + status token
//           GET  /pro/api/requests/status?no=&token=      → stage only (no personal data)
// Instructor (signed EKODI Education instructor session, see education-instructor-gate.js):
//           GET  /pro/api/requests                        → full list for the 운영 데스크
//           POST /pro/api/requests/<no>/stage             → move through the 11-step pipeline with a note
//           DELETE /pro/api/requests/<no>                 → erase on request / after retention
// Records live in the existing R2 bucket (EDU_DOCS) under edu/pro-requests/<no>.json. The status token is
// stored only as a SHA-256 hash. Nothing here sends mail, signs contracts or quotes binding fees.
import {hasInstructorSession,isSameSiteRequest} from './education-instructor-gate.js';

export const PRO_BASE='/pro/api/requests';
export const PRO_PREFIX='edu/pro-requests/';
export const STAGES=Object.freeze([
  ['received','문의 접수'],['consult','상담'],['proposal','제안서'],['quote','견적'],['scheduled','일정 확정'],
  ['delivered','교육 실시'],['survey','만족도 조사'],['report','결과 보고'],['recorded','실적 등록'],
  ['followup','후속교육 제안'],['closed','완료'],['declined','보류·반려']]);
const STAGE_LABEL=Object.fromEntries(STAGES);
export const CONSENT_VERSION='edu-pro-request-consent-2026-12-08';
const LIMITS=Object.freeze({org:100,dept:80,contactName:40,contactEmail:120,contactPhone:20,audience:60,headcount:5,
  topic:120,duration:40,level:20,method:40,place:120,budget:120,dates:120,purpose:1500});
const HEADERS={'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:HEADERS});
const clean=(v,max)=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').replace(/[<>]/g,'').trim().slice(0,max);
const RECEIPT_RE=/^EDU-\d{8}-[A-Z2-9]{6}$/;
const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function receiptNumber(now=Date.now(),rand=crypto.getRandomValues(new Uint8Array(6))){
  const d=new Date(now+9*3600e3).toISOString().slice(0,10).replace(/-/g,'');
  return 'EDU-'+d+'-'+Array.from(rand,b=>ALPHABET[b%ALPHABET.length]).join('');
}
export async function sha256Hex(text){
  const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');
}
function randomToken(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');}

export function validateRequest(body){
  if(clean(body?.website,200))return {ok:false,code:'rejected'}; // honeypot
  if(body?.consent!==true)return {ok:false,code:'consent_required',message:'개인정보 수집·이용에 동의해야 접수할 수 있습니다.'};
  const f={};for(const [k,max] of Object.entries(LIMITS))f[k]=clean(body?.[k],max);
  for(const k of ['org','contactName','purpose'])if(!f[k])return {ok:false,code:'required',field:k};
  if(!f.contactEmail&&!f.contactPhone)return {ok:false,code:'contact_required',message:'이메일 또는 전화번호 중 하나는 필요합니다.'};
  if(f.contactEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.contactEmail))return {ok:false,code:'bad_email',field:'contactEmail'};
  if(f.contactPhone&&!/^[0-9+\-() ]{8,20}$/.test(f.contactPhone))return {ok:false,code:'bad_phone',field:'contactPhone'};
  if(f.headcount&&!(/^\d+$/.test(f.headcount)&&+f.headcount>=1&&+f.headcount<=5000))return {ok:false,code:'bad_headcount',field:'headcount'};
  return {ok:true,fields:f};
}

const publicView=r=>({ok:true,no:r.no,stage:r.stage,stageLabel:STAGE_LABEL[r.stage]||r.stage,createdAt:r.createdAt,updatedAt:r.updatedAt});
const instructorView=({tokenHash,...r})=>({...r,stageLabel:STAGE_LABEL[r.stage]||r.stage});

async function readRecord(bucket,no){
  if(!RECEIPT_RE.test(no))return null;
  const obj=await bucket.get(PRO_PREFIX+no+'.json');if(!obj)return null;
  try{return await obj.json();}catch{return null;}
}
async function listRecords(bucket){
  const keys=[];let cursor;
  do{const page=await bucket.list({prefix:PRO_PREFIX,cursor,limit:1000});for(const o of page.objects||[])keys.push(o.key);cursor=page.truncated?page.cursor:undefined;}while(cursor&&keys.length<2000);
  const out=[];for(const key of keys.slice(-500)){const o=await bucket.get(key);if(!o)continue;try{out.push(await o.json());}catch{}}
  return out.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function educationProRequests(request,env,{url=new URL(request.url),now=Date.now()}={}){
  if(url.pathname!==PRO_BASE&&!url.pathname.startsWith(PRO_BASE+'/'))return null;
  const bucket=env?.EDU_DOCS;
  if(!bucket)return json({ok:false,code:'not_configured'},503);
  const method=request.method.toUpperCase();
  const sameSite=()=>{const o=request.headers.get('origin');return !o||o==='https://ekodi.kr'||o===url.origin;};

  if(url.pathname===PRO_BASE&&method==='POST'){
    if(!sameSite())return json({ok:false,code:'origin_forbidden'},403);
    const raw=await request.text();
    if(raw.length>10000)return json({ok:false,code:'too_large'},413);
    let body;try{body=JSON.parse(raw);}catch{return json({ok:false,code:'bad_json'},400);}
    const v=validateRequest(body);if(!v.ok)return json(v,v.code==='rejected'?400:422);
    const no=receiptNumber(now),token=randomToken(),at=new Date(now).toISOString();
    const record={no,tokenHash:await sha256Hex(token),stage:'received',createdAt:at,updatedAt:at,
      consent:{version:CONSENT_VERSION,at},fields:v.fields,history:[{stage:'received',at,note:'공개 요청 양식으로 접수'}]};
    await bucket.put(PRO_PREFIX+no+'.json',JSON.stringify(record),{httpMetadata:{contentType:'application/json'}});
    console.log('EKODI Education pro request received',{no,org:v.fields.org.slice(0,20)});
    return json({ok:true,no,token,stage:'received',stageLabel:STAGE_LABEL.received},201);
  }
  if(url.pathname===PRO_BASE+'/status'&&method==='GET'){
    const no=String(url.searchParams.get('no')||'').trim().toUpperCase(),token=String(url.searchParams.get('token')||'').trim().toLowerCase();
    const r=/^[a-f0-9]{32}$/.test(token)?await readRecord(bucket,no):null;
    if(!r||r.tokenHash!==await sha256Hex(token))return json({ok:false,code:'not_found',message:'접수번호 또는 확인코드를 다시 확인해 주세요.'},404);
    return json(publicView(r));
  }
  // Everything below is the instructor 운영 데스크.
  if(!await hasInstructorSession(request,env))return json({ok:false,code:'instructor_login_required'},401);
  if(url.pathname===PRO_BASE&&method==='GET'){
    const records=(await listRecords(bucket)).map(instructorView);
    const counts={};for(const r of records)counts[r.stage]=(counts[r.stage]||0)+1;
    return json({ok:true,stages:STAGES.map(([id,label])=>({id,label})),counts,records});
  }
  const m=url.pathname.slice(PRO_BASE.length+1).match(/^(EDU-\d{8}-[A-Z2-9]{6})(\/stage)?$/);
  if(!m)return json({ok:false,code:'not_found'},404);
  if(!isSameSiteRequest(request,url))return json({ok:false,code:'cross_site_refused'},403);
  const r=await readRecord(bucket,m[1]);if(!r)return json({ok:false,code:'not_found'},404);
  if(m[2]&&method==='POST'){
    let body;try{body=JSON.parse((await request.text()).slice(0,4000));}catch{return json({ok:false,code:'bad_json'},400);}
    const stage=String(body?.stage||'');if(!STAGE_LABEL[stage])return json({ok:false,code:'bad_stage'},400);
    const at=new Date(now).toISOString();
    r.stage=stage;r.updatedAt=at;r.history=[...(r.history||[]),{stage,at,note:clean(body?.note,500)}].slice(-60);
    await bucket.put(PRO_PREFIX+r.no+'.json',JSON.stringify(r),{httpMetadata:{contentType:'application/json'}});
    return json({ok:true,record:instructorView(r)});
  }
  if(!m[2]&&method==='DELETE'){await bucket.delete(PRO_PREFIX+r.no+'.json');return json({ok:true,deleted:r.no});}
  return json({ok:false,code:'method_not_allowed'},405);
}
