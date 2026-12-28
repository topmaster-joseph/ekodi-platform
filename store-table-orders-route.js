// STORE-TABLE-ORDERS-001: ekodi.kr/bbqcg/orders · /pizzamaru/orders — 테이블 QR 주문을 받는 매장 화면.
// 로그인한 계정이 관리하는 매장의 주문만 데이터베이스 함수(store_table_order_board)가 돌려준다.
// 「주문 받기 시작」을 누른 기기가 화면을 열어 둔 동안에만 손님 화면에 「주문 보내기」가 나온다.
import { CHECKIN_VERSION, CHECKIN_SUPABASE_URL } from './checkin-route.js';
export const STORE_TABLE_ORDERS_VERSION = '20261228b';
const PUBLISHABLE = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const PAGES = ['/bbqcg/orders', '/pizzamaru/orders'], ASSET = '/bbqcg/orders/';
const CSP = `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' ${CHECKIN_SUPABASE_URL}; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`;
const headers = (type, extra = {}) => ({ 'content-type': type, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-ekodi-route': 'store-table-orders', 'x-robots-tag': 'noindex, nofollow, noarchive', 'cache-control': 'no-store', ...extra });
const clean = (pathname) => String(pathname || '').replace(/\/+$/, '');
export function isStoreTableOrdersPath(pathname) { const p = clean(pathname); return PAGES.includes(p) || p === ASSET + 'app.js' || p === ASSET + 'app.css'; }

const HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow,noarchive"><meta name="theme-color" content="#14231b"><title>주문 접수 · 비비큐 무안청계점 · 피자마루 목포대점</title><link rel="stylesheet" href="${ASSET}app.css?v=${STORE_TABLE_ORDERS_VERSION}"></head>
<body><header><div><h1>주문 접수</h1><p id="state" role="status" aria-live="polite">불러오고 있습니다…</p></div><button type="button" id="stop" hidden>그만 받기</button></header>
<main id="storeTableOrders"><section id="gate" hidden><h2 id="gateTitle"></h2><p id="gateText"></p><div id="pick"></div><button type="button" id="start" hidden>주문 받기 시작</button><a id="login" hidden href="#">로그인</a></section>
<nav id="filter" aria-label="매장 고르기" hidden></nav><section id="board" hidden></section>
<section id="alerts" hidden><h2>휴대폰 알림</h2><p>주문·자리 이동·취소를 이 휴대폰으로도 알려 줍니다. 주문을 받으려면 매장 기기 한 대는 이 화면을 켜 두어야 합니다.</p><button type="button" id="push">이 휴대폰으로 알림 받기</button><button type="button" id="pushTest" hidden>알림 시험</button><p id="pushMsg" role="status" aria-live="polite"></p></section></main>
<script type="module" src="${ASSET}app.js?v=${STORE_TABLE_ORDERS_VERSION}"></script></body></html>`;

export const STORE_TABLE_ORDERS_CSS = `*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:#eef1ee;color:#16201a;font:16px/1.45 system-ui,-apple-system,"Noto Sans KR","Malgun Gothic",sans-serif}
button,select{font:inherit;cursor:pointer}button:focus-visible,a:focus-visible,select:focus-visible{outline:3px solid #f39a1e;outline-offset:2px}
header{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;background:#14231b;color:#fff}h1{margin:0;font-size:19px}header p{margin:0;font-size:13px;color:#cfe0d5}header.off{background:#8f1d18}header.off p{color:#fff}
#stop{min-height:42px;padding:0 14px;border:1px solid #7d9486;border-radius:10px;background:none;color:#fff;font-weight:700;white-space:nowrap}
main{max-width:1280px;margin:0 auto;padding:10px}#gate{max-width:480px;margin:18px auto;padding:20px;border-radius:14px;background:#fff}#gate h2{margin:0 0 6px;font-size:21px}#gate p{margin:0 0 14px}#pick label{display:flex;align-items:center;gap:10px;min-height:48px;font-size:17px;font-weight:700}#pick input{width:22px;height:22px}
#start,#login{display:flex;align-items:center;justify-content:center;width:100%;min-height:58px;margin-top:10px;border:0;border-radius:12px;background:#0f6b3a;color:#fff;font-size:19px;font-weight:800;text-decoration:none}#start:disabled{opacity:.5}
#filter{display:flex;gap:6px;margin-bottom:8px}#filter button{flex:1;min-height:42px;border:1px solid #c5cfc8;border-radius:10px;background:#fff;color:#16201a;font-weight:700}#filter button[aria-pressed=true]{background:#14231b;color:#fff}
#board h2{margin:14px 2px 8px;font-size:17px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:10px;align-items:start}.none{margin:0;padding:16px;border-radius:12px;background:#fff;color:#56635b;text-align:center}
.card{display:grid;gap:8px;padding:12px;border-radius:14px;background:#fff;border:2px solid #d3dbd5}.card.new{border-color:#c62a20;background:#fff8f6}.card.closed{opacity:.72}
.top{display:flex;align-items:center;gap:8px;font-size:14px}.store{padding:2px 8px;border-radius:6px;background:#0f6b3a;color:#fff;font-weight:800}.store.bbqcg{background:#161747}.top time{margin-left:auto;color:#56635b}.top time.late{color:#b3261e;font-weight:800}
.seat{font-size:27px;font-weight:900;line-height:1.15}.moved{padding:6px 10px;border-radius:8px;background:#ffe9a8;color:#4a3300;font-size:17px;font-weight:900}
.card ul{margin:0;padding:0;list-style:none}.card li{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px dashed #dde3de;font-size:17px;font-weight:700}.card li b{white-space:nowrap}.sum{display:flex;justify-content:space-between;align-items:baseline;font-weight:800}.sum strong{font-size:21px}
.pay{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:52px;padding:0 14px;border:2px solid #b3261e;border-radius:10px;background:#fff;color:#b3261e}.pay b{font-size:20px;font-weight:900}.pay span{font-size:14px;font-weight:700}.pay.ok{border-color:#0f6b3a;background:#0f6b3a;color:#fff}
.act{display:flex;gap:6px}.act button,.act select{min-height:48px;border:1px solid #bfc9c2;border-radius:10px;background:#fff;color:#16201a;font-weight:700}.act .main{flex:1;border-color:#0f6b3a;background:#0f6b3a;color:#fff;font-size:17px;font-weight:800}.act button{padding:0 12px}.act select{min-width:0;max-width:112px;padding:0 6px}
.card[aria-busy=true]{opacity:.55;pointer-events:none}#alerts{margin:18px 0 30px;padding:14px;border-radius:14px;background:#fff}#alerts h2{margin:0;font-size:17px}#alerts p{margin:4px 0 10px;font-size:14px;color:#56635b}#alerts button{min-height:48px;margin-right:8px;padding:0 16px;border:1px solid #0f6b3a;border-radius:10px;background:#fff;color:#0f6b3a;font-weight:800}#alerts button:disabled{opacity:.5}#pushMsg:empty{display:none}#alerts #pushMsg{margin:10px 0 0;font-weight:800;color:#16201a}details{margin-top:16px}summary{padding:12px 2px;font-weight:800;cursor:pointer}`;

export const STORE_TABLE_ORDERS_JS = `import {consumeHandoff,token,loginUrl} from '/checkin/common.js?v=${CHECKIN_VERSION}';
const $=id=>document.getElementById(id),RPC=${JSON.stringify(CHECKIN_SUPABASE_URL + '/rest/v1/rpc/')},PK=${JSON.stringify(PUBLISHABLE)},PICK='ekodi-table-orders:stores';
let live=[],stores=[],filter='all',last=0,seats=null,busy=new Set(),audio=null,lock=null,running=false,timer=0,failed=false,picking=0;
const won=n=>Number(n||0).toLocaleString('ko-KR')+'원',clock=v=>new Date(v).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false});
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
async function call(name,body){const t=await token();if(!t)return {status:401,data:{}};const r=await fetch(RPC+name,{method:'POST',headers:{apikey:PK,authorization:'Bearer '+t,'content-type':'application/json'},body:JSON.stringify(body),cache:'no-store'}).catch(()=>null);return r?{status:r.status,data:await r.json().catch(()=>({}))}:{status:0,data:{}}}
function gate(title,text,mode){$('gate').hidden=false;$('gateTitle').textContent=title;$('gateText').textContent=text;$('login').hidden=mode!=='login';$('login').href=loginUrl();$('start').hidden=mode!=='start';if(mode!=='start')$('pick').replaceChildren()}
function beep(){if(!audio)return;try{audio.resume();const t=audio.currentTime;[[880,0],[1175,.22],[880,.44]].forEach(([f,d])=>{const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=f;o.connect(g);g.connect(audio.destination);g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(.5,t+d+.02);g.gain.exponentialRampToValueAtTime(.0001,t+d+.2);o.start(t+d);o.stop(t+d+.21)})}catch{}navigator.vibrate?.([200,100,200])}
async function awake(){try{if(live.length&&document.visibilityState==='visible')lock=await navigator.wakeLock?.request('screen')}catch{}}
async function load(stop=[]){if(running&&!stop.length)return;running=true;clearTimeout(timer);try{
 const r=await call('store_table_order_board',{p_live:live,p_stop:stop});
 if(r.status===200&&Array.isArray(r.data)){stores=r.data;$('alerts').hidden=false;last=Date.now();failed=false;alarm();draw()}
 else if(r.status===401){$('alerts').hidden=true;live=[];stores=[];$('board').hidden=true;$('filter').hidden=true;gate('로그인해 주세요','매장 관리자 계정으로 로그인하면 주문을 받을 수 있습니다.','login')}
 else if(r.status===403){$('alerts').hidden=true;live=[];$('board').hidden=true;gate('이 계정은 매장 관리자가 아닙니다','비비큐 무안청계점이나 피자마루 목포대점 관리자 계정으로 다시 로그인해 주세요.','login')}
 else failed=true;
 }finally{running=false;head();timer=setTimeout(load,6000)}}
function alarm(){const all=stores.flatMap(s=>s.orders),now=new Map(all.map(o=>[o.id,o.table]));const moved=seats&&all.some(o=>seats.has(o.id)&&seats.get(o.id)!==o.table&&!busy.has(o.id)&&o.status!=='cancelled');seats=now;
 const fresh=stores.filter(s=>live.includes(s.slug)).flatMap(s=>s.orders).filter(o=>o.status==='new').length;if(live.length&&(fresh||moved))beep();document.title=(fresh?'('+fresh+') 새 주문 · ':'')+'주문 접수'}
function head(){const off=live.length&&(failed||Date.now()-last>45000);$('stop').hidden=!live.length;document.querySelector('header').classList.toggle('off',!!off);
 $('state').textContent=off?'연결이 끊겼습니다. 인터넷을 확인해 주세요. 마지막 확인 '+(last?clock(last):'없음'):live.length?'받는 중: '+stores.filter(s=>live.includes(s.slug)).map(s=>s.name).join(', ')+' · '+(last?clock(last):''):stores.length?'주문을 받지 않는 상태입니다':''}
async function act(id,action,table){if(busy.has(id))return;busy.add(id);draw();const r=await call('store_table_order_update',{p_id:id,p_action:action,p_table:table??null});
 if(r.status===200)for(const s of stores)s.orders=s.orders.map(o=>o.id===id?r.data:o);else alert(r.data?.message==='paid_order'?'결제확인을 먼저 풀어야 취소할 수 있습니다.':r.status===401?'로그인이 끝났습니다. 다시 로그인해 주세요.':'처리하지 못했습니다. 화면을 다시 확인해 주세요.');
 if(seats&&r.status===200)seats.set(id,r.data.table);busy.delete(id);draw();if(r.status!==200)load()}
const button=(text,cls,fn)=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b};
function card(s,o){const c=el('article','card '+(o.status==='new'?'new':isClosed(o)?'closed':''));if(busy.has(o.id))c.setAttribute('aria-busy','true');
 const top=el('div','top');top.append(el('span','store '+s.slug,s.slug==='bbqcg'?'비비큐':'피자마루'),el('b','',o.seq+'번 주문'));const min=Math.max(0,Math.floor((Date.now()-new Date(o.created_at))/60000));const t=el('time',o.status==='new'&&min>=3?'late':'',clock(o.created_at)+(isClosed(o)?'':' · '+(min?min+'분 전':'방금')));top.append(t);
 c.append(top,el('div','seat','테이블 '+o.table));if(o.from)c.append(el('div','moved','자리 이동  '+o.from+' → '+o.table));
 const ul=el('ul');for(const i of o.items){const li=el('li');li.append(el('span','',i.name),el('b','','× '+i.n));ul.append(li)}c.append(ul);const sum=el('div','sum');sum.append(el('span','',o.status==='cancelled'?'취소된 주문':'합계'),el('strong','',won(o.total)));c.append(sum);
 if(o.status!=='cancelled'){const p=button('','pay'+(o.paid_at?' ok':''),()=>{if(!o.paid_at||confirm('테이블 '+o.table+' 결제확인을 취소할까요?'))act(o.id,o.paid_at?'unpaid':'paid')});p.append(el('b','','결제확인'),el('span','',o.paid_at?'확인함 '+clock(o.paid_at):'받은 뒤 누르기'));c.append(p)}
 const a=el('div','act');if(o.status==='new')a.append(button('접수','main',()=>act(o.id,'accept')));if(o.status==='accepted')a.append(button('음식 전달 완료','main',()=>act(o.id,'done')));if(o.status==='done'||o.status==='cancelled')a.append(button('되돌리기','',()=>act(o.id,'reopen')));
 if(o.status!=='cancelled'){const q=el('select');q.setAttribute('aria-label','테이블 옮기기');for(let n=1;n<=s.tables;n++){const x=el('option','','테이블 '+n);x.value=n;q.append(x)}q.value=o.table;q.onchange=()=>act(o.id,'move',Number(q.value));a.append(q);if(!o.paid_at&&o.status!=='done')a.append(button('취소','',()=>{if(confirm('테이블 '+o.table+' 주문을 취소할까요?'))act(o.id,'cancel')}))}
 c.append(a);return c}
const isClosed=o=>o.status==='cancelled'||(o.status==='done'&&!!o.paid_at);
function draw(){if(!stores.length)return;if(Date.now()-picking<10000&&document.activeElement?.tagName==='SELECT'&&!busy.size)return;
 if(!live.length){gate('주문을 받을 매장을 고르세요','이 화면을 켜 두는 동안에만 손님이 QR로 주문을 보낼 수 있습니다. 화면을 닫거나 휴대폰이 꺼지면 1분 30초 안에 자동으로 멈춥니다.','start');if(!$('pick').children.length){let saved=null;try{saved=JSON.parse(localStorage.getItem(PICK)||'null')}catch{}$('pick').replaceChildren(...stores.map(s=>{const l=el('label'),i=el('input');i.type='checkbox';i.value=s.slug;i.checked=Array.isArray(saved)&&stores.some(x=>saved.includes(x.slug))?saved.includes(s.slug):true;l.append(i,s.name);return l}))}}else $('gate').hidden=true;
 const rows=stores.flatMap(s=>s.orders.map(o=>[s,o])).filter(([s])=>filter==='all'||s.slug===filter);$('filter').hidden=stores.length<2;
 $('filter').replaceChildren(...[['all','전체'],...stores.map(s=>[s.slug,s.slug==='bbqcg'?'비비큐':'피자마루'])].map(([k,n])=>{const b=button(n,'',()=>{filter=k;draw()});b.setAttribute('aria-pressed',String(filter===k));return b}));
 const part=(title,list,empty)=>{const w=el('div');w.append(el('h2','',title+' '+list.length));if(list.length){const g=el('div','grid');g.append(...list.map(x=>card(...x)));w.append(g)}else if(empty)w.append(el('p','none',empty));return w};
 const fresh=rows.filter(([,o])=>o.status==='new'),work=rows.filter(([,o])=>o.status==='accepted'),owe=rows.filter(([,o])=>o.status==='done'&&!o.paid_at),end=rows.filter(([,o])=>isClosed(o)).reverse();
 const open=$('board').querySelector('details')?.open,box=$('board');box.hidden=false;box.replaceChildren(part('새 주문',fresh,'새 주문이 없습니다.'));if(work.length)box.append(part('준비 중',work));if(owe.length)box.append(part('전달했지만 결제 전',owe));
 if(end.length){const d=el('details');d.open=!!open;const g=el('div','grid');g.append(...end.map(x=>card(...x)));d.append(el('summary','','끝난 주문 '+end.length+' · 결제확인 합계 '+won(rows.reduce((a,[,o])=>a+(o.paid_at&&o.status!=='cancelled'?o.total:0),0))),g);box.append(d)}head()}
$('start').onclick=()=>{live=[...$('pick').querySelectorAll('input:checked')].map(i=>i.value);if(!live.length){alert('매장을 하나 이상 골라 주세요.');return}try{localStorage.setItem(PICK,JSON.stringify(live))}catch{}try{audio=audio||new (window.AudioContext||window.webkitAudioContext)()}catch{}beep();awake();$('gate').hidden=true;draw();load()};
$('stop').onclick=async()=>{if(!confirm('주문 받기를 멈출까요? 손님 화면에서 주문 보내기가 사라집니다.'))return;const was=live;live=[];try{await lock?.release()}catch{}lock=null;await load(was)};
document.addEventListener('focusin',e=>{if(e.target.tagName==='SELECT')picking=Date.now()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){awake();load()}});
// 휴대폰 알림(STORE-ORDER-PUSH-001)
const PUSHED='ekodi-table-orders:push',tell=t=>{$('pushMsg').textContent=t},pushed=()=>{try{return localStorage.getItem(PUSHED)==='1'}catch{return false}};
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
function pushState(on){try{on?localStorage.setItem(PUSHED,'1'):localStorage.removeItem(PUSHED)}catch{}$('push').textContent=on?'이 휴대폰 알림 끄기':'이 휴대폰으로 알림 받기';$('pushTest').hidden=!on}
async function api(path,body){const r=await fetch('/api/store-orders/'+path,{method:'POST',headers:{authorization:'Bearer '+await token(),'content-type':'application/json','x-ekodi-intake-request':'1'},body:JSON.stringify(body)}).catch(()=>null);if(!r)throw Error('인터넷 연결을 확인해 주세요.');const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'알림을 처리하지 못했습니다.');return d}
const current=async()=>(await navigator.serviceWorker?.getRegistration('/notifications/'))?.pushManager.getSubscription();
async function pushOn(ask){if(!('serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window))throw Error('이 화면에서는 알림을 켤 수 없습니다. 안드로이드는 Chrome에서 열고, 아이폰은 Safari에서 「홈 화면에 추가」한 뒤 그 아이콘으로 열어 주세요.');
 if(Notification.permission!=='granted'&&(!ask||await Notification.requestPermission()!=='granted'))throw Error('알림이 차단되어 있습니다. 브라우저의 사이트 설정에서 알림을 허용해 주세요.');
 const reg=await navigator.serviceWorker.register('/notifications/sw.js',{scope:'/notifications/'});for(let i=0;!reg.active&&i<50;i++)await new Promise(r=>setTimeout(r,100));
 const v=(await (await fetch('/api/store-orders/vapid')).json()).vapid;if(!v)throw Error('알림 준비가 되지 않았습니다.');const want=bytes(v);let sub=await reg.pushManager.getSubscription();
 if(sub){const have=sub.options?.applicationServerKey&&new Uint8Array(sub.options.applicationServerKey);if(!have||have.length!==want.length||!have.every((x,i)=>x===want[i])){await sub.unsubscribe();sub=null}}
 sub||=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:want});await api('push',{subscription:sub.toJSON()})}
$('push').onclick=async()=>{const b=$('push');b.disabled=true;try{if(pushed()){const sub=await current();if(sub)await api('push/off',{endpoint:sub.endpoint});pushState(false);tell('이 휴대폰의 주문 알림을 껐습니다.')}else{await pushOn(true);pushState(true);tell('알림을 켰습니다. 「알림 시험」을 눌러 확인해 보세요.')}}catch(e){tell(e.message)}finally{b.disabled=false}};
$('pushTest').onclick=async()=>{const b=$('pushTest');b.disabled=true;try{await api('push/test',{endpoint:(await current())?.endpoint||''});tell('시험 알림을 보냈습니다. 몇 초 안에 휴대폰에 떠야 합니다.')}catch(e){tell(e.message)}finally{b.disabled=false}};
(async()=>{await consumeHandoff().catch(()=>{});await load();
 // 권한과 등록 기한(30일)을 새로 확인한다.
 if(stores.length&&pushed())pushOn(false).then(()=>pushState(true)).catch(()=>pushState(false))})();`;

export function routeStoreTableOrders(request) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: headers('text/plain; charset=utf-8', { allow: 'GET, HEAD' }) });
  const path = clean(new URL(request.url).pathname), send = (body, h) => new Response(request.method === 'HEAD' ? null : body, { headers: h });
  if (path === ASSET + 'app.js') return send(STORE_TABLE_ORDERS_JS, headers('text/javascript; charset=utf-8', { 'cache-control': 'public, max-age=300' }));
  if (path === ASSET + 'app.css') return send(STORE_TABLE_ORDERS_CSS, headers('text/css; charset=utf-8', { 'cache-control': 'public, max-age=300' }));
  return send(HTML, headers('text/html; charset=utf-8', { 'content-security-policy': CSP }));
}
