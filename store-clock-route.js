// STORE-STAFF-CLOCK-001: ekodi.kr/bbqcg/clock — 매장 QR 출퇴근(직원 휴대폰 화면).
//   /bbqcg/clock?k=<token>  매장에 붙인 QR → 찍으면 출근, 다시 찍으면 퇴근
//   /bbqcg/clock            내 출퇴근 기록
// 비비큐 무안청계점과 피자마루 목포대점은 같은 QR과 근무표를 쓴다. 판단과 기록은 데이터베이스 함수
// store_clock_me 가 하고, 이 화면은 결과만 보여 준다. 로그인은 공통 QR 출석(/checkin)과 같은 코드를 쓴다.
import { CHECKIN_VERSION, CHECKIN_SUPABASE_URL } from './checkin-route.js';
const PATH = '/bbqcg/clock', ALIASES = ['/pizzamaru/clock'];
export const STORE_CLOCK_VERSION = '20261228a';
const PUBLISHABLE = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const CSP = `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' ${CHECKIN_SUPABASE_URL}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`;
const headers = (type, extra = {}) => ({ 'content-type': type, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-ekodi-route': 'store-staff-clock', 'x-robots-tag': 'noindex, nofollow, noarchive', 'cache-control': 'no-store', ...extra });
const clean = (pathname) => String(pathname || '').replace(/\/+$/, '');
export function isStoreClockPath(pathname) { const p = clean(pathname); return p === PATH || p === PATH + '/app.js' || ALIASES.includes(p); }
const HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow,noarchive"><title>출퇴근 · 비비큐 무안청계점 · 피자마루 목포대점</title><link rel="stylesheet" href="/checkin/app.css?v=${CHECKIN_VERSION}"></head>
<body><main class="ck-wrap" id="storeClock"><p class="ck-kicker">비비큐 무안청계점 · 피자마루 목포대점</p><h1 id="title">출퇴근을 확인하고 있습니다</h1>
<div class="ck-card" id="state" role="status" aria-live="polite">잠시만 기다려 주세요…</div>
<a class="ck-btn" id="login" hidden href="#">로그인하고 출퇴근 찍기</a>
<form id="link" class="ck-row" hidden><input name="name" maxlength="40" required autocomplete="name" placeholder="내 이름" aria-label="내 이름"><button>연결 요청</button></form>
<button type="button" class="ck-btn" id="undo" hidden>퇴근 취소 (아직 근무 중)</button>
<section id="mine" hidden><h2>이달 근무 <span id="total"></span></h2><ul id="records" class="ck-list"></ul></section></main>
<footer class="ck-foot">내 기록은 나와 매장 관리자만 볼 수 있습니다 · <a href="https://ekodi.kr/">EKODI</a></footer>
<script type="module" src="${PATH}/app.js?v=${STORE_CLOCK_VERSION}"></script></body></html>`;
export const STORE_CLOCK_JS = `import {consumeHandoff,token,loginUrl} from '/checkin/common.js?v=${CHECKIN_VERSION}';
const $=id=>document.getElementById(id);const k=new URLSearchParams(location.search).get('k')||'';
const fmt=(v,o)=>new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',...o});
const time=v=>fmt(v,{hour:'2-digit',minute:'2-digit',hour12:false});const day=v=>fmt(v,{month:'numeric',day:'numeric',weekday:'short'});
const hrs=n=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2}).format(Number(n||0))+'시간';
function show(h,t,c){$('title').textContent=h;$('state').textContent=t;$('state').className='ck-card '+(c||'')}
async function call(action,name){const t=await token();if(!t)return {status:401,data:{}};
 const r=await fetch(${JSON.stringify(CHECKIN_SUPABASE_URL)}+'/rest/v1/rpc/store_clock_me',{method:'POST',headers:{apikey:${JSON.stringify(PUBLISHABLE)},authorization:'Bearer '+t,'content-type':'application/json'},body:JSON.stringify({p_slug:'bbqcg',p_action:action,p_token:k,p_name:name||''}),cache:'no-store'}).catch(()=>null);
 return r?{status:r.status,data:await r.json().catch(()=>({}))}:{status:0,data:{}}}
// 기록이 끝나면 주소에서 QR 값을 지운다. 화면이 다시 열려도 출근·퇴근이 또 찍히지 않는다.
const forget=()=>history.replaceState(null,'',location.pathname);
const REASON={manual_hours:'관리자가 적어 둔 시간이 있어 관리자가 확인한 뒤 반영됩니다.',month_paid:'이미 급여를 지급한 달이라 관리자가 확인한 뒤 반영됩니다.',too_long:'근무시간이 너무 길어 관리자가 확인한 뒤 반영됩니다.'};
const FAIL={qr_invalid:['쓸 수 없는 QR입니다','QR이 새로 바뀌었을 수 있습니다. 매장에 붙어 있는 QR을 다시 찍어 주세요.'],identity_required:['이메일 확인이 필요합니다','이메일이 확인된 계정으로 로그인해 주세요.'],undo_expired:['취소할 수 없습니다','퇴근 후 10분이 지났습니다. 관리자에게 수정을 부탁해 주세요.'],name_required:['이름을 넣어 주세요','관리자가 알아볼 수 있게 이름을 적어 주세요.']};
function draw(r){const d=r.data||{};$('undo').hidden=true;$('link').hidden=true;
 if(r.status===401){show('로그인해 주세요','처음 한 번 로그인하면 다음부터는 QR만 찍으면 됩니다.');$('login').href=loginUrl();$('login').hidden=false;return}
 if(r.status!==200){const m=FAIL[d.message]||['지금은 처리하지 못했습니다','기록되지 않았습니다. 잠시 후 QR을 다시 찍어 주세요.'];show(m[0],m[1],'bad');return}
 if(d.event==='link_needed'||d.event==='link_rejected'){
  if(!k){show('매장 QR을 찍어 주세요','매장에 붙어 있는 출퇴근 QR로 처음 한 번 연결해야 합니다.','wait');return}
  show(d.event==='link_needed'?'처음 오셨네요':'다시 연결해 주세요','이름을 보내면 관리자가 연결해 드립니다. 연결은 한 번만 하면 됩니다.','wait');$('link').hidden=false;return}
 if(d.event==='link_pending'){forget();show('연결 요청을 보냈습니다',(d.name||'')+'님, 관리자가 연결하면 매장 QR을 다시 찍어 출근해 주세요. 아직 출근은 기록되지 않았습니다.','wait');return}
 forget();
 if(d.event==='staff_inactive'){show('근무 중인 직원이 아닙니다','관리자에게 확인해 주세요.','bad');return}
 const last=(d.records||[])[0]||{},n=d.name+'님, ';
 if(d.event==='in')show(n+'출근했습니다',time(last.in)+' 출근 · 퇴근할 때 같은 QR을 다시 찍어 주세요.','ok');
 else if(d.event==='out'&&!d.reason)show(n+'퇴근했습니다',time(last.in)+'부터 '+time(last.out)+'까지 '+hrs(last.hours)+' · '+day(last.in)+' 근무시간에 반영했습니다.','ok');
 else if(d.event==='out')show(n+'퇴근했습니다',hrs(last.hours)+' 근무 · '+(REASON[d.reason]||'관리자가 확인한 뒤 반영됩니다.'),'wait');
 else if(d.event==='just_in')show(n+'방금 출근을 찍었습니다',time(d.open_since)+' 출근 · 5분 안에 다시 찍은 것은 퇴근으로 보지 않습니다.','ok');
 else if(d.event==='just_out')show(n+'방금 퇴근을 찍었습니다',time(last.out)+' 퇴근 · 5분 안에 다시 찍은 것은 출근으로 보지 않습니다.','ok');
 else if(d.event==='undone')show(n+'퇴근을 취소했습니다',time(d.open_since)+' 출근 · 근무 중입니다.','ok');
 else show(d.name+'님 출퇴근',d.open_since?time(d.open_since)+' 출근 · 근무 중입니다. 퇴근할 때 매장 QR을 찍어 주세요.':'출근할 때 매장 QR을 찍어 주세요.');
 $('undo').hidden=!d.can_undo;$('mine').hidden=false;$('total').textContent=hrs(d.month_hours);
 $('records').replaceChildren(...(d.records||[]).map(x=>{const li=document.createElement('li');li.textContent=day(x.in)+' · '+time(x.in)+'~'+(x.out?time(x.out)+' · '+hrs(x.hours):x.state==='open'?' 근무 중':' 퇴근 기록 없음')+(x.state==='check'?' · 관리자 확인 중':'');return li}))}
$('undo').onclick=async()=>{$('undo').disabled=true;draw(await call('undo'));$('undo').disabled=false};
$('link').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;draw(await call('link',new FormData(e.target).get('name')));b.disabled=false};
(async()=>{await consumeHandoff();draw(await call(k?'scan':'status'))})().catch(()=>show('지금은 처리하지 못했습니다','기록되지 않았습니다. 잠시 후 QR을 다시 찍어 주세요.','bad'));`;
export function routeStoreClock(request) {
  const url = new URL(request.url), path = clean(url.pathname);
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: headers('text/plain; charset=utf-8', { allow: 'GET, HEAD' }) });
  if (ALIASES.includes(path)) { const to = new URL(PATH, url); to.search = url.search; return new Response(null, { status: 302, headers: { location: to.toString(), 'cache-control': 'no-store' } }); }
  const js = path === PATH + '/app.js', body = request.method === 'HEAD' ? null : js ? STORE_CLOCK_JS : HTML;
  return new Response(body, { headers: js ? headers('text/javascript; charset=utf-8', { 'cache-control': 'public, max-age=300' }) : headers('text/html; charset=utf-8', { 'content-security-policy': CSP }) });
}
