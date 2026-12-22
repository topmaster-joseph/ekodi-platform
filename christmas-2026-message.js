// 2026 성탄메시지 — super-admin-only tab on /church|/mission/christmas/2026.
// Owner request 2026-12-22: 예배 순서지의 「말씀」~「이번 주 실천」을 별도 탭으로 빼고 최고관리자만 보게, 원본과 연동.
// The message text lives ONLY in a private Google Doc (EKODI shared drive › 02_CHURCH, not link-shared).
// It is never in this public repository, the page HTML or a static asset; the server reads the doc on
// each request, after the central is_platform_admin() check passes for the caller's own session.
// 2026-12-22: EKODI's Google connection is drive.file — it can read only documents it created itself. So EKODI
// creates the original once (first super-admin visit) and finds it afterwards by record type.
export const CHRISTMAS_MESSAGE_RECORD='church-christmas-message-2026';
export const CHRISTMAS_MESSAGE_TITLE='2026 성탄메시지 (정찬균 목사) — 에코디 연동 원본';
// First text only: the outline as it stood on the order sheet in this fixed, already published revision.
export const CHRISTMAS_MESSAGE_SEED_URL='https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/f2ebfb22ccf557ec9d1b4bc6f2c537f879e828e5/christmas-2026-order-word.js';
export function messageSeed(source){
 const all=String(source||''),at=all.indexOf('message:Object.freeze({');if(at<0)return '';
 const s=all.slice(at),one=k=>(s.match(new RegExp('\\b'+k+":'([^']*)'"))||[])[1]||'';
 const list=k=>{const m=s.match(new RegExp('\\b'+k+':Object\\.freeze\\(\\[([\\s\\S]*?)\\]\\s*\\)'));return m?[...m[1].matchAll(/'([^']*)'/g)].map(x=>x[1]):[];};
 const start=s.indexOf('points:Object.freeze(['),end=s.indexOf('insight:');
 const points=start<0||end<start?[]:[...s.slice(start,end).matchAll(/\['([^']*)','([^']*)','([^']*)'\]/g)].map(m=>m.slice(1));
 const insight=list('insight'),meditation=list('meditation'),practice=list('practice'),title=one('title'),thesis=one('thesis');
 if(!title||!thesis||!points.length||!insight.length||!meditation.length||!practice.length)return '';
 const bullets=a=>a.map(x=>'· '+x);
 return ['말씀 「'+title+'」',one('text')+' · '+one('preacher'),'',thesis,'','■ 말씀 나눔',...points.flatMap(([h,ref,b],i)=>['',(i+1)+'. '+h+' ('+ref+')',b]),'','■ 오늘의 시대 앞에서',...bullets(insight),'','■ 묵상 질문',...bullets(meditation),'','■ 이번 주 실천',...bullets(practice)].join('\n');
}
export const CHRISTMAS_MESSAGE_API='/ekodimission/api/christmas/2026/message';
export function renderMessageTab(english=false){return '<a href="#christmas-message" data-christmas-tab="christmas-message" data-christmas-message-tab hidden>'+(english?'Christmas message':'성탄메시지')+'</a>';}
export function renderMessagePanel(english=false){
 const t=(ko,en)=>english?en:ko;
 return '<section class="services christmas-message-panel" id="christmas-message" data-christmas-panel aria-label="'+t('성탄메시지','Christmas message')+'">'+
  '<div class="section-heading"><h2>'+t('성탄메시지','Christmas message')+'</h2><p data-christmas-message-status role="status" aria-live="polite">'+t('최고관리자 전용입니다. 최고관리자 계정으로 로그인하면 보입니다.','Super admin only. Sign in with a super admin account.')+'</p></div>'+
  '<div class="christmas-message-size" data-christmas-message-size role="group" aria-label="'+t('글자 크기','Text size')+'" hidden><span>'+t('글자 크기','Text size')+'</span><button type="button" data-size="-2" aria-label="'+t('글자 작게','Smaller text')+'">가−</button><output data-christmas-message-size-value></output><button type="button" data-size="2" aria-label="'+t('글자 크게','Larger text')+'">가+</button><button type="button" data-size="0">'+t('기본','Reset')+'</button></div>'+
  '<article class="christmas-message-body" id="christmas-message-body" data-christmas-message-body hidden></article>'+
  '<div class="christmas-order-actions" data-christmas-message-actions hidden><button type="button" class="button primary" data-christmas-message-print>'+t('메시지 인쇄','Print')+'</button><button type="button" class="button secondary" data-christmas-message-reload>'+t('원본 다시 불러오기','Reload original')+'</button><a class="button secondary" data-christmas-message-doc target="_blank" rel="noopener">'+t('원본 수정 (구글 문서)','Edit original (Google Docs)')+'</a></div></section>';
}
// Plain-text export → display blocks. No fixed structure is required, so any edit to the original shows up.
export function messageBlocks(text){
 const out=[];
 for(const raw of String(text||'').replace(/^\uFEFF/,'').split(/\r?\n/)){
  const t=raw.replace(/\s+/g,' ').trim();if(!t)continue;
  if(!out.length)out.push({k:'title',t});
  else if(/^■\s*\S/.test(t))out.push({k:'h',t:t.replace(/^■\s*/,'')});
  else if(/^[*•·●-]\s+\S/.test(t))out.push({k:'li',t:t.replace(/^[*•·●-]\s+/,'')});
  else if(/^\d{1,2}\.\s+\S/.test(t))out.push({k:'point',t});
  else out.push({k:'p',t});
 }
 return out.slice(0,400);
}
export async function routeChristmasMessage(request,env,{fetchImpl=fetch}={}){
 const respond=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-robots-tag':'noindex, nofollow, noarchive','x-content-type-options':'nosniff',vary:'authorization'}});
 if(request.method!=='GET')return respond({ok:false,error:'method_not_allowed'},405);
 const authorization=String(request.headers.get('authorization')||'');
 if(!/^Bearer [^\s]{20,}$/i.test(authorization))return respond({ok:false,error:'authentication_required'},401);
 if(!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY||!env.STORAGE?.fetch)return respond({ok:false,error:'message_unavailable'},503);
 let admin;
 try{
  const r=await fetchImpl(env.SUPABASE_URL+'/rest/v1/rpc/is_platform_admin',{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,authorization,'content-type':'application/json'},body:'{}'});
  if(r.status===401)return respond({ok:false,error:'authentication_required'},401);
  if(!r.ok)return respond({ok:false,error:r.status===403?'admin_required':'message_unavailable'},r.status===403?403:503);
  admin=await r.json();
 }catch{return respond({ok:false,error:'message_unavailable'},503);}
 if(admin!==true)return respond({ok:false,error:'admin_required'},403);
 try{
  const ensure=async text=>{const r=await env.STORAGE.fetch(new Request('https://storage.internal/api/storage/v1/docs/ensure',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({storageRoute:'church',recordType:CHRISTMAS_MESSAGE_RECORD,title:CHRISTMAS_MESSAGE_TITLE,sourceModuleId:'christmas-2026-message',text})}));return {r,d:await r.json().catch(()=>null)};};
  let {r,d}=await ensure('');
  if(d?.code==='CANONICAL_STORAGE_DOC_NOT_CREATED'){
   const src=await fetchImpl(CHRISTMAS_MESSAGE_SEED_URL,{signal:AbortSignal.timeout(8000)});const seed=src.ok?messageSeed(await src.text()):'';
   if(!seed)return respond({ok:false,error:'original_unavailable',code:'MESSAGE_SEED_UNAVAILABLE'},502);
   ({r,d}=await ensure(seed));
  }
  const blocks=r.ok&&d?.ok===true?messageBlocks(d.text):[];
  if(!blocks.length)return respond({ok:false,error:'original_unavailable',code:String(d?.code||'').replace(/[^A-Za-z0-9_]/g,'').slice(0,80)},502);
  return respond({ok:true,blocks,modifiedTime:String(d.modifiedTime||''),docUrl:/^[A-Za-z0-9_-]{8,200}$/.test(String(d.id||''))?'https://docs.google.com/document/d/'+d.id+'/edit':''});
 }catch{return respond({ok:false,error:'original_unavailable'},502);}
}
