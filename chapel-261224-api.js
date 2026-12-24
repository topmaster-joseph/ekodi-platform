// 정명여고 채플(2026-12-24) 원고·발표 화면 연동. 설교자 본인 계정만 원고를 열고, 공개 화면에는 슬라이드 문구만 나간다.
// 2026-12-23 구조 변경: 에코디의 Google 연결은 drive.file 범위라 에코디가 직접 만든 문서만 읽을 수 있다. 예전 방식(다른 계정이
// 만든 문서 두 개를 이름으로 찾기)은 어떤 로그인으로도 열릴 수 없었다. 이제 원고를 한 번 넣으면 에코디가 비공개 구글 문서를
// 만들고 그 문서와 양방향으로 맞춘다. 구글이 응답하지 않으면 비공개 예비본(R2)으로 연다.
// No manuscript, account address, document ID or credential in this public repository or in public state.
import {chapelDeck} from './chapel-261224-page.js';
import {cleanVerse} from './chapel-scripture.js';
export const CHAPEL_OWNERS=['617c4884914e3b0cf6daf086efcbb6c50212f949e5480642c417853e4a2447dc','c36638897664ace566dd30af3612ec7fa5a0731d063be350b7a62be3487134ca'];
const root='church/chapel/20261224/';
export const CHAPEL_RECORD='church-chapel-261224-manuscript';
export const CHAPEL_TITLE='261224 정명여고 성탄 채플 원고 (정찬균 목사) — 에코디 연동 원본';
const COUNT=12;
export const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'private,no-store'}});
export const normalize=t=>String(t??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/[\u000b\u2028\u2029]/g,'\n').replace(/\u00a0/g,' ').replace(/[ \t]+$/gm,'').replace(/\n{3,}/g,'\n\n').trim();
const HEAD=/^\d{2}[ \t]+\d+:\d\d(?=[ \t])[^\n]*$/gm;
// Twelve "NN  m:ss  제목" sections, in order. Anything from 「설교자 참고 자료」 on stays in the document but is not a section.
export function parseManuscript(raw){
 const text=normalize(raw),tail=text.search(/^설교자 참고 자료/m),end=tail<0?text.length:tail;
 const heads=[...text.slice(0,end).matchAll(HEAD)];
 if(heads.length!==COUNT||heads.some((m,i)=>Number(m[0].slice(0,2))!==i+1))return null;
 const rows=heads.map((m,i)=>{
  const start=m.index+m[0].length,stop=heads[i+1]?.index??end;
  return {heading:m[0],script:text.slice(start,stop).trim(),start,stop};
 });
 return rows.every(r=>r.script)?{text,rows}:null;
}
// 「설교자 참고 자료」 뒤의 출처·근거 링크. 설교자에게만 원고와 따로 보여 주고 공개 화면에는 보내지 않는다.
export function manuscriptNotes(text){
 const m=/^설교자 참고 자료[^\n]*\n?/m.exec(text);
 return m?text.slice(m.index+m[0].length).trim():'';
}
export function replaceScript(parsed,index,script){
 const next=normalize(script),row=parsed.rows[index];
 if(!row||!next||next.length>=5000||next.match(HEAD)||/^설교자 참고 자료/m.test(next))return null;
 return normalize(parsed.text.slice(0,row.start)+'\n'+next+'\n\n'+parsed.text.slice(row.stop));
}
const validFields=(fields,current)=>Array.isArray(fields)&&fields.length===current.length&&fields.every(t=>typeof t==='string'&&t.trim()&&t.length<220&&t.split('\n').length<=5);
const failCode=e=>String(e?.message||'').split(':')[0].replace(/[^A-Za-z0-9_]/g,'').slice(0,80)||'GOOGLE_UNAVAILABLE';

export async function chapel(req,path,env,auth,docs,live=async()=>null){
 const bucket=env.R2_BUCKET;
 const read=async name=>(await bucket.get(root+name))?.json();
 const put=(name,v)=>bucket.put(root+name,JSON.stringify(v));
 try{
  if(path==='public'&&req.method==='GET'){
   const cursor=await read('cursor')||{index:0,rev:0};
   return reply({index:cursor.index,rev:cursor.rev,qr:cursor.qr===true,verse:cursor.verse||null,deck:await read('deck')||null});
  }
  if(!req.headers.get('authorization')?.startsWith('Bearer '))return reply({error:'로그인이 필요합니다.',code:'LOGIN_REQUIRED'},401);
  let user;
  try{user=await auth()}catch(e){
   if(e?.status===401||e?.status===403)return reply({error:'로그인이 만료되었습니다. 다시 로그인해 주세요.',code:'LOGIN_REQUIRED'},401);
   return reply({error:'로그인 확인 서버가 응답하지 않습니다. 잠시 후 다시 시도해 주세요.',code:'AUTH_UNAVAILABLE'},503);
  }
  if(!user?.email_confirmed_at||!user.id||!CHAPEL_OWNERS.includes(await digest(String(user.email||'').toLowerCase())))return reply({error:'설교자 계정이 아닙니다. 목사님 계정으로 다시 로그인해 주세요.',code:'PREACHER_ONLY'},403);
  if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return reply({},405);
  const input=await req.json();
  if(path==='session')return reply({ok:true});
  const i=input.index;
  if(path!=='import'&&(!Number.isInteger(i)||i<0||i>=COUNT))return reply({},400);
  if(path==='move'){
   const cursor={index:i,rev:Date.now(),qr:input.qr===true,verse:cleanVerse(input.verse)};
   await put('cursor',cursor);
   // 실시간 방이 응답하지 않아도 저장은 끝났으므로 화면들은 느린 확인 방식으로 따라온다.
   let viewers=null;
   try{viewers=await live({...cursor,deck:await read('deck')||null})}catch(e){console.error('Chapel live push failed',failCode(e))}
   return reply({ok:true,viewers});
  }
  if(!['open','save','import'].includes(path))return reply({},404);

  const deck=await read('deck')||chapelDeck;
  const google=d=>({docUrl:/^[A-Za-z0-9_-]{8,200}$/.test(String(d?.id||''))?'https://docs.google.com/document/d/'+d.id+'/edit':''});
  // The known document first (Drive search can lag right after creation), then the search by record type.
  async function current(copy,seed){
   if(copy?.docId){try{return await docs.read(copy.docId)}catch(e){console.warn('Chapel document reread failed',failCode(e))}}
   return docs.ensure(seed);
  }
  // copy.pending: the web copy is newer than (or not yet in) the Google document and must be written there first.
  async function push(copy){
   let d=await current(copy,copy.text);
   if(normalize(d.text)!==copy.text){await docs.write(d.id,copy.text);d=await docs.read(d.id);}
   const parsed=parseManuscript(d.text);
   if(!parsed)throw Error('CHAPEL_DOC_FORMAT');
   await put('manuscript',{text:parsed.text,docId:d.id,pending:false});
   return {parsed,source:'google',...google(d)};
  }
  async function fallback(copy,e){
   const code=failCode(e);console.error('Chapel Google sync failed',code);
   return {parsed:parseManuscript(copy.text),source:'copy',code,...google({id:copy.docId})};
  }
  async function load(){
   const copy=await read('manuscript');
   if(copy?.pending){try{return await push(copy)}catch(e){return fallback(copy,e)}}
   try{
    const d=await current(copy,''),parsed=parseManuscript(d.text);
    if(!parsed)throw Error('CHAPEL_DOC_FORMAT');
    if(copy?.text!==parsed.text||copy?.docId!==d.id)await put('manuscript',{text:parsed.text,docId:d.id,pending:false});
    return {parsed,source:'google',...google(d)};
   }catch(e){
    if(!copy)return failCode(e)==='CANONICAL_STORAGE_DOC_NOT_CREATED'?null:{missing:true,code:failCode(e)};
    if(failCode(e)==='CANONICAL_STORAGE_DOC_NOT_CREATED'){try{return await push(copy)}catch(again){return fallback(copy,again)}}
    return fallback(copy,e);
   }
  }
  const answer=async(s,fields=deck)=>reply({rev:await digest(s.parsed.text),source:s.source,code:s.code||'',docUrl:s.docUrl||'',notes:manuscriptNotes(s.parsed.text),rows:s.parsed.rows.map(({heading,script},j)=>({heading,script,fields:fields[j]}))});

  if(path==='import'){
   if(typeof input.text!=='string'||input.text.length>200000)return reply({error:'원고를 읽을 수 없습니다.',code:'CHAPEL_FORMAT'},400);
   const parsed=parseManuscript(input.text);
   if(!parsed)return reply({error:'원고 12장을 모두 찾지 못했습니다. 「01  0:00 …」부터 「12 …」까지 문서 전체를 복사해 넣어 주세요.',code:'CHAPEL_FORMAT'},400);
   const old=await read('manuscript');
   const copy={text:parsed.text,docId:old?.docId||'',pending:true};
   await put('manuscript',copy);
   let s;try{s=await push(copy)}catch(e){s=await fallback(copy,e)}
   if(!await read('deck'))await put('deck',deck);
   return answer(s);
  }
  const now=await load();
  if(!now||now.missing)return reply({needsImport:true,code:now?.code||''});
  if(path==='open')return answer(now);

  if(input.rev!==await digest(now.parsed.text))return reply({error:'그 사이 원본이 바뀌었습니다. 작성 중인 내용을 복사해 두고 「다시 읽기」를 눌러 주세요.',code:'CHAPEL_CONFLICT'},409);
  if(!validFields(input.fields,deck[i]))return reply({error:'화면 문구가 비었거나 너무 깁니다.',code:'CHAPEL_FIELDS'},400);
  let saved=now;
  if(normalize(input.script)!==now.parsed.rows[i].script){
   const text=replaceScript(now.parsed,i,input.script);
   if(!text||!parseManuscript(text))return reply({error:'원고가 비었거나 장 제목 형식(「03  2:00 …」)이 들어 있어 저장하지 않았습니다.',code:'CHAPEL_SCRIPT'},400);
   const copy={text,docId:(await read('manuscript'))?.docId||'',pending:true};
   await put('manuscript',copy);
   try{saved=await push(copy)}catch(e){saved=await fallback(copy,e)}
  }
  const next=deck.map((f,j)=>j===i?input.fields.map(t=>t.trim()):f);
  if(JSON.stringify(next)!==JSON.stringify(deck))await put('deck',next);
  return answer(saved,next);
 }catch(e){
  console.error('Chapel request failed',path,failCode(e));
  return reply({error:'원고 저장소가 응답하지 않습니다. 잠시 후 다시 시도해 주세요.',code:'CHAPEL_UNAVAILABLE'},502);
 }
}
