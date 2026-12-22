const base='/ekodichurch/chapel/261224/';
export const chapelDeck=[["너도 사진에 있어야지","목포정명여자고등학교 성탄 채플   2026. 12. 24.","누가복음 2장 8~14절"],["단체사진을 받으면\n누구부터 찾나요?"],["“잠깐, 찍어 준 애는\n어디 있어?”"],["AI로 사진에 넣어 주면\n그날 함께한 걸까요?"],["그날 밤, 목자들은\n들에서 양을 지켰습니다","누가복음 2장 8~10절"],["오늘 다윗의 동네에\n너희를 위하여 구주가 나셨으니\n곧 그리스도 주시니라","누가복음 2장 11절   개역개정"],["너희를 위하여"],["구주를 찾는 표적은\n구유에 누운 아기였습니다","누가복음 2장 12~14절"],["예수님은 우리 죄를 위해\n십자가에서 죽으시고\n다시 살아나셨습니다","고린도전서 15장 3~4절"],["정명의 선배들은 목포 거리에서\n대한독립만세를 외쳤습니다","1919년 4월 8일"],["“나 지금 매점 가는데,\n같이 갈래?”"],["너도 사진에 있어야지","메리 크리스마스, 정명 가족 여러분","오늘 너희를 위하여 구주가 나셨습니다"]];
const client=String.raw`function start(initial){
 const api='/storage/api/control/storage/google/chapel-261224/';
 const $=id=>document.getElementById(id);
 const host=!!$('script');
 const SESSION='sb-renzehysxirjilvdxacv-auth-token',AUTH='https://renzehysxirjilvdxacv.supabase.co/auth/v1/',KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
 let snapshot,offline=false,index=0,busy=false,dirty=false,deck=initial,rev=-1;
 const problem=(message,code)=>Object.assign(Error(message),{code});
 // 에코디 통합 로그인 세션: 저장된 로그인 → 만료 직전 자동 연장 → 없으면 로그인 버튼.
 function saved(){try{const v=JSON.parse(localStorage.getItem(SESSION)||'null');const s=v?.currentSession||v?.session||v;return s?.access_token?s:null}catch{return null}}
 async function exchange(path,data){
  const res=await fetch(AUTH+path,{method:'POST',headers:{apikey:KEY,'content-type':'application/json'},body:JSON.stringify(data),cache:'no-store',signal:AbortSignal.timeout(15000)});
  const s=await res.json().catch(()=>({}));
  if(!res.ok||!s.access_token)throw problem('로그인이 만료되었습니다. 다시 로그인해 주세요.','LOGIN_REQUIRED');
  s.expires_at=s.expires_at||Math.floor(Date.now()/1000)+Number(s.expires_in||3600);
  try{localStorage.setItem(SESSION,JSON.stringify(s))}catch{}
  return s;
 }
 let handoff=null,renewing=null;
 if(host){
  const hash=new URLSearchParams(location.hash.slice(1)),token=hash.get('ekodi_token');
  if(token){handoff={type:hash.get('ekodi_type')||'email',token_hash:token};history.replaceState(null,'',location.pathname+location.search)}
 }
 async function bearer(){
  if(handoff){const h=handoff;handoff=null;try{return(await exchange('verify',h)).access_token}catch{/* 저장된 로그인으로 계속 */}}
  const s=saved();
  if(s&&Number(s.expires_at||0)>Date.now()/1000+60)return s.access_token;
  if(s?.refresh_token){
   renewing=renewing||exchange('token?grant_type=refresh_token',{refresh_token:s.refresh_token}).finally(()=>{renewing=null});
   try{return(await renewing).access_token}catch(e){const n=saved();if(n&&Number(n.expires_at||0)>Date.now()/1000+60)return n.access_token;throw e}
  }
  let t='';try{t=sessionStorage.getItem('ekodi-auth-token')||''}catch{}
  if(t)return t;
  throw problem('목사님 계정으로 로그인하면 원고가 바로 열립니다.','LOGIN_REQUIRED');
 }
 async function call(name,data){
  const options={cache:'no-store',credentials:'omit'};
  if(data)Object.assign(options,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+await bearer()},body:JSON.stringify(data)});
  const res=await fetch(api+name,{...options,signal:AbortSignal.timeout(name==='public'?15000:30000)});
  const body=await res.json().catch(()=>({}));
  if(!res.ok)throw problem(body.error||'연결을 확인해 주세요.',body.code||'');
  return body;
 }
 const status=t=>$('status').textContent=t;
 function render(){
  const [title,sub,foot]=deck[index];
  $('title').textContent=title;$('sub').textContent=sub||'';$('foot').textContent=foot||'';
  const photo=({1:20,2:21,10:12})[index];
  const img=$('photo');img.hidden=!photo;
  if(photo&&!img.src.endsWith('/'+photo+'.jpg'))img.src='/volunteer/assets/coal-2026/'+photo+'.jpg';
  $('count').textContent=(index+1)+' / 12';
  if(host&&snapshot){
   const row=snapshot.rows[index];
   $('jump').value=index;$('heading').textContent=row.heading;
   $('script').value=row.script;$('script').scrollTop=0;
   $('fields').replaceChildren(...row.fields.map((text,j)=>{
    const el=document.createElement('textarea');el.rows=2;el.maxLength=219;el.value=text;
    el.setAttribute('aria-label',['공개 본문','상단 문구','하단 문구'][j]);return el;
   }));
  }
 }
 const channel=new BroadcastChannel('ekodi-chapel-261224');
 function send(){channel.postMessage({index,deck});}
 async function go(n){
  if(busy||dirty||host&&!snapshot)return;
  index=Math.max(0,Math.min(11,n));render();
  if(!host){follow=false;$('follow').textContent='자동 연결';return}
  try{sessionStorage.setItem(PLACE,String(index))}catch{}
  send();queued=index;void drain();
 }
 // 설교 중 새로고침해도 보던 장에서 이어진다(이 탭에서만).
 const PLACE='ekodi-chapel-261224-index';
 if(host){try{const n=Number(sessionStorage.getItem(PLACE));if(Number.isInteger(n)&&n>0&&n<12)index=n}catch{}}
 let queued=null,moving=false,follow=true;
 async function drain(){
  if(moving)return;moving=true;
  try{while(queued!==null){
   const target=queued;queued=null;
   try{await call('move',{index:target});$('live').textContent='송출 중 '+(target+1)+'장'}
   catch(e){$('live').textContent=e.code==='LOGIN_REQUIRED'?'다른 기기 전송 안 됨 · 로그인 필요':'다른 기기 전송 실패 · 재전송을 누르세요'}
  }}finally{moving=false}
 }
 $('prev').onclick=()=>go(index-1);$('next').onclick=()=>go(index+1);
 document.onkeydown=e=>{
  if(/TEXTAREA|SELECT|INPUT/.test(e.target.tagName)&&!(e.target.readOnly&&e.target.id==='script'))return;
  const n={ArrowRight:index+1,PageDown:index+1,ArrowLeft:index-1,PageUp:index-1,Home:0,End:11}[e.key];
  if(n!==undefined){e.preventDefault();go(n)}
 };
 $('photo').onerror=()=>{$('photo').hidden=true};
 // 설교 중 화면이 꺼지지 않게 한다(지원하는 기기만).
 const awake=()=>{if(!document.hidden)navigator.wakeLock?.request('screen').catch(()=>{})};
 document.addEventListener('visibilitychange',awake);document.addEventListener('click',awake,{once:true});awake();
 render();
 if(!host){
  let local=0;
  channel.onmessage=({data})=>{if(follow&&Number.isInteger(data.index)&&data.index>=0&&data.index<12){
   local=Date.now();index=data.index;deck=data.deck;render();status('');
  }};
  $('follow').onclick=()=>{follow=true;rev=-1;$('follow').textContent='자동 연결 중';channel.postMessage({ready:true})};
  $('full').onclick=()=>document.documentElement.requestFullscreen?.();
  channel.postMessage({ready:true});
  async function poll(){
   const began=Date.now();
   try{
    if(follow&&!document.hidden){
     const next=await call('public');
     if(follow&&next.rev>=rev&&began>local+2500&&next.index>=0&&next.index<12){
      rev=next.rev;index=next.index;
      if(next.deck)deck=next.deck;render();status('');
     }
    }
   }catch{status('연결 대기 중 · 수동 전환 가능')}
   setTimeout(poll,2000);
  }
  void poll();return;
 }
 channel.onmessage=e=>{if(e.data?.ready){$('screen').textContent='발표 화면 연결됨';if(snapshot)send()}};
 function show(next,message){
  snapshot=next;$('import').hidden=true;$('login').hidden=true;
  $('jump').replaceChildren(...snapshot.rows.map((r,i)=>new Option(r.heading,i)));
  $('controls').hidden=false;edit(false);$('edit').disabled=offline;
  $('doc').hidden=!snapshot.docUrl;if(snapshot.docUrl)$('doc').href=snapshot.docUrl;
  render();send();status(message);
 }
 // 서버와 같은 규칙으로 12장을 나눈다(인터넷이 끊겨도 이 기기에서 바로 열기 위한 것).
 function split(raw){
  const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/[\u000b\u2028\u2029]/g,'\n').replace(/\u00a0/g,' ').split(/^설교자 참고 자료/m)[0];
  const parts=text.split(/(?=^\d{2}[ \t]+\d+:\d\d[ \t])/m).filter(t=>/^\d{2}[ \t]+\d+:\d\d[ \t]/.test(t));
  if(parts.length!==12||parts.some((p,i)=>Number(p.slice(0,2))!==i+1))return null;
  return parts.map((part,i)=>{const at=part.indexOf('\n');return {heading:at<0?part.trim():part.slice(0,at).trim(),script:at<0?'':part.slice(at+1).trim(),fields:deck[i]}});
 }
 $('file').onchange=async e=>{const file=e.target.files[0];if(file&&file.size<200000)$('paste').value=await file.text()};
 $('here').onclick=()=>{
  const rows=split($('paste').value);
  if(!rows){status('원고 12장을 모두 찾지 못했습니다. 문서 전체를 복사해 넣어 주세요.');return}
  offline=true;show({rows},'이 기기에서만 열었습니다. 저장은 되지 않습니다.');
 };
 $('store').onclick=async()=>{
  if(busy)return;
  if(!split($('paste').value)){status('원고 12장을 모두 찾지 못했습니다. 문서 전체를 복사해 넣어 주세요.');return}
  if(snapshot&&!offline&&!confirm('지금 저장된 원고를 이 원고로 바꿀까요?'))return;
  busy=true;$('store').disabled=true;status('원고를 비공개로 저장하고 구글 문서에 연결하는 중…');
  try{const next=await call('import',{text:$('paste').value});offline=false;deck=next.rows.map(r=>r.fields);$('paste').value='';show(next,sourceText(next));queued=index;void drain()}
  catch(e){fail(e)}
  finally{busy=false;$('store').disabled=false}
 };
 const sourceText=s=>s.source==='google'?'구글 원고 연결됨':'비공개 예비본으로 열었습니다. 설교와 송출은 그대로 됩니다. 구글 연결: '+(s.code||'확인 필요');
 function fail(e){
  status(e.message+(e.code&&e.code!=='LOGIN_REQUIRED'?' ('+e.code+')':''));
  if(e.code==='LOGIN_REQUIRED'||e.code==='PREACHER_ONLY'){$('login').hidden=false;$('login').target=dirty?'_blank':''}
 }
 $('login').href='/auth/?site=church&direct=1&return_to='+encodeURIComponent(location.origin+location.pathname);
 $('replace').onclick=()=>{if(!dirty)$('import').hidden=!$('import').hidden};
 $('project').onclick=()=>window.open('../','ekodi-chapel-screen');
 $('resend').onclick=()=>go(index);
 $('jump').onchange=e=>go(Number(e.target.value));
 $('font').onclick=()=>{$('script').style.fontSize=($('script').style.fontSize==='30px'?'22px':'30px')};
 let end=0;
 $('timer').onclick=()=>{end=end?0:Date.now()+1200000};
 setInterval(()=>{let s=Math.max(0,Math.ceil((end-Date.now())/1000));$('timer').textContent=end?Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):'20분 시작'},500);
 function edit(v){
  $('script').readOnly=!v;$('editbox').hidden=!v;
  $('edit').hidden=v;dirty=v;
  for(const k of ['prev','next','jump'])$(k).disabled=v;
 }
 $('edit').onclick=()=>{edit(true);status('원고는 비공개입니다. 공개 문구는 아래에서 별도로 수정하세요.')};
 $('cancel').onclick=()=>{if(!busy&&confirm('이 장의 변경을 취소할까요?')){render();edit(false);status('취소했습니다.')}};
 window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};
 async function sync(save){
  if(busy)return;busy=true;
  const fields=[...$('fields').children].map(el=>el.value.trim());
  $('script').readOnly=true;$('editbox').disabled=true;
  try{
   status(save?'원고 저장 중…':'원고를 여는 중…');
   const next=await call(save?'save':'open',save?{index,rev:snapshot.rev,script:$('script').value.trim(),fields}:{index});
   if(next.needsImport){
    $('import').hidden=false;
    status('원고를 한 번만 넣어 주세요. 다음부터는 바로 열립니다.'+(next.code?' (구글 연결: '+next.code+')':''));
   }else{
    offline=false;deck=next.rows.map(r=>r.fields);
    show(next,(save?'저장했습니다. ':'')+sourceText(next));queued=index;void drain();
   }
  }catch(e){fail(e);if(save){$('script').readOnly=false}else if(!snapshot)$('import').hidden=e.code==='LOGIN_REQUIRED'||e.code==='PREACHER_ONLY'}
  finally{busy=false;$('editbox').disabled=false}
 }
 $('save').onclick=()=>sync(true);$('reload').onclick=()=>{if(!dirty)sync(false)};
 void sync(false);
}
`;
export function chapelPage(path){
 if(path!==base&&path!==base+'presenter/')return null;
 const host=path!==base;
 const screen='<article><img hidden id="photo" alt="목포 사랑의 연탄 배달"><div><small id="sub"></small><h1 id="title"></h1><small id="foot"></small></div></article>';
 const nav='<nav><button id="prev">이전</button><span id="count"></span><button id="next">다음</button>';
 const panel=host?'<header><b>정명여고 성탄 채플　12.24 13:10</b> <a id="login" hidden>로그인하고 원고 열기</a> <button id="reload">다시 읽기</button> <a id="doc" target="_blank" rel="noopener" hidden>구글 원고</a> <button id="replace">원고 넣기</button> <a href="/ekodichurch/my/">마이페이지</a></header><section id="import" hidden><h2>원고 넣기 (처음 한 번)</h2><ol><li>쓰시던 구글 원고를 열고 Ctrl+A, Ctrl+C로 전체를 복사합니다.</li><li>아래 칸에 Ctrl+V로 붙여 넣고 「저장하고 열기」를 누릅니다.</li></ol><textarea id="paste" rows="8" aria-label="채플 원고 전체" placeholder="01   0:00   … 부터 12장까지 전체"></textarea><p><label>또는 TXT 파일 <input id="file" type="file" accept=".txt,text/plain"></label></p><button id="store">저장하고 열기</button> <button id="here">저장하지 않고 이 기기에서만 열기</button></section><main hidden id="controls">'+nav+'<select id="jump" aria-label="원고 선택"></select><button id="timer">20분 시작</button><button id="font">가±</button><button id="project">발표 화면 열기</button><button id="resend">재전송</button><span id="live"></span> <span id="screen"></span></nav><h2 id="heading"></h2><textarea id="script" aria-label="비공개 설교 원고" readonly></textarea><button id="edit">원고와 슬라이드 수정</button><fieldset id="editbox" hidden><legend>공개 슬라이드 문구</legend><div id="fields"></div><button id="save">원고와 발표 화면에 저장</button><button id="cancel">취소</button></fieldset>'+screen+'</main>':screen+nav+'<button id="follow">자동 연결 중</button><button id="full">전체화면</button></nav>';
 const styles='*{box-sizing:border-box}body{margin:auto;background:#083438;color:#fff9eb;font:18px system-ui;text-align:center}header,nav{padding:8px;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}button,select,a{background:#ffdfa3;padding:9px;border:0;border-radius:7px;color:#112f32;font:inherit;max-width:100%}article{height:83dvh;display:flex;align-items:center;justify-content:center;gap:2vw;padding:2vw}h1{white-space:pre-line;font-size:min(6vw,11vh);line-height:1.3;word-break:keep-all}small{color:#ffdfa3;font-size:min(3vw,5vh)}img{width:55%;max-height:70vh;object-fit:contain}img:not([hidden])+div h1{font-size:3.4vw}textarea{width:100%;padding:14px;font:22px/1.65 system-ui;background:#fffaf0;color:#132e30}#script{height:53dvh}#status{color:#ffdfa3;padding:6px;min-height:1.5em}[hidden]{display:none!important}#import{max-width:760px;margin:auto;padding:12px;text-align:left}#import h2{font-size:22px}#import li{margin:6px 0}#project,#login{background:#ffc04d;font-weight:700}main{max-width:1050px;margin:auto}main article{height:auto}main h1,main img:not([hidden])+div h1{font-size:26px}main small{font-size:15px}@media(orientation:portrait){article{flex-direction:column}img{width:90%}img:not([hidden])+div h1{font-size:6vw}}';
 // 강당 전체화면(버튼·F11 모두): 말씀과 사진만 보이고, 조작 버튼은 마우스를 아래로 가져갈 때만 나타난다.
 const clean=on=>on+' body{overflow:hidden}'+on+' body>:not(article):not(nav){display:none!important}'+on+' article{height:100dvh}'+on+' nav{position:fixed;left:0;right:0;bottom:0;opacity:0}'+on+' nav:hover,'+on+' nav:focus-within:has(:focus-visible){opacity:1}';
 const stage=host?'':clean('html:fullscreen')+'@media(display-mode:fullscreen){'+clean('html')+'}';
 return new Response('<!doctype html><html lang="ko"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>정명여고 성탄 채플</title><style>'+styles+stage+'</style><body><div role="status" id="status"></div>'+panel+'<script>('+client+')('+JSON.stringify(chapelDeck)+')</script></body></html>',{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex','referrer-policy':'no-referrer'}});
}
