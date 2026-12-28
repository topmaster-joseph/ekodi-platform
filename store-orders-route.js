// STORE-TABLE-ORDER-001: ekodi.kr/bbqcg/orders — 매장 주문접수 화면(직원 로그인, 설치 없음).
// 비비큐 무안청계점과 피자마루 목포대점은 같은 자리에서 일하므로 한 화면에 함께 보인다. 권한이 있는 매장만 데이터베이스가 내려준다.
import { CHECKIN_VERSION, CHECKIN_SUPABASE_URL } from './checkin-route.js';
const PATH = '/bbqcg/orders', ALIASES = ['/pizzamaru/orders'];
export const STORE_ORDERS_VERSION = '20261228a';
const PUBLISHABLE = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const CSP = `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' ${CHECKIN_SUPABASE_URL}; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`;
const headers = (type, extra = {}) => ({ 'content-type': type, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-ekodi-route': 'store-orders-inbox', 'x-robots-tag': 'noindex, nofollow, noarchive', 'cache-control': 'no-store', ...extra });
const clean = (pathname) => String(pathname || '').replace(/\/+$/, '');
export function isStoreOrdersPath(pathname) { const p = clean(pathname); return [PATH, PATH + '/app.js', PATH + '/app.css', ...ALIASES].includes(p); }
const HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow,noarchive"><meta name="theme-color" content="#14143d"><title>주문접수 · 비비큐 무안청계점 · 피자마루 목포대점</title><link rel="stylesheet" href="${PATH}/app.css?v=${STORE_ORDERS_VERSION}"></head>
<body><header><h1>주문접수</h1><p id="live" role="status" aria-live="polite">확인하고 있습니다…</p></header>
<main><div id="state" class="note">잠시만 기다려 주세요…</div><a id="login" class="big" hidden href="#">로그인하고 주문 보기</a>
<div id="app" hidden><section id="stores" aria-label="주문 받기"></section>
<div class="tools"><button type="button" id="sound">소리 켜기</button><button type="button" id="push">이 휴대폰으로 알림 받기</button><button type="button" id="test" hidden>알림 시험</button></div>
<h2>새 주문 <b id="nNew">0</b></h2><section id="new" class="cards"></section>
<h2>조리 중 <b id="nCook">0</b></h2><section id="cook" class="cards"></section>
<details><summary>오늘 끝난 주문 <b id="nDone">0</b></summary><section id="done" class="cards"></section></details>
<p class="fine">「결제확인」은 직원이 돈을 받은 것을 확인하고 누르는 표시입니다. 카드 결제나 입금을 자동으로 확인하지 않습니다.</p></div></main>
<div id="toast" role="status" aria-live="polite"></div><script type="module" src="${PATH}/app.js?v=${STORE_ORDERS_VERSION}"></script></body></html>`;
export const STORE_ORDERS_CSS = `*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:#f3f4f7;color:#15162b;font-family:system-ui,-apple-system,'Noto Sans KR',sans-serif;line-height:1.45;word-break:keep-all}
header{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:#14143d;color:#fff}h1{margin:0;font-size:20px}#live{margin:0;font-size:14px;font-weight:700}#live.bad{background:#c81e1e;padding:6px 10px;border-radius:8px}
main{max-width:1180px;margin:0 auto;padding:14px 14px 60px}h2{margin:20px 0 8px;font-size:18px}h2 b,summary b{margin-left:4px;color:#b3261e}.note{padding:16px;border-radius:12px;background:#fff;font-size:16px}.note.bad{background:#fdecec;color:#8c1414}
.big{display:block;margin:14px 0;padding:16px;border-radius:12px;background:#14143d;color:#fff;font-size:17px;font-weight:800;text-align:center;text-decoration:none}
#stores{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}.store{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:12px;background:#fff;border:2px solid #cfd2dc}.store.on{border-color:#0f7a43}.store strong{display:block;font-size:16px}.store span{font-size:14px;color:#565a70}.store.on span{color:#0f7a43;font-weight:800}
button{min-height:46px;padding:0 16px;border:1px solid #b9bdcb;border-radius:10px;background:#fff;color:#15162b;font:inherit;font-size:15px;font-weight:800;cursor:pointer}button:disabled{opacity:.5}button:focus-visible,a:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #d98a12;outline-offset:2px}button.go{background:#14143d;border-color:#14143d;color:#fff}button.ok{background:#0f7a43;border-color:#0f7a43;color:#fff}
.tools{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:10px}.empty{margin:0;padding:14px;border-radius:12px;background:#fff;color:#565a70}
.card{display:flex;flex-direction:column;gap:8px;padding:14px;border-radius:14px;background:#fff;border:2px solid #d9dce5}.card.new{border-color:#c81e1e}.card.done{opacity:.85}.top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}.table{font-size:26px;font-weight:900;line-height:1.15}.meta{font-size:13px;color:#565a70;text-align:right}.late{color:#c81e1e;font-weight:900}
.tag{align-self:flex-start;padding:4px 9px;border-radius:8px;background:#fff0d1;color:#6e4300;font-size:14px;font-weight:800}.tag.age{background:#fdecec;color:#8c1414}.card ul{margin:0;padding:0;list-style:none;font-size:17px;font-weight:700}.card li{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px dashed #dfe1e9}.card li b{white-space:nowrap}
.sum{display:flex;justify-content:space-between;align-items:baseline;font-weight:800}.sum strong{font-size:22px}.paid{font-size:18px;font-weight:900}.paid.yes{color:#0f7a43}.paid.no{color:#b3261e}.acts{display:flex;flex-wrap:wrap;gap:8px}.acts button{flex:1 1 110px}.acts select{min-height:46px;border-radius:10px;border:1px solid #b9bdcb;background:#fff;font:inherit;font-weight:700;padding:0 8px;flex:1 1 110px}
details{margin-top:20px}summary{font-size:18px;font-weight:800;padding:8px 0;cursor:pointer}.fine{font-size:13px;color:#565a70}#toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9;max-width:92vw;padding:12px 16px;border-radius:10px;background:#15162b;color:#fff;font-weight:700;opacity:0;pointer-events:none;transition:opacity .2s}#toast.show{opacity:1}`;
export const STORE_ORDERS_JS = `import {consumeHandoff,token,loginUrl} from '/checkin/common.js?v=${CHECKIN_VERSION}';
const $=id=>document.getElementById(id),SB=${JSON.stringify(CHECKIN_SUPABASE_URL)},PK=${JSON.stringify(PUBLISHABLE)};
const el=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n};
const won=n=>Number(n||0).toLocaleString('ko-KR')+'원',clock=v=>new Date(v).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false});
let data=null,misses=0,audio=null,timer=0,busy=false,skew=0,toastTimer;
const say=t=>{$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2600)};
async function rpc(name,args){const t=await token();if(!t)return {status:401};
 const r=await fetch(SB+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:PK,authorization:'Bearer '+t,'content-type':'application/json'},body:JSON.stringify(args||{}),cache:'no-store',signal:AbortSignal.timeout(9000)}).catch(()=>null);
 return r?{status:r.status,data:await r.json().catch(()=>null)}:{status:0}}
function beep(){if(!audio||audio.state!=='running')return;[0,.25,.5].forEach((d,i)=>{const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+d;o.frequency.value=i===1?1175:880;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.5,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.2);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.22)})}
const button=(text,cls,fn)=>{const b=el('button',cls,text);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn()}finally{b.disabled=false}};return b};
async function act(o,action,table){const r=await rpc('store_order_act',{p_order:o.id,p_action:action,p_table:table||null});
 if(r.status!==200)say(r.data?.message==='state_changed'?'방금 상태가 바뀐 주문입니다. 다시 확인해 주세요.':'처리하지 못했습니다. 다시 눌러 주세요.');await load()}
function card(o){const c=el('article','card '+(o.status==='pending'?'new':o.status==='confirmed'?'':'done')),store=data.stores.find(s=>s.slug===o.slug)||{};
 const top=el('div','top'),left=el('div');left.append(el('div','table','테이블 '+o.table),el('div','',store.name||o.slug));
 const mins=Math.max(0,Math.floor((Date.now()+skew-Date.parse(o.created_at))/60000)),meta=el('div','meta',o.no+'번 · '+clock(o.created_at));
 if(o.status==='pending'||o.status==='confirmed')meta.append(el('div',o.status==='pending'&&mins>=3?'late':'',mins<1?'방금':mins+'분 지남'));top.append(left,meta);c.append(top);
 if(o.table_first!==o.table)c.append(el('div','tag','자리 이동 '+o.table_first+' → '+o.table));
 if(o.alcohol)c.append(el('div','tag age','주류 포함 · 신분증 확인'));
 const ul=el('ul');for(const i of o.items){const li=el('li');li.append(el('span','',i.name),el('b','','× '+i.quantity));ul.append(li)}c.append(ul);
 const sum=el('div','sum');sum.append(el('span','','합계'),el('strong','',won(o.total)));c.append(sum);
 if(o.status==='cancelled')c.append(el('div','paid no','취소된 주문'));
 else c.append(el('div','paid '+(o.paid_at?'yes':'no'),o.paid_at?'결제확인 완료 '+clock(o.paid_at):'결제확인 전'));
 const a=el('div','acts');
 if(o.status==='pending')a.append(button('접수','go',()=>act(o,'accept')));
 if(o.status==='confirmed')a.append(button('완료','go',()=>act(o,'done')));
 if(o.status!=='cancelled')a.append(o.paid_at?button('결제확인 취소','',async()=>{if(confirm('결제확인 표시를 지울까요?'))await act(o,'unpaid')}):button('결제확인','ok',()=>act(o,'paid')));
 if(o.status==='pending'||o.status==='confirmed'){const s=el('select');s.setAttribute('aria-label','테이블 옮기기');s.append(new Option('자리 옮기기',''));for(let i=1;i<=(store.tables||12);i++)if(String(i)!==o.table)s.append(new Option('테이블 '+i,String(i)));s.onchange=()=>s.value&&act(o,'move',s.value);
  a.append(s,button('주문 취소','',async()=>{if(confirm('테이블 '+o.table+' · '+o.no+'번 주문을 취소할까요?'))await act(o,'cancel')}))}
 else a.append(button('다시 열기','',()=>act(o,'reopen')));
 c.append(a);return c}
let drawn='';
function draw(){const minute=Math.floor(Date.now()/60000),sig=JSON.stringify([data.stores,data.orders,minute]);if(sig===drawn||document.activeElement?.tagName==='SELECT')return;drawn=sig;
 $('stores').replaceChildren(...data.stores.map(s=>{const b=el('div','store'+(s.accepting?' on':'')),t=el('div');t.append(el('strong','',s.name),el('span','',s.accepting?'휴대폰 주문 받는 중':'휴대폰 주문 멈춤'));
  b.append(t,button(s.accepting?'주문 멈추기':'주문 받기',s.accepting?'':'ok',async()=>{if(!s.accepting&&!confirm(s.name+' 손님이 테이블 QR로 주문을 보낼 수 있게 할까요?\\n이 화면이나 휴대폰 알림을 확인할 직원이 있어야 합니다.'))return;const r=await rpc('store_order_accepting_set',{p_slug:s.slug,p_on:!s.accepting});if(r.status!==204&&r.status!==200)say('바꾸지 못했습니다. 다시 눌러 주세요.');await load()}));return b}));
 const put=(id,n,list,empty)=>{$(n).textContent=list.length;$(id).replaceChildren(...(list.length?list.map(card):[el('p','empty',empty)]))};
 put('new','nNew',data.orders.filter(o=>o.status==='pending').reverse(),'새 주문이 없습니다.');
 put('cook','nCook',data.orders.filter(o=>o.status==='confirmed').reverse(),'조리 중인 주문이 없습니다.');
 put('done','nDone',data.orders.filter(o=>o.status==='completed'||o.status==='cancelled'),'오늘 끝난 주문이 없습니다.')}
function live(ok){misses=ok?0:misses+1;const bad=misses>=2;$('live').className=bad?'bad':'';$('live').textContent=bad?'연결이 끊겼습니다. 새 주문이 안 보일 수 있습니다':'연결됨 · '+clock(Date.now())}
async function load(){const r=await rpc('store_order_inbox');
 if(r.status===200){data=r.data;skew=Date.parse(data.now)-Date.now();$('state').hidden=true;$('login').hidden=true;$('app').hidden=false;live(true);draw();const n=data.orders.filter(o=>o.status==='pending').length;document.title=(n?'('+n+') ':'')+'주문접수';if(n)beep();return true}
 if(r.status===401){$('app').hidden=true;$('state').hidden=false;$('state').className='note';$('state').textContent='매장 직원 계정으로 로그인해 주세요.';$('login').href=loginUrl();$('login').hidden=false;$('live').textContent='로그인 필요';return false}
 if(r.status===403||r.data?.message==='store_staff_required'){$('app').hidden=true;$('state').hidden=false;$('state').className='note bad';$('state').textContent='이 계정은 매장 직원으로 등록되어 있지 않습니다. 매장 관리자에게 등록을 부탁해 주세요.';$('live').textContent='권한 없음';return false}
 live(false);if(!data)$('state').textContent='주문을 불러오지 못했습니다. 다시 시도하고 있습니다…';return true}
async function loop(){clearTimeout(timer);if(busy)return;busy=true;let again=true;try{again=await load()}catch{live(false)}finally{busy=false}if(again)timer=setTimeout(loop,document.hidden?15000:5000)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){loop();wake()}});
let lock=null;async function wake(){if(!audio||document.hidden)return;try{lock=await navigator.wakeLock?.request('screen')}catch{}}
$('sound').onclick=async()=>{audio||=new (window.AudioContext||window.webkitAudioContext)();await audio.resume();beep();wake();$('sound').textContent='소리 켜짐';say('새 주문을 접수할 때까지 5초마다 소리가 납니다. 이 화면을 켜 두세요.')};
const canPush=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
async function post(path,body){const t=await token();const r=await fetch('/api/store-orders/'+path,{method:'POST',headers:{authorization:'Bearer '+t,'content-type':'application/json','x-ekodi-intake-request':'1'},body:JSON.stringify(body)});if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'처리하지 못했습니다.');return r.json()}
async function pushOn(ask){if(!canPush())throw Error('이 화면에서는 알림을 켤 수 없습니다. 안드로이드는 Chrome에서 열고, 아이폰은 Safari에서 「홈 화면에 추가」한 뒤 그 아이콘으로 열어 주세요.');
 if(Notification.permission!=='granted'&&(!ask||await Notification.requestPermission()!=='granted'))throw Error('알림이 차단되어 있습니다. 브라우저의 사이트 설정에서 알림을 허용해 주세요.');
 const reg=await navigator.serviceWorker.register('/notifications/sw.js',{scope:'/notifications/'});for(let i=0;!reg.active&&i<50;i++)await new Promise(r=>setTimeout(r,100));
 const v=(await (await fetch('/api/store-orders/vapid')).json()).vapid;if(!v)throw Error('알림 준비가 되지 않았습니다.');const want=bytes(v);let sub=await reg.pushManager.getSubscription();
 if(sub){const have=sub.options?.applicationServerKey&&new Uint8Array(sub.options.applicationServerKey);if(!have||have.length!==want.length||!have.every((x,i)=>x===want[i])){await sub.unsubscribe();sub=null}}
 sub||=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:want});await post('push',{subscription:sub.toJSON()});return sub}
function pushState(on){localStorage.setItem('ekodi-store-orders-push',on?'1':'');$('push').textContent=on?'이 휴대폰 알림 끄기':'이 휴대폰으로 알림 받기';$('test').hidden=!on}
$('push').onclick=async()=>{const b=$('push');b.disabled=true;try{if(localStorage.getItem('ekodi-store-orders-push')){const sub=await (await navigator.serviceWorker.getRegistration('/notifications/'))?.pushManager.getSubscription();if(sub)await post('push/off',{endpoint:sub.endpoint});pushState(false);say('이 휴대폰의 주문 알림을 껐습니다.')}else{await pushOn(true);pushState(true);say('알림을 켰습니다. 「알림 시험」으로 확인해 보세요.')}}catch(e){say(e.message)}finally{b.disabled=false}};
$('test').onclick=async()=>{try{const sub=await (await navigator.serviceWorker.getRegistration('/notifications/'))?.pushManager.getSubscription();await post('push/test',{endpoint:sub?.endpoint||''});say('시험 알림을 보냈습니다.')}catch(e){say(e.message)}};
(async()=>{await consumeHandoff();await loop();if(data&&localStorage.getItem('ekodi-store-orders-push'))pushOn(false).then(()=>pushState(true)).catch(()=>pushState(false))})();`;
export function routeStoreOrders(request) {
  const url = new URL(request.url), path = clean(url.pathname);
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: headers('text/plain; charset=utf-8', { allow: 'GET, HEAD' }) });
  if (ALIASES.includes(path)) return new Response(null, { status: 302, headers: { location: new URL(PATH, url).toString(), 'cache-control': 'no-store' } });
  const send = (body, type, extra) => new Response(request.method === 'HEAD' ? null : body, { headers: headers(type, extra) });
  if (path.endsWith('.js')) return send(STORE_ORDERS_JS, 'text/javascript; charset=utf-8', { 'cache-control': 'public, max-age=300' });
  if (path.endsWith('.css')) return send(STORE_ORDERS_CSS, 'text/css; charset=utf-8', { 'cache-control': 'public, max-age=300' });
  return send(HTML, 'text/html; charset=utf-8', { 'content-security-policy': CSP });
}
