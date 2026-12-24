// 2026 성탄축하예배 진행 화면 서버: 순서지·성탄메시지 원본을 읽어 화면을 만들고, 진행자가 넘기면 모든 화면에 보낸다.
// 원고(성탄메시지)는 채플과 같은 설교자(최고관리자) 계정에만 내려가고, 공개 응답에는 지금 화면의 문구만 나간다.
import {loadOrderSheets} from './christmas-2026-order-sheets.js';
import {CHRISTMAS_MESSAGE_RECORD,CHRISTMAS_MESSAGE_TITLE,messageBlocks} from './christmas-2026-message.js';
import {ensureCanonicalGoogleDoc} from './canonical-drive-writer.js';
import {CHAPEL_OWNERS,digest} from './chapel-261224-api.js';
import {buildGroups,buildSlides,groupFields,openingState,publicState,validImage,worshipSheet} from './christmas-261225-deck.js';
const root='church/christmas/20261225/';
const MAX_IMAGE=6*1024*1024,LIMITS={kicker:120,title:120,body:4000,foot:300,script:20000};
const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'private,no-store'}});
const failCode=e=>String(e?.message||'').split(':')[0].replace(/[^A-Za-z0-9_]/g,'').slice(0,80)||'UNAVAILABLE';
// Same private document as the 「성탄메시지」 tab; this module only reads it (empty text never creates one).
export const christmasSources=env=>({
 sheets:()=>loadOrderSheets(),
 message:()=>ensureCanonicalGoogleDoc(env,{storageRoute:'church',recordType:CHRISTMAS_MESSAGE_RECORD,title:CHRISTMAS_MESSAGE_TITLE,sourceModuleId:'christmas-2026-message',text:''}),
});
export async function christmasWorship(req,path,env,auth,sources,live=async()=>null){
 const bucket=env.R2_BUCKET;
 const read=async name=>(await bucket.get(root+name))?.json();
 const put=(name,v)=>bucket.put(root+name,JSON.stringify(v));
 try{
  if(path==='public'&&req.method==='GET')return reply(await read('state')||openingState());
  // 올린 그림: 화면을 보는 누구나 받아야 하므로 공개하되, 내용 해시를 알아야만 열린다(목록은 없다).
  if(req.method==='GET'&&/^image\/[0-9a-f]{64}$/.test(path)){
   const file=await bucket.get(root+path);
   return file?new Response(await file.arrayBuffer(),{headers:{'content-type':'image/jpeg','cache-control':'public,max-age=604800,immutable','x-content-type-options':'nosniff'}}):reply({},404);
  }
  if(!req.headers.get('authorization')?.startsWith('Bearer '))return reply({error:'로그인이 필요합니다.',code:'LOGIN_REQUIRED'},401);
  let user;
  try{user=await auth()}catch(e){
   if(e?.status===401||e?.status===403)return reply({error:'로그인이 만료되었습니다. 다시 로그인해 주세요.',code:'LOGIN_REQUIRED'},401);
   return reply({error:'로그인 확인 서버가 응답하지 않습니다. 잠시 후 다시 시도해 주세요.',code:'AUTH_UNAVAILABLE'},503);
  }
  if(!user?.email_confirmed_at||!user.id||!CHAPEL_OWNERS.includes(await digest(String(user.email||'').toLowerCase())))return reply({error:'진행자 계정이 아닙니다. 목사님 계정으로 다시 로그인해 주세요.',code:'PREACHER_ONLY'},403);
  if(path==='image'&&req.method==='POST'&&req.headers.get('content-type')==='image/jpeg'){
   if(Number(req.headers.get('content-length')||0)>MAX_IMAGE)return reply({error:'이미지가 너무 큽니다.',code:'IMAGE_SIZE'},413);
   const bytes=new Uint8Array(await req.arrayBuffer());
   if(!bytes.length||bytes.length>MAX_IMAGE||bytes[0]!==0xff||bytes[1]!==0xd8||bytes[2]!==0xff)return reply({error:'이미지를 읽지 못했습니다.',code:'IMAGE_FORMAT'},400);
   const id=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
   await bucket.put(root+'image/'+id,bytes,{httpMetadata:{contentType:'image/jpeg'}});
   return reply({name:'u-'+id});
  }
  if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return reply({},405);
  const input=await req.json();
  async function answer(source,code=''){
   const edits=await read('edits')||{},slides=buildSlides(source,edits),rev=await digest(JSON.stringify([slides,source.sheet.rows]));
   const old=await read('deck');
   if(old?.rev!==rev)await put('deck',{rev,slides,sheet:source.sheet});
   return reply({rev,slides,code,docUrl:/^[A-Za-z0-9_-]{8,200}$/.test(String(source.docId||''))?'https://docs.google.com/document/d/'+source.docId+'/edit':'',sheetSource:source.sheet.source||'builtin'});
  }
  if(path==='open'){
   const old=await read('source');
   const [sheet,doc]=await Promise.all([sources.sheets().then(worshipSheet),sources.message().catch(e=>({error:failCode(e)}))]);
   const blocks=doc.error?[]:messageBlocks(doc.text),fresh=blocks.length>0;
   // 구글이 응답하지 않으면 마지막으로 읽은 비공개 사본으로 연다. 예배는 멈추지 않는다.
   const source={sheet,blocks:fresh?blocks:old?.blocks||[],docId:fresh?doc.id:old?.docId||''};
   if(JSON.stringify(source)!==JSON.stringify(old))await put('source',source);
   return answer(source,fresh?'':doc.error||'MESSAGE_EMPTY');
  }
  if(path==='move'){
   const deck=await read('deck');
   if(!deck||input.rev!==deck.rev)return reply({error:'그 사이 원본이나 화면 문구가 바뀌었습니다. 다시 읽습니다.',code:'DECK_CHANGED'},409);
   if(!Number.isInteger(input.index)||input.index<0||input.index>=deck.slides.length)return reply({},400);
   const state=publicState(deck.slides,input.index,deck.sheet,{qr:input.qr===true,rev:Date.now()});
   await put('state',state);
   let viewers=null;
   try{viewers=await live(state)}catch(e){console.error('Christmas live push failed',failCode(e))}
   return reply({ok:true,viewers});
  }
  if(path==='save'){
   const source=await read('source'),deck=await read('deck');
   if(!source||!deck||input.rev!==deck.rev)return reply({error:'그 사이 원본이 바뀌었습니다. 작성 중인 문구를 복사해 두고 「원본 다시 읽기」를 눌러 주세요.',code:'DECK_CHANGED'},409);
   if(!deck.slides.some(s=>s.key===input.key))return reply({},400);
   const edits=await read('edits')||{};
   if(input.reset===true)delete edits[input.key];
   else{
    const base=groupFields(buildGroups(source).find(g=>g.key===input.key)),next={...edits[input.key]};
    for(const [name,max] of Object.entries(LIMITS)){
     if(input[name]===undefined)continue;
     const value=String(input[name]).replace(/\r\n?/g,'\n').trim();
     if(value.length>max||(name==='title'&&!value))return reply({error:'제목이 비었거나 문구가 너무 깁니다.',code:'FIELDS'},400);
     next[name]=value;
    }
    for(const name of ['images','extra']){
     if(input[name]===undefined)continue;
     if(!Array.isArray(input[name])||input[name].length>12||!input[name].every(validImage))return reply({error:'이미지는 한 순서에 12장까지 넣을 수 있습니다.',code:'IMAGES'},400);
     next[name]=input[name];
    }
    if(input.full!==undefined)next.full=input.full===true;
    // 원본과 같은 칸은 저장하지 않는다. 그래야 순서지·성탄메시지 원본을 고쳤을 때 그 칸은 계속 따라간다.
    for(const name of Object.keys(next))if(JSON.stringify(next[name])===JSON.stringify(base[name]))delete next[name];
    if(Object.keys(next).length)edits[input.key]=next;else delete edits[input.key];
   }
   await put('edits',edits);
   return answer(source);
  }
  return reply({},404);
 }catch(e){
  console.error('Christmas worship request failed',path,failCode(e));
  return reply({error:'저장소가 응답하지 않습니다. 잠시 후 다시 시도해 주세요.',code:'WORSHIP_UNAVAILABLE'},502);
 }
}
