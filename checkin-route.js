// EKODI-PRESENCE-QR-001 (2026-12-13): ekodi.kr/checkin — 공통 QR 출석체크.
// Owner instruction: every EKODI site that keeps a member roster checks event attendance by QR,
// starting with 에코디교회 and 에코디선교회. One shared surface serves every site:
//   /checkin?site=church&s=<session>&k=<token>   member scans the QR → signed-in check-in
//   /checkin/manage?site=church                  staff console: open a meeting, show/print/rotate its QR
// Attendance itself lives in EKODI Presence (Supabase presence-attendance-api); this route only
// serves static HTML/JS. Roster matching, tenant isolation and staff authority are enforced in the
// database; the browser never sees another member's data.
export const CHECKIN_ROUTE='checkin';
const PREFIX='/checkin';
export const CHECKIN_VERSION='2026-12-13.v1';
export const CHECKIN_SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const PUBLISHABLE='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';

// Sites with a member roster connected to EKODI Presence. Add a site here and to the
// presence-attendance-api TENANTS allowlist to extend QR attendance to it.
export const CHECKIN_SITES=Object.freeze({
  church:Object.freeze({tenant:'ekodi-church',name:'에코디교회',home:'/church',operator:'/ekodichurch/presence/'}),
  mission:Object.freeze({tenant:'ekodimission',name:'에코디선교회',home:'/mission',operator:'/mission/presence'}),
});

const CSP=`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self' ${CHECKIN_SUPABASE_URL}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function isCheckinPath(pathname=''){return pathname===PREFIX||pathname.startsWith(PREFIX+'/')}
function headers(type,extra={}){return{'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-ekodi-route':CHECKIN_ROUTE,'x-robots-tag':'noindex, nofollow, noarchive','cache-control':'no-store',...extra}}

function page(title,body,script){
  return `<!doctype html><html lang="ko" data-ekodi-checkin="${CHECKIN_VERSION}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow,noarchive"><title>${esc(title)}</title>
<link rel="stylesheet" href="${PREFIX}/app.css?v=${CHECKIN_VERSION}"></head>
<body>${body}<footer class="ck-foot">개인 출석 기록은 해당 사이트의 권한 있는 관리자만 볼 수 있습니다 · <a href="https://ekodi.kr/">EKODI</a></footer>
<script type="module" src="${PREFIX}/${script}?v=${CHECKIN_VERSION}"></script></body></html>`;
}

export function checkinHtml(){
  return page('QR 출석체크 · EKODI',`<main class="ck-wrap" id="checkin" data-checkin-member>
<p class="ck-kicker" id="ckSite">EKODI QR 출석</p>
<h1 id="ckTitle">출석을 확인하고 있습니다</h1>
<div class="ck-card" id="ckState" role="status" aria-live="polite">잠시만 기다려 주세요…</div>
<a class="ck-btn" id="ckLogin" hidden href="#">에코디 로그인하고 출석하기</a>
<a class="ck-link" id="ckHome" hidden href="/">사이트로 돌아가기</a>
</main>`,'app.js');
}

export function manageHtml(){
  return page('QR 출석 관리 · EKODI',`<main class="ck-wrap ck-manage" id="checkinManage" data-checkin-manage>
<p class="ck-kicker" id="ckSite">EKODI QR 출석 관리</p>
<h1>QR 출석 관리</h1>
<nav class="ck-tabs" aria-label="사이트 선택" id="ckSites"></nav>
<div class="ck-card" id="ckAccess" role="status" aria-live="polite">관리 권한을 확인하고 있습니다.</div>
<a class="ck-btn" id="ckLogin" hidden href="#">관리자 로그인</a>
<section id="ckConsole" hidden>
  <div class="ck-row"><select id="ckSessions" aria-label="모임 선택"></select><button type="button" id="ckReload">새로고침</button></div>
  <form id="ckNew" class="ck-row"><input name="title" maxlength="160" required placeholder="새 모임·행사 이름 (예: 주일모임)"><input name="starts_at" type="datetime-local" required aria-label="시작 시각"><button>모임 열고 QR 만들기</button></form>
  <div id="ckQrPanel" hidden>
    <div class="ck-qrbox"><div id="ckQr" aria-label="출석 QR 코드"></div><strong id="ckQrTitle"></strong><span id="ckQrHint">휴대폰 카메라로 찍으면 바로 출석됩니다</span></div>
    <div class="ck-counts" id="ckCounts"></div>
    <div class="ck-row"><button type="button" id="ckFull">크게 띄우기</button><button type="button" id="ckPrint">인쇄</button><button type="button" id="ckCopy">링크 복사</button><button type="button" id="ckRotate">QR 새로 만들기</button></div>
    <p class="ck-note">QR을 새로 만들면 이전 QR(인쇄물 포함)은 더 이상 쓸 수 없습니다. 회원명단에 없는 분은 「확인 대기」로 들어가며, <a id="ckOperator" href="#">현장 출결 관리</a>에서 본인 확인 후 연결합니다.</p>
    <h2>최근 QR 출석</h2><ul id="ckRecent" class="ck-list"></ul>
  </div>
</section>
</main>`,'manage.js');
}

// Shared browser helpers: EKODI central session on ekodi.kr, refresh, one-time handoff.
const COMMON_JS=`const SB=${JSON.stringify(CHECKIN_SUPABASE_URL)};const PK=${JSON.stringify(PUBLISHABLE)};
export const API=SB+'/functions/v1/presence-attendance-api';
export const SITES=${JSON.stringify(CHECKIN_SITES)};
const KEY='sb-renzehysxirjilvdxacv-auth-token';
function read(){try{const raw=JSON.parse(localStorage.getItem(KEY)||'null');const s=raw?.currentSession||raw?.session||raw;return s?.access_token?s:null}catch{return null}}
function save(v,fresh){try{const raw=JSON.parse(localStorage.getItem(KEY)||'null')||{};const value={access_token:v.access_token,refresh_token:v.refresh_token,expires_at:v.expires_at};
 if(fresh)localStorage.setItem(KEY,JSON.stringify({...fresh,...value}));else if(raw.currentSession)localStorage.setItem(KEY,JSON.stringify({...raw,currentSession:{...raw.currentSession,...value}}));
 else if(raw.session)localStorage.setItem(KEY,JSON.stringify({...raw,session:{...raw.session,...value}}));else localStorage.setItem(KEY,JSON.stringify({...raw,...value}))}catch{}}
export async function consumeHandoff(){const f=new URLSearchParams(location.hash.slice(1));const t=f.get('ekodi_token');if(!t)return;
 history.replaceState(null,'',location.pathname+location.search);
 const r=await fetch(SB+'/auth/v1/verify',{method:'POST',headers:{apikey:PK,'content-type':'application/json'},body:JSON.stringify({token_hash:t,type:f.get('ekodi_type')||'email'}),cache:'no-store'});
 if(!r.ok)return;const s=await r.json();if(s.access_token)save(s,s)}
export async function token(){const s=read();if(!s)return '';const exp=Number(s.expires_at||0);
 if(exp&&exp<Math.floor(Date.now()/1000)+60){if(!s.refresh_token)return '';
  const r=await fetch(SB+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:PK,'content-type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token}),cache:'no-store'}).catch(()=>null);
  if(!r||!r.ok)return '';const n=await r.json();save(n);return String(n.access_token||'')}
 return String(s.access_token)}
export function loginUrl(){return 'https://ekodi.kr/auth/?site=portal&direct=1&return_to='+encodeURIComponent(location.href.split('#')[0])}
export async function api(tenant,method,body,query=''){const t=await token();if(!t)return {status:401,data:{error:'AUTH_REQUIRED'}};
 const r=await fetch(API+'?tenant='+encodeURIComponent(tenant)+query,{method,headers:{apikey:PK,authorization:'Bearer '+t,'content-type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'}).catch(()=>null);
 if(!r)return {status:0,data:{error:'NETWORK'}};return {status:r.status,data:await r.json().catch(()=>({}))}}
export const $=id=>document.getElementById(id);
export function when(v){try{return new Date(v).toLocaleString('ko-KR',{month:'long',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit'})}catch{return ''}}`;

export const CHECKIN_APP_JS=`import {SITES,consumeHandoff,token,loginUrl,api,$,when} from './common.js?v=${CHECKIN_VERSION}';
const q=new URLSearchParams(location.search);const site=SITES[q.get('site')||''];const s=q.get('s')||'';const k=q.get('k')||'';
const state=$('ckState'),title=$('ckTitle'),login=$('ckLogin'),home=$('ckHome');
function show(h,msg,cls){title.textContent=h;state.textContent=msg;state.className='ck-card '+(cls||'')}
const MESSAGES={qr_invalid:['QR이 유효하지 않습니다','새로 만든 QR인지 확인하고, 현장에 띄운 QR을 다시 찍어 주세요.'],
 qr_session_not_open:['출석이 마감되었습니다','이 모임은 출석 접수가 끝났습니다. 담당자에게 말씀해 주세요.'],
 qr_outside_window:['출석 가능 시간이 아닙니다','모임 시작 3시간 전부터 시작 후 12시간까지 출석할 수 있습니다.'],
 identity_required:['이메일 인증이 필요합니다','이메일이 확인된 에코디 계정으로 로그인해 주세요.']};
async function run(){
 if(!site||!/^[0-9a-f-]{36}$/i.test(s)||!/^[0-9a-f]{40}$/.test(k)){show('QR 정보를 읽을 수 없습니다','현장에 띄운 출석 QR을 휴대폰 카메라로 다시 찍어 주세요.','bad');return}
 $('ckSite').textContent=site.name+' · QR 출석';home.href=site.home;home.textContent=site.name+'로 돌아가기';
 await consumeHandoff();
 if(!await token()){show('로그인하면 바로 출석됩니다','에코디 계정(구글·카카오·네이버·이메일)으로 로그인해 주세요. 로그인 후 이 화면으로 돌아와 자동으로 출석합니다.');login.href=loginUrl();login.hidden=false;return}
 show('출석하는 중입니다','잠시만 기다려 주세요…');
 const r=await api(site.tenant,'POST',{action:'qr_check_in',data:{session_id:s,token:k}});
 home.hidden=false;const d=r.data||{};
 if(r.status===401){show('다시 로그인해 주세요','로그인이 만료되었습니다.');login.href=loginUrl();login.hidden=false;return}
 if(r.status===200&&d.result==='checked_in'){show((d.name||'')+'님, 출석되었습니다','✔ '+(d.title||'')+' · '+when(d.recorded_at)+(d.status==='late'?' (지각)':''),'ok');return}
 if(r.status===200&&d.result==='already'){show('이미 출석되어 있습니다','✔ '+(d.name||'')+' · '+(d.title||''),'ok');return}
 if(r.status===200&&d.result==='pending'){show('출석 확인 요청이 접수되었습니다',(d.title||'')+' — 회원명단에서 계정을 찾지 못해 담당자가 본인 확인 후 출석으로 반영합니다. 처음 오신 분이면 담당자에게 이름을 알려 주세요.','wait');return}
 if(r.status===200&&d.result==='retracted'){show('담당자가 정리한 출석 기록이 있습니다','이 모임 출석은 담당자에게 확인해 주세요.','wait');return}
 const m=MESSAGES[d.error];if(m){show(m[0],m[1],'bad');return}
 show('지금은 출석을 처리하지 못했습니다','잠시 후 QR을 다시 찍어 주세요. 계속되면 담당자에게 말씀해 주세요. (코드 '+(d.error||r.status)+')','bad')}
run().catch(()=>show('지금은 출석을 처리하지 못했습니다','잠시 후 다시 시도해 주세요.','bad'));`;

export const CHECKIN_MANAGE_JS=`import {SITES,consumeHandoff,token,loginUrl,api,$,when} from './common.js?v=${CHECKIN_VERSION}';
const q=new URLSearchParams(location.search);let key=SITES[q.get('site')||'']?q.get('site'):'church';let site=SITES[key];
let selected=q.get('s')||'',qr=null,timer=0,busy=false;
$('ckSites').innerHTML=Object.entries(SITES).map(([k,v])=>'<a href="?site='+k+'"'+(k===key?' aria-current="page"':'')+'>'+v.name+'</a>').join('');
$('ckOperator').href=site.operator;
const access=$('ckAccess');
function say(t){access.textContent=t}
function loadQrLib(){return window.QRCode?Promise.resolve():new Promise((ok,no)=>{const sc=document.createElement('script');sc.src='/my/vendor/qrcode.min.js';sc.onload=ok;sc.onerror=no;document.head.append(sc)})}
function checkinUrl(){return location.origin+'/checkin?site='+key+'&s='+qr.session_id+'&k='+qr.token}
function draw(box,size){box.replaceChildren();if(window.QRCode)new window.QRCode(box,{text:checkinUrl(),width:size,height:size,correctLevel:window.QRCode.CorrectLevel?.M});else box.textContent=checkinUrl()}
async function loadSessions(){const r=await api(site.tenant,'GET',null);
 if(r.status===401){say('로그인이 필요합니다.');$('ckLogin').href=loginUrl();$('ckLogin').hidden=false;return false}
 if(r.status===403){say('현재 계정은 '+site.name+' 출석 관리 권한이 없습니다.');return false}
 if(r.status!==200){say('출석 서비스에 연결하지 못했습니다. (HTTP '+r.status+')');return false}
 const list=(r.data.sessions||[]);say(site.name+' 관리자 권한 확인 완료');$('ckConsole').hidden=false;
 $('ckSessions').innerHTML=list.length?list.map(x=>'<option value="'+x.id+'">'+x.title.replace(/[<>&"]/g,'')+' · '+when(x.starts_at)+(x.status==='open'?'':' (마감)')+'</option>').join(''):'<option value="">열린 모임이 없습니다 — 아래에서 모임을 여세요</option>';
 if(!list.some(x=>x.id===selected))selected=(list.find(x=>x.status==='open')||list[0]||{}).id||'';
 $('ckSessions').value=selected;return true}
async function loadQr(rotate){if(!selected){$('ckQrPanel').hidden=true;return}
 const r=rotate?await api(site.tenant,'POST',{action:'rotate_qr',data:{session_id:selected}}):await api(site.tenant,'GET',null,'&qr=1&session_id='+encodeURIComponent(selected));
 if(r.status!==200){say('QR을 불러오지 못했습니다. ('+(r.data.error||r.status)+')');return}
 const changed=!qr||qr.token!==r.data.token;qr=r.data;$('ckQrPanel').hidden=false;$('ckQrTitle').textContent=qr.title+' · '+when(qr.starts_at);
 $('ckQrHint').textContent=qr.status==='open'?'휴대폰 카메라로 찍으면 바로 출석됩니다':'마감된 모임입니다 — QR로 출석할 수 없습니다';
 if(changed)draw($('ckQr'),260);
 $('ckCounts').textContent='전체 출석 '+qr.attended+'명 · QR 출석 '+qr.qr_attended+'명 · 확인 대기 '+qr.qr_pending+'건';
 $('ckRecent').innerHTML=(qr.recent||[]).map(x=>'<li>'+String(x.name||'').replace(/[<>&"]/g,'')+' · '+when(x.at)+(x.status==='late'?' · 지각':'')+'</li>').join('')||'<li>아직 QR 출석이 없습니다</li>';
 history.replaceState(null,'','?site='+key+'&s='+selected)}
function poll(){clearInterval(timer);timer=setInterval(()=>{if(!document.hidden&&selected)loadQr(false).catch(()=>{})},15000)}
$('ckSessions').onchange=e=>{selected=e.target.value;qr=null;loadQr(false)};
$('ckReload').onclick=async()=>{await loadSessions();await loadQr(false)};
$('ckRotate').onclick=async()=>{if(!confirm('QR을 새로 만들면 이전 QR(인쇄물 포함)은 쓸 수 없습니다. 계속할까요?'))return;await loadQr(true);say('새 QR을 만들었습니다.')};
$('ckCopy').onclick=async()=>{try{await navigator.clipboard.writeText(checkinUrl());say('출석 링크를 복사했습니다.')}catch{prompt('출석 링크',checkinUrl())}};
$('ckPrint').onclick=()=>window.print();
$('ckFull').onclick=()=>{const o=document.createElement('div');o.className='ck-full';o.setAttribute('role','dialog');o.setAttribute('aria-label','출석 QR 크게 보기');
 const b=document.createElement('div');const h=document.createElement('strong');h.textContent=qr.title;const p=document.createElement('span');p.textContent='휴대폰 카메라로 찍으면 바로 출석됩니다 · 화면을 누르면 닫힙니다';
 o.append(h,b,p);document.body.append(o);draw(b,Math.min(innerWidth,innerHeight)*0.72|0);o.onclick=()=>o.remove();o.requestFullscreen?.().catch(()=>{})};
$('ckNew').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;const f=new FormData(e.target);
 try{const r=await api(site.tenant,'POST',{action:'open_session',request_id:crypto.randomUUID(),data:{title:String(f.get('title')).trim(),starts_at:new Date(String(f.get('starts_at'))).toISOString()}});
  if(r.status!==200){say('모임을 열지 못했습니다. ('+(r.data.error||r.status)+')');return}
  selected=r.data.session_id;qr=null;e.target.reset();await loadSessions();await loadQr(false);say('모임을 열고 QR을 만들었습니다.')}finally{busy=false}};
(function initTime(){const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());$('ckNew').starts_at.value=d.toISOString().slice(0,16)})();
(async()=>{await consumeHandoff();if(!await token()){say('관리자 로그인이 필요합니다.');$('ckLogin').href=loginUrl();$('ckLogin').hidden=false;return}
 await loadQrLib().catch(()=>{});if(await loadSessions()){await loadQr(false);poll()}})().catch(()=>say('관리 화면을 불러오지 못했습니다.'));`;

export const CHECKIN_CSS=`*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;font-family:system-ui,-apple-system,'Noto Sans KR',sans-serif;background:#f6f7f9;color:#111827;line-height:1.5}
.ck-wrap{max-width:560px;margin:0 auto;padding:20px 14px}.ck-manage{max-width:820px}
.ck-kicker{margin:0;color:#0f766e;font-weight:700;font-size:.9rem}h1{margin:.15em 0 .5em;font-size:1.5rem}h2{font-size:1.05rem;margin:1.2em 0 .4em}
.ck-card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:16px;font-size:1.05rem}
.ck-card.ok{border-color:#10b981;background:#ecfdf5;color:#065f46;font-weight:600}.ck-card.wait{border-color:#f59e0b;background:#fffbeb;color:#92400e}.ck-card.bad{border-color:#ef4444;background:#fef2f2;color:#991b1b}
.ck-btn{display:block;margin:14px 0;padding:14px;border-radius:12px;background:#0f766e;color:#fff;text-align:center;font-weight:700;text-decoration:none}
.ck-link{display:inline-block;margin-top:10px;color:#1d4ed8}
.ck-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.ck-tabs a{padding:6px 12px;border-radius:999px;border:1px solid #d1d5db;color:#374151;text-decoration:none;background:#fff}.ck-tabs a[aria-current]{background:#0f766e;color:#fff;border-color:#0f766e}
.ck-row{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}.ck-row>*{font:inherit;padding:9px 12px;border-radius:10px;border:1px solid #d1d5db;background:#fff}.ck-row select,.ck-row input[name=title]{flex:1 1 220px}.ck-row button{background:#0f766e;color:#fff;border-color:#0f766e;cursor:pointer}
.ck-qrbox{display:flex;flex-direction:column;align-items:center;gap:6px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:16px;text-align:center}.ck-qrbox img,.ck-qrbox canvas{width:260px;max-width:70vw;height:auto}
.ck-counts{margin:10px 0;font-weight:700;color:#0f766e}.ck-note{font-size:.88rem;color:#6b7280}.ck-list{padding-left:1.2em;margin:0}
.ck-full{position:fixed;inset:0;z-index:50;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;text-align:center}.ck-full strong{font-size:1.6rem}.ck-full img,.ck-full canvas{max-width:80vmin;height:auto}
.ck-foot{max-width:820px;margin:20px auto;padding:0 14px;color:#6b7280;font-size:.8rem}
@media print{.ck-tabs,.ck-row,#ckAccess,.ck-note,.ck-counts,#ckRecent,h2,.ck-foot,.ck-kicker,h1{display:none!important}.ck-qrbox{border:0}.ck-qrbox img,.ck-qrbox canvas{width:70vw;max-width:none}}`;

export async function routeCheckin(request){
  const url=new URL(request.url);if(!isCheckinPath(url.pathname))return null;
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD'})});
  const head=request.method==='HEAD',path=url.pathname.replace(/\/+$/,'')||PREFIX;
  const asset=(body,type)=>new Response(head?null:body,{headers:headers(type,{'cache-control':'public, max-age=300'})});
  if(path===PREFIX+'/app.css')return asset(CHECKIN_CSS,'text/css; charset=utf-8');
  if(path===PREFIX+'/common.js')return asset(COMMON_JS,'text/javascript; charset=utf-8');
  if(path===PREFIX+'/app.js')return asset(CHECKIN_APP_JS,'text/javascript; charset=utf-8');
  if(path===PREFIX+'/manage.js')return asset(CHECKIN_MANAGE_JS,'text/javascript; charset=utf-8');
  const html=path===PREFIX?checkinHtml():path===PREFIX+'/manage'?manageHtml():null;
  if(!html)return Response.redirect(new URL(PREFIX,url).toString(),302);
  return new Response(head?null:html,{headers:headers('text/html; charset=utf-8',{'content-security-policy':CSP})});
}
