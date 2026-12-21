// One chapel, two fixed Google originals. No manuscript, resource URL or credential in public state.
const owner='617c4884914e3b0cf6daf086efcbb6c50212f949e5480642c417853e4a2447dc';
const approved=['66daa29b6b09f009005ba01bab05a5e1dc8dad23954a684f052342bde9782acf','2befa501db3831b446075584a5c52600fd6bcb6315b03ec7bb10640e71994b5a'];
const root='church/chapel/20261224/';
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'private,no-store'}});
const textOf=x=>(x||[]).map(e=>e.textRun?.content||'').join('').replace(/\n$/,'');
function check(ok){if(!ok)throw Error('문서 구성이나 권한을 확인하세요.')}
export function extract(doc,ppt){
 const rows=doc.body.content.filter(x=>x.paragraph).map(x=>({...x,t:textOf(x.paragraph.elements)}));
 const starts=rows.flatMap((x,i)=>/^\d{2}\s+\d+:\d\d\s/.test(x.t)?[i]:[]);
 check(starts.length===12&&ppt.slides.length===12);
 starts.push(rows.findIndex(x=>x.t.trim()==='설교자 참고 자료'));
 return ppt.slides.map((s,i)=>{
  const a=starts[i],b=starts[i+1],heading=rows[a].t;
  check(+heading.slice(0,2)===i+1&&b>a+1&&s.objectId===(i?'chapel_'+i:'p'));
  let last=b-1;while(last>a&&!rows[last].t.trim())last--;
  check(last>a);
  const range={startIndex:rows[a+1].startIndex,endIndex:rows[last].endIndex-1};
  const script=rows.slice(a+1,last+1).map(x=>x.t).join('\n');
  const notes=s.slideProperties.notesPage,nid=notes.notesProperties.speakerNotesObjectId;
  const note=textOf(notes.pageElements.find(e=>e.objectId===nid)?.shape.text.textElements);
  const fields=s.pageElements.filter(e=>['a','b','c'].some(k=>e.objectId==='words_'+i+k)).map(e=>({id:e.objectId,value:textOf(e.shape.text.textElements)})).sort((a,b)=>a.id.localeCompare(b.id));
  check(fields.length&&fields[0].id==='words_'+i+'a'&&note.startsWith(heading));
  return {heading,script,range,fields,nid,note};
 });
}
export function changes(row,input){
 const docs=[],slides=[];
 const replace=(id,t)=>slides.push({deleteText:{objectId:id,textRange:{type:'ALL'}}},{insertText:{objectId:id,text:t,insertionIndex:0}});
 check(typeof input.script==='string'&&input.script.trim()&&input.script.length<5000&&!/^(?:\d\d\s+\d+:\d\d\s|설교자 참고 자료)/m.test(input.script));
 check(Array.isArray(input.fields)&&input.fields.length===row.fields.length);
 row.fields.forEach(({id,value},j)=>{
  const t=input.fields[j];check(typeof t==='string'&&t.trim()&&t.length<220&&t.split('\n').length<=5);
  if(value!==t)replace(id,t);
 });
 if(row.script!==input.script){
  const before=row.heading+'\n'+row.script;
  const already=row.note.startsWith(row.heading+'\n'+input.script)&&!row.note.startsWith(before);
  check(already||row.note.startsWith(before));
  docs.push({deleteContentRange:{range:row.range}},{insertText:{location:{index:row.range.startIndex},text:input.script}});
  if(!already)replace(row.nid,row.heading+'\n'+input.script+row.note.slice(before.length));
 }
 return {docs,slides};
}
export const project=rows=>rows.map(r=>r.fields.map(f=>f.value));
export async function chapel(req,path,env,auth,connection){
 const bucket=env.R2_BUCKET;
 const read=async name=>(await bucket.get(root+name))?.json();
 const put=(name,v)=>bucket.put(root+name,JSON.stringify(v));
 try{
  if(path==='public'&&req.method==='GET'){
   const cursor=await read('cursor')||{index:0,rev:0};
   return reply({index:cursor.index,rev:cursor.rev,deck:await read('deck')||null});
  }
  if(!req.headers.get('authorization')?.startsWith('Bearer '))return reply({},401);
  const user=await auth().catch(()=>null);
  if(!user?.email_confirmed_at||!user.id||await digest(user.email.toLowerCase())!==owner)return reply({},403);
  if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return reply({},405);
  const input=await req.json();
  const i=input.index;
  if(!Number.isInteger(i)||i<0||i>=12)return reply({},400);
  if(path==='session')return reply({ok:true});
  if(path==='move'){
   await put('cursor',{index:i,rev:Date.now()});return reply({ok:true});
  }
  if(!['open','save'].includes(path))return reply({},404);
  const {access,find}=await connection();
  const files=await find();
  const ids=[];
  for(const f of files){
   const j=approved.indexOf(await digest(f.id));
   if(j>=0&&f.ownedByMe===true&&f.owners?.some(o=>o.emailAddress?.toLowerCase()===user.email.toLowerCase()))ids[j]=f.id;
  }
  check(ids[0]&&ids[1]);
  async function google(j,requests,rev){
   const base=j?'https://slides.googleapis.com/v1/presentations/':'https://docs.googleapis.com/v1/documents/';
   const res=await fetch(base+ids[j]+(requests?':batchUpdate':''),{method:requests?'POST':'GET',headers:{authorization:'Bearer '+access,'content-type':'application/json'},body:requests?JSON.stringify({requests,writeControl:{requiredRevisionId:rev}}):undefined});
   if(!res.ok)throw Error('Google '+res.status);
   return res.json();
  }
  async function load(){
   const [d,p]=await Promise.all([google(0),google(1)]);
   check(d.revisionId&&p.revisionId);
   return {rows:extract(d,p),d:d.revisionId,p:p.revisionId};
  }
  let snap=await load();
  if(path==='save'){
   if(input.d!==snap.d||input.p!==snap.p)return reply({error:'원본이 변경되었습니다. 작성 중인 내용을 복사한 뒤 다시 열어 주세요.'},409);
   const diff=changes(snap.rows[i],input);
   // Notes and public text are atomic in Slides. Retain drafts on partial failure.
   if(diff.slides.length)await google(1,diff.slides,snap.p);
   try{if(diff.docs.length)await google(0,diff.docs,snap.d)}
   catch{
    return reply({error:'Slides 저장 후 문서 저장 실패. 원고 초안을 보관하고 두 원본을 확인하세요.'},409);
   }
   snap=await load();
   check(snap.rows[i].script===input.script&&snap.rows[i].note.startsWith(snap.rows[i].heading+'\n'+input.script)&&snap.rows[i].fields.every((f,j)=>f.value===input.fields[j]));
  }
  await put('deck',project(snap.rows));
  return reply({d:snap.d,p:snap.p,rows:snap.rows.map(({heading,script,fields})=>({heading,script,fields:fields.map(f=>f.value)}))});
 }catch(e){
  return reply({error:/^Google (401|403|404)$/.test(e.message)?'Google 원본 두 파일의 연결 및 편집 권한을 확인하세요.':'동기화 확인 실패. 두 원본과 연결 상태를 확인하세요.'},502);
 }
}
