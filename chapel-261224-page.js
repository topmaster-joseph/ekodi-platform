import {BOOKS} from './bible/books.js';
import {scriptureRefs} from './chapel-scripture.js';
const base='/ekodichurch/chapel/261224/';
export const chapelDeck=[["너도 사진에 있어야지","목포정명여자고등학교 성탄 채플   2026. 12. 24.","누가복음 2장 8~14절"],["단체사진을 받으면\n누구부터 찾나요?"],["“잠깐, 찍어 준 애는\n어디 있어?”"],["AI로 사진에 넣어 주면\n그날 함께한 걸까요?"],["그날 밤, 목자들은\n들에서 양을 지켰습니다","누가복음 2장 8~10절"],["오늘 다윗의 동네에\n너희를 위하여 구주가 나셨으니\n곧 그리스도 주시니라","누가복음 2장 11절   개역개정"],["너희를 위하여"],["구주를 찾는 표적은\n구유에 누운 아기였습니다","누가복음 2장 12~14절"],["예수님은 우리 죄를 위해\n십자가에서 죽으시고\n다시 살아나셨습니다","고린도전서 15장 3~4절"],["정명의 선배들은 목포 거리에서\n대한독립만세를 외쳤습니다","1919년 4월 8일"],["“나 지금 매점 가는데,\n같이 갈래?”"],["너도 사진에 있어야지","메리 크리스마스, 정명 가족 여러분","오늘 너희를 위하여 구주가 나셨습니다"]];
// 학생용 주소(https://ekodi.kr/ekodichurch/chapel/261224/) QR.
const qrSvg='<svg role="img" aria-label="학생용 화면 QR" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 37" class="segno"><path fill="#fff" d="M0 0h37v37h-37z"/><path class="qrline" stroke="#000" d="M2 2.5h7m1 0h2m3 0h3m2 0h1m2 0h2m1 0h1m1 0h7m-33 1h1m5 0h1m1 0h1m4 0h2m1 0h2m3 0h1m4 0h1m5 0h1m-33 1h1m1 0h3m1 0h1m2 0h4m1 0h5m1 0h2m2 0h1m1 0h1m1 0h3m1 0h1m-33 1h1m1 0h3m1 0h1m3 0h1m1 0h1m1 0h1m5 0h4m2 0h1m1 0h3m1 0h1m-33 1h1m1 0h3m1 0h1m3 0h2m4 0h3m3 0h3m1 0h1m1 0h3m1 0h1m-33 1h1m5 0h1m4 0h2m1 0h1m3 0h1m2 0h2m3 0h1m5 0h1m-33 1h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7m-22 1h1m2 0h3m6 0h1m-23 1h1m4 0h5m1 0h1m2 0h1m1 0h1m4 0h4m5 0h2m-32 1h2m5 0h2m1 0h1m1 0h1m2 0h1m1 0h2m2 0h2m4 0h4m-31 1h1m1 0h8m1 0h4m2 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h2m-32 1h4m1 0h1m1 0h1m3 0h1m3 0h1m3 0h2m6 0h5m-31 1h2m2 0h3m1 0h2m2 0h1m3 0h2m1 0h1m1 0h3m1 0h2m4 0h1m-33 1h5m7 0h1m2 0h1m5 0h4m1 0h2m2 0h3m-32 1h2m2 0h5m1 0h2m1 0h1m2 0h2m1 0h1m3 0h3m1 0h1m2 0h1m-31 1h1m3 0h1m2 0h1m1 0h1m4 0h1m3 0h1m5 0h1m2 0h3m1 0h1m-32 1h1m1 0h5m5 0h2m2 0h3m2 0h4m1 0h2m3 0h1m-33 1h1m1 0h2m1 0h1m1 0h1m2 0h1m2 0h1m1 0h2m2 0h2m1 0h2m2 0h1m2 0h4m-33 1h1m4 0h2m1 0h5m2 0h5m1 0h3m1 0h3m1 0h2m1 0h1m-33 1h3m2 0h1m1 0h3m1 0h1m1 0h7m2 0h2m1 0h1m2 0h3m-31 1h8m1 0h1m2 0h2m4 0h2m3 0h3m1 0h3m2 0h1m-33 1h1m2 0h1m1 0h1m1 0h3m3 0h1m4 0h3m2 0h1m1 0h1m1 0h2m1 0h1m-31 1h1m1 0h1m1 0h1m1 0h4m1 0h3m2 0h3m6 0h1m2 0h2m1 0h1m-32 1h1m2 0h2m4 0h1m1 0h1m2 0h3m1 0h1m1 0h1m4 0h1m1 0h6m-33 1h2m1 0h7m1 0h4m3 0h3m1 0h8m1 0h1m-24 1h3m2 0h4m1 0h3m3 0h1m3 0h1m1 0h1m1 0h1m-33 1h7m1 0h1m2 0h2m4 0h2m1 0h1m2 0h2m1 0h1m1 0h1m1 0h2m-32 1h1m5 0h1m2 0h2m2 0h1m3 0h2m3 0h3m3 0h4m-32 1h1m1 0h3m1 0h1m2 0h1m1 0h1m1 0h2m5 0h1m3 0h6m-30 1h1m1 0h3m1 0h1m3 0h2m1 0h1m3 0h3m1 0h3m1 0h1m1 0h2m3 0h1m-33 1h1m1 0h3m1 0h1m2 0h1m1 0h1m2 0h2m1 0h4m2 0h1m1 0h1m1 0h6m-33 1h1m5 0h1m1 0h1m1 0h1m2 0h2m3 0h2m2 0h1m4 0h2m1 0h1m-31 1h7m2 0h1m2 0h3m1 0h3m3 0h3m2 0h1m3 0h1"/></svg>';
// 읽기 화면 줄바꿈: 문단 → 문장(한 문장씩 새 줄) → 의미 덩어리(쉼표·이어지는 말 뒤). 덩어리는 줄에 들어가면 통째로 붙어 있고,
// 글자가 커져 넘치면 덩어리 단위로 다음 줄에 내려간다. 보기만 바꾸며 저장된 원고 글자는 그대로다.
export function readingLines(text){
 return String(text||'').split(/\n+/).map(p=>p.trim()).filter(Boolean).map(p=>{
  const sentences=[];let from=0;
  for(const m of p.matchAll(/[.!?…。]+["'”’」』)\]]*(?=\s)/g)){
   const end=m.index+m[0].length;
   if(/(?:^|\s)\d{1,3}\.$/.test(p.slice(from,end)))continue;
   sentences.push(p.slice(from,end).trim());from=end;
  }
  if(p.slice(from).trim())sentences.push(p.slice(from).trim());
  return sentences.map(line=>{
   const chunks=[];let now='';
   const words=line.split(/\s+/);
   for(const [i,word] of words.entries()){
    // 이어 읽어야 하는 보조 표현(-고 나서, -고 있다, -고 싶다, -에 대하여 …) 앞에서는 끊지 않는다.
    const tied=/^(?:나서|나면|나니|있|없|싶|말|계시|계십|보니|보면|주셨|주시|주십|대하|대한|대해|인해|인하|통해|통하|함께)/.test(words[i+1]||'');
    now+=(now?' ':'')+word;
    if(/[,，;:·—]["'”’」』)]*$/.test(word)||!tied&&now.length>=10&&/[가-힣](?:지만|는데|은데|면서|으며|하며|하고|되고|이고|았고|었고|했고|에서|에게|으로|라면|다면|니까|므로|해서|아서|어서|때문에|위해|위하여|때|은|는)$/.test(word)){chunks.push(now);now=''}
   }
   if(now){if(chunks.length&&now.length<4)chunks[chunks.length-1]+=' '+now;else chunks.push(now)}
   return chunks;
  });
 });
}
const client=String.raw`function start(initial,readingLines,scriptureRefs,books){
 const api='/storage/api/control/storage/google/chapel-261224/';
 const $=id=>document.getElementById(id);
 const host=!!$('script');
 const PHOTOS={1:20,2:21,10:12};
 const SESSION='sb-renzehysxirjilvdxacv-auth-token',AUTH='https://renzehysxirjilvdxacv.supabase.co/auth/v1/',KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
 let snapshot,offline=false,index=0,busy=false,dirty=false,deck=initial,rev=-1,verse=null;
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
  const photo=PHOTOS[index];
  const img=$('photo');img.hidden=!photo;
  if(photo&&!img.src.endsWith('/'+photo+'.jpg'))img.src='/volunteer/assets/coal-2026/'+photo+'.jpg';
  $('count').textContent=(index+1)+' / 12';
  if(!host)showVerse();
  if(host&&snapshot){
   const row=snapshot.rows[index];
   $('jump').value=index;$('heading').textContent=row.heading;
   $('script').value=row.script;$('script').scrollTop=0;
   verse=null;
   const found=refsByLine();
   $('read').replaceChildren(...readingLines(row.script).map(paragraph=>{
    const p=document.createElement('p');
    for(const chunks of paragraph){
     const line=document.createElement('span'),whole=chunks.join(' '),refs=found.get(index+'\n'+whole)||[];line.className='line';
     chunks.forEach((text,i)=>{const c=document.createElement('span');c.className='chunk';c.textContent=text;line.append(...(i?[' ',c]:[c]))});
     p.append(line);
     const blocks=refs.map(scriptureBlock);p.append(...blocks.map(b=>b.box));
     // 「[… 봉독한다.]」처럼 안내문만 있는 줄은 줄 자체를 눌러도 열린다.
     if(blocks.length&&/^\[.*\]$/.test(whole)){line.classList.add('cue');line.onclick=blocks[0].toggle}
    }
    return p;
   }));
   $('read').scrollTop=0;
   // 휴대폰에서는 넘길 때마다 원고가 화면 맨 위에 오게 한다.
   if(innerWidth<=700)$('heading').scrollIntoView();
   $('fields').replaceChildren(...row.fields.map((text,j)=>{
    const el=document.createElement('textarea');el.rows=2;el.maxLength=219;el.value=text;
    el.setAttribute('aria-label',['공개 본문','상단 문구','하단 문구'][j]);return el;
   }));
  }
 }
 const channel=new BroadcastChannel('ekodi-chapel-261224');
 let qr=false;
 function setQr(on){qr=on;$('showqr').textContent=on?'스크린 QR 내리기':'스크린에 QR 띄우기'}
 function send(){channel.postMessage({index,deck,qr,verse});}
 function push(){send();queued=index;void drain()}
 // 공개 화면의 성경 본문. 강당 스크린은 한 화면에 다 들어오게 글자를 맞추고, 휴대폰은 위아래로 넘겨 읽는다.
 function showVerse(){
  const box=$('verse');box.hidden=!verse;document.querySelector('article').hidden=!!verse;
  if(!verse)return;
  const h=document.createElement('h2');h.textContent=verse.label;
  const from=document.createElement('small');from.textContent=verse.version;
  box.replaceChildren(h,...verseLines(verse.lines),from);box.style.fontSize='';
  if(document.documentElement.classList.contains('screen')){
   let px=Math.min(innerWidth*.05,innerHeight*.085);box.style.fontSize=px+'px';
   while(px>15&&box.scrollHeight>box.clientHeight){px-=1;box.style.fontSize=px+'px'}
  }else scrollTo(0,0);
 }
 function verseLines(lines){return lines.map(([n,text])=>{const p=document.createElement('p');if(n){const s=document.createElement('sup');s.textContent=n;p.append(s,' ')}p.append(text);return p})}
 if(!host)addEventListener('resize',()=>{if(verse)showVerse()});
 // 원고 전체를 앞에서부터 훑어 구절을 찾는다(책 이름이 생략된 「[11절을 읽는다]」는 앞의 책·장을 잇는다).
 function refsByLine(){
  const map=new Map();let previous=null;
  snapshot.rows.forEach((row,i)=>{for(const chunks of readingLines(row.script).flat()){const line=chunks.join(' '),r=scriptureRefs(line,books,previous);previous=r.previous;if(r.refs.length)map.set(i+'\n'+line,r.refs)}});
  return map;
 }
 const bible=new Map();
 function book(id){
  if(!bible.has(id)){
   const p=fetch('/bible/data/krv/'+id+'.json',{signal:AbortSignal.timeout(20000)}).then(r=>{if(!r.ok)throw Error('성경');return r.json()});
   bible.set(id,p);p.catch(()=>bible.delete(id));
  }
  return bible.get(id);
 }
 const own=ref=>'ekodi-chapel-verse-'+ref.label;
 async function passage(ref){
  let mine='';try{mine=localStorage.getItem(own(ref))||''}catch{}
  if(mine)return {label:ref.label,version:'',lines:mine.split('\n').map(l=>l.trim()).filter(Boolean).slice(0,30).map(l=>{const m=l.match(/^(\d{1,3})[.절]?\s+(.+)$/);return m?[Number(m[1]),m[2].slice(0,600)]:[0,l.slice(0,600)]})};
  const chapter=(await book(ref.id)).chapters.find(c=>c.chapter===ref.chapter);
  const lines=(chapter?.verses||[]).filter(v=>!ref.from||v.verse>=ref.from&&v.verse<=ref.to).map(v=>[v.verse,v.text]);
  if(!lines.length||lines.length>30)throw Error('범위');
  return {label:ref.label,version:'개역한글',lines};
 }
 function scriptureBlock(ref){
  const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
  const box=make('span',undefined,'scripture'),button=make('button',undefined,'versetoggle'),body=make('span',undefined,'versebody');
  const label=on=>{button.textContent=(on?'▲ 본문 숨기기 · ':'▼ 본문 보기 · ')+ref.label;button.setAttribute('aria-expanded',String(on))};
  body.hidden=true;label(false);
  let wanted=false;
  const close=()=>{wanted=false;body.hidden=true;label(false)};
  box.close=close;
  async function open(){
   for(const other of document.querySelectorAll('#read .scripture'))if(other!==box)other.close();
   wanted=true;button.textContent='본문 여는 중…';
   let next;try{next=await passage(ref)}catch{close();status(ref.label+' 본문을 불러오지 못했습니다. 다시 눌러 주세요.');if(verse){verse=null;push()}return}
   if(!wanted||!box.isConnected)return;
   const change=make('button','본문 고치기','versechange'),foot=make('span',next.version||'직접 넣은 본문','versefoot');
   change.onclick=()=>rewrite(next);foot.append(' ',change);
   body.replaceChildren(...verseLines(next.lines),foot);body.hidden=false;label(true);
   verse=next;push();
  }
  function rewrite(now){
   const area=make('textarea'),ok=make('button','이 본문으로 쓰기'),reset=make('button','개역한글로 되돌리기'),note=make('span','한 줄에 한 절씩, 절 번호를 앞에 적어 주세요. 이 휴대폰에만 저장됩니다.','versefoot');
   area.value=now.lines.map(([n,t])=>(n?n+' ':'')+t).join('\n');area.rows=8;area.maxLength=5000;
   const keep=v=>{try{v?localStorage.setItem(own(ref),v):localStorage.removeItem(own(ref))}catch{}void open()};
   ok.onclick=()=>keep(area.value.trim());reset.onclick=()=>keep('');
   body.replaceChildren(note,area,ok,' ',reset);area.focus();
  }
  const toggle=()=>{if(busy||dirty)return;if(wanted){close();verse=null;push()}else void open()};
  button.onclick=toggle;box.append(button,body);
  return {box,toggle};
 }
 async function go(n){
  if(busy||dirty||host&&!snapshot||document.documentElement.classList.contains('audience'))return;
  index=Math.max(0,Math.min(11,n));if(host)setQr(false);render();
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
   try{const r=await call('move',{index:target,qr,verse});$('live').textContent='송출 중 '+(target+1)+'장'+(Number.isInteger(r.viewers)?' · 화면 '+r.viewers+'개 연결':'')}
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
  let local=0,socket=null,alive=0,retry=0;
  const screenMode=new URLSearchParams(location.search).get('screen')==='1';
  document.documentElement.classList.add(screenMode?'screen':'audience');
  // QR은 휴대폰에서 내리거나 다음 장으로 넘기면 사라지고, 스크린에서 직접 닫으면 다시 띄울 때까지 닫혀 있다.
  let closed=false;
  const showQr=on=>{if(!on)closed=false;$('qr').hidden=!screenMode||!on||closed};
  const closeQr=()=>{if($('qr').hidden)return;closed=true;$('qr').hidden=true};
  $('qrclose').onclick=closeQr;$('prev').addEventListener('click',closeQr);$('next').addEventListener('click',closeQr);
  addEventListener('keydown',e=>{if(/^(?:Escape|Arrow(?:Left|Right)|Page(?:Up|Down)|Home|End)$/.test(e.key))closeQr()});
  channel.onmessage=({data})=>{if(follow&&Number.isInteger(data.index)&&data.index>=0&&data.index<12){
   local=Date.now();index=data.index;deck=data.deck;verse=data.verse||null;showQr(data.qr);render();status('');
  }};
  $('follow').onclick=()=>{follow=true;rev=-1;$('follow').textContent='자동 연결 중';channel.postMessage({ready:true});if(last)apply(last)};
  $('full').onclick=()=>document.documentElement.requestFullscreen?.();
  channel.postMessage({ready:true});
  let last=null;
  function apply(next){
   if(!Number.isInteger(next.index)||next.index<0||next.index>11)return;
   last=next;
   if(!follow||next.rev<rev||Date.now()<local+1500)return;
   rev=next.rev;index=next.index;if(next.deck)deck=next.deck;verse=next.verse||null;
   showQr(next.qr);render();status('');
  }
  // 실시간 연결: 넘기는 즉시 모든 화면이 바뀐다. 끊기면 스스로 다시 연결한다.
  const open=()=>socket?.readyState===1;
  function connect(){
   if(socket&&socket.readyState<2)return;
   let ws;try{ws=socket=new WebSocket(location.origin.replace(/^http/,'ws')+'/ekodichurch/chapel/261224/live')}catch{return}
   ws.onopen=()=>{alive=Date.now();retry=0;status('')};
   ws.onmessage=({data})=>{alive=Date.now();if(data==='pong')return;try{apply(JSON.parse(data))}catch{}};
   ws.onclose=()=>{if(socket===ws)setTimeout(connect,Math.min(15000,1000*2**retry++)*(0.5+Math.random()))};
  }
  setInterval(()=>{if(!open())return;if(Date.now()-alive>75000)socket.close();else socket.send('ping')},30000);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(open()&&Date.now()-alive>45000)socket.close();connect()});
  connect();
  // 실시간 연결이 없을 때만 확인한다. 학생 화면은 플랫폼 하루 요청 한도를 지키려고 느리게 확인한다.
  const pace=()=>screenMode?2000:10000+Math.random()*5000;
  async function poll(){
   const began=Date.now();
   if(!open()&&follow&&!document.hidden){
    try{const next=await call('public');if(began>local+2500)apply(next)}
    catch{status(screenMode?'연결 대기 중 · 수동 전환 가능':'연결 대기 중')}
   }
   setTimeout(poll,pace());
  }
  setTimeout(poll,1500);return;
 }
 channel.onmessage=e=>{if(e.data?.ready){$('screen').textContent='발표 화면 연결됨';if(snapshot)send()}};
 function show(next,message){
  snapshot=next;$('import').hidden=true;$('login').hidden=true;
  $('jump').replaceChildren(...snapshot.rows.map((r,i)=>new Option(r.heading,i)));
  $('controls').hidden=false;edit(false);$('edit').disabled=offline;
  $('doc').hidden=!snapshot.docUrl;if(snapshot.docUrl)$('doc').href=snapshot.docUrl;
  showNotes(snapshot.notes);
  render();send();status(message);
  // 설교 중 인터넷이 끊겨도 본문이 열리도록 원고에 나오는 책을 미리 받아 둔다.
  for(const id of new Set([...refsByLine().values()].flat().map(r=>r.id)))book(id).catch(()=>{});
 }
 // 원고 끝 「설교자 참고 자료」를 원고와 따로 접어 둔다. 링크는 새 창으로 열어 설교 화면을 잃지 않는다.
 function showNotes(text){
  const lines=String(text||'').split('\n').map(l=>l.trim()).filter(Boolean);
  $('notes').hidden=!lines.length;
  $('notelist').replaceChildren(...lines.map(line=>{
   const p=document.createElement('p'),at=line.search(/https:\/\/\S+$/);
   if(at<0){p.textContent=line;return p}
   const a=document.createElement('a');a.href=line.slice(at);a.target='_blank';a.rel='noopener';
   a.textContent=line.slice(0,at).replace(/[:\s]+$/,'')||line.slice(at);p.append(a);return p;
  }));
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
 $('project').onclick=()=>window.open('../?screen=1','ekodi-chapel-screen');
 $('resend').onclick=()=>{if(!busy&&!dirty&&snapshot)push()};
 $('showqr').onclick=()=>{if(busy||dirty||!snapshot)return;setQr(!qr);push()};
 $('share').onclick=async()=>{const url=location.origin+'/ekodichurch/chapel/261224/';try{if(navigator.share)await navigator.share({title:'정명여고 성탄 채플',url});else{await navigator.clipboard.writeText(url);status('학생용 링크를 복사했습니다.')}}catch{}};
 $('jump').onchange=e=>go(Number(e.target.value));
 const SIZE='ekodi-chapel-font';let size=24;
 try{size=Number(localStorage.getItem(SIZE))||24}catch{}
 function setFont(n){
  size=Math.max(16,Math.min(56,n));
  // 글자 크기를 바꿔도 읽던 자리를 지킨다.
  const read=$('read'),at=read.scrollTop/(read.scrollHeight||1);
  read.style.fontSize=$('script').style.fontSize=size+'px';read.scrollTop=at*read.scrollHeight;
  try{localStorage.setItem(SIZE,String(size))}catch{}
 }
 $('smaller').onclick=()=>setFont(size-3);$('bigger').onclick=()=>setFont(size+3);setFont(size);
 // 인쇄: 원고는 A4 세로(한 문장씩 새 줄), PPT는 A4 가로 한 장에 한 화면. 인쇄용 내용은 이 기기 화면에서만 만들고, 끝나면 지운다.
 const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 async function print(kind){
  if(!snapshot){status('원고를 먼저 열어 주세요.');return}
  if(dirty){status('수정 중인 내용을 저장하거나 취소한 뒤 인쇄해 주세요.');return}
  const cited=new Map(),refs=refsByLine();
  if(kind==='script')await Promise.all([...refs.values()].flat().map(async r=>{try{cited.set(r.label,await passage(r))}catch{}}));
  const paper=$('paper'),size=make('style',kind==='deck'?'@page{size:A4 landscape;margin:0}':'@page{size:A4 portrait;margin:16mm 17mm}');
  paper.className=kind;
  if(kind==='deck')paper.replaceChildren(...deck.map(([title,sub,foot],i)=>{
   const slide=make('div',undefined,'slide'),photo=PHOTOS[i];
   if(photo){const img=make('img');img.alt='';img.src='/volunteer/assets/coal-2026/'+photo+'.jpg';slide.append(img)}
   const words=make('div');if(sub)words.append(make('small',sub));words.append(make('h1',title));if(foot)words.append(make('small',foot));
   slide.append(words);return slide;
  }));
  else paper.replaceChildren(make('h1','정명여고 성탄 채플 원고'),...snapshot.rows.map((row,at)=>{
   const part=make('section');part.append(make('h2',row.heading));
   for(const paragraph of readingLines(row.script)){const p=make('p');for(const chunks of paragraph){
    const line=chunks.join(' ');p.append(make('span',line,'line'));
    for(const r of refs.get(at+'\n'+line)||[]){const v=cited.get(r.label);if(v){const q=make('span',undefined,'cited');q.append(make('b',v.label+(v.version?' ('+v.version+')':'')),...v.lines.map(([n,t])=>make('span',(n?n+' ':'')+t,'line')));p.append(q)}}
   }part.append(p)}
   return part;
  }));
  document.head.append(size);paper.hidden=false;document.documentElement.dataset.print=kind;
  const done=()=>{delete document.documentElement.dataset.print;paper.hidden=true;paper.replaceChildren();size.remove();removeEventListener('afterprint',done)};
  status('인쇄 준비 중…');
  await Promise.race([Promise.all([...paper.querySelectorAll('img')].map(img=>img.decode().catch(()=>img.remove()))),new Promise(ok=>setTimeout(ok,8000))]);
  addEventListener('afterprint',done);status('인쇄 창에서 프린터를 고르거나 PDF로 저장하세요.');window.print();
 }
 $('printscript').onclick=()=>print('script');$('printdeck').onclick=()=>print('deck');
 let end=0;
 $('timer').onclick=()=>{end=end?0:Date.now()+1200000};
 setInterval(()=>{let s=Math.max(0,Math.ceil((end-Date.now())/1000));$('timer').textContent=end?Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):'20분 시작'},500);
 function edit(v){
  $('script').readOnly=!v;$('script').hidden=!v;$('read').hidden=v;$('editbox').hidden=!v;
  $('edit').hidden=v;dirty=v;
  for(const k of ['prev','next','jump'])$(k).disabled=v;
 }
 $('edit').onclick=()=>{edit(true);status('원고는 비공개입니다. 공개 문구는 아래에서 별도로 수정하세요.')};
 $('cancel').onclick=()=>{if(!busy&&confirm('이 장의 변경을 취소할까요?')){render();edit(false);push();status('취소했습니다.')}};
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
const BOOK_NAMES=BOOKS.map(b=>[b.id,b.ko,b.abbr]);
export function chapelPage(path){
 if(path!==base&&path!==base+'presenter/')return null;
 const host=path!==base;
 const screen='<article><img hidden id="photo" alt="목포 사랑의 연탄 배달"><div><small id="sub"></small><h1 id="title"></h1><small id="foot"></small></div></article>';
 const nav='<nav><span class="turn"><button id="prev">이전</button><span id="count"></span><button id="next">다음</button></span>';
 const panel=host?'<header><b>정명여고 성탄 채플　12.24 13:10</b> <a id="login" hidden>로그인하고 원고 열기</a> <button id="reload">다시 읽기</button> <a id="doc" target="_blank" rel="noopener" hidden>구글 원고</a> <button id="replace">원고 넣기</button> <a href="/ekodichurch/my/">마이페이지</a></header><section id="import" hidden><h2>원고 넣기 (처음 한 번)</h2><ol><li>쓰시던 구글 원고를 열고 Ctrl+A, Ctrl+C로 전체를 복사합니다.</li><li>아래 칸에 Ctrl+V로 붙여 넣고 「저장하고 열기」를 누릅니다.</li></ol><textarea id="paste" rows="8" aria-label="채플 원고 전체" placeholder="01   0:00   … 부터 12장까지 전체"></textarea><p><label>또는 TXT 파일 <input id="file" type="file" accept=".txt,text/plain"></label></p><button id="store">저장하고 열기</button> <button id="here">저장하지 않고 이 기기에서만 열기</button></section><main hidden id="controls">'+nav+'<select id="jump" aria-label="원고 선택"></select><button id="timer">20분 시작</button><button id="project">발표 화면 열기</button><button id="resend">재전송</button><button id="share">학생용 링크 보내기</button><button id="showqr">스크린에 QR 띄우기</button><span id="live"></span> <span id="screen"></span></nav><h2 id="heading"></h2><div id="read" tabindex="0" aria-label="비공개 설교 원고"></div><textarea id="script" aria-label="비공개 설교 원고 수정" readonly hidden></textarea><div id="tools"><button id="smaller" aria-label="글자 작게">가 −</button><button id="bigger" aria-label="글자 크게">가 +</button><button id="edit">원고와 슬라이드 수정</button><button id="printscript">원고 인쇄</button><button id="printdeck">PPT 인쇄</button></div><details id="notes" hidden><summary>근거 자료 · 설교자만 보임</summary><div id="notelist"></div></details><fieldset id="editbox" hidden><legend>공개 슬라이드 문구</legend><div id="fields"></div><button id="save">원고와 발표 화면에 저장</button><button id="cancel">취소</button></fieldset>'+screen+'</main><section id="paper" hidden></section>':screen+'<section id="verse" aria-live="polite" hidden></section><aside id="qr" hidden><p>휴대폰으로 함께 보기</p>'+qrSvg+'<p>ekodi.kr/ekodichurch/chapel/261224</p><button id="qrclose">화면으로 돌아가기</button></aside>'+nav+'<button id="follow">자동 연결 중</button><button id="full">전체화면</button></nav>';
 const printStyles='@media screen{#paper{display:none}}@media print{html[data-print],html[data-print] body{margin:0;padding:0;background:#fff;text-align:left}html[data-print] body>:not(#paper){display:none!important}#paper.script{color:#111;font:13.5pt/1.62 "Noto Sans KR","Malgun Gothic",system-ui,sans-serif;word-break:keep-all;overflow-wrap:anywhere}#paper.script h1{margin:0 0 5mm;font-size:18pt;line-height:1.3}#paper.script h2{margin:7mm 0 2.5mm;padding-top:2.5mm;border-top:1px solid #999;font-size:14.5pt;line-height:1.4;break-after:avoid}#paper.script p{margin:0 0 3.4mm;orphans:2;widows:2}#paper .line{display:block}#paper .cited{display:block;margin:2mm 0 3mm;padding:1mm 0 1mm 4mm;border-left:2px solid #888}#paper .cited b{display:block;font-size:11.5pt}#paper.deck{-webkit-print-color-adjust:exact;print-color-adjust:exact}#paper .slide{width:297mm;height:209.5mm;break-after:page;break-inside:avoid;display:flex;align-items:center;justify-content:center;gap:8mm;padding:12mm;background:#083438;color:#fff9eb;text-align:center;overflow:hidden}#paper .slide:last-child{break-after:auto}#paper .slide h1{margin:6mm 0;font-size:44pt;line-height:1.35}#paper .slide img{width:52%;max-height:180mm}#paper .slide img+div h1{font-size:30pt}#paper .slide small{display:block;font-size:20pt;color:#ffdfa3}}';
 const styles='*{box-sizing:border-box}#notes{margin:12px auto;padding:0 14px 14px;max-width:900px;text-align:left}#notes summary{padding:12px 0;cursor:pointer;font-weight:700}#notes p{margin:0 0 10px;line-height:1.5;overflow-wrap:anywhere}#notes a{padding:0;background:none;color:#ffdfa3;text-decoration:underline}body{margin:auto;background:#083438;color:#fff9eb;font:18px system-ui;text-align:center}header,nav{padding:8px;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}button,select,a{background:#ffdfa3;padding:9px;border:0;border-radius:7px;color:#112f32;font:inherit;max-width:100%}article{height:83dvh;display:flex;align-items:center;justify-content:center;gap:2vw;padding:2vw}h1{white-space:pre-line;font-size:min(6vw,11vh);line-height:1.3;word-break:keep-all}small{color:#ffdfa3;font-size:min(3vw,5vh)}img{width:55%;max-height:70vh;object-fit:contain}img:not([hidden])+div h1{font-size:3.4vw}textarea{width:100%;padding:14px;font:22px/1.65 system-ui;background:#fffaf0;color:#132e30}#script,#read{height:53dvh}#read{overflow-y:auto;text-align:left;background:#fffaf0;color:#132e30;padding:14px 16px;line-height:1.55;word-break:keep-all;overflow-wrap:anywhere;-webkit-overflow-scrolling:touch}#read p{margin:0 0 .95em}#read .line{display:block;margin:0 0 .32em}#tools{display:flex;gap:8px;justify-content:center;margin:8px}#smaller,#bigger{min-width:64px;font-weight:700}#read .chunk{display:inline-block;max-width:100%}#read .cue{cursor:pointer;color:#0b5c58;font-weight:700}#read .scripture{display:block;margin:.1em 0 .7em}#read .versetoggle{display:block;width:100%;font-size:max(17px,.72em);font-weight:700;padding:12px;text-align:left}#read .versebody{display:block;margin-top:6px;padding:10px 12px;border-left:5px solid #ffc04d;background:#fff}#read .versebody p{margin:0 0 .4em}#read .versebody textarea{font-size:18px}#read .versefoot{display:block;font-size:15px;color:#4b6365}#read .versechange{padding:6px 10px}#verse{height:83dvh;overflow:auto;padding:3vh 6vw;text-align:left;font-size:6vw;line-height:1.5;word-break:keep-all;display:flex;flex-direction:column;justify-content:safe center}#verse h2{margin:0 0 .5em;color:#ffdfa3;font-size:.95em;text-align:center}#verse p{margin:0 0 .4em}#verse sup,#read sup{font-size:.55em;color:#c98a1b;font-weight:700}#verse sup{color:#ffdfa3}#verse small{font-size:.5em;text-align:right}.audience #verse{height:auto;min-height:83dvh}#status{color:#ffdfa3;padding:6px;min-height:1.5em}[hidden]{display:none!important}#import{max-width:760px;margin:auto;padding:12px;text-align:left}#import h2{font-size:22px}#import li{margin:6px 0}#project,#login{background:#ffc04d;font-weight:700}main{max-width:1050px;margin:auto}main article{height:auto}main h1,main img:not([hidden])+div h1{font-size:26px}main small{font-size:15px}@media(orientation:portrait){article{flex-direction:column}img{width:90%}img:not([hidden])+div h1{font-size:6vw}}.turn{display:inline-flex;align-items:center;gap:8px}.audience #prev,.audience #next{display:none}#qr{position:fixed;inset:0;z-index:9;background:#083438;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:min(4vw,6vh)}#qrclose{font-size:18px;padding:10px 20px}#qr svg{height:60vh;max-width:90vw;border-radius:12px}#qr p{margin:1vh}@media(max-width:700px){main .turn{position:fixed;left:0;right:0;bottom:0;z-index:8;padding:8px;padding-bottom:max(8px,env(safe-area-inset-bottom));background:#052428}main .turn button{flex:1;min-height:64px;font-size:22px;font-weight:700}main{padding-bottom:100px}#tools{justify-content:flex-start;overflow-x:auto;padding:0 8px}#tools button{flex:none;white-space:nowrap}#script,#read{height:calc(100dvh - 190px)}#heading{scroll-margin-top:8px;margin:10px 0;font-size:20px}.audience h1,.screen h1{font-size:9vw}.audience img:not([hidden])+div h1{font-size:7.5vw}.audience small{font-size:4.2vw}}'+(host?printStyles:'');
 // 강당 전체화면(버튼·F11 모두): 말씀과 사진만 보이고, 조작 버튼은 마우스를 아래로 가져갈 때만 나타난다.
 const clean=on=>on+' body{overflow:hidden}'+on+' body>:not(article):not(#verse):not(nav):not(#qr){display:none!important}'+on+' article,'+on+' #verse{height:100dvh}'+on+' nav{position:fixed;left:0;right:0;bottom:0;opacity:0}'+on+' nav:hover,'+on+' nav:focus-within:has(:focus-visible){opacity:1}';
 const stage=host?'':clean('html:fullscreen')+'@media(display-mode:fullscreen){'+clean('html')+'}';
 return new Response('<!doctype html><html lang="ko"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>정명여고 성탄 채플</title><style>'+styles+stage+'</style><body><div role="status" id="status"></div>'+panel+'<script>('+client+')('+JSON.stringify(chapelDeck)+(host?','+readingLines.toString()+','+scriptureRefs.toString()+','+JSON.stringify(BOOK_NAMES):'')+')</script></body></html>',{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex','referrer-policy':'no-referrer'}});
}
