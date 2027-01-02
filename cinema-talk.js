// CINEMA-TALK-001 (대표 지시 2027-01-02): 에코디영화 나눔 질문마다 쓴 답을 올리는 즉시 모두가 함께 본다.
// 비회원도 쓸 수 있다. 이메일·전화·계정·IP는 저장하지 않고, 본인 확인은 기기에만 있는 코드의 해시로 한다.
// 사전 검토가 없으므로 연락처·링크는 막고, 선교회 게시판 운영자는 누구의 글이든 가릴 수 있다.
const PATH='/api/film-talk';
// 에코디독서(READING-HOME-001)도 같은 원장을 쓴다. 책 나눔은 book- 으로 시작한다.
export const FILM_TALKS=Object.freeze({'mother-and-guest':Object.freeze(['memory','heart','step']),'the-way-home':Object.freeze(['memory','change','step']),'book-ai-progress-poverty':Object.freeze(['life','share','step']),
  // 문화예술 분야별 추천·감상·토론·아이디어(CULTURE-COMMUNITY-001)
  ...Object.fromEntries(['culture','art','photo','cinema','reading','stage','music','publishing'].map(id=>['field-'+id,Object.freeze(['pick','feel','debate','idea'])]))});
const LIST_LIMIT=300,CACHE_MS=2000;
const CONTROL=/[\x00-\x09\x0b-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/;
const PRIVATE=/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:\+?82[\s.-]?)?0?1[016789][\s.-]?\d{3,4}[\s.-]?\d{4}|https?:\/\/|www\./i;
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow, noarchive'}});
const fail=(error,status)=>reply({ok:false,error},status);
export const isFilmTalkPath=sub=>sub===PATH;
export function filmTalkText(value,max){
  const text=typeof value==='string'?value.replace(/\r\n?/g,'\n').normalize('NFC').trim():'';
  return text&&[...text].length<=max&&!CONTROL.test(text)&&!/[<>]/.test(text)?text:'';
}
async function hashOf(request){
  const code=String(request.headers.get('x-ekodi-talk-code')||'');
  if(!/^[a-f0-9]{32}$/.test(code))return '';
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('ekodi-film-talk:'+code));
  return [...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
async function readBody(request){
  if(!/^application\/json\b/i.test(String(request.headers.get('content-type')||''))||Number(request.headers.get('content-length')||0)>4096)return null;
  const raw=await request.text().catch(()=>'');
  if(raw.length>4096)return null;
  try{const value=JSON.parse(raw);return value&&typeof value==='object'&&!Array.isArray(value)?value:null}catch{return null}
}
const READY=new WeakSet(),cache=new WeakMap();
async function ensure(env){
  if(READY.has(env.DB))return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_film_talk (
      id TEXT PRIMARY KEY, film TEXT NOT NULL, question TEXT NOT NULL, nickname TEXT NOT NULL, message TEXT NOT NULL,
      code_hash TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'shown' CHECK(status IN ('shown','hidden')), created_at TEXT NOT NULL)`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_film_talk_list ON ekodi_film_talk(film,status,created_at DESC)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS ekodi_film_talk_hearts (message_id TEXT NOT NULL, code_hash TEXT NOT NULL, PRIMARY KEY(message_id,code_hash))')
  ]);
  READY.add(env.DB);
}
// 모두가 몇 초마다 읽으므로, 같은 서버 안에서는 2초 동안 한 번만 원장을 읽는다.
async function rowsOf(env,film,fresh=false){
  const held=cache.get(env.DB)?.[film];
  if(!fresh&&held&&held.until>Date.now())return held.rows;
  const [talk,hearts]=await env.DB.batch([
    env.DB.prepare("SELECT id,question,nickname,message,code_hash,created_at FROM ekodi_film_talk WHERE film=? AND status='shown' ORDER BY created_at DESC,id DESC LIMIT ?").bind(film,LIST_LIMIT),
    env.DB.prepare("SELECT h.message_id,h.code_hash FROM ekodi_film_talk_hearts h JOIN ekodi_film_talk t ON t.id=h.message_id WHERE t.film=? AND t.status='shown'").bind(film)
  ]);
  const by=new Map();
  for(const h of hearts.results||[])by.set(h.message_id,[...(by.get(h.message_id)||[]),h.code_hash]);
  const rows=(talk.results||[]).map(row=>({...row,hearts:by.get(row.id)||[]}));
  cache.set(env.DB,{...cache.get(env.DB),[film]:{rows,until:Date.now()+CACHE_MS}});
  return rows;
}
const view=(rows,hash)=>rows.map(r=>({id:r.id,question:r.question,nickname:r.nickname,message:r.message,createdAt:r.created_at,hearts:r.hearts.length,hearted:Boolean(hash)&&r.hearts.includes(hash),mine:Boolean(hash)&&r.code_hash===hash}));

export async function handleFilmTalk(request,env,{actor,audit,notify}){
  const method=request.method.toUpperCase(),url=new URL(request.url),film=String(url.searchParams.get('film')||'');
  if(!['GET','POST','DELETE'].includes(method))return fail('method_not_allowed',405);
  if(!Object.hasOwn(FILM_TALKS,film))return fail('film_not_found',404);
  if(method!=='GET'&&request.headers.get('origin')!=='https://ekodi.kr')return fail('origin_not_allowed',403);
  await ensure(env);
  const hash=await hashOf(request);
  // 목록은 누구에게나 같으므로 로그인 확인 없이 읽는다. 운영자 여부는 화면이 따로 물을 때만 확인한다.
  const manager=async()=>{const who=await actor();return who?.authenticated===true&&who.manage===true};
  if(method==='GET'){
    const canHide=url.searchParams.get('manage')==='1'&&request.headers.has('authorization')?await manager():false;
    return reply({ok:true,items:view(await rowsOf(env,film),hash),...(canHide?{canHide:true}:{})});
  }
  if(!hash)return fail('device_code_required',400);
  if(method==='DELETE'){
    const id=String(url.searchParams.get('id')||'');
    if(!/^[-0-9a-f]{36}$/.test(id))return fail('message_not_found',404);
    const row=await env.DB.prepare("SELECT code_hash FROM ekodi_film_talk WHERE id=? AND film=? AND status='shown'").bind(id,film).first();
    if(!row)return fail('message_not_found',404);
    if(row.code_hash===hash)await env.DB.batch([env.DB.prepare('DELETE FROM ekodi_film_talk WHERE id=?').bind(id),env.DB.prepare('DELETE FROM ekodi_film_talk_hearts WHERE message_id=?').bind(id)]);
    else{
      if(!await manager())return fail('forbidden',403);
      await env.DB.prepare("UPDATE ekodi_film_talk SET status='hidden' WHERE id=?").bind(id).run();
      await audit('film.talk.hide',id,{film});
    }
    return reply({ok:true,items:view(await rowsOf(env,film,true),hash)});
  }
  const body=await readBody(request);
  if(!body||body.website)return fail('invalid_request',400);
  if(typeof body.heart==='string'){
    const on=body.on===true;
    if(on)await env.DB.prepare("INSERT OR IGNORE INTO ekodi_film_talk_hearts(message_id,code_hash) SELECT id,? FROM ekodi_film_talk WHERE id=? AND film=? AND status='shown'").bind(hash,body.heart,film).run();
    else await env.DB.prepare('DELETE FROM ekodi_film_talk_hearts WHERE message_id=? AND code_hash=?').bind(body.heart,hash).run();
    return reply({ok:true,items:view(await rowsOf(env,film,true),hash)});
  }
  if(!FILM_TALKS[film].includes(body.question))return fail('question_not_found',400);
  const nickname=filmTalkText(body.nickname,20),message=filmTalkText(body.message,500);
  if(!nickname||nickname.includes('\n'))return fail('invalid_nickname',400);
  if(!message)return fail('invalid_message',400);
  if(PRIVATE.test(nickname+'\n'+message))return fail('private_text',400);
  const now=new Date(),recent=new Date(now.getTime()-600000).toISOString();
  // 한 문장으로 도배와 중복 전송을 막는다.
  const result=await env.DB.prepare(`INSERT INTO ekodi_film_talk(id,film,question,nickname,message,code_hash,status,created_at)
    SELECT ?,?,?,?,?,?,'shown',?
    WHERE (SELECT COUNT(*) FROM ekodi_film_talk WHERE film=? AND created_at>=?)<200
      AND (SELECT COUNT(*) FROM ekodi_film_talk WHERE film=? AND code_hash=? AND created_at>=?)<12
      AND NOT EXISTS(SELECT 1 FROM ekodi_film_talk WHERE film=? AND question=? AND code_hash=? AND message=? AND created_at>=?)`)
    .bind(crypto.randomUUID(),film,body.question,nickname,message,hash,now.toISOString(),film,recent,film,hash,recent,film,body.question,hash,message,recent).run();
  const items=view(await rowsOf(env,film,true),hash);
  if(result.meta?.changes!==1&&!items.some(i=>i.mine&&i.question===body.question&&i.message===message))return fail('submission_limit',429);
  // 아이디어가 오면 운영자에게 알린다. 같은 분야는 10분에 한 번만 알려 알림이 쌓이지 않게 한다.
  if(notify&&body.question==='idea'&&result.meta?.changes===1&&items.filter(i=>i.question==='idea'&&i.createdAt>=recent).length===1)await notify(film.replace('field-',''),message);
  return reply({ok:true,items},201);
}
