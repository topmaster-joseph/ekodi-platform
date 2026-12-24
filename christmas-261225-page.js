// 2026 성탄축하예배(12/25 11:00) 화면 세 가지 — 채플(chapel-261224-page.js)과 같은 방식.
//  /ekodichurch/christmas/261225/            함께 보기: 라이브방송 영상 + 지금 순서 화면 + 순서지 (로그인 없음)
//  /ekodichurch/christmas/261225/?screen=1   예배당 스크린: 지금 순서 화면만
//  /ekodichurch/christmas/261225/presenter/  진행자(목사님 계정): 원고 + 넘기기 + 라이브방송 시작
// 방송 영상은 하나뿐인 EKODI Live 시청 화면을 그대로 넣는다(2026-12-12 소유자 원칙: 방송 모듈 하나).
import {LIVE_VIEWER_SRC} from './christmas-2026-order-sheets.js';
import {CHRISTMAS_LIVE_TITLE} from './christmas-2026-live-panel.js';
import {readingLines} from './chapel-261224-page.js';
import {openingState} from './christmas-261225-deck.js';
import {IMAGES,IMAGE_NAMES} from './christmas-261225-images.js';
// 2026-12-24 소유자 지시: 방송은 마이페이지로 나가지 않고 진행 화면 안에서 연다. 하나뿐인 EKODI Live 방송실을
// 플랫폼이 허용하는 같은 출처 프레임(embed=church-mypage)으로 넣으며, 진행 권한은 방송실이 그대로 확인한다.
export const CHRISTMAS_STUDIO_SRC='/live/church/?mode=studio&activity=event&embed=church-mypage&title='+encodeURIComponent(CHRISTMAS_LIVE_TITLE);
export const CHRISTMAS_WORSHIP_PATH='/ekodichurch/christmas/261225/';
const qrSvg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 37" class="segno"><path fill="#fff" d="M0 0h37v37h-37z"/><path class="qrline" stroke="#000" d="M2 2.5h7m2 0h2m1 0h2m3 0h2m2 0h2m1 0h1m1 0h7m-33 1h1m5 0h1m1 0h5m1 0h3m2 0h2m5 0h1m5 0h1m-33 1h1m1 0h3m1 0h1m2 0h1m1 0h1m3 0h1m3 0h3m2 0h1m1 0h1m1 0h3m1 0h1m-33 1h1m1 0h3m1 0h1m1 0h1m2 0h2m1 0h1m1 0h3m2 0h1m1 0h2m1 0h1m1 0h3m1 0h1m-33 1h1m1 0h3m1 0h1m1 0h2m1 0h3m1 0h1m2 0h3m1 0h1m3 0h1m1 0h3m1 0h1m-33 1h1m5 0h1m2 0h3m5 0h2m2 0h1m1 0h1m2 0h1m5 0h1m-33 1h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7m-25 1h1m1 0h5m1 0h1m3 0h1m-20 1h1m1 0h4m1 0h1m3 0h1m1 0h1m1 0h2m1 0h1m3 0h4m1 0h2m1 0h1m-32 1h4m3 0h1m1 0h3m1 0h1m1 0h1m1 0h3m2 0h2m4 0h4m-32 1h3m1 0h4m1 0h2m2 0h2m1 0h1m6 0h2m3 0h5m-32 1h3m1 0h1m2 0h3m1 0h1m1 0h1m1 0h2m1 0h2m2 0h1m3 0h1m2 0h2m-30 1h1m2 0h3m2 0h1m1 0h1m1 0h1m2 0h2m3 0h3m1 0h2m4 0h1m-32 1h2m1 0h1m2 0h2m3 0h2m4 0h1m1 0h2m1 0h1m3 0h1m2 0h1m-30 1h1m1 0h1m1 0h2m1 0h4m2 0h2m1 0h1m1 0h1m2 0h1m1 0h1m1 0h1m-27 1h1m7 0h1m2 0h4m4 0h2m4 0h1m2 0h3m1 0h1m-30 1h2m1 0h1m3 0h4m4 0h1m1 0h1m1 0h8m-30 1h6m1 0h1m2 0h1m1 0h10m4 0h1m1 0h1m1 0h3m-31 1h1m2 0h4m1 0h1m3 0h1m2 0h1m1 0h1m3 0h1m1 0h3m1 0h2m1 0h1m-33 1h2m1 0h3m1 0h3m3 0h2m1 0h1m3 0h1m1 0h2m1 0h1m2 0h5m-32 1h1m1 0h1m2 0h1m1 0h1m1 0h1m3 0h5m1 0h1m1 0h2m3 0h1m1 0h1m1 0h2m-33 1h1m1 0h1m1 0h2m1 0h1m2 0h1m1 0h2m1 0h2m1 0h3m2 0h1m3 0h2m1 0h1m-31 1h1m2 0h1m1 0h2m3 0h3m3 0h2m5 0h1m1 0h2m1 0h1m2 0h2m-33 1h1m2 0h3m3 0h1m2 0h1m4 0h2m3 0h1m1 0h2m1 0h1m2 0h1m1 0h1m-33 1h2m2 0h1m1 0h3m1 0h2m3 0h1m1 0h1m1 0h2m1 0h8m-22 1h1m8 0h1m6 0h1m3 0h1m1 0h2m-32 1h7m4 0h1m6 0h3m1 0h3m1 0h1m1 0h1m1 0h1m-31 1h1m5 0h1m1 0h1m1 0h1m1 0h4m1 0h2m3 0h3m3 0h4m-32 1h1m1 0h3m1 0h1m1 0h1m1 0h1m4 0h2m1 0h1m4 0h6m3 0h1m-33 1h1m1 0h3m1 0h1m1 0h2m4 0h2m1 0h1m1 0h1m1 0h1m3 0h1m1 0h1m1 0h1m2 0h1m-33 1h1m1 0h3m1 0h1m2 0h1m1 0h1m1 0h3m1 0h1m1 0h2m2 0h1m1 0h1m1 0h6m-33 1h1m5 0h1m1 0h2m4 0h1m1 0h1m5 0h2m1 0h1m1 0h2m1 0h3m-33 1h7m4 0h2m5 0h2m3 0h2m2 0h2"/></svg>';
// 교회 공통 출석 QR(checkin-route.js): 그때 열린 모임으로 출석 요청이 들어간다. 성탄예배 모임은 진행 화면에서 연다.
export const CHECKIN_QR_URL='https://ekodi.kr/checkin?site=church';
const attSvg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 33 39" role="img" aria-label="출석체크 QR"><path fill="#fff" d="M0 0h33v39h-33z"/><path stroke="#000" d="M2 2.5h7m1 0h1m3 0h5m1 0h1m3 0h7m-29 1h1m5 0h1m4 0h2m7 0h1m1 0h1m5 0h1m-29 1h1m1 0h3m1 0h1m1 0h2m1 0h1m1 0h5m2 0h1m1 0h1m1 0h3m1 0h1m-29 1h1m1 0h3m1 0h1m2 0h1m5 0h1m1 0h3m2 0h1m1 0h3m1 0h1m-29 1h1m1 0h3m1 0h1m3 0h1m1 0h1m1 0h1m3 0h1m3 0h1m1 0h3m1 0h1m-29 1h1m5 0h1m1 0h3m1 0h3m1 0h3m1 0h1m1 0h1m5 0h1m-29 1h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7m-19 1h2m1 0h1m1 0h1m3 0h1m-20 1h1m1 0h1m3 0h2m3 0h3m1 0h2m1 0h3m2 0h1m2 0h1m1 0h1m-28 1h1m2 0h1m2 0h2m1 0h1m1 0h1m2 0h6m1 0h2m3 0h2m-23 1h1m1 0h4m1 0h4m2 0h1m1 0h1m1 0h4m1 0h1m-28 1h2m1 0h2m1 0h3m1 0h2m1 0h2m2 0h1m1 0h2m1 0h1m1 0h1m-26 1h3m3 0h3m1 0h6m3 0h5m4 0h1m-29 1h1m2 0h3m2 0h3m2 0h4m1 0h3m1 0h2m3 0h2m-29 1h1m1 0h1m1 0h1m1 0h1m2 0h3m3 0h1m2 0h3m7 0h1m-27 1h1m1 0h2m1 0h2m1 0h1m2 0h1m2 0h1m1 0h1m3 0h3m-25 1h1m1 0h3m1 0h1m3 0h4m1 0h1m4 0h1m1 0h2m4 0h1m-28 1h1m1 0h1m1 0h1m1 0h5m3 0h3m1 0h2m1 0h2m2 0h3m-29 1h3m2 0h2m2 0h1m1 0h1m1 0h7m1 0h1m3 0h1m2 0h1m-27 1h1m4 0h2m1 0h3m1 0h1m3 0h2m1 0h2m1 0h1m-25 1h5m1 0h2m5 0h2m1 0h1m2 0h7m1 0h1m-20 1h4m1 0h4m1 0h1m1 0h1m3 0h3m1 0h1m-29 1h7m1 0h3m1 0h1m2 0h1m1 0h1m2 0h1m1 0h1m1 0h1m3 0h1m-29 1h1m5 0h1m5 0h2m1 0h1m3 0h2m3 0h1m-25 1h1m1 0h3m1 0h1m4 0h3m1 0h2m2 0h7m2 0h1m-29 1h1m1 0h3m1 0h1m2 0h3m3 0h2m2 0h3m2 0h3m1 0h1m-29 1h1m1 0h3m1 0h1m1 0h2m1 0h5m1 0h1m6 0h1m2 0h2m-29 1h1m5 0h1m4 0h2m1 0h1m1 0h1m1 0h1m1 0h1m2 0h1m1 0h1m-26 1h7m1 0h2m2 0h1m1 0h1m3 0h4m2 0h2m2 0h1"/><text x="16.5" y="36.4" text-anchor="middle" font-size="4.6" font-weight="700" fill="#112f32" font-family="Noto Sans KR,Malgun Gothic,sans-serif">출석체크</text></svg>';
const attBox='<div id="att" hidden>'+attSvg+'<i></i></div>';
// 화면 그리기: 진행자 미리보기·회중·스크린·인쇄가 같은 모양을 쓴다.
function drawSlide(box,s){
 const make=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
 const size=s.lines.join('').length,lines=s.lines.map(t=>{
  const p=make('p',''),who=t.match(/^(인도|다같이|회중|인도자)\s\s(.+)$/),verse=t.match(/^(\d{1,3}) (.+)$/);
  if(who){p.className=/^인도/.test(who[1])?'lead':'all';p.append(make('b',who[1]),make('span',who[2]))}
  else if(verse)p.append(make('sup',verse[1]),verse[2]);
  else p.textContent=t;
  return p;
 });
 box.className='slide'+(size>12?' text':'')+(size>110?' long':'')+(s.image?s.full?' full':' pic':'');
 box.replaceChildren(...(s.kicker?[make('small',s.kicker)]:[]),make('h1',s.title),...(lines.length?[make('div','','lines')]:[]),...(s.foot?[make('small',s.foot,'foot')]:[]));
 if(lines.length)box.querySelector('.lines').append(...lines);
 if(s.image){const img=make('img','');img.alt=s.full?s.title:'';img.src=s.image;img.onerror=()=>{img.remove();box.classList.remove('pic','full')};if(s.full)box.replaceChildren(img);else box.prepend(img)}
 // 글이 많으면 화면 안에 들어올 때까지 글자를 줄인다.
 let k=1;box.style.setProperty('--k',k);
 while(k>.5&&box.scrollHeight>box.clientHeight+1)box.style.setProperty('--k',k=Math.round((k-.05)*100)/100);
}
// 스크린 위 작은 카메라 영상: 끌어서 옮기고 모서리(또는 휠)로 크기를 바꾼다. 스크린과 진행 화면 미리보기가 같이 쓴다.
// x·y는 남는 공간의 비율(0~1)이라 화면 크기가 달라도 같은 자리에 놓이고 밖으로 나가지 않는다.
function camBox(box,area,moved){
 const video=box.querySelector('video,svg'),grip=box.querySelector('i');let s={x:1,y:1,w:.24,o:.7},drag=null;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function size(){
  const W=area.clientWidth,H=area.clientHeight,ratio=video.videoWidth/video.videoHeight||(video.viewBox?video.viewBox.baseVal.width/video.viewBox.baseVal.height:16/9),k=Math.min(1,Math.sqrt(ratio*9/16)),w=Math.min(W*s.w*k,H*.96*ratio),m=W*.012; // 세로 영상은 같은 넓이만큼 좁게
  return{W,k,H,w,h:w/ratio,m,fx:Math.max(1,W-w-2*m),fy:Math.max(1,H-w/ratio-2*m)};
 }
 function put(){
  const z=size();
  Object.assign(box.style,{width:z.w+'px',height:z.h+'px',left:z.m+s.x*z.fx+'px',top:z.m+s.y*z.fy+'px'});video.style.opacity=s.o;
  if(!drag)box.dataset.grip=(s.y>.5?'t':'b')+(s.x>.5?'l':'r');
 }
 box.onpointerdown=e=>{e.preventDefault();e.stopPropagation();box.setPointerCapture(e.pointerId);const z=size();drag={px:e.clientX,py:e.clientY,x:s.x*z.fx,y:s.y*z.fy,w:s.w,resize:e.target===grip,left:box.dataset.grip[1]==='l'}};
 box.onpointermove=e=>{
  if(!drag)return;const z=size(),dx=e.clientX-drag.px,dy=e.clientY-drag.py;
  if(drag.resize)s.w=clamp(drag.w+(drag.left?-dx:dx)/z.W/z.k,.1,.7);
  else{s.x=clamp((drag.x+dx)/z.fx,0,1);s.y=clamp((drag.y+dy)/z.fy,0,1)}
  put();moved({x:s.x,y:s.y,w:s.w});
 };
 box.onpointerup=box.onpointercancel=()=>{drag=null;put()};
 box.onclick=e=>e.stopPropagation();
 box.addEventListener('wheel',e=>{e.preventDefault();s.w=clamp(s.w*(e.deltaY<0?1.06:.94),.1,.7);put();moved({x:s.x,y:s.y,w:s.w})},{passive:false});
 video.addEventListener('loadedmetadata',put);video.addEventListener('resize',put);addEventListener('resize',put);
 return next=>{if(next&&!drag)s={...s,...next};put()};
}
const audience=String.raw`function start(first,drawSlide,pictures,camBox){
 const $=id=>document.getElementById(id),api='/storage/api/control/storage/google/christmas-261225/public';
 const screenMode=new URLSearchParams(location.search).get('screen')==='1',wechat=document.documentElement.classList.contains('wechat');
 const timeout=ms=>{if(AbortSignal.timeout)return AbortSignal.timeout(ms);const c=new AbortController();setTimeout(()=>c.abort(),ms);return c.signal};
 document.documentElement.classList.add(screenMode?'screen':'audience');
 let rev=-1,local=0,socket=null,alive=0,retry=0,step=null;
 const status=t=>$('status').textContent=t;
 function show(s){
  drawSlide($('slide'),s.slide);$('qr').hidden=!screenMode||!s.qr;
  if(screenMode)return;
  if(s.order)$('order').replaceChildren(...s.order.map(([name,content,who],i)=>{
   const li=document.createElement('li'),b=document.createElement('b'),span=document.createElement('span');
   b.textContent=name;span.textContent=[content.replace(/\s*\(아래 교독\)/,''),who].filter(Boolean).join(' · ');li.append(b,span);
   if(i===s.step){li.className='now';li.setAttribute('aria-current','step')}else if(i<s.step)li.className='done';
   return li;
  }));
  if(step!==s.step){step=s.step;const now=$('order').querySelector('.now');if(now)$('order').scrollTop=now.offsetTop-$('order').offsetTop-60}
 }
 function apply(s){
  if(!s?.slide||!Number.isInteger(s.rev)||s.rev<rev||Date.now()<local+1500)return;
  rev=s.rev;show(s);status('');
 }
 show(first);
 // 진행자와 같은 컴퓨터에서 연 스크린은 인터넷을 거치지 않고 바로 따라간다(연습 때도).
 const channel=self.BroadcastChannel?new BroadcastChannel('ekodi-christmas-261225'):{postMessage(){}};
 // 카메라 영상도 같은 컴퓨터의 진행 화면에서 바로 받는다(서버를 거치지 않는다).
 const me=Math.random().toString(36).slice(2),video=$('cam').querySelector('video');let cam=null,pc=null,since=0;
 const place=camBox($('cam'),document.documentElement,p=>channel.postMessage({camMove:p}));
 const placeAtt=camBox($('att'),document.documentElement,p=>channel.postMessage({attMove:p}));
 function drop(){pc?.close();pc=null;video.srcObject=null;$('cam').hidden=true}
 function want(){if(!screenMode||!cam?.on)return;if(pc&&(pc.connectionState==='connected'||Date.now()-since<6000))return;since=Date.now();channel.postMessage({camWant:me})}
 setInterval(want,2000);
 async function answer(sdp){
  drop();since=Date.now();const p=pc=new RTCPeerConnection();
  p.ontrack=e=>{video.srcObject=new MediaStream([e.track]);$('cam').hidden=false;video.play().catch(()=>{});place()};
  p.onconnectionstatechange=()=>{if(p===pc&&/failed|disconnected/.test(p.connectionState)){drop();want()}};
  await p.setRemoteDescription({type:'offer',sdp});await p.setLocalDescription();
  if(p.iceGatheringState!=='complete')await new Promise(ok=>{p.onicegatheringstatechange=()=>p.iceGatheringState==='complete'&&ok();setTimeout(ok,2000)});
  if(p===pc)channel.postMessage({camAnswer:me,sdp:p.localDescription.sdp});
 }
 channel.onmessage=({data})=>{
  if(data?.slide){local=Date.now();show(data);status('')}
  if(!screenMode)return;
  if(data?.cam){if(cam&&cam.id!==data.cam.id||!data.cam.on)drop();cam=data.cam;place(cam);want()}
  if(data?.att){$('att').hidden=!data.att.on;placeAtt(data.att)}
  if(data?.camOffer===me)answer(data.sdp).catch(drop);
 };
 channel.postMessage({ready:true});
 const open=()=>socket?.readyState===1;
 function connect(){
  if(socket&&socket.readyState<2)return;
  let ws;try{ws=socket=new WebSocket(location.origin.replace(/^http/,'ws')+'/ekodichurch/christmas/261225/live')}catch{return}
  ws.onopen=()=>{alive=Date.now();retry=0;status('')};
  ws.onmessage=({data})=>{alive=Date.now();if(data==='pong')return;try{apply(JSON.parse(data))}catch{}};
  ws.onclose=()=>{if(socket===ws)setTimeout(connect,Math.min(15000,1000*2**retry++)*(0.5+Math.random()))};
 }
 setInterval(()=>{if(!open())return;if(Date.now()-alive>75000)socket.close();else socket.send('ping')},30000);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(open()&&Date.now()-alive>45000)socket.close();connect()});
 connect();
 async function poll(force){
  if((force||!open())&&!document.hidden){
   try{const r=await fetch(api,{cache:'no-store',credentials:'omit',signal:timeout(15000)});if(!r.ok)throw 0;apply(await r.json())}
   catch{if(!open())status('화면 연결을 기다리는 중입니다.'+(wechat?' · 正在连接…':''))}
  }
  setTimeout(poll,screenMode?2000:wechat?4000:10000+Math.random()*5000);
 }
 void poll(true);
 const awake=()=>{if(!document.hidden)navigator.wakeLock?.request('screen').catch(()=>{})};
 document.addEventListener('visibilitychange',awake);document.addEventListener('click',awake,{once:true});awake();
 // 다음 그림이 늦게 뜨지 않도록 스크린은 기본 그림을 미리 받아 둔다.
 if(screenMode&&!wechat)setTimeout(()=>pictures.forEach(p=>{new Image().src=p}),1500);
 $('full').onclick=()=>document.documentElement.requestFullscreen?.();
 $('share').onclick=async()=>{const url=location.origin+location.pathname;try{if(navigator.share)await navigator.share({title:document.title,url});else{await navigator.clipboard.writeText(url);status('링크를 복사했습니다.'+(wechat?' · 链接已复制':''))}}catch{}};
 $('play').onclick=()=>{const f=document.querySelector('iframe');f.src=f.dataset.src;f.hidden=false;$('play').hidden=true};
 if(!document.documentElement.requestFullscreen)$('full').hidden=true;
 if(wechat){$('full').textContent='전체화면 · 全屏';$('share').textContent='링크 복사 · 复制链接'}
}`;
const presenter=String.raw`function start(first,drawSlide,readingLines,studioSrc,pictures,names,camBox){
 const $=id=>document.getElementById(id),api='/storage/api/control/storage/google/christmas-261225/';
 const SESSION='sb-renzehysxirjilvdxacv-auth-token',AUTH='https://renzehysxirjilvdxacv.supabase.co/auth/v1/',KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
 const PLACE='ekodi-christmas-261225-index',AIR='ekodi-christmas-261225-air',SIZE='ekodi-chapel-font';
 let frame=null,deck=null,index=0,air=false,qr=false,busy=false,editing=false;
 const problem=(message,code)=>Object.assign(Error(message),{code}),status=t=>$('status').textContent=t;
 // 로그인: 채플 진행 화면과 같은 에코디 통합 로그인 세션(저장된 로그인 → 자동 연장 → 로그인 버튼).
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
 const hash=new URLSearchParams(location.hash.slice(1)),token=hash.get('ekodi_token');
 if(token){handoff={type:hash.get('ekodi_type')||'email',token_hash:token};history.replaceState(null,'',location.pathname+location.search)}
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
  throw problem('목사님 계정으로 로그인하면 진행 화면이 열립니다.','LOGIN_REQUIRED');
 }
 async function call(name,data){
  const res=await fetch(api+name,{method:'POST',cache:'no-store',credentials:'omit',headers:{'content-type':'application/json',authorization:'Bearer '+await bearer()},body:JSON.stringify(data),signal:AbortSignal.timeout(30000)});
  const body=await res.json().catch(()=>({}));
  if(!res.ok)throw problem(body.error||'연결을 확인해 주세요.',body.code||'');
  return body;
 }
 function fail(e){
  status(e.message+(e.code&&!/LOGIN_REQUIRED|PREACHER_ONLY/.test(e.code)?' ('+e.code+')':''));
  if(e.code==='LOGIN_REQUIRED'||e.code==='PREACHER_ONLY')$('login').hidden=false;
 }
 $('login').href='/auth/?site=church&direct=1&return_to='+encodeURIComponent(location.origin+location.pathname);
 const slide=()=>deck.slides[index],label=s=>s.title+(s.pages>1?' '+s.page+'/'+s.pages:'');
 const channel=new BroadcastChannel('ekodi-christmas-261225');
 const local=()=>{if(deck)channel.postMessage({slide:(({kicker,title,lines,foot,image,full})=>({kicker,title,lines,foot,image,full}))(slide()),step:slide().step,qr})};
 // 스크린 카메라: 노트북 카메라나 방송실에 QR로 연결한 휴대폰 영상을 이 컴퓨터에서 연 스크린 위에 겹쳐 보여 준다.
 const CAM='ekodi-christmas-261225-cam';
 let cam={on:false,id:0,x:1,y:1,w:.24,o:.7,from:''},stream=null,asked=false,starting=false;const peers=new Map();
 try{cam={...cam,...JSON.parse(localStorage.getItem(CAM)||'{}'),on:false,id:Date.now()}}catch{}
 const box=$('cam'),face=box.querySelector('video');
 const tellCam=()=>channel.postMessage({cam:{on:cam.on&&!!stream,id:cam.id,x:cam.x,y:cam.y,w:cam.w,o:cam.o}});
 const keepCam=()=>{try{localStorage.setItem(CAM,JSON.stringify({x:cam.x,y:cam.y,w:cam.w,o:cam.o,from:cam.from}));sessionStorage.setItem(CAM,cam.on?'1':'')}catch{}};
 const place=camBox(box,$('slide'),p=>{Object.assign(cam,p);keepCam();tellCam()});
 // 미리보기를 다시 그릴 때마다 그 위에 카메라 칸을 다시 얹는다.
 const cover=()=>{coverAtt();box.hidden=!cam.on||!stream;if(box.parentNode!==$('slide'))$('slide').append(box);if(!box.hidden){place(cam);face.play().catch(()=>{})}};
 // 출석 QR: 처음 켤 때 오늘 성탄예배 모임을 연다. 이미 열려 있으면 그대로 쓴다.
 const ATT='ekodi-christmas-261225-att',MEETING={title:'2026 성탄축하예배',starts_at:'2026-12-25T02:00:00.000Z'};
 let att={on:false,x:0,y:1,w:.2,o:1};try{att={...att,...JSON.parse(localStorage.getItem(ATT)||'{}'),on:sessionStorage.getItem(ATT)==='1'}}catch{}
 const abox=$('att'),keepAtt=()=>{try{const{x,y,w}=att;localStorage.setItem(ATT,JSON.stringify({x,y,w}));sessionStorage.setItem(ATT,att.on?'1':'')}catch{}};
 const tellAtt=()=>channel.postMessage({att});
 const placeAtt=camBox(abox,$('slide'),p=>{Object.assign(att,p);keepAtt();tellAtt()});
 const coverAtt=()=>{abox.hidden=!att.on;if(abox.parentNode!==$('slide'))$('slide').append(abox);if(att.on)placeAtt(att);$('attend').textContent=att.on?'출석 QR 숨기기':'출석 QR 보이기';$('attend').setAttribute('aria-pressed',String(att.on))};
 async function presence(method,body){
  const res=await fetch('/checkin/api?tenant=ekodi-church',{method,cache:'no-store',headers:{apikey:KEY,authorization:'Bearer '+await bearer(),'content-type':'application/json'},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(20000)}),d=await res.json().catch(()=>({}));
  if(!res.ok)throw problem(res.status===403?'이 계정에는 교회 출석 관리 권한이 없습니다.':'출석 서비스가 응답하지 않습니다.',d.error||'HTTP_'+res.status);
  return d;
 }
 $('multi').onclick=()=>$('multibox').showModal();$('multiclose').onclick=()=>$('multibox').close();
 $('attend').onclick=async()=>{
  if(att.on){att.on=false;keepAtt();coverAtt();tellAtt();status('출석 QR을 숨겼습니다.');return}
  $('attend').disabled=true;status('출석 모임을 확인하는 중…');
  try{
   const list=(await presence('GET')).sessions||[],mine=x=>x.title===MEETING.title&&Date.parse(x.starts_at)===Date.parse(MEETING.starts_at),found=list.find(x=>mine(x)&&x.status==='open');
   if(!found&&list.some(mine))throw problem('성탄예배 출석이 이미 마감되어 있습니다. 「출석 확인」에서 모임을 다시 열어 주세요.','');
   if(!found)await presence('POST',{action:'open_session',request_id:crypto.randomUUID(),data:MEETING});
   att.on=true;keepAtt();coverAtt();tellAtt();
   const now=Date.now(),start=Date.parse(MEETING.starts_at);
   status(now<start-108e5?'출석 QR을 띄웠습니다. 출석은 오전 8시부터 됩니다.':'출석 QR을 띄웠습니다. 찍은 분은 「출석 확인」에서 승인하면 기록됩니다.');
  }catch(e){fail(e)}finally{$('attend').disabled=false}
 };
 function cutCam(){for(const p of peers.values())p.close();peers.clear();if(stream&&cam.from!=='phone')stream.getTracks().forEach(t=>t.stop());stream=null;face.srcObject=null;cam.id++}
 function showStream(next){cutCam();stream=next;face.srcObject=next;cover();tellCam()}
 const phoneStream=()=>{try{return[...frame.contentDocument.querySelectorAll('video[data-overlay-video]')].map(v=>v.srcObject).filter(m=>m?.getVideoTracks().some(t=>t.readyState==='live')).pop()||null}catch{return null}};
 async function listCams(){
  const found=(await navigator.mediaDevices?.enumerateDevices?.().catch(()=>[])||[]).filter(d=>d.kind==='videoinput'&&d.deviceId);
  $('camfrom').replaceChildren(new Option('노트북 카메라',''),...(found.length>1?found.map((d,i)=>new Option(d.label||'카메라 '+(i+1),d.deviceId)):[]),new Option('휴대폰 카메라 (QR 연결)','phone'));
  $('camfrom').value=cam.from;if($('camfrom').selectedIndex<0)$('camfrom').value=cam.from='';
 }
 async function startCam(){
  if(starting)return;starting=true;const from=cam.from;
  try{
   if(from==='phone'){
    const m=phoneStream();if(m){showStream(m);status('휴대폰 카메라가 스크린에 나옵니다. 끌어서 옮길 수 있습니다.');return}
    if(stream)showStream(null);
    status('휴대폰으로 방송 화면의 QR을 찍고, 방송 화면에서 「승인」을 눌러 주세요. 연결되면 자동으로 나옵니다.');
    if(!frame)await openLive();
    const button=frame?.contentDocument?.getElementById('openManagementCameraButton');
    if(!asked&&button&&frame.contentDocument.querySelector('.studio-tab')){asked=true;button.click()}
    return;
   }
   if(stream)return;
   const video={width:{ideal:960},height:{ideal:540},frameRate:{ideal:24}};
   let m;try{m=await navigator.mediaDevices.getUserMedia({video:from?{...video,deviceId:{exact:from}}:video})}catch(e){if(!from||e.name==='NotAllowedError')throw e;cam.from='';m=await navigator.mediaDevices.getUserMedia({video})}
   if(!cam.on||cam.from!==from&&cam.from){m.getTracks().forEach(t=>t.stop());return}
   showStream(m);await listCams();status('카메라가 스크린에 나옵니다. 영상을 끌어서 옮기고 모서리로 크기를 바꾸세요.');
  }catch(e){setCam(false);status(e.name==='NotAllowedError'?'카메라 권한을 허용해 주세요(주소창 왼쪽 표시 → 카메라).':'카메라를 열지 못했습니다. 다른 프로그램이 쓰고 있지 않은지 확인해 주세요.')}
  finally{starting=false}
 }
 function setCam(on){
  cam.on=on;asked=false;$('camera').textContent=on?'카메라 숨기기':'카메라 보이기';$('camera').setAttribute('aria-pressed',String(on));$('camset').hidden=!on;
  if(on){void listCams().then(startCam)}else cutCam();
  keepCam();cover();tellCam();
 }
 $('camera').onclick=()=>{setCam(!cam.on);if(!cam.on)status('스크린에서 카메라를 숨겼습니다.')};
 $('camfrom').onchange=()=>{cutCam();cam.from=$('camfrom').value;asked=false;keepCam();cover();tellCam();void startCam()};
 $('camclear').value=Math.round(cam.o*100);$('camclear').oninput=()=>{cam.o=$('camclear').value/100;keepCam();cover();tellCam()};
 // 휴대폰이 연결되거나 끊기는 것, 카메라가 멈추는 것을 지켜본다.
 setInterval(()=>{if(!cam.on||starting)return;if(stream&&!stream.getVideoTracks().some(t=>t.readyState==='live')){showStream(null);cover()}if(!stream)void startCam()},2000);
 async function offer(to){
  if(!stream||!cam.on)return;
  peers.get(to)?.close();const p=new RTCPeerConnection();peers.set(to,p);
  p.addTrack(stream.getVideoTracks()[0],stream);await p.setLocalDescription();
  if(p.iceGatheringState!=='complete')await new Promise(ok=>{p.onicegatheringstatechange=()=>p.iceGatheringState==='complete'&&ok();setTimeout(ok,2000)});
  if(peers.get(to)===p)channel.postMessage({camOffer:to,sdp:p.localDescription.sdp});
 }
 channel.onmessage=({data:d})=>{
  if(d?.ready){local();tellCam();tellAtt()}
  if(d?.camWant)offer(d.camWant).catch(()=>{});
  if(d?.camAnswer)peers.get(d.camAnswer)?.setRemoteDescription({type:'answer',sdp:d.sdp}).catch(()=>{});
  if(d?.attMove){Object.assign(att,d.attMove);keepAtt();coverAtt()}
  if(d?.camMove){Object.assign(cam,d.camMove);keepCam();cover()}
 };
 // 방송 중 3열 화면에서 다음 화면을 미리 보여 준다.
 const drawNext=()=>{const n=deck.slides[index+1];$('nextslide').hidden=!n;if(n)drawSlide($('nextslide'),n)};
 function render(){
  const s=slide(),next=deck.slides[index+1];
  drawSlide($('slide'),s);cover();drawNext();
  $('count').textContent=(index+1)+' / '+deck.slides.length;$('jump').value=index;
  $('heading').textContent=label(s);$('after').textContent=next?'다음: '+label(next):'마지막 화면입니다.';
  $('read').replaceChildren(...readingLines(s.script).map(paragraph=>{
   const p=document.createElement('p');
   p.append(...paragraph.map(chunks=>{const line=document.createElement('span');line.className='line';chunks.forEach((text,i)=>{const c=document.createElement('span');c.className='chunk';c.textContent=text;line.append(...(i?[' ',c]:[c]))});return line}));
   return p;
  }));
  $('read').scrollTop=0;
  $('prev').disabled=editing||index===0;$('next').disabled=editing||index===deck.slides.length-1;
 }
 function go(n){
  if(!deck||editing)return;
  index=Math.max(0,Math.min(deck.slides.length-1,n));render();local();if(innerWidth<=700)$('heading').scrollIntoView();
  try{sessionStorage.setItem(PLACE,String(index))}catch{}
  if(air){queued=true;void drain()}
 }
 let queued=false,moving=false;
 async function drain(){
  if(moving)return;moving=true;
  try{while(queued&&air){
   queued=false;const target=index;
   try{const r=await call('move',{index:target,rev:deck.rev,qr});$('sent').textContent='송출 중 '+(target+1)+'번'+(Number.isInteger(r.viewers)?' · 화면 '+r.viewers+'개 연결':'')}
   catch(e){
    if(e.code==='DECK_CHANGED'){await open('');queued=air;continue}
    $('sent').textContent=e.code==='LOGIN_REQUIRED'?'다른 기기 전송 안 됨 · 로그인 필요':'다른 기기 전송 실패 · 「다시 보내기」를 누르세요';if(e.code==='LOGIN_REQUIRED')fail(e);
   }
  }}finally{moving=false}
 }
 function setAir(on,send){
  air=on;try{sessionStorage.setItem(AIR,on?'1':'')}catch{}
  $('air').textContent=on?'송출 멈추기':'화면 송출 시작';$('air').setAttribute('aria-pressed',String(on));$('resend').hidden=!on;
  document.documentElement.classList.toggle('onair',on);
  if(!on)$('sent').textContent='연습 중 · 회중 화면은 바뀌지 않습니다';
  else if(send)go(index);
 }
 $('air').onclick=()=>setAir(!air,true);$('resend').onclick=()=>go(index);
 $('prev').onclick=()=>go(index-1);$('next').onclick=()=>go(index+1);$('jump').onchange=e=>go(Number(e.target.value));
 document.onkeydown=e=>{
  if(!deck||/TEXTAREA|SELECT|INPUT/.test(e.target.tagName))return;
  const n={ArrowRight:index+1,PageDown:index+1,ArrowLeft:index-1,PageUp:index-1,Home:0,End:deck.slides.length-1}[e.key];
  if(n!==undefined){e.preventDefault();go(n)}
 };
 function take(next,keep){
  const at=keep&&deck?slide().key:'';deck=next;
  if(at){const same=deck.slides.findIndex(s=>s.key===at);if(same>=0&&deck.slides[index]?.key!==at)index=same}
  index=Math.min(index,deck.slides.length-1);
  $('jump').replaceChildren(...deck.slides.map((s,i)=>new Option((i+1)+'. '+label(s),i)));
  $('doc').hidden=!deck.docUrl;if(deck.docUrl)$('doc').href=deck.docUrl;
  $('controls').hidden=false;$('login').hidden=true;render();local();
 }
 async function open(message){
  if(busy)return;busy=true;
  try{
   status(message||'원본을 읽는 중…');const next=await call('open',{});take(next,true);
   status(next.code?'성탄메시지 구글 원본이 응답하지 않아 마지막으로 읽은 내용으로 열었습니다. ('+next.code+')':'순서지와 성탄메시지 원본이 연결되었습니다.');
  }catch(e){fail(e)}finally{busy=false}
 }
 $('reload').onclick=async()=>{if(editing)return;await open();if(air)go(index)};
 // 편집: 그림·화면 문구·원고를 한곳에서 고친다. 고치는 동안 「지금 화면」에 바로 보이고, 저장해야 회중 화면에 나간다.
 const FIELDS=['kicker','title','body','foot','script'],UPLOADED='/storage/api/control/storage/google/christmas-261225/image/';
 let chosen=[],extra=[];
 const urlOf=n=>n.startsWith('u-')?UPLOADED+n.slice(2):pictures.find(p=>p.endsWith('/'+n+'.svg')),nameOf=p=>p.split('/').pop().replace('.svg','');
 function draft(){
  const mine=chosen.filter(n=>n.startsWith('u-')),full=$('efull').checked&&chosen.length>0;
  const button=(name,url,text)=>{
   const b=document.createElement('button');b.type='button';b.className='pick';b.setAttribute('aria-pressed',String(name?chosen.includes(name):!chosen.length));
   if(url){const i=document.createElement('img');i.src=url;i.alt=text;b.append(i)}else b.textContent=text;
   if(name.startsWith('u-'))b.title='누르면 뺍니다';
   b.onclick=()=>{if(!name)chosen=[];else if(name.startsWith('u-'))chosen=chosen.filter(n=>n!==name);else{chosen=[name];$('efull').checked=false}draft()};
   return b;
  };
  $('epics').replaceChildren(button('','','그림 없음'),...pictures.map(p=>button(nameOf(p),p,names[nameOf(p)])),...mine.map((n,i)=>button(n,urlOf(n),'올린 이미지 '+(i+1))));
  $('eextra').hidden=!extra.length;
  $('eextras').replaceChildren(...extra.map((n,i)=>{const b=document.createElement('button'),im=document.createElement('img');b.type='button';b.className='pick';b.title='누르면 뺍니다';im.src=urlOf(n);im.alt='추가한 화면 '+(i+1)+' 빼기';b.append(im);b.onclick=()=>{extra=extra.filter((_,k)=>k!==i);draft()};return b}));
  $('efullbox').hidden=!chosen.length;
  drawSlide($('slide'),{kicker:$('ekicker').value.trim(),title:$('etitle').value.trim(),lines:($('ebody').value.trim().split(/\n[ \t]*\n/)[0]||'').split('\n').map(l=>l.trim()).filter(Boolean),foot:$('efoot').value.trim(),image:chosen.length?urlOf(chosen[0]):undefined,full});cover();
 }
 for(const n of FIELDS)$('e'+n).oninput=draft;$('efull').onchange=draft;
 async function shrink(file){
  let img;try{img=await createImageBitmap(file)}catch{throw problem('이 이미지는 열 수 없습니다. JPG나 PNG로 올려 주세요.','IMAGE_FORMAT')}
  const k=Math.min(1,2200/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);img.close();
  return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(problem('이미지를 읽지 못했습니다.','IMAGE_FORMAT')),'image/jpeg',.88));
 }
 async function sendImages(list){
   const added=[];
   for(const [i,f] of list.entries()){
    status('이미지 올리는 중… '+(i+1)+'/'+list.length);
    const res=await fetch(api+'image',{method:'POST',cache:'no-store',credentials:'omit',headers:{'content-type':'image/jpeg',authorization:'Bearer '+await bearer()},body:await shrink(f),signal:AbortSignal.timeout(60000)}),r=await res.json().catch(()=>({}));
    if(!res.ok)throw problem(r.error||'이미지를 올리지 못했습니다.',r.code||'');
    added.push(r.name);
   }
   return added;
 }
 const imagesIn=files=>[...files].filter(f=>f.type.startsWith('image/')).slice(0,12);
 async function upload(files){
  const list=imagesIn(files);if(!list.length||busy)return;
  busy=true;$('esave').disabled=true;
  try{
   const added=await sendImages(list);
   if(editing){chosen=[...new Set([...chosen.filter(n=>n.startsWith('u-')),...added])].slice(0,12);if(chosen.length>1)$('efull').checked=true;draft()}
   status('이미지를 올렸습니다. 「저장」을 누르면 화면에 반영됩니다.');
  }catch(e){fail(e)}finally{busy=false;$('esave').disabled=false;$('efile').value=''}
 }
 $('efile').onchange=()=>upload($('efile').files);
 // 바로 추가하기: 이미지를 고르면(또는 Ctrl+V) 저장까지 끝낸다. 지금 회중 화면은 그대로 두고 바로 다음 화면이 된다.
 async function quickAdd(files){
  const list=imagesIn(files);if(!list.length||busy||editing||!deck)return;
  busy=true;$('quick').disabled=true;
  try{
   const at=slide(),e={extra:[],...at.edit},added=await sendImages(list),own=e.full?e.images.length:at.pages-e.extra.length,change={};
   if(at.page<own&&e.full)change.images=e.images.toSpliced(at.page,0,...added);
   else change.extra=e.extra.toSpliced(Math.max(0,at.page-own),0,...added);
   status('저장하는 중…');take(await call('save',{key:at.key,rev:deck.rev,...change}),true);
   status('이미지 '+added.length+'장을 추가했습니다. '+(at.page<own&&!e.full?'「'+at.title+'」 마지막 화면 다음에 나옵니다.':'「다음」을 누르면 나옵니다.'));if(air)go(index);
  }catch(x){fail(x)}finally{busy=false;$('quick').disabled=false;$('qfile').value=''}
 }
 $('quick').onclick=()=>$('qfile').click();$('qfile').onchange=()=>quickAdd($('qfile').files);
 document.addEventListener('paste',e=>{if(e.clipboardData?.files.length){e.preventDefault();void(editing?upload:quickAdd)(e.clipboardData.files)}});
 $('editbox').ondragover=e=>e.preventDefault();$('editbox').ondrop=e=>{e.preventDefault();void upload(e.dataTransfer.files)};
 $('slide').onclick=()=>{if(deck&&!editing)edit(true)};
 function edit(on){
  editing=on;$('editbox').hidden=!on;$('edit').hidden=on;$('jump').disabled=on;
  $('read').hidden=on;document.documentElement.classList.toggle('editing',on);
  if(on){
   const e=slide().edit;for(const n of FIELDS)$('e'+n).value=e[n];
   chosen=[...e.images];extra=[...(e.extra||[])];$('efull').checked=e.full;$('ereset').hidden=!slide().edited;render();draft();
   if(innerWidth<1000)$('editbox').scrollIntoView();
  }else render();
 }
 $('edit').onclick=()=>edit(true);$('ecancel').onclick=()=>edit(false);
 async function save(extra){
  if(busy)return;busy=true;status('저장하는 중…');
  try{const next=await call('save',{key:slide().key,rev:deck.rev,...extra});editing=false;take(next,true);edit(false);status('저장했습니다.');if(air)go(index)}
  catch(e){fail(e)}finally{busy=false}
 }
 $('esave').onclick=()=>save({...Object.fromEntries(FIELDS.map(n=>[n,$('e'+n).value])),images:chosen,full:$('efull').checked,extra});$('ereset').onclick=()=>{if(confirm('이 순서의 그림·문구·원고를 처음 내용으로 되돌릴까요?'))save({reset:true})};
 $('project').onclick=()=>window.open('../?screen=1','ekodi-christmas-screen');
 $('showqr').onclick=()=>{qr=!qr;$('showqr').textContent=qr?'함께보기 QR 내리기':'함께보기 QR';go(index)};
 $('share').onclick=async()=>{const url=location.origin+'/ekodichurch/christmas/261225/';try{if(navigator.share)await navigator.share({title:'2026 성탄축하예배 함께 보기',url});else{await navigator.clipboard.writeText(url);status('함께 보기 링크를 복사했습니다.')}}catch{}};
 let size=24;try{size=Number(localStorage.getItem(SIZE))||24}catch{}
 function setFont(n){size=Math.max(16,Math.min(56,n));$('read').style.fontSize=size+'px';try{localStorage.setItem(SIZE,String(size))}catch{}}
 $('smaller').onclick=()=>setFont(size-3);$('bigger').onclick=()=>setFont(size+3);setFont(size);
 // 라이브방송이 실제로 나가고 있는지 방송 서버에 물어 표시한다.
 let liveTimer=0;
 async function live(){
  clearTimeout(liveTimer);
  if(!document.hidden){
   try{const r=await(await fetch('/api/realtime/live?tenant=ekodichurch',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)})).json();
    $('onlive').textContent=r.live?'● 방송 중 · '+(r.room?.title||''):'방송 전';$('onlive').className=r.live?'on':''}
   catch{$('onlive').textContent='방송 상태 확인 안 됨'}
  }
  liveTimer=setTimeout(live,20000);
 }
 void live();
 // 방송실: 이 화면의 로그인을 그대로 쓰고, 방송이 길어져도 끊기지 않게 로그인을 계속 이어 준다.
 let retried=false;
 const lend=async()=>{const t=await bearer();try{sessionStorage.setItem('ekodi-auth-token',t)}catch{}};
 const onAir=()=>{try{return frame?.contentDocument.getElementById('programBadge')?.textContent.trim()==='LIVE'}catch{return false}};
 setInterval(()=>{if(frame)void lend().catch(()=>{})},240000);
 function dress(){
  let doc;try{doc=frame.contentDocument;if(frame.contentWindow.location.pathname!=='/live/church/')throw 0}catch{if(!retried){retried=true;frame.src=studioSrc;return}status('방송 화면을 열지 못했습니다. 새로고침한 뒤 다시 눌러 주세요.');return}
  setTimeout(()=>{retried=false},5000);
  const css=doc.createElement('style');
  // 좁은 칸에서도 영상 바로 아래에 「방송 시작」과 카메라·마이크 버튼이 오게 순서만 바꾼다. 기능은 그대로다.
  css.textContent=[
   '.live-shell{width:100%!important;margin:0!important;padding:0!important}',
   '#studioView.studio:not(.hidden){display:flex!important;flex-direction:column!important;max-width:none!important;min-height:0!important;gap:8px!important}',
   '#programStage.stage{position:relative!important;top:0!important;flex:none!important;max-height:none!important;min-height:0!important;margin:0 auto!important}',
   '#programStage.stage:not(.portrait){width:min(100%,80vh)!important}',
   '.compact-panel{display:flex!important;flex-direction:column!important;gap:8px!important;width:100%!important;max-height:none!important;overflow:visible!important;padding:8px!important;border:0!important}',
   '.compact-panel>*{margin:0!important}',
   // 순서: 방송 시작 → 상태 → 카메라·마이크 → 공유 링크 → 비공개 테스트 → 세부 설정 → 연결 상태
   '.compact-panel .broadcast-actions{order:-9!important;display:flex!important;gap:8px!important;position:static!important;padding:0!important;box-shadow:none!important}',
   '.compact-panel .broadcast-actions button{flex:1 1 0!important;min-height:52px!important;font-size:18px!important;font-weight:700!important}',
   '.compact-panel #statusLog{order:-8!important;text-align:center!important;font-size:14px!important}',
   '.compact-panel .compact-controls{order:-7!important;display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:6px!important}',
   '.compact-panel .compact-controls button{min-height:46px!important;padding:4px!important;font-size:14px!important}',
   '.compact-panel .studio-status-strip{order:-6!important;justify-content:center!important}','.compact-panel .studio-status-strip span{font-size:13px!important}',
   '.compact-panel #liveShare,.compact-panel #roomLinks,.compact-panel #hostAccessStatus,.compact-panel #hostAccessLogin{order:-5!important}',
   '.compact-panel .church-rehearsal{order:-4!important;padding:10px!important}.compact-panel .church-rehearsal>p:not(#localRehearsalStatus){display:none!important}',
   '.compact-panel .studio-tabs{order:-3!important;display:flex!important}.compact-panel .studio-tab{flex:1 1 0!important}.compact-panel .studio-tab{font-size:14px!important;min-height:38px!important}.compact-panel .studio-tab-body{order:-2!important}',
   '.compact-panel #connectionCheck{order:-1!important}',
   '.compact-panel .studio-title{display:none!important}',
   // 「예배」 탭은 주일예배 순서 조작이라 이 화면의 넘기기와 헷갈린다.
   '#churchHostGuide,.studio-tab[data-worship]{display:none!important}',
  ].map(rule=>rule.startsWith('//')?'':rule.replace(/(^|\})([^{}]+)\{/g,(_,end,sel)=>end+sel.split(',').map(x=>'html body '+x).join(',')+'{')).join('');
  // 방송실이 탭을 만든 뒤에 「예배」 탭을 감추고, 그 탭이 열려 있었으면 첫 탭을 연다.
  const tidy=n=>{const tabs=[...doc.querySelectorAll('.studio-tab')],worship=tabs.find(t=>t.textContent.trim()==='예배');if(!worship){if(n)setTimeout(tidy,500,n-1);return}worship.dataset.worship='1';if(worship.classList.contains('active'))tabs.find(t=>t!==worship)?.click()};
  tidy(20);
  doc.head.append(css);
  // 「방송 관리 화면」 같은 링크가 이 칸 안에서 열리면 방송실이 닫힌다. 모두 새 탭으로 연다(2026-12-25 실사용에서 발견).
  doc.addEventListener('click',e=>{const a=e.target.closest?.('a[href]');if(a&&a.target!=='_top'&&!a.getAttribute('href').startsWith('#')){a.target='_blank';a.rel='noopener'}},true);
  frame.contentWindow.addEventListener('ekodi:live:room',()=>setTimeout(live,1500));
 }
 async function openLive(){
  if(frame)return;
  try{await lend()}catch(e){fail(e);return}
  frame=document.createElement('iframe');frame.title='라이브방송 준비실';frame.allow='camera; microphone; display-capture; fullscreen; autoplay; clipboard-write';frame.allowFullscreen=true;
  frame.onload=dress;frame.src=studioSrc;$('studio').append(frame);$('studio').hidden=false;document.documentElement.classList.add('withlive');
  $('broadcast').textContent='방송 화면 닫기';render();
  if(innerWidth<1000)$('studio').scrollIntoView();
 }
 function closeLive(){
  if(onAir()){status('방송 중입니다. 방송 화면에서 「방송 종료」를 먼저 눌러 주세요.');return}
  if(cam.on&&cam.from==='phone')setCam(false);
  frame.remove();frame=null;$('studio').hidden=true;document.documentElement.classList.remove('withlive');$('broadcast').textContent='라이브방송 열기';render();
 }
 $('broadcast').onclick=()=>frame?closeLive():openLive();
 async function print(kind){
  if(!deck){status('먼저 로그인해 주세요.');return}
  const make=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e},paper=$('paper'),page=make('style',kind==='deck'?'@page{size:A4 landscape;margin:0}':'@page{size:A4 portrait;margin:16mm 17mm}');
  paper.className=kind;
  if(kind==='deck')paper.replaceChildren(...deck.slides.map(s=>{const box=document.createElement('div');drawSlide(box,s);return box}));
  else paper.replaceChildren(make('h1','2026 성탄축하예배 진행 원고'),...deck.slides.map((s,i)=>{
   const part=make('section','');part.append(make('h2',(i+1)+'. '+label(s)));
   for(const paragraph of readingLines(s.script)){const p=make('p','');p.append(...paragraph.map(chunks=>make('span',chunks.join(' '),'line')));part.append(p)}
   return part;
  }));
  await Promise.all([...paper.querySelectorAll('img')].map(i=>i.decode().catch(()=>{})));
  document.head.append(page);paper.hidden=false;document.documentElement.dataset.print=kind;
  const done=()=>{delete document.documentElement.dataset.print;paper.hidden=true;paper.replaceChildren();page.remove();removeEventListener('afterprint',done)};
  addEventListener('afterprint',done);status('인쇄 창에서 프린터를 고르거나 PDF로 저장하세요.');window.print();
 }
 $('printscript').onclick=()=>print('script');$('printdeck').onclick=()=>print('deck');
 const awake=()=>{if(!document.hidden)navigator.wakeLock?.request('screen').catch(()=>{})};
 document.addEventListener('visibilitychange',awake);document.addEventListener('click',awake,{once:true});awake();
 window.onbeforeunload=e=>{if(editing||onAir()){e.preventDefault();e.returnValue=''}};
 // 예배 중 새로고침해도 보던 순서와 송출 상태에서 이어진다(이 탭에서만).
 let was=false;try{index=Math.max(0,Number(sessionStorage.getItem(PLACE))||0);was=sessionStorage.getItem(AIR)==='1'}catch{}
 setAir(was,false);
 void listCams();try{if(sessionStorage.getItem(CAM)==='1')setCam(true)}catch{}
 addEventListener('resize',()=>{if(deck){if(editing)draft();else{drawSlide($('slide'),slide());cover()}drawNext()}});
 void open().then(()=>{if(deck&&new URLSearchParams(location.search).get('live')==='1')void openLive()});
}`;
const slideStyles='.slide{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2cqh;container-type:size;width:100%;aspect-ratio:16/9;padding:4%;background:#083438;color:#fff9eb;text-align:center;word-break:keep-all;overflow:hidden}.slide h1{margin:0;font-size:calc(8.4cqw*var(--k,1));line-height:1.25;white-space:pre-line}.slide small{color:#ffdfa3;font-size:3.2cqw}.slide .lines{display:flex;flex-direction:column;gap:2.2cqh;max-width:94cqw}.slide p{margin:0;font-size:calc(4.7cqw*var(--k,1));line-height:1.45}.slide.text h1{font-size:calc(4.6cqw*var(--k,1));color:#ffdfa3}.slide.long p{font-size:calc(3.7cqw*var(--k,1))}.slide sup{color:#ffdfa3;font-size:.6em;margin-right:.35em}.slide .lead,.slide .all{display:flex;text-align:left}.slide p b{flex:0 0 4em;color:#ffdfa3;font-weight:600}.slide .all span{font-weight:700}.slide .foot{white-space:pre-line}.slide{position:relative}.slide>*{position:relative;z-index:1}.slide>img{position:absolute;z-index:0;inset:0;width:100%;height:100%;object-fit:cover}.slide.pic::after{content:"";position:absolute;z-index:0;inset:0;background:linear-gradient(rgba(3,16,28,.4),rgba(3,16,28,.18))}.slide.pic.text::after{background:rgba(3,16,28,.46)}.slide.pic.long::after{background:rgba(3,16,28,.62)}.slide.pic:not(.long){padding-bottom:13%}.slide.pic>:not(img){text-shadow:0 .04em .28em rgba(0,0,0,.85)}.slide.full{background:#fff;padding:0}.slide.full>img{object-fit:contain}';
const baseStyles='*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:#052428;color:#fff9eb;font:18px/1.5 system-ui,"Noto Sans KR",sans-serif}button,select,a.btn{display:inline-block;min-height:44px;background:#ffdfa3;padding:9px 13px;border:0;border-radius:8px;color:#112f32;font:inherit;text-decoration:none;max-width:100%;cursor:pointer}button:disabled{opacity:.45}#status{color:#ffdfa3;padding:4px 12px;min-height:1.6em;text-align:center}#cam,#att{position:absolute;z-index:5;border-radius:10px;overflow:hidden;cursor:move;touch-action:none;user-select:none}#cam video,#att svg{display:block;width:100%;height:100%;object-fit:cover;border-radius:10px;pointer-events:none}#cam i,#att i{position:absolute;width:26px;height:26px;opacity:0;background:#ffc04d;border-radius:6px}#cam:hover i,#att:hover i{opacity:.9}#cam[data-grip^=t] i,#att[data-grip^=t] i{top:0}#cam[data-grip^=b] i,#att[data-grip^=b] i{bottom:0}#cam[data-grip$=l] i,#att[data-grip$=l] i{left:0}#cam[data-grip$=r] i,#att[data-grip$=r] i{right:0}:is(#cam,#att):is([data-grip=tl],[data-grip=br]) i{cursor:nwse-resize}:is(#cam,#att):is([data-grip=tr],[data-grip=bl]) i{cursor:nesw-resize}';
const audienceStyles='.zh{display:none}.wechat header .zh{display:block}.wechat h3 .zh{display:inline}.wechat .video{order:2;text-align:center}.wechat .stage{grid-template-columns:1fr}.screen #cam,.screen #att{position:fixed}@supports not (width:1cqw){.slide h1{font-size:7vw}.slide.text h1{font-size:5vw}.slide p{font-size:4.6vw}.slide small{font-size:3.6vw}}main{max-width:1180px;margin:auto;padding:12px}header{text-align:center;padding:14px 12px 4px}header h2{margin:0;font-size:24px}header p{margin:4px 0 0;color:#ffdfa3}.stage{display:grid;gap:14px;align-items:start}.video iframe{display:block;width:100%;aspect-ratio:16/10;min-height:300px;border:0;border-radius:12px;background:#02171a}.stage .slide{border-radius:12px;border:1px solid #28575b}.screen .slide{border:0}h3{margin:18px 0 8px;font-size:19px}#order{list-style:none;margin:0;padding:0}#order li{display:flex;gap:12px;padding:9px 12px;border-bottom:1px solid #1d474b}#order b{flex:0 0 8.2em}#order span{color:#d9e3d8}#order .now{background:#ffdfa3;border-radius:8px}#order .now b,#order .now span{color:#112f32}#order .done{opacity:.55}.bar{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:14px 0}#qr{position:fixed;inset:0;z-index:9;background:#083438;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:min(4vw,6vh)}#qr svg{height:64vh;max-width:90vw;border-radius:12px}#qr p{margin:1vh}@media(min-width:900px){.stage{grid-template-columns:1fr 1fr}}@media(max-width:520px){#order b{flex-basis:7em}.audience .slide{container-type:inline-size;aspect-ratio:auto;min-height:62vw;gap:12px;padding:20px 14px}.audience .slide h1{font-size:32px}.audience .slide small{font-size:16px}.audience .slide.text h1{font-size:21px}.audience .slide p,.audience .slide.long p{font-size:20px}.audience .slide.pic:not(.long){padding-bottom:20px}.audience .slide.full>img{position:static;height:auto}}.screen body{overflow:hidden;background:#083438}.screen body>:not(main):not(#qr):not(#status):not(#cam):not(#att){display:none!important}.screen .part{display:none}.screen main{max-width:none;padding:0;margin:0}.screen .stage{display:block}.screen .slide{width:100vw;height:100vh;height:100dvh;aspect-ratio:auto;border-radius:0}.screen #status{position:fixed;left:0;right:0;top:0;z-index:3}.screen .bar{position:fixed;left:0;right:0;bottom:0;margin:0;padding:10px;opacity:0}.screen .bar:hover,.screen .bar:focus-within:has(:focus-visible){opacity:1}.screen #share{display:none}@media(max-aspect-ratio:1/1){.screen .slide h1{font-size:calc(11cqw*var(--k,1))}.screen .slide.text h1{font-size:calc(7cqw*var(--k,1))}.screen .slide p{font-size:calc(6cqw*var(--k,1))}.screen .slide.long p{font-size:calc(5.2cqw*var(--k,1))}.screen .slide small{font-size:4.6cqw}}';
const presenterStyles='header,.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}header{padding:8px 14px}header .links{display:flex;gap:8px;flex-wrap:wrap;margin-left:auto}#login,#air,#broadcast{background:#ffc04d;font-weight:700}.onair #air{background:#d8402f;color:#fff}#onlive{color:#d9e3d8}#onlive.on{color:#ff8f7f;font-weight:700}#sent{color:#ffdfa3}#statusrow{display:flex;flex-wrap:wrap;align-items:center;gap:0 12px;padding:0 14px 4px}#status{flex:1;padding:0;text-align:left}#camset{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center;font-size:15px}#camset select{min-height:28px;padding:2px 8px;font-size:15px;max-width:230px}#camset input{width:110px;vertical-align:middle;accent-color:#ffc04d}.slide>#cam,.slide>#att{position:absolute;z-index:5}#multibox{max-width:620px;width:calc(100% - 28px);border:0;border-radius:14px;padding:22px;background:#fffaf0;color:#112f32;font-size:17px;line-height:1.6}#multibox::backdrop{background:#0009}#multibox h2{margin:0 0 6px;font-size:22px}#multibox ol{padding-left:22px}#multibox li{margin:12px 0}#multibox .btn{display:inline-block;margin:4px 0}main{display:grid;gap:14px;padding:0 14px 14px}.talk,.show{display:flex;flex-direction:column;gap:8px;min-width:0;min-height:0}.turn{display:inline-flex;gap:8px;align-items:center}#count{min-width:4.2em;text-align:center}#heading{margin:4px 0 0;font-size:24px;line-height:1.3}#after{margin:0;color:#d9e3d8}#read{overflow-y:auto;background:#fffaf0;color:#132e30;padding:14px 18px;border-radius:10px;line-height:1.55;word-break:keep-all;overflow-wrap:anywhere}#read p{margin:0 0 .95em}#read .line{display:block;margin:0 0 .32em}#read .chunk{display:inline-block;max-width:100%}.preview{min-height:0}.preview>p{margin:0 0 4px;color:#d9e3d8;font-size:15px}.preview .slide{cursor:pointer}.preview .slide{border:1px solid #28575b;border-radius:12px}#nextbox,.nexttitle{display:none}#studio iframe{display:block;width:100%;height:100%;border:0;border-radius:12px;background:#f4f8f5}#editbox{border:1px solid #28575b;border-radius:10px;margin:0;padding:12px}#editbox label{display:block;margin:0 0 10px}#editbox{overflow-y:auto;min-width:0}#eextra p{margin:0 0 4px}#epics,#eextras{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px}.pick{padding:0!important;width:118px;height:68px;min-height:0!important;overflow:hidden;border:3px solid transparent!important;background:#123f45!important;color:#fff9eb!important;font-size:15px!important}.pick img{display:block;width:100%;height:100%;object-fit:cover;object-position:top}.pick[aria-pressed=true]{border-color:#ffc04d!important}#editbox .act{display:flex;gap:8px;flex-wrap:wrap;position:sticky;bottom:-12px;background:#052428;padding:8px 0}#esave{background:#ffc04d;font-weight:700}.editing #bottombar,.editing #printbar{display:none}#editbox #efile{position:absolute;width:1px;height:1px;padding:0;opacity:0}#editbox #efullbox input{display:inline-block;width:20px;height:20px;margin:0 8px 0 0;vertical-align:-3px}#editbox label.btn{display:inline-block;width:max-content;background:#ffdfa3;color:#112f32;padding:9px 13px;border-radius:8px;cursor:pointer}#efile:focus-visible+*{outline:2px solid #ffc04d}#editbox input,#editbox textarea{display:block;width:100%;padding:10px;font:inherit;border-radius:8px;border:0;background:#fffaf0;color:#132e30}@media(min-width:1000px){header,#statusrow,main{width:100%;max-width:max(960px,calc((100dvh - 312px)*32/9 + 42px));margin-left:auto;margin-right:auto}main{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-areas:"send tools" "step head" "read screen" "edit print";gap:10px 14px;align-items:center}.talk,.show,.preview{display:contents}.preview>p{display:none}main button,main select{min-height:48px}.talk>.bar:first-child{grid-area:send}.show>.bar{grid-area:tools;display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}.talk>.step{grid-area:step;flex-wrap:nowrap}.turn button{min-width:120px;min-height:56px;font-size:22px;font-weight:700}.step select{flex:1;min-width:0;min-height:56px}#heading,#after{grid-area:head;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#heading{align-self:start;margin:0;font-size:22px}#after{align-self:end;font-size:16px}#heading,#after{max-width:calc(100% - var(--head,0px)*1.9)}#slide,#studio{grid-area:screen;align-self:stretch}#studio{aspect-ratio:16/9;min-width:0;overflow:hidden}#read,#editbox{grid-area:read;align-self:stretch;height:0;min-height:100%}.show>.bar button,#bottombar button,#printbar button{padding:9px 4px;font-size:min(18px,1.05vw);white-space:nowrap}#bottombar{grid-area:edit;display:grid;grid-template-columns:2fr 2fr 4fr 5fr}#quick{background:#ffc04d;font-weight:700}#printbar{grid-area:print;display:grid;grid-template-columns:5fr 5fr 4fr 4fr}[aria-pressed=true]#camera,[aria-pressed=true]#attend{background:#ffc04d;font-weight:700}}@media(min-width:1000px) and (max-width:1199px){.withlive main{--head:92px}.withlive .step{min-height:92px}.withlive .preview #slide{grid-area:head;justify-self:end;width:auto;height:92px;padding:2px;border-radius:6px}}@media(min-width:1200px){.withlive header,.withlive #statusrow,.withlive main{max-width:none}.withlive main{height:calc(100dvh - 104px);min-height:500px;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:auto auto minmax(0,1fr) auto;grid-template-areas:"send tools tools" "step head live" "read screen live" "edit print live"}.withlive .turn button{min-width:92px}.withlive .bar{min-width:0}.withlive .talk>.bar:first-child{flex-wrap:nowrap}.withlive #sent{min-width:0;font-size:15px;line-height:1.3}.withlive #bottombar button,.withlive #printbar button{font-size:min(17px,.95vw)}.withlive .preview{display:flex;flex-direction:column;gap:6px;grid-area:screen;align-self:stretch;min-height:0;overflow:hidden}.withlive .preview>p{display:block;margin:0;font-size:15px;line-height:1.3}.withlive .preview>#slide{flex:none;align-self:auto}.withlive #nextbox{display:flex;justify-content:center;flex:1 1 0;min-height:0}.withlive #nextslide{height:100%;width:auto;max-width:100%;cursor:default;opacity:.8}.withlive #studio{grid-area:live;aspect-ratio:auto;min-height:0}}@media(min-width:1200px) and (max-height:700px){.withlive .nexttitle,.withlive #nextbox{display:none!important}}@media(max-width:999px){#read{height:46dvh}#studio{height:min(1100px,130vh)}#studio{scroll-margin-top:8px}}@media(max-width:700px){header .links{margin-left:0}main .turn{position:fixed;left:0;right:0;bottom:0;z-index:8;padding:8px;padding-bottom:max(8px,env(safe-area-inset-bottom));background:#052428}main .turn button{flex:1;min-height:64px;font-size:22px;font-weight:700}.step select{width:100%}main{padding-bottom:76px}#heading{scroll-margin-top:8px}header{padding:6px 10px;gap:4px 6px;font-size:15px}header .links{width:100%;gap:6px}header .links .btn,header .links button{flex:0 1 auto}button,select,a.btn{min-height:36px;padding:5px 10px;font-size:14px;line-height:1.3}#onlive,#sent{font-size:13px}#statusrow{padding:0 10px 2px}#status{flex-basis:100%;font-size:13px;min-height:0}main{padding-left:10px;padding-right:10px;gap:10px}.bar{gap:6px}.talk{flex-flow:row wrap;align-items:center;gap:6px}.talk>*{flex:0 0 100%}.talk>.bar:first-child{display:contents}#air,#resend{order:-3}.talk>.step{order:-2;flex:1 1 130px;min-width:0}#sent{order:-1;flex:0 0 100%;line-height:1.3}#heading{margin:0;font-size:18px}#after{font-size:13px;line-height:1.3}main .turn{gap:8px;padding:6px 10px;padding-bottom:max(6px,env(safe-area-inset-bottom))}main .turn button{min-height:46px;font-size:18px}#prev{flex:0 1 30%!important}#count{min-width:3.6em;font-size:14px}#read{height:calc(100dvh - 170px);padding:12px 14px}.ekodi-assist{display:none!important}.pick{width:calc(33.3% - 6px);height:58px}.editing main .turn{display:none}#editbox .act{bottom:0}}@media screen{#paper{display:none}}@media print{html[data-print],html[data-print] body{margin:0;padding:0;background:#fff}html[data-print] body>:not(#paper){display:none!important}#paper.script{color:#111;font:13pt/1.6 "Noto Sans KR","Malgun Gothic",system-ui,sans-serif;word-break:keep-all}#paper.script h1{margin:0 0 5mm;font-size:18pt}#paper.script h2{margin:6mm 0 2mm;padding-top:2.5mm;border-top:1px solid #999;font-size:14pt;break-after:avoid}#paper.script p{margin:0 0 3mm;orphans:2;widows:2}#paper .line{display:block}#paper.deck{-webkit-print-color-adjust:exact;print-color-adjust:exact}#paper .slide{width:297mm;height:209.5mm;aspect-ratio:auto;break-after:page;break-inside:avoid}#paper .slide:last-child{break-after:auto}}';
// 손으로 입력할 때 자주 빠지는 철자(chrismas)와 짧은 주소(/church/)도 성탄예배 화면으로 보낸다. ?screen=1 은 그대로 이어진다.
const WORSHIP_ALIAS=/^\/(?:(?:ekodichurch|church)\/chrismas|church\/christmas)\/261225(?:\/(presenter))?\/?$/;
export function christmasWorshipPage(path,search=''){
 const alias=WORSHIP_ALIAS.exec(path);
 if(alias)return new Response(null,{status:302,headers:{location:CHRISTMAS_WORSHIP_PATH+(alias[1]?'presenter/':'')+search,'cache-control':'no-store'}});
 const picture=/^\/ekodichurch\/christmas\/261225\/img\/([a-z]+)\.svg$/.exec(path)?.[1];
 if(picture&&Object.hasOwn(IMAGES,picture))return new Response(IMAGES[picture],{headers:{'content-type':'image/svg+xml;charset=utf-8','cache-control':'public,max-age=3600'}});
 const host=path===CHRISTMAS_WORSHIP_PATH+'presenter/';
 if(!host&&path!==CHRISTMAS_WORSHIP_PATH){
  if(path+'/'===CHRISTMAS_WORSHIP_PATH||path+'/'===CHRISTMAS_WORSHIP_PATH+'presenter/')return new Response(null,{status:308,headers:{location:path+'/'+search,'cache-control':'no-store'}});
  return null;
 }
 const first=openingState(),title=host?'성탄축하예배 진행 화면':'2026 성탄축하예배 · 함께 보기';
 const body=host?
  '<header><b>성탄축하예배 진행　12.25 11:00</b><span id="onlive">방송 확인 중</span><span class="links"><a class="btn" id="login" hidden>로그인하고 열기</a><button id="reload">원본 다시 읽기</button><a class="btn" id="doc" target="_blank" rel="noopener" hidden>성탄메시지 원본</a><button id="multi">동시방송</button><a class="btn" href="/checkin/manage?site=church" target="_blank" rel="noopener">출석 확인</a><a class="btn" href="/ekodichurch/my/">마이페이지</a></span></header><div id="statusrow"><div role="status" id="status"></div><div id="camset" hidden><label>카메라 <select id="camfrom"></select></label><label>진하기 <input type="range" id="camclear" min="20" max="100" step="5"></label></div></div>'+
  '<main id="controls" hidden><section class="talk" aria-label="원고와 넘기기"><div class="bar"><button id="air" aria-pressed="false">화면 송출 시작</button><button id="resend" hidden>다시 보내기</button><span id="sent"></span></div><div class="bar step"><span class="turn"><button id="prev">이전</button><span id="count"></span><button id="next">다음</button></span><select id="jump" aria-label="순서 선택"></select></div>'+
  '<h2 id="heading"></h2><p id="after"></p><div id="read" tabindex="0" aria-label="진행 원고"></div>'+
  '<div id="editbox" role="group" aria-label="이미지·문구·원고 편집" hidden><div id="epics"></div><label class="btn" for="efile">내 이미지·악보 올리기</label><input type="file" id="efile" accept="image/*" multiple><label id="efullbox"><input type="checkbox" id="efull">이미지만 크게 보이기 (악보 · 한 장이 한 화면)</label><div id="eextra"><p>뒤에 추가한 화면 · 누르면 뺍니다</p><div id="eextras"></div></div><label>윗줄<input id="ekicker" maxlength="120"></label><label>제목<input id="etitle" maxlength="120"></label><label>본문 (빈 줄을 넣으면 다음 화면으로 나뉩니다)<textarea id="ebody" rows="5" maxlength="4000"></textarea></label><label>맨 아래 문구<textarea id="efoot" rows="2" maxlength="300"></textarea></label><label>원고 (목사님께만 보입니다)<textarea id="escript" rows="8" maxlength="20000" placeholder="비워 두면 화면 문구가 그대로 원고가 됩니다."></textarea></label><div class="act"><button id="esave">저장</button><button id="ecancel">취소</button><button id="ereset">처음 내용으로</button></div></div>'+
  '<div class="bar" id="bottombar"><button id="smaller" aria-label="글자 작게">가 −</button><button id="bigger" aria-label="글자 크게">가 +</button><button id="quick">바로 추가하기</button><input type="file" id="qfile" accept="image/*" multiple hidden><button id="edit">이미지·문구·원고 고치기</button></div><div class="bar" id="printbar"><button id="attend" aria-pressed="false">출석 QR 보이기</button><button id="showqr">함께보기 QR</button><button id="printscript">원고 인쇄</button><button id="printdeck">PPT 인쇄</button></div></section>'+
  '<section class="show" aria-label="성도 화면과 방송"><div class="bar"><button id="broadcast">라이브방송 열기</button><button id="project">스크린 열기</button><button id="camera" aria-pressed="false">카메라 보이기</button><button id="share">링크 보내기</button></div><div id="studio" hidden></div><div class="preview"><p>지금 화면 · 누르면 바로 고칩니다</p><div id="slide"></div><p class="nexttitle">다음 화면</p><div id="nextbox"><div id="nextslide"></div></div></div></section></main><dialog id="multibox"><h2>유튜브·페이스북 동시방송</h2><p>에코디 방송과 함께, 같은 스크린 화면을 각 채널에도 내보냅니다.</p><ol><li><b>스크린 준비</b> 「스크린 열기」와 「카메라 보이기」를 누릅니다.</li><li><b>유튜브</b> <a class="btn" href="https://studio.youtube.com/channel/UC/livestreaming" target="_blank" rel="noopener">유튜브 방송 열기</a><br>「웹캠」으로 방송을 시작한 뒤 「화면 공유」 → 「창」 → 성탄축하예배 스크린을 고릅니다.</li><li><b>페이스북</b> <a class="btn" href="https://www.facebook.com/live/producer" target="_blank" rel="noopener">페이스북 방송 열기</a><br>「웹캠」을 고르고 「화면 공유」에서 같은 스크린을 고릅니다.</li></ol><p>두 곳 모두 마이크가 켜져 있는지 확인하세요. 스크린 창은 최소화하지 마세요.</p><button id="multiclose">닫기</button></dialog><div id="cam" hidden><video muted autoplay playsinline></video><i></i></div>'+attBox+'<section id="paper" hidden></section>':
  '<header class="part"><h2>2026 성탄축하예배</h2><p>12월 25일(금) 오전 11시 · 에코디교회</p><p class="zh" lang="zh-CN">2026圣诞庆祝礼拜 · 12月25日（周五）北京时间上午10点</p></header><div role="status" id="status"></div><main><div class="stage"><div class="video part"><iframe data-src="'+LIVE_VIEWER_SRC.replaceAll('&','&amp;')+'" title="성탄축하예배 라이브방송" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe><button id="play" hidden>예배 영상 보기 · 观看直播视频</button></div><div id="slide"></div></div><div class="bar"><button id="full">전체화면</button><button id="share">링크 보내기</button></div><section class="part"><h3>예배 순서<span class="zh" lang="zh-CN"> · 礼拜程序</span></h3><ol id="order"></ol></section></main><aside id="qr" hidden><p>휴대폰으로 함께 보기</p>'+qrSvg+'<p>ekodi.kr/ekodichurch/christmas/261225</p></aside><div id="cam" hidden><video muted autoplay playsinline></video><i></i></div>'+attBox+''+
  // 스크린은 방송 영상을 열지 않는다(소리 되울림과 불필요한 연결 방지).
  // 위챗(중국)에서는 무거운 방송 영상을 먼저 부르지 않고 스크린 화면부터 띄운다. 영상은 단추를 눌러 연다.
  '<script>{const q=new URLSearchParams(location.search),f=document.querySelector("iframe"),w=/MicroMessenger/i.test(navigator.userAgent)||q.get("wechat")==="1";if(w){document.documentElement.classList.add("wechat");f.hidden=true;document.getElementById("play").hidden=false}else if(q.get("screen")!=="1")f.src=f.dataset.src}</script>';
 // __name: wrangler가 묶을 때 함수 안에 넣는 표시. 글자로 옮긴 함수가 브라우저에서도 돌도록 빈 함수를 둔다(2026-12-23 실서비스에서 발견).
 const json=JSON.stringify(first).replaceAll('<','\\u003c');
 return new Response('<!doctype html><html lang="ko" data-ekodi-stats="off"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>'+baseStyles+slideStyles+(host?presenterStyles:audienceStyles)+'</style><body>'+body+'<script>var __name=f=>f;('+(host?presenter:audience)+')('+json+','+drawSlide.toString()+(host?','+readingLines.toString()+','+JSON.stringify(CHRISTMAS_STUDIO_SRC):'')+','+JSON.stringify(Object.keys(IMAGES).map(n=>CHRISTMAS_WORSHIP_PATH+'img/'+n+'.svg'))+(host?','+JSON.stringify(IMAGE_NAMES):'')+','+camBox.toString()+')</script></body></html>',{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex','referrer-policy':'same-origin',...(host?{'permissions-policy':'camera=(self), microphone=(self), display-capture=(self), geolocation=(), usb=(), browsing-topics=(), bluetooth=(), serial=(), hid=(), midi=(), magnetometer=()'}:{})}});
}
