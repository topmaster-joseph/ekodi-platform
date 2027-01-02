// EKODI-PRESENCE-QR-001 (2026-12-13): ekodi.kr/checkin — 공통 QR 출석체크.
// Owner instruction: every EKODI site that keeps a member roster checks event attendance by QR,
// starting with 에코디교회 and 에코디선교회. One shared surface serves every site:
//   /checkin?site=church&s=<session>&k=<token>   live on-screen QR → signed-in check-in request
//   /checkin?site=church                         주보·순서지 QR (same every week) → request for the meeting open now
//   /checkin/my?site=church                      a member's own approved attendance and requests
//   /checkin/manage?site=church                  staff console: open a meeting, QR, approve/reject requests
// EKODI-PRESENCE-QR-002: every QR check-in is a request; it counts only after a manager approves it.
// Attendance itself lives in EKODI Presence (Supabase presence-attendance-api); this route only
// serves static HTML/JS. Roster matching, tenant isolation and staff authority are enforced in the
// database; the browser never sees another member's data.
export const CHECKIN_ROUTE='checkin';
const PREFIX='/checkin';
export const CHECKIN_VERSION='2027-01-03.v11';
export const CHECKIN_SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const PUBLISHABLE='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';

// Sites with a member roster connected to EKODI Presence. Add a site here and to the
// presence-attendance-api TENANTS allowlist to extend QR attendance to it.
export const CHECKIN_SITES=Object.freeze({
  church:Object.freeze({tenant:'ekodi-church',name:'에코디교회',home:'/church',operator:'/ekodichurch/presence/',my:'/ekodichurch/my/',worship:true,intro:'/church',join:'/ekodichurch/my/?tab=records&link=1'}),
  mission:Object.freeze({tenant:'ekodimission',name:'에코디선교회',home:'/mission',operator:'/mission/presence',my:'/ekodimission/my/'}),
  // EKODI-PARTICIPATION-001: sites with a member roster join the same QR participation module.
  // 청계면상인회: 사이트 키 cgma, 인증·Presence 테넌트 cheonggye (site-publication-runtime.js와 같음).
  // 상인회 행사(정기총회 등)는 로그인 없이 상호·연락처로 대조하는 별도 행사 출석(/cgma/checkin)을 쓴다 → 안내 링크만 둔다.
  cgma:Object.freeze({tenant:'cheonggye',name:'청계면상인회',home:'/cgma',operator:'',my:'/my/?site=cgma',events:'/cgma/checkin/',eventsAdmin:'/cgma/checkin/admin/'}),
  biz:Object.freeze({tenant:'ekodibiz',name:'에코디비즈',home:'/ekodibiz',operator:'',my:'/my/?site=ekodi-biz'}),
  mnubiz:Object.freeze({tenant:'mnubiz',name:'경영동문회',home:'/mnubiz',operator:'',my:'/my/?site=mnubiz'}),
  jubilee:Object.freeze({tenant:'jubilee',name:'희년세상협동조합',home:'/jubilee',operator:'',my:'/my/?site=jubilee'}),
  open:Object.freeze({tenant:'open',name:'열린유통협동조합',home:'/open',operator:'',my:'/my/?site=open'}),
});
// site-member-menu subjects → check-in site keys.
export const CHECKIN_SUBJECT_SITE=Object.freeze({'ekodi-church':'church',ekodimission:'mission',cgma:'cgma','ekodi-biz':'biz',mnubiz:'mnubiz',jubilee:'jubilee',open:'open'});
const PRESENCE_API=`${'https://renzehysxirjilvdxacv.supabase.co'}/functions/v1/presence-attendance-api`;
const API_QUERY=new Set(['tenant','open','mine','qr','session_id','overview','search','attendees','admin']);

const CSP=`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self' ${CHECKIN_SUPABASE_URL}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`;
// The 최고관리자 참여관리 panel (ekodi.kr/admin, same origin) embeds the manager console.
const MANAGE_CSP=CSP.replace("frame-ancestors 'none'","frame-ancestors 'self'");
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
<div class="ck-choices" id="ckChoices" hidden></div>
<a class="ck-btn" id="ckLogin" hidden href="#">로그인하고 출석하기</a>
<section class="ck-join" id="ckJoin" hidden aria-labelledby="ckJoinTitle">
  <h2 id="ckJoinTitle">에코디교회를 소개합니다</h2>
  <p>에코디교회는 전남광주통합특별시 무안군 청계면에서 말씀대로 살아내고 살려내는 공동체입니다. 매주 일요일 오전 11시 주일모임으로 함께 예배합니다.</p>
  <p>주보 QR 출석은 교인정보가 연결된 분에게 바로 기록됩니다. 함께하길 원하시면 이름·휴대폰을 등록해 교인정보를 연결해 주세요. 연결되면 이 QR을 다시 찍어 바로 출석할 수 있습니다.</p>
  <a class="ck-btn" id="ckIntro" href="#">에코디교회 소개 보기</a>
  <a class="ck-btn ck-btn-alt" id="ckRegister" href="#">교인 등록·연결하기</a>
</section>
<p class="ck-note" id="ckEvents" hidden>상인회 행사(정기총회 등) 출석은 행사장 QR로 하는 <a id="ckEventsLink" href="#">상인회 행사 출석</a>을 이용해 주세요.</p>
<p class="ck-links"><a class="ck-link" id="ckMine" hidden href="#">내 출석 현황 보기</a> <a class="ck-link" id="ckHome" hidden href="/">사이트로 돌아가기</a></p>
</main>`,'app.js');
}

// EKODI-PRESENCE-MANAGE-001: one site only — that site's 헌금(교회) and 출석/참여 현황, no other site tabs.
export function myHtml(){
  return page('내 헌금·출석 현황 · EKODI',`<main class="ck-wrap" id="checkinMy" data-checkin-my>
<p class="ck-kicker" id="ckSite">EKODI</p>
<h1 id="ckMyTitle">내 출석/참여 현황</h1>
<div class="ck-card" id="ckState" role="status" aria-live="polite">불러오는 중입니다…</div>
<a class="ck-btn" id="ckLogin" hidden href="#">로그인</a>
<section id="ckGiving" hidden>
  <h2>헌금 현황</h2>
  <div class="ck-counts" id="ckGivingSummary"></div>
  <ul id="ckGivingList" class="ck-list"></ul>
</section>
<section id="ckMyBody" hidden>
  <h2>출석/참여 현황</h2>
  <div class="ck-counts" id="ckSummary"></div>
  <ul id="ckAttended" class="ck-list"></ul>
  <h2>출석 요청</h2><ul id="ckRequests" class="ck-list"></ul>
</section>
<a class="ck-link" id="ckHomeLink" href="#">사이트로 돌아가기</a>
</main>`,'my.js');
}

// EKODI-PARTICIPATION-SUPERADMIN-002: 공통 출석(이 화면)과 따로 저장되는 참여 기록의 관리 화면. 권한은 각 화면의 서버가 확인한다.
export const SUPERADMIN_PARTICIPATION_LINKS=Object.freeze([
  ['상인회 정기총회 출석·참석 신청','/cgma/programs/assembly/2026/?tab=%EC%B0%B8%EC%84%9D%EA%B4%80%EB%A6%AC'],
  ['상인회 행사 QR 출석','/cgma/my/?tab=checkin'],
  ['함무시찰회 모임 출석','/hammu/admin/attendance'],
  ['목포노회 모임 출석','/mokpo-presbytery/admin/attendance'],
  ['목포노회 선교부 모임 출석','/mokpo-presbytery/mission/admin/attendance'],
  ['경영동문회 여수 세미나 참가','/mnubiz/seminars/yeosu-2027/rsvp'],
  ['자율상권조합 일정 참석','/mokdaehumun/my'],
  ['선교회 토요모임 특별행사 신청','/mission/my/?tab=site&amp;admin=yearend'],
  ['선교회 행사 신청자','/ekodimission/admin/activities'],
]);
export function manageHtml(){
  return page('QR 출석 관리 · EKODI',`<main class="ck-wrap ck-manage" id="checkinManage" data-checkin-manage>
<p class="ck-kicker" id="ckSite">EKODI QR 출석 관리</p>
<h1>QR 출석 관리</h1>
<label class="ck-sitepick">사이트 <select id="ckSitePick" aria-label="사이트 선택"></select></label>
<div class="ck-card" id="ckAccess" role="status" aria-live="polite">관리 권한을 확인하고 있습니다.</div>
<a class="ck-btn" id="ckLogin" hidden href="#">관리자 로그인</a>
<p class="ck-note" id="ckEvents" hidden>상인회 행사(정기총회 등)는 로그인 없이 상호·연락처로 대조하는 <a id="ckEventsLink" href="#">상인회 행사 출석 관리</a>에서 따로 운영합니다.</p>
<details id="ckAll" class="ck-admin" hidden><summary>최고관리자 · 따로 관리하는 참여 화면</summary>
  <ul class="ck-list">${SUPERADMIN_PARTICIPATION_LINKS.map(([name,href])=>`<li><a href="${href}" target="_top">${name}</a></li>`).join('')}</ul>
  <p class="ck-note">위 「사이트」에서 고른 곳의 모임 출석은 이 화면에서 관리하고, 나머지는 각 화면에서 등록·수정·삭제합니다.</p></details>
<section id="ckConsole" hidden>
  <div class="ck-row"><select id="ckSessions" aria-label="모임 선택"></select><button type="button" id="ckReload">새로고침</button></div>
  <form id="ckNew" class="ck-row"><input name="title" maxlength="160" required placeholder="새 모임·행사 이름 (예: 주일모임)"><input name="starts_at" type="datetime-local" required aria-label="시작 시각"><button>모임 열기</button></form>
  <form id="ckEdit" class="ck-admin" hidden>
    <strong>선택한 모임 수정</strong>
    <div class="ck-row"><input name="title" maxlength="160" required aria-label="모임 이름"><input name="starts_at" type="datetime-local" required aria-label="시작 시각"><select name="status" aria-label="출석 접수 상태"><option value="open">접수 중</option><option value="closed">마감</option></select><button>수정 저장</button><button type="button" id="ckDelete" class="ck-ghost">모임 삭제</button></div>
    <p class="ck-note">최고관리자는 지난 모임도 언제든지 등록·수정·삭제할 수 있습니다. 위 「모임 열기」에 지난 날짜를 넣으면 지난 모임이 등록됩니다.</p>
  </form>
  <div id="ckQrPanel" hidden>
    <h2>출석 요청 <span id="ckPendingCount"></span></h2>
    <div class="ck-row"><button type="button" id="ckApproveMatched">명단 일치 모두 승인</button></div>
    <ul id="ckRequests" class="ck-reqs"></ul>
    <div class="ck-counts" id="ckCounts"></div>
    <div class="ck-qrgrid">
      <div class="ck-qrbox"><div id="ckQr" aria-label="현장 출석 QR 코드"></div><strong id="ckQrTitle"></strong><span id="ckQrHint">현장 화면용 QR · 이 모임에만 출석 요청</span>
        <div class="ck-row"><button type="button" id="ckFull">크게 띄우기</button><button type="button" id="ckCopy">링크 복사</button><button type="button" id="ckRotate">QR 새로 만들기</button></div></div>
      <div class="ck-qrbox"><div id="ckSiteQr" aria-label="주보·게시용 출석 QR 코드"></div><strong>주보·순서지·게시용 QR</strong><span>매주 같은 QR · 그때 열린 모임으로 출석 요청</span>
        <div class="ck-row"><button type="button" id="ckPrint">인쇄</button><a id="ckSiteQrDownload" download="ekodi-checkin-qr.png" href="#">이미지 저장</a></div></div>
    </div>
    <p class="ck-note">모든 QR 출석은 「출석 요청」으로 들어오고, 승인해야 출석으로 기록됩니다. 교회 교적과 연결된 분은 교회 출결 내역에도 반영됩니다. 현장 QR을 새로 만들면 이전 현장 QR은 쓸 수 없습니다(주보 QR은 그대로). 잘못 승인한 경우 아래 「출석자 관리」에서 체크해제·삭제하거나 <a id="ckOperator" href="#">현장 출결 관리</a>에서 연결 해제할 수 있습니다.</p>
    <h2>출석자 관리 <span id="ckAttCount"></span></h2>
    <p class="ck-note">체크해제·체크선택으로 출석을 바로 고치고, 잘못 들어온 기록은 삭제할 수 있습니다. 교회 출결에도 같이 반영됩니다.</p>
    <form id="ckAddAtt" class="ck-row" hidden><input name="name" maxlength="120" required list="ckPeople" autocomplete="off" placeholder="출석자 이름" aria-label="출석자 이름"><datalist id="ckPeople"></datalist><select name="status" aria-label="출석 상태"><option value="present">출석</option><option value="late">지각</option><option value="excused">공결</option></select><button>출석 등록</button></form>
    <ul id="ckAttendees" class="ck-reqs"></ul>
    <h2>최근 승인된 QR 출석</h2><ul id="ckRecent" class="ck-list"></ul>
  </div>
</section>
</main>`,'manage.js');
}

// Shared browser helpers: EKODI central session on ekodi.kr, refresh, one-time handoff.
const COMMON_JS=`const SB=${JSON.stringify(CHECKIN_SUPABASE_URL)};const PK=${JSON.stringify(PUBLISHABLE)};
// Same-origin relay (ekodi.kr/checkin/api) so every EKODI page can read participation without widening its CSP.
export const API='/checkin/api';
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
const q=new URLSearchParams(location.search);const key=q.get('site')||'';const site=SITES[key];const s=q.get('s')||'';const k=q.get('k')||'';
const state=$('ckState'),title=$('ckTitle'),login=$('ckLogin'),home=$('ckHome'),mine=$('ckMine'),choices=$('ckChoices');
if(site&&site.events){$('ckEventsLink').href=site.events;$('ckEvents').hidden=false}
function show(h,msg,cls){title.textContent=h;state.textContent=msg;state.className='ck-card '+(cls||'')}
const MESSAGES={qr_invalid:['QR이 유효하지 않습니다','현장 QR이 새로 만들어졌을 수 있습니다. 화면의 QR을 다시 찍거나 주보 QR을 이용해 주세요.'],
 qr_session_not_open:['출석이 마감되었습니다','이 모임은 출석 접수가 끝났습니다. 담당자에게 말씀해 주세요.'],
 qr_outside_window:['출석 가능 시간이 아닙니다','모임 시작 6시간 전부터 시작 후 6시간까지 출석할 수 있습니다.'],
 identity_required:['이메일 인증이 필요합니다','이메일이 확인된 계정으로 로그인해 주세요.']};
async function checkIn(sessionId,tokenValue){
 choices.hidden=true;show('출석 요청 중입니다','잠시만 기다려 주세요…');
 const r=await api(site.tenant,'POST',{action:'qr_check_in',data:{session_id:sessionId,token:tokenValue||null}});
 home.hidden=false;mine.hidden=false;const d=r.data||{};
 if(r.status===401){show('다시 로그인해 주세요','로그인이 만료되었습니다.');login.href=loginUrl();login.hidden=false;return}
 if(r.status===200&&d.result==='pending'){show('출석 요청이 접수되었습니다','✔ '+(d.title||'')+' · '+(d.name||'')+'님 — 관리자가 승인하면 내 출석 현황에 반영됩니다.','ok');return}
 if(r.status===200&&d.result==='already'){show('이미 출석으로 반영되어 있습니다','✔ '+(d.name||'')+' · '+(d.title||''),'ok');return}
 if(r.status===200&&d.result==='checked_in'){show((d.name||'')+'님, 출석되었습니다','✔ '+(d.title||''),'ok');return}
 if(r.status===200&&d.result==='rejected'){show('출석 요청이 반려되었습니다','이 모임 출석은 담당자에게 확인해 주세요.','wait');return}
 const m=MESSAGES[d.error];if(m){show(m[0],m[1],'bad');return}
 show('지금은 출석을 처리하지 못했습니다','잠시 후 다시 시도해 주세요. 계속되면 담당자에게 말씀해 주세요. (코드 '+(d.error||r.status)+')','bad')}
// EKODI-PRESENCE-WORSHIP-QR-001: 주보 QR carries its Sunday (w=YYYY-MM-DD) → EKODI 인증으로 교회 회원 확인,
// 비회원은 교회 소개·등록 안내, 회원은 그 날짜 주일예배에만 바로 출석.
const w=q.get('w')||'';
function dayLabel(d){const [y,m,dd]=d.split('-').map(Number);return m+'월 '+dd+'일'}
const WORSHIP_MESSAGES={worship_not_today:d=>['이 QR은 '+dayLabel(d)+' 주일예배 전용입니다','출석 체크는 주일 00시 01분부터 23시 59분까지 가능합니다.'],
 worship_date_invalid:()=>['QR 정보를 읽을 수 없습니다','이번 주 주보의 출석 QR을 다시 찍어 주세요.'],
 qr_session_not_open:d=>['출석이 마감되었습니다',dayLabel(d)+' 주일예배 출석 접수가 끝났습니다. 담당자에게 말씀해 주세요.'],
 identity_required:()=>['이메일 인증이 필요합니다','이메일이 확인된 계정으로 로그인해 주세요.']};
async function worship(){
 show('교회 회원을 확인하고 있습니다','에코디 계정으로 '+site.name+' 회원 여부를 확인합니다…');
 const r=await api(site.tenant,'POST',{action:'worship_check_in',data:{date:w}});
 home.hidden=false;const d=r.data||{};
 if(r.status===401){show('다시 로그인해 주세요','로그인이 만료되었습니다.');login.href=loginUrl();login.hidden=false;return}
 if(r.status===200&&d.result==='not_member'){
  show(site.name+'에 오신 것을 환영합니다',(d.name?d.name+'님, ':'')+'아직 '+site.name+' 교인정보가 연결되지 않았습니다. 교회 소개를 보시고 교인 등록·연결을 해 주세요.','wait');
  $('ckIntro').href=site.intro||site.home;$('ckRegister').href=site.join||site.my;$('ckJoin').hidden=false;return}
 mine.hidden=false;
 if(r.status===200&&d.result==='checked_in'){show((d.name||'')+'님, 출석되었습니다','✔ '+dayLabel(w)+' 주일예배'+(d.status==='late'?' · 지각':'')+' — 내 출석 현황에 바로 반영되었습니다.','ok');return}
 if(r.status===200&&d.result==='already'){show('이미 출석으로 기록되어 있습니다','✔ '+(d.name||'')+' · '+dayLabel(w)+' 주일예배','ok');return}
 const m=WORSHIP_MESSAGES[d.error];if(m){const [h,t]=m(w);show(h,t,'bad');return}
 show('지금은 출석을 처리하지 못했습니다','잠시 후 다시 시도해 주세요. 계속되면 담당자에게 말씀해 주세요. (코드 '+(d.error||r.status)+')','bad')}
async function run(){
 if(w&&(!site||!site.worship||!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(w))){show('QR 정보를 읽을 수 없습니다','이번 주 주보의 출석 QR을 다시 찍어 주세요.','bad');return}
 if(!site||(s&&!/^[0-9a-f-]{36}$/i.test(s))||(k&&!/^[0-9a-f]{40}$/.test(k))){show('QR 정보를 읽을 수 없습니다','현장에 띄운 출석 QR이나 주보의 출석 QR을 휴대폰 카메라로 다시 찍어 주세요.','bad');return}
 $('ckSite').textContent=site.name+' · QR 출석';home.href=site.home;home.textContent=site.name+'로 돌아가기';mine.href='/checkin/my?site='+key;
 await consumeHandoff();
 if(w&&!await token()){show('로그인으로 교회 회원을 확인합니다',dayLabel(w)+' 주일예배 출석 QR입니다. 에코디 계정(구글·카카오·네이버·이메일)으로 로그인하면 회원은 바로 출석되고, 처음 오신 분은 교회 소개와 등록 안내를 받습니다.');login.textContent='로그인하고 확인하기';login.href=loginUrl();login.hidden=false;return}
 if(w){await worship();return}
 if(!await token()){show('로그인하면 바로 출석 요청됩니다','에코디 계정(구글·카카오·네이버·이메일)으로 로그인해 주세요. 로그인 후 이 화면으로 돌아와 자동으로 출석 요청합니다.');login.href=loginUrl();login.hidden=false;return}
 if(s){await checkIn(s,k);return}
 // 주보·게시용 QR: 지금 열린 모임으로 출석 요청.
 const r=await api(site.tenant,'GET',null,'&open=1');mine.hidden=false;home.hidden=false;
 if(r.status===401){show('다시 로그인해 주세요','로그인이 만료되었습니다.');login.href=loginUrl();login.hidden=false;return}
 const list=(r.status===200&&r.data.sessions)||[];
 if(!list.length){show('지금 출석할 수 있는 모임이 없습니다','모임이 열리면 같은 QR로 출석할 수 있습니다. 모임 시작 6시간 전부터 시작 후 6시간까지 출석 요청이 가능합니다.','wait');return}
 if(list.length===1){await checkIn(list[0].id,null);return}
 show('출석할 모임을 선택해 주세요','지금 열린 모임이 여러 개 있습니다.');choices.replaceChildren(...list.map(x=>{const b=document.createElement('button');b.type='button';b.className='ck-btn';b.textContent=x.title+' · '+when(x.starts_at);b.onclick=()=>checkIn(x.id,null);return b}));choices.hidden=false}
run().catch(()=>show('지금은 출석을 처리하지 못했습니다','잠시 후 다시 시도해 주세요.','bad'));`;

export const CHECKIN_MY_JS=`import {SITES,consumeHandoff,token,loginUrl,api,$,when} from './common.js?v=${CHECKIN_VERSION}';
const SB=${JSON.stringify(CHECKIN_SUPABASE_URL)};
const q=new URLSearchParams(location.search);const key=SITES[q.get('site')||'']?q.get('site'):'church';const site=SITES[key];
const giving=!!site.worship;
document.title=site.name+' '+(giving?'헌금·출석 현황':'참여 현황')+' · EKODI';
$('ckSite').textContent=site.name;$('ckMyTitle').textContent=giving?'내 헌금·출석 현황':'내 출석/참여 현황';
$('ckHomeLink').href=site.home;$('ckHomeLink').textContent=site.name+'로 돌아가기';
// PARTICIPATION-UPCOMING-001: 시작 전인 모임은 「출석 예정」, 횟수에는 시작한 뒤부터 센다.
const upcoming=x=>new Date(x.starts_at).getTime()>Date.now();
const STATUS={present:'출석',late:'지각',excused:'공결',absent:'결석'};const STATE={pending:'승인 대기',linked:'승인됨',discarded:'반려'};
const KIND={tithe:'십일조',sunday:'주일헌금',thanksgiving:'감사헌금',mission:'선교헌금',building:'건축헌금',designated:'지정헌금',other:'기타헌금'};
const won=v=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:0}).format(Number(v||0))+'원';
function li(text){const e=document.createElement('li');e.textContent=text;return e}
async function loadGiving(year){const t=await token();
 const r=await fetch(SB+'/functions/v1/church-member-giving-api?year='+year,{headers:{authorization:'Bearer '+t},cache:'no-store'}).catch(()=>null);
 $('ckGiving').hidden=false;
 if(!r||!r.ok){$('ckGivingSummary').textContent='헌금 현황을 불러오지 못했습니다.';return}
 const d=await r.json().catch(()=>({}));
 if(!d.linked){$('ckGivingSummary').textContent='교인정보가 연결되면 헌금 현황이 표시됩니다.';const a=document.createElement('a');a.href=site.join||site.my;a.textContent='교인정보 연결하기';const l=document.createElement('li');l.append(a);$('ckGivingList').replaceChildren(l);return}
 const items=Array.isArray(d.offerings)?d.offerings:[];
 $('ckGivingSummary').textContent=year+'년 헌금 합계 '+won(d.total)+' · '+items.length+'건';
 $('ckGivingList').replaceChildren(...(items.length?items.map(x=>li(x.offered_on+' · '+(KIND[x.offering_type]||x.offering_type)+' · '+won(x.amount))):[li('올해 헌금 기록이 없습니다')]))}
(async()=>{await consumeHandoff();
 if(!await token()){$('ckState').textContent='로그인하면 '+site.name+' 현황을 볼 수 있습니다.';$('ckLogin').href=loginUrl();$('ckLogin').hidden=false;return}
 const year=new Date().getFullYear();
 const [r]=await Promise.all([api(site.tenant,'GET',null,'&mine=1'),giving?loadGiving(year).catch(()=>{$('ckGiving').hidden=false;$('ckGivingSummary').textContent='헌금 현황을 불러오지 못했습니다.'}):null]);
 $('ckState').textContent=site.name+' '+(giving?'헌금·출석 현황':'참여 현황')+'입니다.';
 if(r.status!==200){$('ckMyBody').hidden=false;$('ckSummary').textContent='출석 현황을 불러오지 못했습니다. (코드 '+(r.data.error||r.status)+')';return}
 const a=r.data.attendances||[],req=r.data.requests||[];$('ckMyBody').hidden=false;
 $('ckSummary').textContent=year+'년 출석 '+a.filter(x=>!upcoming(x)&&new Date(x.starts_at).getFullYear()===year).length+'회 · 승인 대기 '+req.filter(x=>x.state==='pending').length+'건';
 $('ckAttended').replaceChildren(...(a.length?a.map(x=>li(when(x.starts_at)+' · '+x.title+' · '+(upcoming(x)?'출석 예정':STATUS[x.status]||x.status))):[li('아직 출석 기록이 없습니다')]));
 $('ckRequests').replaceChildren(...(req.length?req.map(x=>li(when(x.at)+' · '+x.title+' · '+(STATE[x.state]||x.state))):[li('출석 요청 기록이 없습니다')]));
})().catch(()=>{$('ckState').textContent='현황을 불러오지 못했습니다.'});`;

export const CHECKIN_MANAGE_JS=`import {SITES,consumeHandoff,token,loginUrl,api,$,when} from './common.js?v=${CHECKIN_VERSION}';
const q=new URLSearchParams(location.search);let key=SITES[q.get('site')||'']?q.get('site'):'church';let site=SITES[key];
let selected=q.get('s')||'',qr=null,timer=0,busy=false,superadmin=false,adminSessions=[],sessions=[];
const embed=q.get('embed')==='1';if(embed)document.documentElement.dataset.ckEmbed='1';
$('ckSitePick').replaceChildren(...Object.entries(SITES).map(([k,v])=>Object.assign(document.createElement('option'),{value:k,textContent:v.name,selected:k===key})));
$('ckSitePick').onchange=e=>{const u=new URL(location.href);u.searchParams.set('site',e.target.value);u.searchParams.delete('s');location.href=u.toString()};
if(site.eventsAdmin){$('ckEventsLink').href=site.eventsAdmin;$('ckEvents').hidden=false}
if(site.operator)$('ckOperator').href=site.operator;else $('ckOperator').replaceWith(document.createTextNode('현장 출결 관리'));
const access=$('ckAccess');const SRC={church_roster:'교적 일치',presence_registry:'등록 인물',tenant_member:'사이트 회원',site_access:'사이트 권한자'};
function say(t){access.textContent=t}
function loadQrLib(){return window.QRCode?Promise.resolve():new Promise((ok,no)=>{const sc=document.createElement('script');sc.src='/my/vendor/qrcode.min.js';sc.onload=ok;sc.onerror=no;document.head.append(sc)})}
function checkinUrl(){return location.origin+'/checkin?site='+key+'&s='+qr.session_id+'&k='+qr.token}
const siteUrl=location.origin+'/checkin?site='+key;
function draw(box,text,size){box.replaceChildren();if(window.QRCode)new window.QRCode(box,{text,width:size,height:size,correctLevel:window.QRCode.CorrectLevel?.M});else box.textContent=text}
function drawSiteQr(){draw($('ckSiteQr'),siteUrl,220);setTimeout(()=>{const c=$('ckSiteQr').querySelector('canvas');if(c)$('ckSiteQrDownload').href=c.toDataURL('image/png')},300)}
async function loadSessions(){const r=await api(site.tenant,'GET',null);
 if(r.status===401){say('로그인이 필요합니다.');$('ckLogin').href=loginUrl();$('ckLogin').hidden=false;return false}
 if(r.status===403){say('현재 계정은 '+site.name+' 출석 관리 권한이 없습니다.');return false}
 if(r.status!==200){say('출석 서비스에 연결하지 못했습니다. (HTTP '+r.status+')');return false}
 let list=(r.data.sessions||[]);await loadAdmin();if(superadmin)list=adminSessions;sessions=list;say(site.name+(superadmin?' 최고관리자':' 관리자')+' 권한 확인 완료');$('ckConsole').hidden=false;
 $('ckSessions').innerHTML=list.length?list.map(x=>'<option value="'+x.id+'">'+x.title.replace(/[<>&"]/g,'')+' · '+when(x.starts_at)+(x.status==='open'?'':' (마감)')+'</option>').join(''):'<option value="">열린 모임이 없습니다 — 아래에서 모임을 여세요</option>';
 if(!list.some(x=>x.id===selected))selected=(list.find(x=>x.status==='open')||list[0]||{}).id||'';
 $('ckSessions').value=selected;fillEdit();return true}
// EKODI-PRESENCE-SUPERADMIN-001: 최고관리자 — 모임·출석자를 언제든지 등록·수정·삭제. 권한은 서버가 매번 다시 확인한다.
const ADMIN_MSG={superadmin_required:'최고관리자만 할 수 있습니다',session_not_found:'모임을 찾을 수 없습니다',invalid_session:'모임 이름과 시각을 확인해 주세요',name_required:'이름을 입력해 주세요',name_ambiguous:'같은 이름이 여러 명입니다. 이름 뒤에 구분을 붙여 등록해 주세요(예: 홍길동B)',attendance_not_found:'출석 기록을 찾을 수 없습니다'};
async function loadAdmin(){const r=await api(site.tenant,'GET',null,'&admin=1');superadmin=r.status===200&&r.data.superadmin===true;adminSessions=superadmin?r.data.sessions||[]:[];
 $('ckAddAtt').hidden=!superadmin;$('ckAll').hidden=!superadmin;if(superadmin)$('ckPeople').replaceChildren(...(r.data.people||[]).map(n=>Object.assign(document.createElement('option'),{value:n})))}
function localTime(v){const d=new Date(v);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)}
function fillEdit(){const x=sessions.find(v=>v.id===selected);$('ckEdit').hidden=!superadmin||!x;if(!x)return;const f=$('ckEdit');f.elements.title.value=x.title;f.elements.starts_at.value=localTime(x.starts_at);f.elements.status.value=x.status==='open'?'open':'closed'}
async function admin(action,data,done){if(busy)return false;busy=true;try{const r=await api(site.tenant,'POST',{action,data});
 if(r.status!==200){say('처리하지 못했습니다. '+(ADMIN_MSG[r.data.error]||'('+(r.data.error||r.status)+')'));return false}
 say(done);return true}finally{busy=false}}
$('ckEdit').onsubmit=async e=>{e.preventDefault();const f=e.target.elements;
 if(await admin('admin_session_save',{session_id:selected,title:f.title.value.trim(),starts_at:new Date(f.starts_at.value).toISOString(),status:f.status.value},'모임을 수정했습니다.')){const m=access.textContent;await loadSessions();await loadQr(false);say(m)}};
$('ckDelete').onclick=async()=>{const x=sessions.find(v=>v.id===selected);if(!x||!confirm('「'+x.title+' · '+when(x.starts_at)+'」 모임과 이 모임의 출석 기록·요청을 모두 삭제할까요? 되돌릴 수 없습니다.'))return;
 if(await admin('admin_session_delete',{session_id:selected},'모임을 삭제했습니다.')){const m=access.textContent;selected='';qr=null;await loadSessions();await loadQr(false);say(m)}};
$('ckAddAtt').onsubmit=async e=>{e.preventDefault();const f=e.target.elements;const name=f.name.value.trim();
 if(await admin('admin_attendance_save',{session_id:selected,name,status:f.status.value},name+'님을 등록했습니다.')){f.name.value='';await loadAttendees();await loadQr(false)}};
function renderRequests(){const reqs=qr.requests||[];$('ckPendingCount').textContent=reqs.length?'('+reqs.length+'건)':'';
 $('ckApproveMatched').disabled=!reqs.some(x=>x.roster_source);
 $('ckRequests').replaceChildren(...(reqs.length?reqs.map(x=>{const li=document.createElement('li');
  const info=document.createElement('span');info.textContent=(x.name||'이름 없음')+' · '+when(x.at)+(x.requested_status==='late'?' · 지각':'')+' · '+(x.channel==='bulletin'?'주보 QR':'현장 QR')+' · '+(x.roster_source?SRC[x.roster_source]||'명단 일치':'명단에 없음')+(x.suggested_name&&x.suggested_name!==x.name?' ('+x.suggested_name+')':'');
  const ok=document.createElement('button');ok.type='button';ok.textContent=x.roster_source?'승인':'본인 확인 후 승인';
  ok.onclick=()=>{if(!x.roster_source&&!confirm((x.name||'이 분')+'님을 직접 확인하셨나요? 승인하면 새 출석자로 등록됩니다.'))return;review([{observation_id:x.id,decision:'approve',...(x.roster_source?{}:{confirm_new:true})}])};
  const no=document.createElement('button');no.type='button';no.className='ck-ghost';no.textContent='반려';no.onclick=()=>{if(confirm('이 출석 요청을 반려할까요?'))review([{observation_id:x.id,decision:'reject'}])};
  li.append(info,ok,no);return li}):[Object.assign(document.createElement('li'),{textContent:'대기 중인 출석 요청이 없습니다'})]))}
async function review(items){if(busy)return;busy=true;try{const r=await api(site.tenant,'POST',{action:'qr_review',data:{items}});
 if(r.status!==200){say('처리하지 못했습니다. ('+(r.data.error||r.status)+')');return}
 const res=r.data.results||[];const ok=res.filter(x=>x.result==='approved'||x.result==='already_attended').length,rej=res.filter(x=>x.result==='rejected').length,err=res.filter(x=>x.error);
 say('승인 '+ok+'건'+(rej?' · 반려 '+rej+'건':'')+(err.length?' · 처리 못함 '+err.length+'건('+[...new Set(err.map(x=>x.error))].join(', ')+')':''));await loadQr(false)}finally{busy=false}}
async function loadQr(rotate){if(!selected){$('ckQrPanel').hidden=true;return}
 const r=rotate?await api(site.tenant,'POST',{action:'rotate_qr',data:{session_id:selected}}):await api(site.tenant,'GET',null,'&qr=1&session_id='+encodeURIComponent(selected));
 if(r.status!==200){say('QR을 불러오지 못했습니다. ('+(r.data.error||r.status)+')');return}
 const changed=!qr||qr.token!==r.data.token;qr=r.data;$('ckQrPanel').hidden=false;$('ckQrTitle').textContent=qr.title+' · '+when(qr.starts_at);
 $('ckQrHint').textContent=qr.status==='open'?'현장 화면용 QR · 이 모임에만 출석 요청':'마감된 모임입니다 — 출석 요청을 받지 않습니다';
 if(changed)draw($('ckQr'),checkinUrl(),220);
 $('ckCounts').textContent='전체 출석 '+qr.attended+'명 · 승인된 QR 출석 '+qr.qr_attended+'명 · 승인 대기 '+qr.qr_pending+'건';
 renderRequests();if(!$('ckAttendees').contains(document.activeElement)||document.activeElement.tagName!=='SELECT')loadAttendees().catch(()=>{});
 $('ckRecent').innerHTML=(qr.recent||[]).map(x=>'<li>'+String(x.name||'').replace(/[<>&"]/g,'')+' · '+when(x.at)+(x.status==='late'?' · 지각':'')+'</li>').join('')||'<li>아직 승인된 QR 출석이 없습니다</li>';
 history.replaceState(null,'','?site='+key+'&s='+selected+(embed?'&embed=1':''))}
// EKODI-PRESENCE-MANAGE-001: 출석자 체크해제·체크선택·삭제.
const ST={present:'출석',late:'지각',excused:'공결',retracted:'체크해제'};
async function loadAttendees(){if(!selected)return;const r=await api(site.tenant,'GET',null,'&attendees=1&session_id='+encodeURIComponent(selected));
 if(r.status!==200){$('ckAttendees').replaceChildren(Object.assign(document.createElement('li'),{textContent:'출석자 목록을 불러오지 못했습니다 ('+(r.data.error||r.status)+')'}));return}
 const list=r.data.attendees||[];const on=list.filter(x=>x.status!=='retracted').length;$('ckAttCount').textContent='('+on+'명 체크)';
 $('ckAttendees').replaceChildren(...(list.length?list.map(x=>{const li=document.createElement('li');
  const box=document.createElement('input');box.type='checkbox';box.checked=x.status!=='retracted';box.setAttribute('aria-label',(x.name||'')+' 출석 체크');
  box.onchange=()=>manage([{attendance_id:x.id,op:box.checked?'check':'uncheck'}]);
  const info=document.createElement('span');info.textContent=(x.name||'이름 없음')+' · '+(ST[x.status]||x.status)+' · '+when(x.at);
  const del=document.createElement('button');del.type='button';del.className='ck-ghost';del.textContent='삭제';
  del.onclick=()=>{if(confirm((x.name||'이 분')+'님의 이 모임 출석 기록을 삭제할까요? 되돌릴 수 없습니다.'))manage([{attendance_id:x.id,op:'delete'}])};
  if(superadmin&&x.status!=='retracted'){const pick=document.createElement('select');pick.setAttribute('aria-label',(x.name||'')+' 출석 상태');
   pick.append(...['present','late','excused'].map(v=>Object.assign(document.createElement('option'),{value:v,textContent:ST[v],selected:v===x.status})));
   pick.onchange=async()=>{await admin('admin_attendance_save',{attendance_id:x.id,status:pick.value},(x.name||'')+'님을 '+ST[pick.value]+'(으)로 수정했습니다.');await loadAttendees()};li.append(box,info,pick,del);return li}
  li.append(box,info,del);return li}):[Object.assign(document.createElement('li'),{textContent:'아직 출석자가 없습니다'})]))}
async function manage(items){if(busy)return;busy=true;try{const r=await api(site.tenant,'POST',{action:'attendance_manage',data:{items}});
 if(r.status!==200){say('처리하지 못했습니다. ('+(r.data.error||r.status)+')');return}
 const res=r.data.results||[];const L={checked:'체크선택',unchecked:'체크해제',deleted:'삭제'};const err=res.filter(x=>x.error);
 say(res.filter(x=>x.result).map(x=>L[x.result]).join(', ')+' 완료'+(err.length?' · 처리 못함 '+err.length+'건':''))}finally{busy=false}
 await loadQr(false)}
function poll(){clearInterval(timer);timer=setInterval(()=>{if(!document.hidden&&selected&&!busy)loadQr(false).catch(()=>{})},15000)}
$('ckSessions').onchange=e=>{selected=e.target.value;fillEdit();qr=null;loadQr(false)};
$('ckReload').onclick=async()=>{await loadSessions();await loadQr(false)};
$('ckApproveMatched').onclick=()=>{const items=(qr.requests||[]).filter(x=>x.roster_source).map(x=>({observation_id:x.id,decision:'approve'}));if(items.length&&confirm('명단과 일치하는 '+items.length+'건을 모두 승인할까요?'))review(items)};
$('ckRotate').onclick=async()=>{if(!confirm('현장 QR을 새로 만들면 이전 현장 QR은 쓸 수 없습니다(주보 QR은 그대로). 계속할까요?'))return;await loadQr(true);say('새 현장 QR을 만들었습니다.')};
$('ckCopy').onclick=async()=>{try{await navigator.clipboard.writeText(checkinUrl());say('현장 출석 링크를 복사했습니다.')}catch{prompt('출석 링크',checkinUrl())}};
$('ckPrint').onclick=()=>window.print();
$('ckFull').onclick=()=>{const o=document.createElement('div');o.className='ck-full';o.setAttribute('role','dialog');o.setAttribute('aria-label','출석 QR 크게 보기');
 const b=document.createElement('div');const h=document.createElement('strong');h.textContent=qr.title;const p=document.createElement('span');p.textContent='휴대폰 카메라로 찍어 출석 요청 · 화면을 누르면 닫힙니다';
 o.append(h,b,p);document.body.append(o);draw(b,checkinUrl(),Math.min(innerWidth,innerHeight)*0.72|0);o.onclick=()=>o.remove();o.requestFullscreen?.().catch(()=>{})};
$('ckNew').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;const f=new FormData(e.target);
 try{const r=await api(site.tenant,'POST',{action:'open_session',request_id:crypto.randomUUID(),data:{title:String(f.get('title')).trim(),starts_at:new Date(String(f.get('starts_at'))).toISOString()}});
  if(r.status!==200){say('모임을 열지 못했습니다. ('+(r.data.error||r.status)+')');return}
  selected=r.data.session_id;qr=null;e.target.reset();initTime();await loadSessions();await loadQr(false);say('모임을 열었습니다. 현장 QR과 주보 QR 모두 이 모임으로 출석 요청을 받습니다.')}finally{busy=false}};
function initTime(){const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());$('ckNew').starts_at.value=d.toISOString().slice(0,16)}initTime();
(async()=>{await consumeHandoff();if(!await token()){say('관리자 로그인이 필요합니다.');$('ckLogin').href=loginUrl();$('ckLogin').hidden=false;return}
 await loadQrLib().catch(()=>{});if(await loadSessions()){drawSiteQr();await loadQr(false);poll()}})().catch(()=>say('관리 화면을 불러오지 못했습니다.'));`;

export const CHECKIN_CSS=`*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;font-family:system-ui,-apple-system,'Noto Sans KR',sans-serif;background:#f6f7f9;color:#111827;line-height:1.5}
.ck-wrap{max-width:560px;margin:0 auto;padding:20px 14px}.ck-manage{max-width:820px}
.ck-kicker{margin:0;color:#0f766e;font-weight:700;font-size:.9rem}h1{margin:.15em 0 .5em;font-size:1.5rem}h2{font-size:1.05rem;margin:1.2em 0 .4em}
.ck-card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:16px;font-size:1.05rem}
.ck-card.ok{border-color:#10b981;background:#ecfdf5;color:#065f46;font-weight:600}.ck-card.wait{border-color:#f59e0b;background:#fffbeb;color:#92400e}.ck-card.bad{border-color:#ef4444;background:#fef2f2;color:#991b1b}
.ck-btn{display:block;margin:14px 0;padding:14px;border-radius:12px;background:#0f766e;color:#fff;text-align:center;font-weight:700;text-decoration:none}
.ck-link{display:inline-block;margin-top:10px;color:#1d4ed8}
.ck-join{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:4px 16px 2px;margin-top:12px}.ck-join h2{margin-top:.8em}.ck-join p{margin:.4em 0;color:#374151}.ck-btn-alt{background:#fff;color:#0f766e;border:2px solid #0f766e}
.ck-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.ck-tabs a{padding:6px 12px;border-radius:999px;border:1px solid #d1d5db;color:#374151;text-decoration:none;background:#fff}.ck-tabs a[aria-current]{background:#0f766e;color:#fff;border-color:#0f766e}
.ck-row{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}.ck-row>*{font:inherit;padding:9px 12px;border-radius:10px;border:1px solid #d1d5db;background:#fff}.ck-row select,.ck-row input[name=title]{flex:1 1 220px}.ck-row button{background:#0f766e;color:#fff;border-color:#0f766e;cursor:pointer}
.ck-qrbox{overflow-wrap:anywhere;display:flex;flex-direction:column;align-items:center;gap:6px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:16px;text-align:center}.ck-qrbox img,.ck-qrbox canvas{width:260px;max-width:70vw;height:auto}
.ck-counts{margin:10px 0;font-weight:700;color:#0f766e}.ck-note{font-size:.88rem;color:#6b7280}.ck-list{padding-left:1.2em;margin:0}
.ck-full{position:fixed;inset:0;z-index:50;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;text-align:center}.ck-full strong{font-size:1.6rem}.ck-full img,.ck-full canvas{max-width:80vmin;height:auto}
.ck-choices{display:grid;gap:8px;margin-top:10px}.ck-choices .ck-btn{margin:0;border:0;font:inherit;cursor:pointer}.ck-links{display:flex;gap:14px;flex-wrap:wrap}
.ck-qrgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin:10px 0}.ck-qrbox .ck-row{justify-content:center}.ck-qrbox a{padding:9px 12px;border-radius:10px;border:1px solid #d1d5db;color:#0f766e;text-decoration:none}
.ck-reqs{list-style:none;padding:0;margin:6px 0;display:grid;gap:6px}.ck-reqs li{display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:8px 10px}.ck-reqs span{flex:1 1 220px}.ck-reqs input[type=checkbox]{width:22px;height:22px;accent-color:#0f766e}.ck-reqs button{font:inherit;padding:7px 12px;border-radius:10px;border:1px solid #0f766e;background:#0f766e;color:#fff;cursor:pointer}.ck-reqs button.ck-ghost{background:#fff;color:#991b1b;border-color:#fca5a5}
.ck-admin{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:10px 12px;margin:8px 0}.ck-admin .ck-row{margin:6px 0}.ck-row button.ck-ghost{background:#fff;color:#991b1b;border-color:#fca5a5}.ck-reqs select,#ckAddAtt input{font:inherit;padding:7px 8px;border-radius:10px;border:1px solid #d1d5db;background:#fff}#ckAddAtt input{flex:1 1 180px}
.ck-sitepick{display:flex;gap:8px;align-items:center;margin:0 0 10px;font-weight:700}.ck-sitepick select{font:inherit;padding:8px 10px;border-radius:10px;border:1px solid #d1d5db;background:#fff;min-width:180px}
html[data-ck-embed] .ck-kicker,html[data-ck-embed] h1,html[data-ck-embed] .ck-sitepick,html[data-ck-embed] .ck-foot{display:none}html[data-ck-embed] .ck-wrap{padding-top:6px;max-width:none}
.ck-foot{max-width:820px;margin:20px auto;padding:0 14px;color:#6b7280;font-size:.8rem}
@media print{.ck-tabs,.ck-row,#ckAccess,.ck-note,.ck-counts,#ckRecent,#ckRequests,h2,.ck-foot,.ck-kicker,h1,.ck-qrbox:first-child{display:none!important}.ck-qrgrid{display:block}.ck-qrbox{border:0}.ck-qrbox img,.ck-qrbox canvas{width:60vw;max-width:none}}`;

// Same-origin relay to the Presence API. Forwards only the caller's own bearer token and known
// query keys; the Presence API and database re-check identity and tenant authority on every call.
async function relayPresence(request,url,fetcher){
  if(!['GET','POST'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, POST'})});
  const auth=request.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(auth))return new Response(JSON.stringify({error:'AUTH_REQUIRED'}),{status:401,headers:headers('application/json; charset=utf-8')});
  const target=new URL(PRESENCE_API);
  for(const [k,v] of url.searchParams)if(API_QUERY.has(k)&&v.length<=200)target.searchParams.set(k,v);
  let body;
  if(request.method==='POST'){body=await request.text();if(body.length>65536)return new Response(JSON.stringify({error:'BODY_TOO_LARGE'}),{status:413,headers:headers('application/json; charset=utf-8')});}
  const upstream=await fetcher(target.toString(),{method:request.method,headers:{authorization:auth,apikey:PUBLISHABLE,'content-type':'application/json',origin:'https://ekodi.kr'},body}).catch(()=>null);
  if(!upstream)return new Response(JSON.stringify({error:'UPSTREAM_UNAVAILABLE'}),{status:502,headers:headers('application/json; charset=utf-8')});
  return new Response(await upstream.text(),{status:upstream.status,headers:headers('application/json; charset=utf-8')});
}

export function churchWorshipDate(w,now=Date.now()){
  if(w!=null&&w!=='')return /^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(w)?w:'';
  const kst=new Date(now+9*3600*1000);
  return kst.getUTCDay()===0?kst.toISOString().slice(0,10):'';
}

export async function routeCheckin(request,fetcher=fetch){
  const url=new URL(request.url);if(!isCheckinPath(url.pathname))return null;
  if(url.pathname===PREFIX+'/api')return relayPresence(request,url,fetcher);
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD'})});
  const head=request.method==='HEAD',path=url.pathname.replace(/\/+$/,'')||PREFIX;
  const asset=(body,type)=>new Response(head?null:body,{headers:headers(type,{'cache-control':'public, max-age=300'})});
  if(path===PREFIX+'/app.css')return asset(CHECKIN_CSS,'text/css; charset=utf-8');
  if(path===PREFIX+'/common.js')return asset(COMMON_JS,'text/javascript; charset=utf-8');
  if(path===PREFIX+'/app.js')return asset(CHECKIN_APP_JS,'text/javascript; charset=utf-8');
  if(path===PREFIX+'/manage.js')return asset(CHECKIN_MANAGE_JS,'text/javascript; charset=utf-8');
  if(path===PREFIX+'/my.js')return asset(CHECKIN_MY_JS,'text/javascript; charset=utf-8');
  // EKODI-PRESENCE-WORSHIP-QR-002 (2026-12-20, owner request): 에코디교회 주보 QR은 마이페이지 「헌금/출결」에서
  // 그 주일예배 출석을 바로 처리한다. 날짜가 담긴 QR(w=YYYY-MM-DD)은 그 날짜로, 날짜 없는 예전 주보 QR은 주일(한국시간)에만
  // 오늘 날짜로 보낸다. 현장 QR(s/k)과 주일이 아닌 날의 예전 QR은 이 화면에서 그대로 처리한다. 출석 판단은 서버가 한다.
  const churchWorship=path===PREFIX&&url.searchParams.get('site')==='church'&&!url.searchParams.has('s')&&!url.searchParams.has('k')?churchWorshipDate(url.searchParams.get('w')):'';
  if(churchWorship){const to=new URL('/ekodichurch/my/',url);to.searchParams.set('tab','records');to.searchParams.set('checkin','worship');to.searchParams.set('w',churchWorship);
    return new Response(null,{status:302,headers:{location:to.toString(),'cache-control':'no-store'}});}
  const html=path===PREFIX?checkinHtml():path===PREFIX+'/manage'?manageHtml():path===PREFIX+'/my'?myHtml():null;
  if(!html)return Response.redirect(new URL(PREFIX,url).toString(),302);
  return new Response(head?null:html,{headers:headers('text/html; charset=utf-8',{'content-security-policy':path===PREFIX+'/manage'?MANAGE_CSP:CSP})});
}
