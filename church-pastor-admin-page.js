import {ADMIN_PAGE_DESCRIPTION_PRELUDE} from './admin-page-description.js';
import { TENANT_ADMIN_CAPABILITIES, tenantAdminPolicySnapshot } from './tenant-admin-policy.js';
import { CHURCH_ADMIN_MENU, mountChurchAdminNavigation } from './church-admin-navigation.js';

const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const SUPABASE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const CHURCH_SLUG='ekodi-church';
const ALLOWED_SECTIONS=new Set(['overview','people','attendance','worship','care','calendar','ministry','offerings','banking','accounting','receipts','reports','documents','ai','chrome','access']);
const CHURCH_SECTION_CAPABILITY=Object.freeze({overview:TENANT_ADMIN_CAPABILITIES.dashboard,people:TENANT_ADMIN_CAPABILITIES.people,attendance:TENANT_ADMIN_CAPABILITIES.attendance,worship:TENANT_ADMIN_CAPABILITIES.worship,care:TENANT_ADMIN_CAPABILITIES.care,calendar:TENANT_ADMIN_CAPABILITIES.calendar,ministry:TENANT_ADMIN_CAPABILITIES.ministry,offerings:TENANT_ADMIN_CAPABILITIES.offerings,banking:TENANT_ADMIN_CAPABILITIES.financeManage,accounting:TENANT_ADMIN_CAPABILITIES.financeManage,receipts:TENANT_ADMIN_CAPABILITIES.receipts,reports:TENANT_ADMIN_CAPABILITIES.reports,documents:TENANT_ADMIN_CAPABILITIES.reports,ai:TENANT_ADMIN_CAPABILITIES.ai,chrome:TENANT_ADMIN_CAPABILITIES.site,access:TENANT_ADMIN_CAPABILITIES.access});
export function churchPastorCanAccess(role,section){const policy=tenantAdminPolicySnapshot();const allowed=policy.roleCapabilities[String(role||'').trim().toLowerCase()]||[];const capability=CHURCH_SECTION_CAPABILITY[String(section||'overview').toLowerCase()];return Boolean(capability&&(allowed.includes('*')||allowed.includes(capability)));}
export function churchPastorSectionsForRole(role){return [...ALLOWED_SECTIONS].filter(section=>churchPastorCanAccess(role,section));}

const CHURCH_DETAIL_ROUTE_SECTIONS=new Set(['people','attendance','worship','care','calendar','ministry','offerings','banking','accounting','receipts','reports','documents','ai','chrome']);
// 주일모임 편집은 교회 마이페이지의 예배준비실 한 곳에서만 합니다(중복 화면 제거, 2026-12-07).
// 예전 관리자 주소는 같은 권한(church tenant_admin)으로 지키는 예배준비실로 옮겨 갑니다.
export const CHURCH_WORSHIP_EDITOR_PATH='/ekodichurch/my/?tab=prep';
export function churchWorshipEditorRedirect(pathname){
  return /^\/ekodichurch\/admin\/worship\/?$/i.test(String(pathname||''))?new Response(null,{status:302,headers:{location:CHURCH_WORSHIP_EDITOR_PATH,'cache-control':'no-store'}}):null;
}
export function isChurchPastorAdminPath(pathname){
  const clean=String(pathname||'').replace(/\/+$/,'');
  const match=clean.match(/^\/ekodichurch\/admin(?:\/([^/]+)(\/.*)?)?$/i);
  if(!match)return false;
  const section=String(match[1]||'overview').toLowerCase();
  if(!ALLOWED_SECTIONS.has(section))return false;
  return !match[2]||CHURCH_DETAIL_ROUTE_SECTIONS.has(section);
}

function pastorClient(POLICY){
  const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
  const SUPABASE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const DATA_API='https://renzehysxirjilvdxacv.supabase.co/functions/v1/church-pastor-api';
  const SITE_CHROME_API='https://ekodi.kr/workspace-api/v1/site-chrome';
  const CHURCH='ekodi-church';
  const SESSION_KEY='ekodi-church-pastor-session';
  const AUTH_URL='https://ekodi.kr/auth/';
  const sectionFromPath=()=>(location.pathname.replace(/\/+$/,'').match(/^\/ekodichurch\/admin(?:\/([^/]+)(?:\/[^/]+)*)?$/i)?.[1]||'overview').toLowerCase();
  let section=sectionFromPath();
  const base='/ekodichurch/admin';
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=v=>new Intl.NumberFormat('ko-KR').format(Number(v||0));
  const won=v=>`${fmt(Math.round(Number(v||0)))}원`;
  const kstDate=()=>new Date(Date.now()+9*60*60*1000).toISOString().slice(0,10);
  let session=null;
  let staff=null;

  const meta={
    overview:['교회 현황','다음 예배·새가족·돌봄 후속 등 지금 확인할 교회 현황을 한눈에 봅니다.'],
    people:['교적 · 가정','교인의 교적카드·가정·신급·직분·변동이력을 관리합니다.'],
    attendance:['개인별 출결현황','교인별 출석·지각·온라인·결석·인정결석을 기록하고 기간별 현황을 확인합니다.'],
    worship:['예배 · 말씀','예배 일정, 본문, 설교 준비와 진행 상태를 관리합니다.'],
    care:['돌봄 · 후속','심방·연락·기도 후속을 권한 안에서 안전하게 관리합니다.'],
    calendar:['일정','예배와 사역 일정을 한 흐름으로 관리합니다.'],
    ministry:['사역 · 팀','부서와 봉사팀 운영을 연결하는 자리입니다.'],
    offerings:['헌금관리','헌금 기록을 회계 원장과 자동 연결하며 재정 권한 사용자에게만 표시합니다.'],
    banking:['통장 · 이체','교회 연결계좌의 잔액·거래내역과 이체 요청·승인을 재정 권한 범위에서 관리합니다.'],
    accounting:['회계관리','수입·지출 원장과 증빙을 관리합니다. 헌금수입은 헌금관리에서 자동 분개됩니다.'],
    receipts:['기부금영수증','교인의 발급 요청을 확인하고 검토·발급 상태를 관리합니다.'],
    reports:['사역보고','지난 사역과 다음 계획을 실제 교회 기록에 따라 작성·검토·승인·발송합니다.'],
    documents:['문서보관','노회 제출서류·회의록·결산 등 교회 공식 문서와 발급서류(건강보험·소득증명·통장사본 등)를 등록하고 최근서류로 관리합니다.'],
    ai:['AI 목회비서','말씀·예배·돌봄의 반복 업무를 돕되 목회 기밀의 경계를 지킵니다.'],
    chrome:['헤더 · 푸터','교회 사용자 사이트의 헤더와 푸터 기본정보를 관리합니다.'],
    access:['사용자 · 권한','교회 담당자와 역할, 운영메뉴 권한을 한 곳에서 관리합니다.']
  };
  const nav=[['overview','교회 현황'],['people','교적 · 가정'],['attendance','개인별 출결'],['worship','예배 · 말씀'],['care','돌봄 · 후속'],['calendar','일정'],['ministry','사역 · 팀'],['offerings','헌금관리'],['banking','통장 · 이체'],['accounting','회계관리'],['receipts','기부금영수증'],['reports','사역보고'],['documents','문서보관'],['chrome','헤더 · 푸터'],['access','사용자 · 권한']];
  const DELEGATED_GROUPS=[{id:'home',label:'현황',items:[['overview','교회 현황']]},{id:'people',label:'교인 · 돌봄',items:[['people','교적 · 가정'],['attendance','개인별 출결'],['care','돌봄 · 후속']]},{id:'ministry',label:'예배 · 사역',items:[['worship','예배 · 말씀'],['calendar','일정'],['ministry','사역 · 팀']]},{id:'finance',label:'재정 · 증빙',items:[['offerings','헌금관리'],['banking','통장 · 이체'],['accounting','회계관리'],['receipts','기부금영수증']]},{id:'records',label:'기록',items:[['reports','사역보고'],['documents','문서보관']]},{id:'communication',label:'소통 · 채널',items:[['publishing','채널·자동게시']]},{id:'settings',label:'사이트 · 권한',items:[['chrome','헤더 · 푸터'],['access','사용자 · 권한']]}];
  const LOCAL_GROUPS=[{id:'today',label:'오늘 일정',items:[['overview','교회 현황'],['calendar','일정']]},{id:'people',label:'출석 · 교인',items:[['attendance','개인별 출결'],['people','교적 · 가정'],['care','돌봄 · 후속']]},{id:'ministry',label:'예배 · 사역',items:[['worship','예배 · 말씀'],['ministry','사역 · 팀']]},{id:'records',label:'신청 · 기록',items:[['reports','사역보고'],['documents','문서보관']]},{id:'finance',label:'재정 업무',items:[['offerings','헌금관리'],['banking','통장 · 이체'],['accounting','회계관리'],['receipts','기부금영수증']]}];
  const VIEWER_GROUPS=[{id:'today',label:'조회',items:[['overview','교회 현황'],['worship','예배 · 말씀'],['calendar','일정']]}];
  // publishing is served by the shared tenant channel center at /ekodichurch/admin/publishing.
  const SECTION_CAPABILITY={publishing:POLICY.capabilities.marketing,overview:POLICY.capabilities.dashboard,people:POLICY.capabilities.people,attendance:POLICY.capabilities.attendance,worship:POLICY.capabilities.worship,care:POLICY.capabilities.care,calendar:POLICY.capabilities.calendar,ministry:POLICY.capabilities.ministry,offerings:POLICY.capabilities.offerings,banking:POLICY.capabilities.financeManage,accounting:POLICY.capabilities.financeManage,receipts:POLICY.capabilities.receipts,reports:POLICY.capabilities.reports,documents:POLICY.capabilities.reports,ai:POLICY.capabilities.ai,chrome:POLICY.capabilities.site,access:POLICY.capabilities.access};
  const roleLabel={worship_admin:'주일모임 관리자',senior_pastor:'담임목회자',pastor:'목회자',church_treasurer:'재정책임자',church_finance:'재정담당',care_staff:'돌봄 담당',staff:'운영 담당',viewer:'조회 담당',site_ai_auditor:'사이트AI 점검자(읽기 전용)',church_media:'미디어 담당',church_education:'교육 담당',church_mission:'선교·봉사 담당'};
  const canWrite=()=>['senior_pastor','pastor','care_staff','staff','worship_admin'].includes(staff?.role);
  const canCare=()=>['senior_pastor','pastor','care_staff'].includes(staff?.role);
  const roleCapabilities=role=>POLICY.roleCapabilities[String(role||'').trim().toLowerCase()]||[];
  const canSection=(key,role=staff?.role)=>{if(role==='worship_admin')return key==='worship';const capability=SECTION_CAPABILITY[key];const allowed=roleCapabilities(role);return Boolean(capability&&(allowed.includes('*')||allowed.includes(capability)));};
  const navigationProfile=role=>POLICY.roleNavigationProfiles?.[String(role||'').trim().toLowerCase()]||'local-operator';
  const groupsForRole=role=>{if(role==='worship_admin')return[{id:'worship',label:'에코디교회',items:[['worship','주일모임 · 말씀']]}];const profile=navigationProfile(role);if(profile==='delegated-manager')return DELEGATED_GROUPS;if(profile==='viewer'||profile==='external-specialist')return VIEWER_GROUPS;return LOCAL_GROUPS;};
  function publishTenantContext(){if(!staff)return;document.documentElement.dataset.tenantRole=staff.role;document.documentElement.dataset.ekodiAdminNavigationProfile=navigationProfile(staff.role);window.dispatchEvent(new CustomEvent('ekodi:tenant-context',{detail:{scope:'tenant',tenant:CHURCH,role:staff.role,section,capabilities:roleCapabilities(staff.role)}}));}
  function renderNav(role=''){
    document.documentElement.dataset.ekodiChurchUnifiedAdmin='true';
    document.documentElement.dataset.ekodiAdminNavigationProfile=navigationProfile(role);
    const permitted=roleCapabilities(role);
    // Place contextual tabs immediately after the compact Work/Metrics selector.
    // Route-specific heading remains semantic but no longer wastes visible space.
    const details=$('sectionNav');
    mountChurchAdminNavigation({
      root:$('adminNav'),tabsRoot:details,groups:CHURCH_ADMIN_MENU,
      activeKey:section,activeOwner:'church',base,showUnavailable:Boolean(role),
      canView:tab=>{
        if(!role)return tab.owner==='church'&&tab.key==='overview';
        if(role==='worship_admin')return tab.owner==='church'&&tab.key==='worship';
        const capability=POLICY.capabilities[tab.capability];
        return Boolean(capability&&(permitted.includes('*')||permitted.includes(capability)));
      }
    });
  }

  function state(text){$('pageState').textContent=text;}
  function card(label,value,small=''){return `<article class="card"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(small)}</small></article>`;}
  function setHeader(){
    const [title,copy]=meta[section]||meta.overview;
    $('pageTitle').textContent=title;$('pageCopy').textContent=copy;document.title=`${title} · 에코디교회`;
    renderNav();
  }
  // 중앙 EKODI 로그인(같은 ekodi.kr 출처의 Supabase 세션)을 그대로 이어받아 다시 로그인하지 않는다.
  // 이 탭에서 「로그아웃」한 경우에만 이어받지 않는다. 갱신한 토큰은 중앙 세션에 되돌려 기록한다.
  const CENTRAL_SESSION_KEY='sb-renzehysxirjilvdxacv-auth-token',SSO_SUPPRESS_KEY='ekodi-church-admin-sso-suppress-v1';
  function centralSession(){try{if(sessionStorage.getItem(SSO_SUPPRESS_KEY)==='1')return null;}catch{}try{const raw=JSON.parse(localStorage.getItem(CENTRAL_SESSION_KEY)||'null');const d=raw?.currentSession||raw;if(!d?.access_token)return null;const c=normalize(d);c.source='central';return c;}catch{return null;}}
  function writeCentralSession(v){if(v?.source!=='central')return;try{const prev=JSON.parse(localStorage.getItem(CENTRAL_SESSION_KEY)||'null')||{};localStorage.setItem(CENTRAL_SESSION_KEY,JSON.stringify({...prev,access_token:v.accessToken,refresh_token:v.refreshToken,expires_at:v.expiresAt,token_type:'bearer',user:prev.user||v.user}));}catch{}}
  function stored(){let own=null;try{const v=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null');own=v?.accessToken?v:null;}catch{}const central=centralSession();if(central&&(!own||own.source==='central'))return central;return own;}
  function save(v){sessionStorage.setItem(SESSION_KEY,JSON.stringify(v));writeCentralSession(v);}
  function clear(){sessionStorage.removeItem(SESSION_KEY);}
  function authHref(){const u=new URL(AUTH_URL);u.searchParams.set('site','church');u.searchParams.set('return_to',location.origin+location.pathname);return u.href;}
  async function authRequest(path,body){const r=await fetch(SUPABASE_URL+path,{method:'POST',headers:{apikey:SUPABASE_KEY,'content-type':'application/json'},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error_description||d.msg||d.error||`auth_${r.status}`),{status:r.status});return d;}
  function normalize(d,current={}){return{accessToken:d.access_token||'',refreshToken:d.refresh_token||current.refreshToken||'',expiresAt:Number(d.expires_at||0)||Math.floor(Date.now()/1000)+Number(d.expires_in||3600),user:{id:d.user?.id||current.user?.id||'',email:d.user?.email||current.user?.email||''}};}
  async function consumeHandoff(){const p=new URLSearchParams(location.hash.slice(1));const token=p.get('ekodi_token');if(!token)return stored();const d=await authRequest('/auth/v1/verify',{token_hash:token,type:p.get('ekodi_type')||'email'});const next=normalize(d);if(!next.accessToken)throw new Error('로그인 연결에 실패했습니다.');save(next);try{sessionStorage.removeItem(SSO_SUPPRESS_KEY);}catch{}history.replaceState(null,'',location.pathname+location.search);return next;}
  async function validSession(){let s=stored();if(!s?.accessToken)return null;if(!s.expiresAt||s.expiresAt>Math.floor(Date.now()/1000)+60)return s;if(!s.refreshToken){clear();return null;}try{const d=await authRequest('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refreshToken});const source=s.source;s=normalize(d,s);if(source)s.source=source;save(s);return s;}catch{clear();return null;}}
  async function rest(table,params='',options={}){if(!session?.accessToken)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});const url=new URL(DATA_API);url.searchParams.set('table',table);for(const [key,value] of new URLSearchParams(params))url.searchParams.append(key,value);const headers={authorization:`Bearer ${session.accessToken}`,'content-type':'application/json',Prefer:options.prefer||'return=representation'};const r=await fetch(url,{method:options.method||'GET',headers,body:options.body?JSON.stringify(options.body):undefined,cache:'no-store'});if(options.count)return{ok:r.ok,status:r.status,count:Number((r.headers.get('content-range')||'/0').split('/').pop()||0),data:await r.json().catch(()=>[])};const d=await r.json().catch(()=>[]);if(!r.ok)throw Object.assign(new Error(d?.error||d?.message||`data_${r.status}`),{status:r.status,code:d?.error||d?.code});return d;}
  async function count(table,filter=''){const q=['select=id',filter,'limit=1'].filter(Boolean).join('&');const result=await rest(table,q,{count:true,prefer:'count=exact'});if(!result.ok)throw new Error(`count_${result.status}`);return result.count;}
  async function siteChromeApi(options={}){if(!session?.accessToken)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});const u=new URL(SITE_CHROME_API);u.searchParams.set('subject_key',CHURCH);const x=await fetch(u,{...options,headers:{authorization:`Bearer ${session.accessToken}`,'content-type':'application/json',...(options.headers||{})},cache:'no-store'});const d=await x.json().catch(()=>({}));if(!x.ok)throw Object.assign(new Error(d.error||`site_chrome_${x.status}`),{status:x.status});return d}
  function siteChromeForm(d={}){const h=d.header||{},f=d.footer||{},o=f.operator||{},c=f.contact||{};return `<form id="siteChromeForm" class="trade-form"><div class="trade-grid"><label>사이트명<input name="siteName" value="${esc(h.siteName||'에코디교회')}"></label><label>헤더 한줄소개<input name="tagline" value="${esc(h.tagline||'')}"></label><label>홈 주소<input name="homeUrl" value="${esc(h.homeUrl||'/ekodichurch')}"></label><label>푸터 브랜드<input name="brand" value="${esc(f.brand||'에코디교회')}"></label><label>운영자명<input name="operatorName" value="${esc(o.name||'에코디비즈')}"></label><label>대표자<input name="representative" value="${esc(o.representative||'')}"></label><label>이메일<input name="email" type="email" value="${esc(c.email||'')}"></label><label>주소<input name="address" value="${esc(c.address||'')}"></label></div><div class="trade-grid"><label class="span-all">저작권 문구<input name="copyright" value="${esc(f.copyright||'')}"></label></div><div class="actions"><button class="button primary" type="submit">헤더 · 푸터 저장</button><a class="button" href="/ekodichurch" target="_blank" rel="noopener">교회 화면 확인</a></div></form>`}
  async function chrome(){state('헤더 · 푸터 확인 중');let current=await siteChromeApi();$('summaryCards').innerHTML=[...staffCards(),card('사이트',current.siteName||'에코디교회',current.source==='site'?'개별설정':'기본값'),card('버전',`v${current.version||1}`,'공통 원장')].join('');$('mainPanel').innerHTML='<h2>헤더 · 푸터</h2><p class="empty">교회 사용자 사이트에만 적용되며 최고관리자와 같은 설정 원장을 사용합니다.</p>'+siteChromeForm(current);$('siteChromeForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget).entries()),email=v.email||current.footer?.contact?.email||'';await siteChromeApi({method:'PUT',body:JSON.stringify({header:{...(current.header||{}),siteName:v.siteName,tagline:v.tagline,homeUrl:v.homeUrl},footer:{...(current.footer||{}),brand:v.brand,operator:{...(current.footer?.operator||{}),name:v.operatorName,representative:v.representative},contact:{...(current.footer?.contact||{}),address:v.address,email,emailHref:'mailto:'+email},copyright:v.copyright}})});await chrome()};state('관리 가능')}
  function loginPanel(message='목회자 운영공간은 인증된 교회 담당자만 들어올 수 있습니다.'){$('summaryCards').replaceChildren();$('mainPanel').innerHTML=`<h2>목회자 운영공간</h2><p class="empty">${esc(message)} 로그인 전에는 교인·돌봄·사역 데이터와 목회자 권한 정보를 표시하지 않습니다.</p><div class="actions"><a class="button primary" href="${esc(authHref())}">Google 계정으로 관리자 확인</a><a class="button" href="/ekodichurch">교회 화면 보기</a></div><p class="empty" style="margin-top:14px">인증 후에도 현재 교회 역할의 Capability 범위 안에서만 관리 메뉴와 데이터가 표시됩니다.</p>`;state('로그인 필요');}
  function permissionPanel(){$('summaryCards').innerHTML=staffCards().join('');$('mainPanel').innerHTML='<h2>\uAD8C\uD55C \uBC94\uC704</h2><p class="empty">\uD604\uC7AC \uC5ED\uD560\uC5D0 \uD5C8\uC6A9\uB41C \uAD00\uB9AC \uBA54\uB274\uB9CC \uD45C\uC2DC\uD569\uB2C8\uB2E4. \uAC19\uC740 \uAD00\uB9AC\uC790 \uD398\uC774\uC9C0\uC5D0\uC11C Capability\uB85C \uAD8C\uD55C\uC744 \uC801\uC6A9\uD569\uB2C8\uB2E4.</p>';state('\uAD8C\uD55C \uC81C\uD55C');}
  function deniedPanel(){const email=session?.user?.email||'';$('summaryCards').replaceChildren();$('mainPanel').innerHTML=`<h2>권한이 없습니다</h2><p class="empty">${esc(email)} 계정은 아직 에코디교회 목회자 운영권한에 등록되지 않았습니다. 권한 등록 전에는 교인·돌봄 데이터가 노출되지 않습니다.</p><p><a class="button" href="/admin/site-admins?site=church&tenant=ekodi-church">최고관리자 인증으로 사이트 관리자 등록</a></p>`;state('접근 차단');}
  async function loadStaff(){
    if(section==='worship'){
      const url=SUPABASE_URL+'/rest/v1/site_access_registry?site_key=eq.church&role=eq.tenant_admin&status=eq.active&select=site_key,role&limit=1';
      const response=await fetch(url,{headers:{apikey:SUPABASE_KEY,authorization:'Bearer '+session.accessToken,accept:'application/json'},cache:'no-store'});
      const rows=await response.json().catch(()=>[]);
      if(!response.ok)throw Object.assign(new Error(rows?.message||'교회 주일모임 관리자 권한 확인 실패'),{status:response.status,code:rows?.code});
      staff=Array.isArray(rows)&&rows.some(row=>row.site_key==='church'&&row.role==='tenant_admin')?{role:'worship_admin',display_name:'주일모임 관리자'}:null;
      if(staff){renderNav(staff.role);publishTenantContext();}
      return staff;
    }
    const proof=await fetch(DATA_API+'?scope=staff-access',{
      headers:{authorization:'Bearer '+session.accessToken,apikey:SUPABASE_KEY,accept:'application/json'},
      cache:'no-store'
    });
    if(proof.status===403){staff=null;return null;}
    const access=await proof.json().catch(()=>({}));
    if(!proof.ok)throw Object.assign(new Error(access.error||'교회 관리자 권한 확인 실패'),{status:proof.status});
    if(access.ok!==true||!access.role){staff=null;return null;}
    // Load the real staff record when available, while supporting the explicit
    // Google-superadmin / pre-registered church-administrator capability.
    const q=`church_slug=eq.${encodeURIComponent(CHURCH)}&user_id=eq.${encodeURIComponent(session.user.id)}&active=eq.true&select=id,user_id,role,display_name&limit=1`;
    const rows=await rest('church_staff',q);
    const storedStaff=Array.isArray(rows)?rows.find(row=>row.user_id===session.user.id):null;
    staff={...(storedStaff||{}),role:access.role,
      display_name:access.display_name||storedStaff?.display_name||'',user_id:session.user.id};
    renderNav(staff.role);publishTenantContext();return staff;}
  function staffCards(){return [card('운영공간','에코디교회','church tenant'),card('내 권한',roleLabel[staff?.role]||staff?.role||'-','least privilege')];}
  async function overview(){state('확인 중');const [members,newcomers,care,services]=await Promise.all([count('church_members','church_slug=eq.ekodi-church&status=eq.active'),count('church_members','church_slug=eq.ekodi-church&status=eq.newcomer'),count('church_care_tasks','church_slug=eq.ekodi-church&status=in.(open,in_progress)'),rest('church_services','church_slug=eq.ekodi-church&select=id,service_date,title,scripture,sermon_title,status&order=service_date.asc&limit=5')]);$('summaryCards').innerHTML=[card('활동 교인',fmt(members),'실제 등록 기준'),card('새가족',fmt(newcomers),'후속 연결 확인'),card('돌봄 후속',fmt(care),'열린 과제'),card('예배 준비',fmt(services.length),'최근/예정 기록'),card('내 권한',roleLabel[staff.role]||staff.role,'교회 로컬 권한')].join('');$('mainPanel').innerHTML=`<h2>교회 현황</h2><div class="service-list"><div class="service-row"><div><strong>사람이 숫자보다 앞섭니다</strong><p>새가족·돌봄·예배 준비에서 다음 행동이 필요한 사람을 먼저 확인합니다.</p></div><div class="actions"><a href="${base}/people">새가족 보기</a><a href="${base}/care">돌봄 보기</a></div></div>${services.length?services.map(s=>`<div class="service-row"><div><strong>${esc(s.title||'예배')}</strong><p>${esc(s.service_date||'')} · ${esc(s.scripture||'본문 미정')} · ${esc(s.sermon_title||'설교제목 미정')}</p></div><span class="tag ${s.status==='ready'?'live':''}">${esc(s.status||'draft')}</span></div>`).join(''):'<p class="empty">등록된 예배 기록이 없습니다.</p>'}</div>`;state('운영');}
  // 교적부: 교인 기본정보·가정·신급·직분·변동이력을 교적카드로 관리한다.
  // 데이터는 church-pastor-api(church_registry)만 경유하며, 열람·수정은 서버에서 감사기록된다.
  const REG_STATUS={active:'등록',newcomer:'새가족',inactive:'비활동',transferred:'이명(전출)',deceased:'별세'};
  const REG_BAPTISM={none:'없음',infant:'유아세례',catechumen:'학습',confirmed:'입교',baptized:'세례'};
  const REG_ROLE={head:'가구주',spouse:'배우자',child:'자녀',parent:'부모',sibling:'형제자매',other:'기타'};
  const REG_EVENT={registered:'등록',newcomer:'새가족',baptism:'세례·신급',office:'직분',transfer_in:'전입',transfer_out:'전출(이명)',deceased:'별세',status_change:'상태변경',info_update:'정보수정',other:'기타'};
  const REG_OFFICES=['성도','서리집사','안수집사','권사','장로','전도사','강도사','목사','사모','기타'];
  const opts=(map,cur,blank)=>(blank?`<option value="">${esc(blank)}</option>`:'')+Object.entries(map).map(([k,v])=>`<option value="${esc(k)}"${k===(cur??'')?' selected':''}>${esc(v)}</option>`).join('');
  const ageOf=d=>{if(!d)return '';const b=new Date(d+'T00:00:00+09:00'),n=new Date(Date.now()+9*36e5);let a=n.getUTCFullYear()-b.getUTCFullYear();if(n.getUTCMonth()<b.getUTCMonth()||(n.getUTCMonth()===b.getUTCMonth()&&n.getUTCDate()<b.getUTCDate()))a--;return a>=0?a+'세':'';};
  let regFilter={q:'',status:''};
  function registryForm(m={}){
    const v=k=>esc(m[k]??'');
    return `<form id="registryForm" class="trade-form" data-member-id="${esc(m.id||'')}">
<h3>${m.id?'교적 수정':'새 교인 교적 등록'}</h3>
<fieldset class="trade-grid"><legend>기본정보</legend>
<label>이름<input name="full_name" required maxlength="80" value="${v('full_name')}"></label>
<label>부르는 이름<input name="preferred_name" maxlength="80" value="${v('preferred_name')}"></label>
<label>성별<select name="gender">${opts({male:'남',female:'여'},m.gender,'선택 안 함')}</select></label>
<label>생년월일<input name="birth_date" type="date" value="${v('birth_date')}"></label>
<label>양력/음력<select name="birth_calendar">${opts({solar:'양력',lunar:'음력'},m.birth_calendar||'solar')}</select></label>
<label>휴대폰<input name="phone" maxlength="40" inputmode="tel" value="${v('phone')}"></label>
<label>이메일<input name="email" type="email" maxlength="254" value="${v('email')}"></label>
<label>주소<input name="address" maxlength="300" value="${v('address')}"></label>
<label>직업<input name="occupation" maxlength="80" value="${v('occupation')}"></label>
</fieldset>
<fieldset class="trade-grid"><legend>가정</legend>
<label>가정(가구) 이름<input name="household_name" maxlength="120" placeholder="예: 홍길동 가정" value="${v('household_name')}"></label>
<label>가정 내 관계<select name="household_role">${opts(REG_ROLE,m.household_role,'선택')}</select></label>
</fieldset>
<fieldset class="trade-grid"><legend>신앙·교회</legend>
<label>교적 상태<select name="status">${opts(REG_STATUS,m.status||'newcomer')}</select></label>
<label>등록일<input name="joined_on" type="date" value="${v('joined_on')||esc(m.id?'':kstDate())}"></label>
<label>직분<input name="church_office" maxlength="40" list="registryOffices" value="${v('church_office')}"></label>
<label>신급<select name="baptism_status">${opts(REG_BAPTISM,m.baptism_status||'none')}</select></label>
<label>세례일<input name="baptism_date" type="date" value="${v('baptism_date')}"></label>
<label>세례받은 교회<input name="baptism_church" maxlength="120" value="${v('baptism_church')}"></label>
<label>이전 교회<input name="previous_church" maxlength="120" value="${v('previous_church')}"></label>
<label>인도자<input name="referrer" maxlength="80" value="${v('referrer')}"></label>
<label>전출·별세일<input name="left_on" type="date" value="${v('left_on')}"></label>
</fieldset>
<label class="wide">교적 비고<textarea name="registry_note" maxlength="1000" rows="3" placeholder="상담 내용·건강정보·주민번호는 적지 않습니다.">${v('registry_note')}</textarea></label>
<datalist id="registryOffices">${REG_OFFICES.map(o=>`<option value="${esc(o)}">`).join('')}</datalist>
<div class="actions"><button class="button primary" type="submit">${m.id?'교적 저장':'교적 등록'}</button>${m.id?'<button class="button" type="button" data-registry-cancel>닫기</button>':''}</div>
<p id="registryFlash" class="trade-flash" role="status"></p></form>`;
  }
  function bindRegistryForm(onSaved){
    const f=$('registryForm');if(!f)return;
    f.onsubmit=async e=>{e.preventDefault();const flash=$('registryFlash');
      const body=Object.fromEntries(new FormData(f));const id=f.dataset.memberId;
      try{state('저장 중');flash.textContent='저장 중…';
        const saved=await rest('church_registry',id?'id='+encodeURIComponent(id):'',{method:id?'PATCH':'POST',body});
        flash.textContent='저장했습니다.';await onSaved(saved?.[0]?.id||id);
      }catch(err){flash.textContent='저장 실패: '+({NAME_REQUIRED:'이름을 입력해 주세요.',INVALID_DATE:'날짜 형식을 확인해 주세요.',INVALID_EMAIL:'이메일 형식을 확인해 주세요.',ROLE_NOT_ALLOWED:'교적 수정 권한이 없습니다.'}[err.code||err.message]||err.message);state('확인 필요');}};
    const c=f.querySelector('[data-registry-cancel]');if(c)c.onclick=()=>{$('registryDetail').replaceChildren();};
  }
  function printRegistryCard(m,events,household){
    // 관리자 화면 CSP(script/style 'self')를 지키기 위해 팝업 대신 같은 페이지에서 인쇄용 시트만 출력한다.
    const row=(k,v)=>`<tr><th>${esc(k)}</th><td>${esc(v||'')}</td></tr>`;
    document.getElementById('registryPrintSheet')?.remove();
    const sheet=document.createElement('section');sheet.id='registryPrintSheet';sheet.className='registry-print-sheet';
    sheet.innerHTML=`<h1>에코디교회 교적카드</h1><p>출력일 ${esc(kstDate())} · 교회 내부용 개인정보 문서입니다. 보관 후 파기 관리하세요.</p>
<table>${row('이름',m.full_name+(m.preferred_name?' ('+m.preferred_name+')':''))}${row('성별',{male:'남',female:'여'}[m.gender])}${row('생년월일',m.birth_date?(m.birth_date+' ('+(m.birth_calendar==='lunar'?'음력':'양력')+') '+ageOf(m.birth_date)):'')}${row('연락처',[m.phone,m.email].filter(Boolean).join(' / '))}${row('주소',m.address)}${row('직업',m.occupation)}${row('가정',[m.household_name,REG_ROLE[m.household_role]].filter(Boolean).join(' · '))}${row('교적 상태',REG_STATUS[m.status])}${row('등록일',m.joined_on)}${row('직분',m.church_office)}${row('신급',[REG_BAPTISM[m.baptism_status],m.baptism_date,m.baptism_church].filter(Boolean).join(' · '))}${row('이전 교회',m.previous_church)}${row('인도자',m.referrer)}${row('전출·별세일',m.left_on)}${row('비고',m.registry_note)}</table>
<h2>가족</h2><table>${household.length?household.map(h=>row(REG_ROLE[h.household_role]||'가족',h.full_name+(h.birth_date?' · '+h.birth_date:''))).join(''):row('-','등록된 가족 없음')}</table>
<h2>변동이력</h2><table>${events.length?events.map(e=>row(e.event_date,(REG_EVENT[e.event_type]||e.event_type)+(e.summary?' — '+e.summary:''))).join(''):row('-','이력 없음')}</table>`;
    document.body.append(sheet);document.documentElement.classList.add('registry-printing');
    const done=()=>{document.documentElement.classList.remove('registry-printing');sheet.remove();window.removeEventListener('afterprint',done);};
    window.addEventListener('afterprint',done);window.print();
  }
  async function registryDetail(id){
    const root=$('registryDetail');if(!root)return;
    root.innerHTML='<p class="empty">교적카드를 불러오는 중입니다.</p>';
    let data;try{data=await rest('church_registry','id='+encodeURIComponent(id));}catch(err){root.innerHTML=`<p class="empty">교적카드를 열지 못했습니다: ${esc(err.message)}</p>`;return;}
    const m=data?.member||{},events=data?.events||[],household=data?.household||[];
    const facts=[['상태',REG_STATUS[m.status]||m.status],['직분',m.church_office||'-'],['신급',REG_BAPTISM[m.baptism_status]||'-'],['생년월일',m.birth_date?m.birth_date+' '+ageOf(m.birth_date):'-'],['등록일',m.joined_on||'-'],['가정',[m.household_name,REG_ROLE[m.household_role]].filter(Boolean).join(' · ')||'-'],['연락처',m.phone||m.email||'-'],['주소',m.address||'-']];
    const evForm=canWrite()?`<form id="registryEventForm" class="trade-form"><div class="trade-grid"><label>구분<select name="event_type">${opts(REG_EVENT,'other')}</select></label><label>일자<input name="event_date" type="date" value="${esc(kstDate())}"></label><label>내용<input name="summary" maxlength="300" placeholder="예: 새가족 교육 수료"></label></div><div class="actions"><button class="button" type="submit">이력 추가</button></div><p id="registryEventFlash" class="trade-flash" role="status"></p></form>`:'';
    root.innerHTML=`<section class="registry-card" aria-label="${esc(m.full_name)} 교적카드"><div class="actions registry-card-head"><h3>${esc(m.full_name)}${m.preferred_name?` <small>(${esc(m.preferred_name)})</small>`:''} 교적카드</h3><span><button class="button" type="button" id="registryPrint">교적카드 인쇄</button></span></div>
<div class="table-wrap"><table><tbody>${facts.map(([k,v])=>`<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div>
<h4>가족 (${fmt(household.length)})</h4>${household.length?`<ul>${household.map(h=>`<li><button type="button" class="linklike" data-registry-open="${esc(h.id)}">${esc(h.full_name)}</button> · ${esc(REG_ROLE[h.household_role]||'관계 미정')} · ${esc(REG_STATUS[h.status]||h.status)}</li>`).join('')}</ul>`:'<p class="empty">같은 가정 이름으로 등록된 가족이 없습니다.</p>'}
<h4>변동이력</h4>${events.length?`<div class="table-wrap"><table><thead><tr><th>일자</th><th>구분</th><th>내용</th></tr></thead><tbody>${events.map(e=>`<tr><td>${esc(e.event_date)}</td><td>${esc(REG_EVENT[e.event_type]||e.event_type)}</td><td>${esc(e.summary||'')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">변동이력이 없습니다.</p>'}
${evForm}${canWrite()?registryForm(m):''}</section>`;
    $('registryPrint').onclick=()=>printRegistryCard(m,events,household);
    root.querySelectorAll('[data-registry-open]').forEach(b=>b.onclick=()=>registryDetail(b.dataset.registryOpen));
    const ef=$('registryEventForm');if(ef)ef.onsubmit=async e=>{e.preventDefault();const body=Object.fromEntries(new FormData(ef));body.member_id=m.id;try{await rest('church_registry_events','',{method:'POST',body});await registryDetail(m.id);}catch(err){$('registryEventFlash').textContent='이력 저장 실패: '+err.message;}};
    bindRegistryForm(async savedId=>{await people(savedId);});
    root.scrollIntoView({behavior:'smooth',block:'start'});
  }
  async function people(openId){
    state('불러오는 중');
    let all;
    try{all=await rest('church_registry','limit=1000');}
    catch(err){if(err.status===403){$('summaryCards').innerHTML=staffCards().join('');$('mainPanel').innerHTML='<h2>교적부 보호</h2><p class="empty">교적(개인정보)은 담임목회자·목회자·돌봄 담당·운영 담당에게만 표시합니다.</p>';return state('권한 제한');}throw err;}
    const count=s=>all.filter(r=>r.status===s).length;
    $('summaryCards').innerHTML=[card('전체 교적',fmt(all.length),'이명·별세 포함'),card('등록',fmt(count('active')),'현재 출석 교인'),card('새가족',fmt(count('newcomer')),'정착 후속'),card('비활동·이명·별세',fmt(count('inactive')+count('transferred')+count('deceased')),'교적 보존'),card('가정',fmt(new Set(all.map(r=>r.household_name).filter(Boolean)).size),'가정 이름 기준')].join('');
    const q=regFilter.q.trim().toLowerCase();
    const rows=all.filter(r=>(!regFilter.status||r.status===regFilter.status)&&(!q||[r.full_name,r.preferred_name,r.household_name,r.phone,r.church_office,r.address].some(x=>String(x||'').toLowerCase().includes(q))));
    const table=rows.length?`<div class="table-wrap"><table><thead><tr><th>이름</th><th>직분</th><th>가정</th><th>연락처</th><th>신급</th><th>등록일</th><th>상태</th><th>교적카드</th></tr></thead><tbody>${rows.map(r=>`<tr><td><strong>${esc(r.full_name)}</strong>${r.birth_date?`<br><small>${esc(ageOf(r.birth_date))}${r.gender?' · '+({male:'남',female:'여'}[r.gender]):''}</small>`:''}</td><td>${esc(r.church_office||'-')}</td><td>${esc(r.household_name||'-')}${r.household_role?`<br><small>${esc(REG_ROLE[r.household_role]||'')}</small>`:''}</td><td>${esc(r.phone||r.email||'-')}</td><td>${esc(REG_BAPTISM[r.baptism_status]||'-')}</td><td>${esc(r.joined_on||'-')}</td><td><span class="tag ${r.status==='active'?'live':r.status==='newcomer'?'warn':''}">${esc(REG_STATUS[r.status]||r.status)}</span></td><td><button type="button" data-registry-open="${esc(r.id)}">열기</button></td></tr>`).join('')}</tbody></table></div>`:`<p class="empty">${all.length?'조건에 맞는 교인이 없습니다.':'아직 등록된 교적이 없습니다. 아래에서 첫 교인을 등록하세요.'}</p>`;
    $('mainPanel').innerHTML=`<h2>교적부</h2><p class="registry-stats">전체 <strong>${fmt(all.length)}</strong> · 등록 <strong>${fmt(count('active'))}</strong> · 새가족 <strong>${fmt(count('newcomer'))}</strong> · 비활동·이명·별세 <strong>${fmt(count('inactive')+count('transferred')+count('deceased'))}</strong> · 가정 <strong>${fmt(new Set(all.map(r=>r.household_name).filter(Boolean)).size)}</strong></p><p class="empty">교적은 교회 내부 개인정보입니다. 열람·수정은 담당자 계정별로 기록되며, 주민등록번호·건강·상담 내용은 저장하지 않습니다.</p>
<form id="registrySearch" class="trade-form" role="search"><div class="trade-grid"><label>검색<input name="q" value="${esc(regFilter.q)}" placeholder="이름·가정·직분·연락처"></label><label>상태<select name="status">${opts(REG_STATUS,regFilter.status,'전체')}</select></label></div><div class="actions"><button class="button" type="submit">찾기</button>${canWrite()?'<button class="button primary" type="button" id="registryNew">새 교인 등록</button>':''}</div></form>
<p class="empty">${fmt(rows.length)}명 표시</p>${table}<div id="registryDetail"></div>`;
    $('registrySearch').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);regFilter={q:String(f.get('q')||''),status:String(f.get('status')||'')};people();};
    const nb=$('registryNew');if(nb)nb.onclick=()=>{$('registryDetail').innerHTML=registryForm({});bindRegistryForm(async id=>{await people(id);});$('registryDetail').scrollIntoView({behavior:'smooth'});};
    $('mainPanel').querySelectorAll('[data-registry-open]').forEach(b=>b.onclick=()=>registryDetail(b.dataset.registryOpen));
    state('운영');
    if(openId)await registryDetail(openId);
  }

  // Deterministic, auditable first stage of the EKODI AI command flow.
  // External model generation and YouTube scheduling must be confirmed by their own backend receipts.
  function churchWorshipDateFromCommand(command){
    const source=String(command||'').normalize('NFKC').trim();
    if(source.length<8||source.length>1600||!/주일|예배/.test(source))throw new Error('주일모임 예배 명령을 입력해 주세요.');
    const match=source.match(/(20\d{2})[-.년\/ ]+(\d{1,2})[-.월\/ ]+(\d{1,2})/)||source.match(/(\d{1,2})월\s*(\d{1,2})일/);
    let date='';
    if(match?.length===4){date=match[1]+'-'+String(match[2]).padStart(2,'0')+'-'+String(match[3]).padStart(2,'0');}
    else if(match?.length===3){const year=kstDate().slice(0,4);date=year+'-'+String(match[1]).padStart(2,'0')+'-'+String(match[2]).padStart(2,'0');}
    else throw new Error('예배 날짜를 입력해 주세요. 예: 2026년 10월 18일 주일모임 예배 및 유튜브 셋팅');
    const check=new Date(date+'T00:00:00Z');
    if(!Number.isFinite(check.getTime())||check.toISOString().slice(0,10)!==date||check.getUTCDay()!==0)throw new Error('주일(일요일) 날짜만 자동 준비할 수 있습니다.');
    return {date,youtube:/유튜브|YouTube|youtube|방송/.test(source)};
  }

  async function worship(){
    state('주일모임 확인 중');
    const source=SUPABASE_URL+'/rest/v1/church_worship_materials';
    const bearer=session?.accessToken||'';
    const headers={apikey:SUPABASE_KEY,authorization:'Bearer '+bearer,accept:'application/json'};
    const response=await fetch(source+'?service_type=eq.sunday&order=service_date.desc&limit=52',{headers,cache:'no-store'});
    const rows=await response.json().catch(()=>[]);
    if(!response.ok)throw Object.assign(new Error(rows?.message||'주일모임 데이터를 불러오지 못했습니다.'),{status:response.status,code:rows?.code});
    const services=Array.isArray(rows)?rows.filter(item=>item.service_type==='sunday'):[];
    $('summaryCards').innerHTML=[...staffCards(),card('주일모임',fmt(services.length),'에코디교회만 관리'),card('미게시',fmt(services.filter(s=>!s.is_published).length),'공통본문 검증 전 초안')].join('');
    const form=canWrite()?`<form id="worshipForm" class="trade-form">
      <div class="trade-grid">
        <label>주일 날짜<input type="date" name="service_date" required></label>
        <label>모임 시각<input name="service_time" value="11:00" maxlength="40"></label>
        <label>공통 매일묵상 본문<input name="scripture" placeholder="날짜별 원본 확인 후 입력" maxlength="150"></label>
        <label>말씀 제목<input name="title" maxlength="180"></label>
        <label>말씀나눔<input name="preacher" maxlength="120" value="정찬균 목사"></label>
        <label>찬양<input name="songs" maxlength="1000"></label>
        <label>대표기도<textarea name="prayer" rows="3" maxlength="2000"></textarea></label>
        <label>공지<textarea name="notice" rows="3" maxlength="2000"></textarea></label>
      </div><div class="actions"><button type="submit" name="meeting_action" value="draft" class="button">초안 저장</button><button type="submit" name="meeting_action" value="publish" class="button primary">검증 후 공개</button></div><p id="formFlash" class="trade-flash" role="status"></p>
    </form>`:'';
    const aiWorshipPanel=canWrite()?`<section class="service-row" style="display:block;padding:16px;border:1px solid #e3e5d9;background:#fbfbf5;border-radius:12px;margin:0 0 16px">
      <h2 style="margin:0 0 8px">에코디AI · 주일모임 준비</h2>
      <p class="empty">한 문장으로 예배 날짜를 인식하고 승인된 공통본문 및 기존 주보·PPT 자료를 불러옵니다. 자료와 유튜브 예약은 검증 결과를 나누어 표시하며 실제 송출을 임의로 시작하지 않습니다.</p>
      <form id="churchAiCommand" class="trade-form"><label for="churchAiPrompt">예배 준비 명령</label><textarea id="churchAiPrompt" name="command" maxlength="1600" rows="2" style="display:block;width:100%;padding:12px;margin:8px 0" placeholder="2026년 10월 18일 주일모임 예배 및 유튜브 셋팅" required></textarea><div class="actions"><button type="submit" class="button primary">날짜 분석 · 초안 준비</button><a href="/ekodichurch/" class="button">교회 사용자 화면</a></div></form>
      <div id="churchAiCommandStatus" role="status" aria-live="polite" class="trade-flash">주보·PPT·방송 자료를 실제로 조회한 뒤 준비 단계를 표시합니다.</div>
      <div id="churchAiCommandLinks" class="actions"></div>
    </section>`:'';
    $('mainPanel').innerHTML=`<div class="service-row"><div><strong>에코디교회 · 주일모임 전용 관리</strong><p>에코디선교회 토요모임은 별도 소속·관리권한으로 운영합니다. 공통본문 확정 전에는 초안으로 저장하세요.</p></div><a href="/ekodimission/admin/saturday">선교회 토요모임 →</a></div>
      ${aiWorshipPanel}<div class="table-wrap"><table><thead><tr><th>일자</th><th>공통본문</th><th>말씀 제목</th><th>상태</th><th>관리</th></tr></thead><tbody>${services.map((item,index)=>`<tr><td>${esc(item.service_date)}</td><td>${esc(item.scripture||'원본 미확인')}</td><td>${esc(item.title||'제목 미정')}</td><td>${item.is_published?'게시':'초안'}</td><td>${canWrite()?`<button type="button" class="button" data-worship-edit="${index}">편집</button>`:''}</td></tr>`).join('')}</tbody></table></div>${form}`;

    const f=$('worshipForm');
    if(f){
      const dateField=f.elements.namedItem('service_date');
      const scriptureField=f.elements.namedItem('scripture');
      async function refreshApprovedReading(){
        const date=String(dateField?.value||'');
        scriptureField.readOnly=/^\d{4}-\d{2}-\d{2}$/.test(date);
        if(!scriptureField.readOnly)return;
        try{
          const response=await fetch('/api/public/scripture/common?date='+encodeURIComponent(date),{cache:'no-store'});
          if(response.status===404){scriptureField.readOnly=false;return;}
          if(!response.ok)throw new Error('공통본문 원본 조회 실패');
          const common=await response.json();
          if(!common.found||common.status!=='approved'||!common.passage)throw new Error('이 날짜에 승인된 공통본문이 없습니다.');
          scriptureField.value=common.passage;
          $('formFlash').textContent='EKODI 공통본문 레지스트리: '+common.passage;
        }catch(error){scriptureField.value='';$('formFlash').textContent=error.message;}
      }
      dateField?.addEventListener('change',refreshApprovedReading);
    const commandForm=$('churchAiCommand');
    if(commandForm&&f){
      commandForm.onsubmit=async event=>{
        event.preventDefault();
        const status=$('churchAiCommandStatus'),links=$('churchAiCommandLinks');
        links.replaceChildren();
        try{
          const request=churchWorshipDateFromCommand(String(new FormData(commandForm).get('command')||''));
          const dateField=f.elements.namedItem('service_date');
          dateField.value=request.date;
          const previous=services.find(item=>item.service_date===request.date);
          if(previous){
            for(const name of ['service_time','title','preacher','songs','prayer','notice']){
              const input=f.elements.namedItem(name);if(input)input.value=String(previous[name]||'');
            }
          }else{
            f.elements.namedItem('service_time').value='11:00';
            f.elements.namedItem('preacher').value='정찬균 목사';
          }
          status.textContent=request.date+' · 승인된 공통본문 확인 중';
          await refreshApprovedReading();
          if(!f.elements.namedItem('scripture').value)throw new Error('공통본문이 승인되지 않아 자동 준비를 중단했습니다.');
          const path='/ekodichurch/worship/'+request.date+'/';
          const response=await fetch(path+'materials.json',{cache:'no-store'});
          let packet=null;
          if(response.ok){const body=await response.json();if(body.date===request.date)packet=body;}
          if(packet&&!previous){
            f.elements.namedItem('title').value=packet.title||'';
            f.elements.namedItem('preacher').value=packet.preacher||'정찬균 목사';
            f.elements.namedItem('service_time').value=packet.time||'11:00';
          }
          const addLink=(label,href)=>{const link=document.createElement('a');link.className='button';link.href=href;link.target='_blank';link.rel='noopener noreferrer';link.textContent=label;links.append(link);};
          if(packet){
            addLink('주보 확인',path);
            addLink('PPT 16:9',path+'?view=stage');
            addLink('방송 진행자',path+'?view=operator');
          }
          if(request.youtube)addLink('교회 YouTube Studio','https://studio.youtube.com/');
          status.textContent=request.date+' · '+(packet?'기존 주보·발표자료 연결 완료':'자료 파일 생성/배포 대기')+' · '+(request.youtube?'YouTube 예약·채널 연결 미확인':'YouTube 준비 명령 없음')+' · 공개 전 반드시 검토 후 저장하세요.';
          f.scrollIntoView({behavior:'smooth',block:'nearest'});
        }catch(error){status.textContent='자동 준비 중단: '+error.message;state('검토 필요');}
      };
    }

      $('mainPanel').querySelectorAll('[data-worship-edit]').forEach(button=>button.onclick=()=>{
        const item=services[Number(button.dataset.worshipEdit)];if(!item)return;
        for(const name of ['service_date','service_time','scripture','title','preacher','songs','prayer','notice']){
          const input=f.elements.namedItem(name);if(input)input.value=String(item[name]||'');
        }
        f.scrollIntoView({behavior:'smooth',block:'nearest'});
        refreshApprovedReading();
      });
      f.onsubmit=async event=>{
        event.preventDefault();
        const data=Object.fromEntries(new FormData(f));
        const published=event.submitter?.value==='publish';
        const date=String(data.service_date||'');
        if(!date||new Date(date+'T12:00:00+09:00').getUTCDay()!==0){$('formFlash').textContent='일요일 날짜를 선택해 주세요.';return;}
        if(published&&(!String(data.scripture||'').trim()||!String(data.title||'').trim())){$('formFlash').textContent='공통본문과 말씀 제목 확인 후 공개할 수 있습니다.';return;}
        const payload={service_type:'sunday',service_date:date,service_name:'에코디 주일모임',service_time:data.service_time||'11:00',scripture:data.scripture||'',title:data.title||'',preacher:data.preacher||'',songs:data.songs||'',prayer:data.prayer||'',notice:data.notice||'',is_published:published,updated_at:new Date().toISOString()};
        try{
          state('저장 중');
          if(/^\d{4}-\d{2}-\d{2}$/.test(date)){
            const verify=await fetch('/api/public/scripture/common?date='+encodeURIComponent(date),{cache:'no-store'});
            if(verify.status!==404&&!verify.ok)throw new Error('공통본문 레지스트리를 확인할 수 없어 저장하지 않았습니다.');
            const canonical=await verify.json();
            if(verify.status!==404&&(canonical.status!=='approved'||canonical.passage!==String(data.scripture||'')))throw new Error('날짜별 승인 공통본문과 일치해야 저장할 수 있습니다.');
          }
          const saved=await fetch(source+'?on_conflict=service_type,service_date',{method:'POST',headers:{...headers,'content-type':'application/json',Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify(payload)});
          if(!saved.ok){const error=await saved.json().catch(()=>({}));throw new Error(error.message||('저장 실패 '+saved.status));}
          await worship();
        }catch(error){$('formFlash').textContent=error.message;state('저장 확인 필요');}
      };
    }
    state('주일모임 관리');
  }
  async function care(){if(!canCare()){$('summaryCards').innerHTML=staffCards().join('');$('mainPanel').innerHTML='<h2>돌봄 기록 보호</h2><p class="empty">돌봄·심방·기도 후속은 담임목회자, 목회자, 지정 돌봄 담당자에게만 표시합니다.</p>';return state('권한 제한');}state('불러오는 중');const rows=await rest('church_care_tasks','church_slug=eq.ekodi-church&select=id,subject_name,care_type,next_action,due_on,status,created_at&order=due_on.asc.nullslast&limit=100');$('summaryCards').innerHTML=[...staffCards(),card('열린 돌봄',fmt(rows.filter(x=>x.status!=='done').length),'후속 필요'),card('완료',fmt(rows.filter(x=>x.status==='done').length),'기록 기준')].join('');const form=`<form id="careForm" class="trade-form"><div class="trade-grid"><label>대상 이름<input name="subject_name" required maxlength="120"></label><label>돌봄 유형<select name="care_type"><option value="visit">심방</option><option value="call">연락</option><option value="prayer">기도</option><option value="newcomer">새가족 후속</option><option value="other">기타</option></select></label><label>다음 행동<input name="next_action" maxlength="300"></label><label>예정일<input name="due_on" type="date"></label><label>상태<select name="status"><option value="open">대기</option><option value="in_progress">진행</option><option value="done">완료</option></select></label></div><div class="actions"><button class="button primary" type="submit">돌봄 후속 등록</button></div><p id="formFlash" class="trade-flash"></p></form>`;$('mainPanel').innerHTML=`<h2>돌봄 · 후속</h2><p class="empty">상담 전문과 민감한 기도제목을 일반 교인 메모에 섞지 않습니다. 여기에는 필요한 다음 행동만 최소한으로 기록합니다.</p>${rows.length?`<div class="table-wrap"><table><thead><tr><th>대상</th><th>유형</th><th>다음 행동</th><th>예정일</th><th>상태</th></tr></thead><tbody>${rows.map(r=>`<tr><td><strong>${esc(r.subject_name)}</strong></td><td>${esc(r.care_type)}</td><td>${esc(r.next_action||'-')}</td><td>${esc(r.due_on||'-')}</td><td><span class="tag ${r.status==='done'?'live':'warn'}">${esc(r.status)}</span></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">돌봄 후속이 없습니다.</p>'}${form}`;const f=$('careForm');if(f)f.onsubmit=async e=>{e.preventDefault();try{state('저장 중');const body=Object.fromEntries(new FormData(f));body.church_slug=CHURCH;body.created_by=session.user.id;await rest('church_care_tasks','',{method:'POST',body});await care();}catch(err){$('formFlash').textContent=`저장 실패: ${err.message}`;state('확인 필요');}};state('보호된 운영');}
  async function attendance(){
    state('출결현황 확인 중');
    const currentYear=new Date().getFullYear();
    const [rows,summaries,members,services]=await Promise.all([
      rest('church_attendance','limit=250'),
      rest('church_attendance_summary','year='+currentYear),
      rest('church_members','select=id,full_name,preferred_name,status&order=full_name.asc&limit=250'),
      rest('church_services','select=id,service_date,title,status&order=service_date.desc&limit=120')
    ]);
    const attendedState=value=>['present','late','online'].includes(value);
    const stateLabel=value=>({present:'출석',late:'지각',online:'온라인',absent:'결석',excused:'인정결석'})[value]||value||'-';
    const activeMembers=members.filter(member=>['active','newcomer'].includes(member.status));
    const totalRecorded=summaries.reduce((sum,x)=>sum+Number(x.recorded_count||0),0);
    const totalAttended=summaries.reduce((sum,x)=>sum+Number(x.attended_count||0),0);
    const totalAbsent=summaries.reduce((sum,x)=>sum+Number(x.absent_count||0),0);
    const avgRate=totalRecorded?Math.round((totalAttended/totalRecorded)*1000)/10:null;
    $('summaryCards').innerHTML=[
      ...staffCards(),
      card(currentYear+'년 기록',fmt(totalRecorded),'실제 저장된 출결'),
      card('출석 처리',fmt(totalAttended),'출석·지각·온라인'),
      card('기록된 결석',fmt(totalAbsent),'미기록은 포함 안 함'),
      card('기록 기준 출석률',avgRate===null?'-':avgRate+'%','전체 기록 기준')
    ].join('');
    const canEdit=['senior_pastor','pastor','staff'].includes(staff?.role);
    const memberOptions=activeMembers.map(m=>`<option value="${esc(m.id)}">${esc(m.preferred_name||m.full_name)}</option>`).join('');
    const serviceOptions=services.filter(x=>x.status!=='cancelled').map(x=>`<option value="${esc(x.id)}">${esc(x.service_date)} · ${esc(x.title)}</option>`).join('');
    const form=canEdit?`<form id="attendanceForm" class="trade-form"><div class="trade-grid"><label>예배·모임<select name="service_id" required><option value="">선택</option>${serviceOptions}</select></label><label>교인<select name="member_id" required><option value="">선택</option>${memberOptions}</select></label><label>출결상태<select name="attendance_state"><option value="present">출석</option><option value="late">지각</option><option value="online">온라인</option><option value="absent">결석</option><option value="excused">인정결석</option></select></label><label>메모<input name="note" maxlength="200" placeholder="필요할 때만 간단히"></label></div><div class="actions"><button class="button primary" type="submit">출결 저장</button></div><p class="empty">같은 교인·같은 예배 기록을 다시 저장하면 중복 생성하지 않고 최신 상태로 수정합니다.</p><p id="formFlash" class="trade-flash"></p></form>`:'';
    const summaryTable=summaries.length?`<div class="table-wrap"><table><thead><tr><th>교인</th><th>기록</th><th>출석률</th><th>연속출석</th><th>최장연속</th><th>최근출석</th><th>최근결석</th><th>결석/인정</th><th>상세</th></tr></thead><tbody>${summaries.map(x=>`<tr><td><strong>${esc(x.member_name||'-')}</strong></td><td>${fmt(x.recorded_count)}</td><td>${x.attendance_rate===null?'-':esc(x.attendance_rate+'%')}</td><td><strong>${fmt(x.current_streak)}</strong></td><td>${fmt(x.longest_streak)}</td><td>${esc(x.last_attended_date||'-')}</td><td>${esc(x.last_absence_date||'-')}</td><td>${fmt(x.absent_count)} / ${fmt(x.excused_count)}</td><td><button type="button" data-attendance-member="${esc(x.member_id)}" data-attendance-name="${esc(x.member_name||'교인')}">보기</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">등록된 교인 또는 출결 기록이 없습니다.</p>';
    const recent=rows.length?`<div class="table-wrap"><table><thead><tr><th>날짜</th><th>예배·모임</th><th>교인</th><th>상태</th><th>기록</th></tr></thead><tbody>${rows.slice(0,80).map(r=>`<tr><td>${esc(r.service_date)}</td><td>${esc(r.service_title)}</td><td><strong>${esc(r.member_name)}</strong></td><td><span class="tag ${attendedState(r.attendance_state)?'live':'warn'}">${esc(stateLabel(r.attendance_state))}</span></td><td>${esc(r.source||'manual')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">출결 기록이 없습니다.</p>';
    $('mainPanel').innerHTML=`<h2>개인별 출결현황</h2><p class="empty">출석률과 연속출석은 실제로 저장된 출결 기록만 기준으로 계산합니다. 기록되지 않은 예배를 결석 또는 연속출석 중단으로 추정하지 않습니다.</p>${form}<h3>${currentYear}년 교인별 현황</h3>${summaryTable}<section id="attendanceMemberDetail"><h3>최근 출결기록</h3>${recent}</section>`;
    document.querySelectorAll('[data-attendance-member]').forEach(button=>button.onclick=async()=>{
      const root=$('attendanceMemberDetail');
      try{
        root.innerHTML='<h3>'+esc(button.dataset.attendanceName||'교인')+' 출결 상세</h3><p class="empty">불러오는 중입니다.</p>';
        const detail=await rest('church_attendance','member_id='+encodeURIComponent(button.dataset.attendanceMember)+'&limit=250');
        root.innerHTML=`<h3>${esc(button.dataset.attendanceName||'교인')} 출결 상세</h3>${detail.length?`<div class="table-wrap"><table><thead><tr><th>날짜</th><th>예배·모임</th><th>상태</th><th>기록방식</th></tr></thead><tbody>${detail.map(r=>`<tr><td>${esc(r.service_date)}</td><td>${esc(r.service_title)}</td><td><span class="tag ${attendedState(r.attendance_state)?'live':'warn'}">${esc(stateLabel(r.attendance_state))}</span></td><td>${esc(r.source||'manual')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">저장된 출결 기록이 없습니다.</p>'}`;
      }catch(err){root.innerHTML=`<h3>출결 상세</h3><p class="empty">불러오기 실패: ${esc(err.message)}</p>`;}
    });
    const f=$('attendanceForm');if(f)f.onsubmit=async e=>{e.preventDefault();try{state('저장 중');const body=Object.fromEntries(new FormData(f));body.source='manual';await rest('church_attendance','',{method:'POST',body});await attendance();}catch(err){$('formFlash').textContent=`저장 실패: ${err.message}`;state('확인 필요');}};
    state('출결 분석 운영');
  }
  let calMonth='',calDay='',calEdit=null;
  async function calendar(){state('불러오는 중');const rows=await rest('church_events','church_slug=eq.ekodi-church&select=id,title,event_date,event_time,location,category,status&order=event_date.asc&limit=250');
    const kst=new Date(Date.now()+9*36e5).toISOString().slice(0,10);if(!calMonth)calMonth=kst.slice(0,7);if(!calDay)calDay=kst;
    const CAT={worship:'예배',ministry:'사역',meeting:'회의',care:'돌봄',other:'기타'},ST={scheduled:'예정',done:'완료',cancelled:'취소'};
    const byDay={};for(const r of rows){(byDay[r.event_date]||(byDay[r.event_date]=[])).push(r);}
    const [y,m]=calMonth.split('-').map(Number);const first=new Date(Date.UTC(y,m-1,1));const lead=first.getUTCDay();const days=new Date(Date.UTC(y,m,0)).getUTCDate();
    let cells='';for(let i=0;i<lead;i++)cells+='<div class="acal-cell acal-blank"></div>';
    for(let d=1;d<=days;d++){const key=`${calMonth}-${String(d).padStart(2,'0')}`;const list=byDay[key]||[];const dow=(lead+d-1)%7;
      cells+=`<button type="button" class="acal-cell${key===kst?' acal-today':''}${key===calDay?' acal-sel':''}${dow===0?' acal-sun':''}${dow===6?' acal-sat':''}" data-day="${key}"><span class="acal-num">${d}</span>${list.slice(0,3).map(r=>`<span class="acal-ev acal-${esc(r.category)}${r.status==='cancelled'?' acal-cancel':''}">${esc((r.event_time||'').slice(0,5))} ${esc(r.title)}</span>`).join('')}${list.length>3?`<span class="acal-more">+${list.length-3}</span>`:''}</button>`;}
    const dayList=(byDay[calDay]||[]).map(r=>`<li class="acal-item"><div><strong>${esc((r.event_time||'').slice(0,5)||'종일')} ${esc(r.title)}</strong><span>${esc(CAT[r.category]||r.category)} · ${esc(r.location||'장소 미정')} · ${esc(ST[r.status]||r.status)}</span></div>${canWrite()?`<div class="acal-actions"><button type="button" class="button" data-edit="${esc(r.id)}">수정</button><button type="button" class="button danger" data-del="${esc(r.id)}">삭제</button></div>`:''}</li>`).join('');
    const e=calEdit?rows.find(r=>r.id===calEdit):null;const v=k=>esc(e?(e[k]||''):(k==='event_date'?calDay:''));const opt=(map,cur,def)=>Object.entries(map).map(([k,t])=>`<option value="${k}"${(cur||def)===k?' selected':''}>${t}</option>`).join('');
    const form=canWrite()?`<form id="eventForm" class="trade-form"><h3>${e?'일정 수정':'일정 등록'}</h3><div class="trade-grid"><label>일정명<input name="title" required maxlength="160" value="${v('title')}"></label><label>날짜<input name="event_date" type="date" required value="${v('event_date')}"></label><label>시간<input name="event_time" type="time" value="${esc(e?(e.event_time||'').slice(0,5):'')}"></label><label>장소<input name="location" maxlength="180" value="${v('location')}"></label><label>구분<select name="category">${opt(CAT,e?.category,'other')}</select></label><label>상태<select name="status">${opt(ST,e?.status,'scheduled')}</select></label></div><div class="actions"><button class="button primary" type="submit">${e?'수정 저장':'일정 등록'}</button>${e?'<button class="button" type="button" id="eventCancel">취소</button>':''}</div><p id="formFlash" class="trade-flash"></p></form>`:'';
    $('summaryCards').innerHTML=[...staffCards(),card('일정',fmt(rows.length),'등록 일정'),card('수정',canWrite()?'가능':'조회만','역할 기반')].join('');
    $('mainPanel').innerHTML=`<h2>교회 일정</h2><p class="acal-hint">관리자 일정에 등록한 예정 일정은 홈페이지 주요일정에 함께 표시됩니다(돌봄 제외).</p><div class="acal-head"><button type="button" class="button" data-month="-1">‹</button><strong>${y}년 ${m}월</strong><button type="button" class="button" data-month="1">›</button><button type="button" class="button" data-month="0">오늘</button></div><div class="acal-grid">${['일','월','화','수','목','금','토'].map(t=>`<div class="acal-dow">${t}</div>`).join('')}${cells}</div><h3 class="acal-daytitle">${esc(calDay)} 일정</h3>${dayList?`<ul class="acal-list">${dayList}</ul>`:'<p class="empty">선택한 날짜에 등록된 일정이 없습니다.</p>'}${form}`;
    const panel=$('mainPanel');
    panel.querySelectorAll('[data-month]').forEach(b=>b.onclick=()=>{const step=Number(b.dataset.month);if(!step){calMonth=kst.slice(0,7);calDay=kst;}else{const t=new Date(Date.UTC(y,m-1+step,1));calMonth=t.toISOString().slice(0,7);}calendar();});
    panel.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{calDay=b.dataset.day;calEdit=null;calendar();});
    panel.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{calEdit=b.dataset.edit;calendar().then(()=>$('eventForm')?.scrollIntoView({behavior:'smooth'}));});
    panel.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{const r=rows.find(x=>x.id===b.dataset.del);if(!r||!confirm(`'${r.title}' 일정을 삭제할까요?`))return;try{state('삭제 중');await rest('church_events','id='+encodeURIComponent(r.id),{method:'DELETE'});calEdit=null;await calendar();}catch(err){alert(`삭제 실패: ${err.message}`);state('확인 필요');}});
    const c=$('eventCancel');if(c)c.onclick=()=>{calEdit=null;calendar();};
    const f=$('eventForm');if(f)f.onsubmit=async ev=>{ev.preventDefault();try{state('저장 중');const body=Object.fromEntries(new FormData(f));if(calEdit){await rest('church_events','id='+encodeURIComponent(calEdit),{method:'PATCH',body});}else{body.church_slug=CHURCH;if(!body.event_time)delete body.event_time;await rest('church_events','',{method:'POST',body});}calDay=body.event_date||calDay;calMonth=calDay.slice(0,7);calEdit=null;await calendar();}catch(err){$('formFlash').textContent=`저장 실패: ${err.message}`;state('확인 필요');}};
    state('운영');}
  async function ministry(){
    state('조직 · 사역팀 확인 중');
    const currentYear=new Date().getFullYear();
    const [groups,memberships,attendance,members]=await Promise.all([
      rest('church_groups'),
      rest('church_group_members'),
      rest('church_group_attendance','year='+currentYear),
      rest('church_members','select=id,full_name,preferred_name,status&order=full_name.asc&limit=250')
    ]);
    const activeMembers=members.filter(x=>['active','newcomer'].includes(x.status));
    const groupTypeLabel=value=>({small_group:'소그룹',department:'부서',ministry_team:'사역팀',class:'교육반',other:'기타'})[value]||value||'-';
    const groupRoleLabel=value=>({leader:'리더',member:'구성원',teacher:'교사',volunteer:'봉사자',staff:'담당자'})[value]||value||'-';
    const totalRecorded=attendance.reduce((sum,x)=>sum+Number(x.recorded_count||0),0);
    const totalAttended=attendance.reduce((sum,x)=>sum+Number(x.attended_count||0),0);
    const overallRate=totalRecorded?Math.round((totalAttended/totalRecorded)*1000)/10:null;
    $('summaryCards').innerHTML=[
      ...staffCards(),
      card('운영 조직',fmt(groups.length),'소그룹·부서·사역팀'),
      card('활성 소속',fmt(memberships.length),'한 교인 여러 조직 가능'),
      card(currentYear+' 조직 출석률',overallRate===null?'-':overallRate+'%','기록된 출결 기준')
    ].join('');

    const canEdit=['senior_pastor','pastor','staff'].includes(staff?.role);
    const groupOptions=groups.map(g=>`<option value="${esc(g.id)}">${esc(groupTypeLabel(g.group_type))} · ${esc(g.name)}</option>`).join('');
    const memberOptions=activeMembers.map(m=>`<option value="${esc(m.id)}">${esc(m.preferred_name||m.full_name)}</option>`).join('');
    const groupForm=canEdit?`<form id="groupForm" class="trade-form"><h3>조직 추가</h3><div class="trade-grid"><label>조직명<input name="name" required maxlength="120" placeholder="예: 청년부, 1구역, 찬양팀"></label><label>구분<select name="group_type"><option value="small_group">소그룹</option><option value="department">부서</option><option value="ministry_team">사역팀</option><option value="class">교육반</option><option value="other">기타</option></select></label><label>설명<input name="description" maxlength="240" placeholder="선택 입력"></label></div><div class="actions"><button class="button primary" type="submit">조직 추가</button></div><p id="groupFlash" class="trade-flash"></p></form>`:'';
    const memberForm=canEdit&&groups.length?`<form id="groupMemberForm" class="trade-form"><h3>교인 소속 연결</h3><div class="trade-grid"><label>조직<select name="group_id" required><option value="">선택</option>${groupOptions}</select></label><label>교인<select name="member_id" required><option value="">선택</option>${memberOptions}</select></label><label>역할<select name="role"><option value="member">구성원</option><option value="leader">리더</option><option value="teacher">교사</option><option value="volunteer">봉사자</option><option value="staff">담당자</option></select></label><label>시작일<input name="joined_on" type="date" value="${kstDate()}"></label></div><div class="actions"><button class="button primary" type="submit">소속 저장</button></div><p class="empty">같은 교인·같은 조직을 다시 저장하면 중복 생성하지 않고 역할과 소속기간을 갱신합니다.</p><p id="groupMemberFlash" class="trade-flash"></p></form>`:'';

    const attendanceTable=attendance.length?`<div class="table-wrap"><table><thead><tr><th>조직</th><th>구분</th><th>인원</th><th>기록</th><th>출석</th><th>결석</th><th>인정결석</th><th>출석률</th></tr></thead><tbody>${attendance.map(x=>`<tr><td><strong>${esc(x.group_name)}</strong></td><td>${esc(groupTypeLabel(x.group_type))}</td><td>${fmt(x.member_count)}</td><td>${fmt(x.recorded_count)}</td><td>${fmt(x.attended_count)}</td><td>${fmt(x.absent_count)}</td><td>${fmt(x.excused_count)}</td><td><strong>${x.attendance_rate===null?'-':esc(x.attendance_rate+'%')}</strong></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">등록된 조직이 없습니다.</p>';
    const membershipTable=memberships.length?`<div class="table-wrap"><table><thead><tr><th>조직</th><th>교인</th><th>역할</th><th>시작일</th><th>상태</th></tr></thead><tbody>${memberships.map(x=>`<tr><td><strong>${esc(x.group_name)}</strong><p class="empty">${esc(groupTypeLabel(x.group_type))}</p></td><td>${esc(x.member_name)}</td><td>${esc(groupRoleLabel(x.role))}</td><td>${esc(x.joined_on||'-')}</td><td><span class="tag ${x.active?'live':'warn'}">${x.active?'활성':'종료'}</span></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">연결된 조직 소속이 없습니다.</p>';

    $('mainPanel').innerHTML=`<h2>사역 · 조직</h2><p class="empty">조직 소속은 교인 기본명부와 분리해 관리합니다. 조직별 출석률은 별도 출결을 만들지 않고 기존 개인 출결을 소속기간 기준으로 집계합니다.</p>${groupForm}${memberForm}<h3>${currentYear}년 조직별 출결</h3>${attendanceTable}<h3>교인 소속현황</h3>${membershipTable}`;

    const gf=$('groupForm');if(gf)gf.onsubmit=async e=>{e.preventDefault();try{state('조직 저장 중');const body=Object.fromEntries(new FormData(gf));body.active=true;await rest('church_groups','',{method:'POST',body});await ministry();}catch(err){$('groupFlash').textContent=`저장 실패: ${err.message}`;state('확인 필요');}};
    const mf=$('groupMemberForm');if(mf)mf.onsubmit=async e=>{e.preventDefault();try{state('소속 저장 중');const body=Object.fromEntries(new FormData(mf));body.active=true;await rest('church_group_members','',{method:'POST',body});await ministry();}catch(err){$('groupMemberFlash').textContent=`저장 실패: ${err.message}`;state('확인 필요');}};
    state('조직 운영');
  }
  const offeringLabel=value=>({tithe:'십일조',sunday:'주일헌금',thanksgiving:'감사헌금',mission:'선교헌금',building:'건축헌금',designated:'지정헌금',other:'기타헌금'})[value]||value||'기타헌금';
  const methodLabel=value=>({cash:'현금',bank:'계좌',card:'카드',other:'기타'})[value]||value||'-';
  async function offerings(){
    state('헌금 원장 확인 중');
    const [rows,donors]=await Promise.all([
      rest('church_offerings','limit=200'),
      rest('church_donors','limit=250')
    ]);
    const total=rows.reduce((sum,row)=>sum+Number(row.amount||0),0);
    $('summaryCards').innerHTML=[...staffCards(),card('헌금 기록',fmt(rows.length),'최근 200건'),card('합계',won(total),'조회 범위'),card('회계연결','자동','헌금수입 자동분개')].join('');
    const donorOptions=donors.map(d=>`<option value="${esc(d.id)}">${esc(d.preferred_name||d.full_name)}</option>`).join('');
    const form=`<form id="offeringForm" class="trade-form"><div class="trade-grid"><label>헌금일<input name="offered_on" type="date" required value="${kstDate()}"></label><label>헌금종류<select name="offering_type"><option value="tithe">십일조</option><option value="sunday">주일헌금</option><option value="thanksgiving">감사헌금</option><option value="mission">선교헌금</option><option value="building">건축헌금</option><option value="designated">지정헌금</option><option value="other">기타헌금</option></select></label><label>교인 연결<select name="member_id"><option value="">연결 안 함</option>${donorOptions}</select></label><label>헌금자명<input name="donor_name" maxlength="120" placeholder="교인 연결이 없을 때"></label><label>금액<input name="amount" type="number" min="1" step="1" required inputmode="numeric"></label><label>방법<select name="method"><option value="bank">계좌</option><option value="cash">현금</option><option value="card">카드</option><option value="other">기타</option></select></label><label>입금/참조번호<input name="reference_no" maxlength="120"></label><label>메모<input name="note" maxlength="300"></label><label><span>공개방식</span><span style="display:flex;gap:8px;align-items:center"><input name="anonymous" type="checkbox"> 무기명으로 기록</span></label></div><div class="actions"><button class="button primary" type="submit">헌금 기록</button></div><p class="empty">저장하면 회계원장에 헌금수입이 자동으로 한 번만 생성됩니다.</p><p id="formFlash" class="trade-flash"></p></form>`;
    $('mainPanel').innerHTML=`<h2>헌금관리</h2><p class="empty">헌금자 정보는 재정 권한 사용자에게만 표시합니다. 교인 연락처·돌봄기록은 이 화면에서 제공하지 않습니다.</p>${rows.length?`<div class="table-wrap"><table><thead><tr><th>일자</th><th>구분</th><th>헌금자</th><th>방법</th><th>금액</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.offered_on)}</td><td>${esc(offeringLabel(r.offering_type))}</td><td>${esc(r.donor_name||'미지정')}</td><td>${esc(methodLabel(r.method))}</td><td><strong>${esc(won(r.amount))}</strong></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">등록된 헌금 기록이 없습니다.</p>'}${form}`;
    const f=$('offeringForm');if(f)f.onsubmit=async e=>{e.preventDefault();try{state('저장 중');const fd=new FormData(f);const body=Object.fromEntries(fd.entries());body.amount=Number(body.amount||0);body.anonymous=fd.get('anonymous')==='on';if(!body.member_id)delete body.member_id;await rest('church_offerings','',{method:'POST',body});await offerings();}catch(err){$('formFlash').textContent=`저장 실패: ${err.message}`;state('확인 필요');}};
    state('재정 보호 운영');
  }
  async function banking(){const moduleUrl=new URL('/tenant-finance-admin.js?v=867b047d1ea7',location.origin).href;const module=await import(moduleUrl);return module.mountTenantBankingAdmin({root:$('mainPanel'),summaryRoot:$('summaryCards'),getToken:async()=>session?.accessToken||'',workspace:'ekodichurch',state,mode:'church'});}
  async function accounting(){
    state('회계 원장 확인 중');
    const rows=await rest('church_ledger_entries','limit=250');
    const posted=rows.filter(r=>r.status==='posted');
    const income=posted.filter(r=>r.direction==='income').reduce((sum,r)=>sum+Number(r.amount||0),0);
    const expense=posted.filter(r=>r.direction==='expense').reduce((sum,r)=>sum+Number(r.amount||0),0);
    $('summaryCards').innerHTML=[...staffCards(),card('수입',won(income),'게시 원장'),card('지출',won(expense),'게시 원장'),card('잔액',won(income-expense),'조회 범위 기준')].join('');
    const form=`<form id="ledgerForm" class="trade-form"><div class="trade-grid"><label>거래일<input name="entry_date" type="date" required value="${kstDate()}"></label><label>구분<select name="direction"><option value="expense">지출</option><option value="income">기타수입</option></select></label><label>계정코드<input name="account_code" required maxlength="40" value="5200"></label><label>계정과목<input name="account_name" required maxlength="120" value="기타지출"></label><label>금액<input name="amount" type="number" min="1" step="1" required inputmode="numeric"></label><label>거래처/대상<input name="counterparty" maxlength="160"></label><label>메모<input name="memo" maxlength="300"></label><label>증빙 참조<input name="evidence_ref" maxlength="300" placeholder="영수증·문서 번호 또는 보관 위치"></label></div><div class="actions"><button class="button primary" type="submit">회계 기록</button></div><p class="empty">헌금수입은 헌금관리에서 자동 생성되므로 중복 입력하지 않습니다.</p><p id="formFlash" class="trade-flash"></p></form>`;
    $('mainPanel').innerHTML=`<h2>회계관리</h2>${rows.length?`<div class="table-wrap"><table><thead><tr><th>일자</th><th>구분</th><th>계정과목</th><th>거래처</th><th>금액</th><th>상태</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.entry_date)}</td><td>${r.direction==='income'?'수입':'지출'}</td><td>${esc(r.account_code)} · ${esc(r.account_name)}</td><td>${esc(r.counterparty||'-')}</td><td><strong>${esc(won(r.amount))}</strong></td><td><span class="tag ${r.status==='posted'?'live':'warn'}">${esc(r.status)}</span></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">회계 기록이 없습니다.</p>'}${form}`;
    const f=$('ledgerForm');if(f)f.onsubmit=async e=>{e.preventDefault();try{state('저장 중');const body=Object.fromEntries(new FormData(f));body.amount=Number(body.amount||0);body.status='posted';await rest('church_ledger_entries','',{method:'POST',body});await accounting();}catch(err){$('formFlash').textContent=`저장 실패: ${err.message}`;state('확인 필요');}};
    state('재정 보호 운영');
  }
  async function receipts(){
    state('영수증 요청 확인 중');
    const rows=await rest('church_receipt_requests','limit=200');
    const requested=rows.filter(r=>r.status==='requested').length;
    const review=rows.filter(r=>r.status==='review').length;
    const issued=rows.filter(r=>r.status==='issued').length;
    $('summaryCards').innerHTML=[...staffCards(),card('신청',fmt(requested),'확인 필요'),card('검토중',fmt(review),'발급 전'),card('발급처리',fmt(issued),'상태 기록')].join('');
    $('mainPanel').innerHTML=`<h2>기부금영수증</h2><p class="empty">이 화면은 요청·검토·발급 상태를 관리합니다. 공식 증빙 발급 전에는 교회 고유번호·기부금단체 해당 여부 등 필요한 법정 정보를 별도로 확인합니다.</p>${rows.length?`<div class="table-wrap"><table><thead><tr><th>신청일</th><th>성명</th><th>연도</th><th>전달 이메일</th><th>상태</th><th>처리</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(String(r.requested_at||'').slice(0,10))}</td><td><strong>${esc(r.donor_name)}</strong></td><td>${esc(r.tax_year)}</td><td>${esc(r.delivery_email||'-')}</td><td><span class="tag ${r.status==='issued'?'live':r.status==='rejected'?'warn':''}">${esc(r.status)}</span></td><td><div class="actions">${r.status==='requested'?`<button type="button" data-receipt-id="${esc(r.id)}" data-next="review">검토</button>`:''}${r.status!=='issued'&&r.status!=='rejected'?`<button type="button" data-receipt-id="${esc(r.id)}" data-next="issued">발급완료</button><button type="button" data-receipt-id="${esc(r.id)}" data-next="rejected">반려</button>`:''}</div></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">영수증 신청이 없습니다.</p>'}`;
    document.querySelectorAll('[data-receipt-id][data-next]').forEach(button=>button.onclick=async()=>{try{state('처리 중');await rest('church_receipt_requests','',{method:'PATCH',body:{id:button.dataset.receiptId,status:button.dataset.next,note:''}});await receipts();}catch(err){state('확인 필요');alert(`처리 실패: ${err.message}`);}});
    state('재정 보호 운영');
  }
  function reports(){
    const canReportWrite=['senior_pastor','pastor','staff'].includes(staff?.role);
    const canApprove=['senior_pastor','pastor'].includes(staff?.role);
    $('summaryCards').innerHTML=[...staffCards(),card('보고 주기','격월','2·4·6·8·10·12월'),card('작성',canReportWrite?'가능':'조회만','교회 로컬 권한'),card('승인',canApprove?'가능':'목회자 승인','발송 전 승인 게이트')].join('');
    $('mainPanel').innerHTML='<div id="churchReportsRoot" class="church-reports-admin"><p class="loading">사역보고를 불러오고 있습니다.</p></div>';
    state('사역보고');
    window.dispatchEvent(new CustomEvent('ekodi:church-reports-ready'));
  }
  function documents(){
    $('summaryCards').innerHTML=[...staffCards(),card('보관 원본','구글드라이브','joseph@ekodi.kr'),card('형식','웹페이지 · 한글','인쇄용 웹페이지와 한글 파일')].join('');
    $('mainPanel').innerHTML='<div id="churchDocumentsRoot" class="church-reports-admin"><p class="loading">문서보관 목록을 불러오고 있습니다.</p></div>';
    state('문서보관');
    window.dispatchEvent(new CustomEvent('ekodi:church-documents-ready'));
  }
  function ai(){ $('summaryCards').innerHTML=[...staffCards(),card('AI 범위','보조','최종 판단은 목회자'),card('기밀 데이터','자동 공유 안 함','명시적 범위만')].join('');$('mainPanel').innerHTML='<h2>AI 목회비서</h2><div class="service-list"><div class="service-row"><div><strong>말씀 준비</strong><p>설교 아카이브 검색, 본문·주제 연결, 초안 정리</p></div><span class="tag">2차 연결</span></div><div class="service-row"><div><strong>돌봄 후속</strong><p>방문·연락 후 다음 행동 제안. 상담 전문은 기본 AI 입력에서 제외</p></div><span class="tag">보호 설계</span></div><div class="service-row"><div><strong>공지 · 소통</strong><p>예배·행사 데이터를 바탕으로 공지문 초안 생성</p></div><span class="tag">2차 연결</span></div></div>';state('정책 준비'); }
  async function access(){const rows=staff.role==='senior_pastor'?await rest('church_staff','church_slug=eq.ekodi-church&select=id,email,display_name,role,active,created_at&order=created_at.asc'):[];$('summaryCards').innerHTML=[...staffCards(),card('권한 원칙','최소권한','교회 로컬'),card('감사','민감 작업 기록','audit-ready')].join('');$('mainPanel').innerHTML=`<h2>사용자 · 권한</h2><p class="empty">교회 담당자(목회·돌봄·재정)의 역할입니다. 돌봄 데이터와 재정 상세는 각각 허용된 역할에게만 표시합니다.</p>${staff.role==='senior_pastor'?(rows.length?`<div class="table-wrap"><table><thead><tr><th>이름</th><th>이메일</th><th>역할</th><th>상태</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.display_name||'-')}</td><td>${esc(r.email||'-')}</td><td>${esc(roleLabel[r.role]||r.role)}</td><td><span class="tag ${r.active?'live':'warn'}">${r.active?'활성':'중지'}</span></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">등록된 담당자가 없습니다.</p>'):'<p class="empty">전체 담당자 목록은 담임목회자에게만 표시합니다.</p>'}<div class="service-row"><div><strong>채널·문서·사이트 설정 권한</strong><p>공통메뉴를 다른 담당자에게 맡길 때 이메일과 권한 등급을 등록합니다.</p></div><a class="button" href="/ekodichurch/admin/members">권한 등록</a></div>`;state('권한 확인');}
  async function render(){try{if(!session)return loginPanel();state('권한 확인 중');if(!(await loadStaff()))return deniedPanel();if(!canSection(section))return permissionPanel();if(section==='people')return people();if(section==='attendance')return attendance();if(section==='worship')return worship();if(section==='care')return care();if(section==='calendar')return calendar();if(section==='ministry')return ministry();if(section==='offerings')return offerings();if(section==='banking')return banking();if(section==='accounting')return accounting();if(section==='receipts')return receipts();if(section==='reports')return reports();if(section==='documents')return documents();if(section==='ai')return ai();if(section==='chrome')return chrome();if(section==='access')return access();return overview();}catch(err){if(err.status===401){clear();return loginPanel();}const schemaMissing=['42P01','PGRST205'].includes(err.code)||String(err.message).includes('church_');$('summaryCards').innerHTML=[card('상태','확인 필요','실패를 성공으로 표시하지 않음')].join('');$('mainPanel').innerHTML=`<h2>${schemaMissing?'목회 데이터 기반 준비 필요':'데이터를 불러오지 못했습니다'}</h2><p class="empty">${esc(err.message)}</p>`;state('확인 필요');}}
  async function boot(){setHeader();try{session=await consumeHandoff()||await validSession();}catch{session=null;}await render();}
  // 교회 전용 화면 전환은 전체 페이지를 다시 불러오지 않는다: 왼쪽 메뉴·상단 탭은 유지하고 오른쪽 패널만 바꾼다.
  async function go(next){section=next;setHeader();await render();}
  document.addEventListener('click',event=>{
    const link=event.target.closest('#adminNav a[href],#sectionNav a[href]');
    if(!link||event.defaultPrevented||event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const match=new URL(link.href,location.origin).pathname.replace(/\/+$/,'').match(/^\/ekodichurch\/admin(?:\/([a-z-]+))?$/);
    if(!match)return;
    const next=(match[1]||'overview').toLowerCase();
    if(!meta[next])return; // 워크스페이스 소유 메뉴는 원래 주소로 이동
    event.preventDefault();
    if(next===section)return;
    history.pushState({churchAdminSection:next},'',base+'/'+next);
    void go(next);
  });
  window.addEventListener('popstate',()=>{const next=sectionFromPath();if(next!==section)void go(next);});
  $('churchLogout')?.addEventListener('click',()=>{clear();try{sessionStorage.setItem(SSO_SUPPRESS_KEY,'1');}catch{}location.assign(base)});
  boot();
}

export function churchPastorAdminScript(){
  const payload=tenantAdminPolicySnapshot();
  return new Response(`${ADMIN_PAGE_DESCRIPTION_PRELUDE}const __name=(target,value)=>Object.defineProperty(target,'name',{value,configurable:true});\nconst CHURCH_ADMIN_MENU=${JSON.stringify(CHURCH_ADMIN_MENU)};\nconst mountChurchAdminNavigation=${mountChurchAdminNavigation.toString()};\n(${pastorClient.toString()})(${JSON.stringify(payload)});`,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
}

// embed: true only for the church My Page (same origin, ?embed=my): the page may be
// framed by ekodi.kr itself and drops its own top bar; access checks are unchanged.
export function churchPastorAdminPage({embed=false}={}){
  return new Response(`<!doctype html><html lang="ko" data-ekodi-authority-scope="tenant" data-ekodi-church-unified-admin="true"${embed?' data-ekodi-admin-embed="my"':''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow,noarchive"><title>에코디교회 목회자 관리자</title><link rel="stylesheet" href="/workspace-admin.css"><link rel="stylesheet" href="/church-reports-admin.css?v=20261212-embed"></head><body><header class="topbar" data-ekodi-admin-topbar><a class="brand" href="/">EKODI</a><div class="context"><strong>에코디교회</strong><span>목회자 운영</span></div></header><div class="layout"><aside class="sidebar" data-ekodi-admin-sidebar><div class="scope"><span>교회 운영공간</span><strong>에코디교회</strong></div><nav id="adminNav" data-ekodi-admin-nav></nav><p class="boundary">플랫폼 전체 관리는 <a href="https://ekodi.kr/admin/">ekodi.kr/admin</a>에서 별도로 수행합니다.</p><div class="sidebar-footer" data-ekodi-admin-sidebar-footer><a class="public-link" href="/ekodichurch">교회 화면</a><button id="churchLogout" data-ekodi-logout type="button">로그아웃</button></div></aside><main data-ekodi-admin-main><section class="heading"><div><p class="eyebrow">EKODI CHURCH · PASTOR ADMIN</p><h1 id="pageTitle">교회 현황</h1><p id="pageCopy">다음 예배·새가족·돌봄 후속 등 지금 확인할 교회 현황을 한눈에 봅니다.</p></div><span class="state" id="pageState">확인 중</span></section><nav id="sectionNav" class="church-admin-detail-tabs" aria-label="세부 메뉴" hidden></nav><section class="cards" id="summaryCards" hidden></section><section class="panel" id="mainPanel"><p class="loading">목회 운영공간을 확인하고 있습니다.</p></section></main></div><script src="/church-pastor-admin.js?v=20261206-cleanup" defer></script><script src="/church-reports-admin.js?v=20261124-bundle2" defer></script></body></html>`,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...(embed?{}:{'x-frame-options':'DENY'}),'referrer-policy':'no-referrer','content-security-policy':`default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; frame-ancestors ${embed?"'self'":"'none'"}; base-uri 'self'; form-action 'self'; object-src 'none'`,'x-ekodi-route':'church-pastor-admin','x-ekodi-authority-scope':'tenant'}});
}
