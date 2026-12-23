(()=>{
'use strict';
// UI convenience only: permissions and canonical Person identity are always server verified.
if(window.__EKODI_UNIFIED_USER_AUTH_BOOTED)return;
window.__EKODI_UNIFIED_USER_AUTH_BOOTED=true;
const AUTH='https://ekodi.kr/auth/';
const PROJECT='renzehysxirjilvdxacv';
const PROFILE='https://'+PROJECT+'.supabase.co/functions/v1/profile-api/me';
const PUBLISHABLE='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const TOKEN_KEY=new RegExp('^sb-'+PROJECT+'-auth-token(?:\\.\\d+)?$');
const CACHE_TTL=5*60*1000;
const LOGOUT='https://'+PROJECT+'.supabase.co/auth/v1/logout?scope=local';
const SITE_ACCESS='https://ekodi.kr/workspace-api/v1/site-chrome/access';
const PLATFORM_ADMIN_ENTRY='/auth/?site=admin&direct=1&return_to='+encodeURIComponent('https://ekodi.kr/admin/');
const accessCache=new Map();
let accessInFlight='';
let scheduled=false;
let requestInFlight='';
const displayCache=new Map();
function shortName(value){
  const text=String(value||'').replace(/\s+/g,' ').trim();
  const chars=Array.from(text);
  return chars.length>12?chars.slice(0,12).join('')+'…':text;
}
function canonicalSession(){
  // Legacy independent hosts do not share apex browser storage; they use the central handoff.
  if(location.origin!=='https://ekodi.kr')return null;
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)||'';
      if(!TOKEN_KEY.test(key))continue;
      const raw=JSON.parse(localStorage.getItem(key)||'null');
      const session=raw?.currentSession||raw?.session||raw;
      if(!session?.access_token||!session?.user?.id)continue;
      if(!Number.isFinite(Number(session.expires_at))||Number(session.expires_at)*1000<=Date.now()+15_000)continue;
      return session;
    }
  }catch{}
  return null;
}
function loginSite(){
  const service=String(document.documentElement.dataset.ekodiService||document.body?.dataset?.ekodiService||'').trim().toLowerCase();
  const first=location.pathname.split('/').filter(Boolean)[0]?.toLowerCase()||'';
  const aliases={ekodi:'portal',my:'my',ekodichurch:'church',ekodimission:'mission',ekodibiz:'biz',ekodimall:'mall',seonammedi:'seonammedi',cgma:'cgma'};
  // AUTH-RETURN-PREVIOUS-PAGE-001: 여러 사이트가 함께 쓰는 공통 화면틀(ekodi·community)로 그려진 사이트(예: 경영동문회)는 그 틀의
  // 로그인 영역이 아니라 이 페이지 기준으로 고른다 — 아니면 커뮤니티 첫화면으로 돌아갔다. space 영역은 같은 출처 어느 화면으로든 돌아온다.
  const sharedFrame=service==='ekodi'||(service==='community'&&first&&first!=='community');
  const guess=(sharedFrame&&first?aliases[first]||'space':aliases[service]||aliases[first]||service||first||'portal');
  // An unregistered workspace must use the space realm; the server still checks the return URL.
  return /^[a-z0-9][a-z0-9-]{0,60}$/.test(guess)?guess:'space';
}
function originalPageLogin(){
  const auth=new URL(AUTH);
  auth.searchParams.set('site',loginSite());
  auth.searchParams.set('return_to',location.origin+location.pathname+location.search);
  return auth.href;
}
function activeUserHeader(){
  if(window.EKODIUserUIHeader?.getState?.().enabled!==true)return null;
  for(const header of document.querySelectorAll('header[data-ekodi-user-header-root],header[data-ekodi-user-header-fixed]')){
    if(header.closest('[data-ekodi-shell-root]'))continue;
    if(header.dataset.ekodiUserHeader==='off'||header.dataset.ekodiHeaderFixed==='off')continue;
    const style=getComputedStyle(header);
    if(style.display!=='none'&&style.visibility!=='hidden')return header;
  }
  return null;
}
// SITE-HEADER-NAME-002 (2026-12-20 소유자 지시): 「EKODI 회원」 같은 대체 문구는 쓰지 않는다.
// 표시 이름이 없으면 로그인 계정 앞부분(메일 @ 앞, 연결계정은 그 종류 이름)을 보인다.
function accountLabel(session){
  const raw=String(session?.user?.email||'').trim();
  const alias=/^identity\+([a-z0-9_-]+)\.[^@\s]+@ekodi\.kr$/i.exec(raw);
  if(alias)return ({kakao:'카카오 계정',naver:'네이버 계정',google:'Google 계정',apple:'Apple 계정',daum:'다음 계정'})[alias[1].toLowerCase()]||'';
  return raw.includes('@')?raw.split('@')[0]:'';
}
function localName(session){
  const metadata=session?.user?.user_metadata||{};
  const name=String(metadata.display_name||metadata.full_name||metadata.name||'').trim();
  return name&&!name.includes('@')?name:accountLabel(session);
}
// 헤더의 '사이트관리'·'전체관리'는 서버가 이 계정의 권한을 확인한 경우에만 보인다(화면 표시용).
// 실제 관리 화면과 API는 각자 서버에서 권한을 다시 확인한다.
function siteSubject(){
  const explicit=String(document.documentElement.dataset.ekodiSiteSubject||document.body?.dataset?.ekodiSiteSubject||'').trim().toLowerCase();
  if(explicit)return explicit;
  const first=(location.pathname.split('/').filter(Boolean)[0]||'').toLowerCase();
  const aliases={ekodibiz:'ekodi-biz',biz:'ekodi-biz',ekodichurch:'ekodi-church',church:'ekodi-church',ekodilab:'ekodi-lab',lab:'ekodi-lab',cheonggye:'cheonggye-local','cheonggye-merchants':'cgma','cheonggye-merchant-association':'cgma'};
  if(!first||['my','auth','admin','api','shell','privacy','terms'].includes(first))return '';
  return /^[a-z0-9][a-z0-9-]{0,60}$/.test(aliases[first]||first)?aliases[first]||first:'';
}
function siteAccess(session){
  const id=String(session?.user?.id||'');const subject=siteSubject();const key=id+':'+(subject||'-');
  const cached=accessCache.get(key);
  if(cached&&cached.until>Date.now())return cached.data;
  if(accessInFlight!==key){
    accessInFlight=key;
    const url=new URL(SITE_ACCESS);url.searchParams.set('subject_key',subject||'ekodi');
    fetch(url,{headers:{authorization:'Bearer '+session.access_token},cache:'no-store',credentials:'omit'})
      .then(async response=>response.ok?response.json():null)
      .then(data=>{accessCache.set(key,{data:data||{},until:Date.now()+CACHE_TTL});})
      .catch(()=>{accessCache.set(key,{data:{},until:Date.now()+60_000});})
      .finally(()=>{accessInFlight='';schedule();});
  }
  return cached?.data||{};
}
async function logout(session){
  // 이 브라우저의 EKODI 로그인(중앙 세션)과 이 탭의 사이트별 세션을 함께 끝낸다.
  try{await fetch(LOGOUT,{method:'POST',headers:{apikey:PUBLISHABLE,authorization:'Bearer '+session.access_token},keepalive:true,credentials:'omit'})}catch{}
  try{for(let i=localStorage.length-1;i>=0;i--){const key=localStorage.key(i)||'';if(TOKEN_KEY.test(key))localStorage.removeItem(key);}}catch{}
  try{for(let i=sessionStorage.length-1;i>=0;i--){const key=sessionStorage.key(i)||'';if(key==='ekodi-auth-token'||/session/i.test(key))sessionStorage.removeItem(key);}}catch{}
  accessCache.clear();displayCache.clear();
  window.dispatchEvent(new CustomEvent('ekodi:auth-state',{detail:{signedIn:false}}));
  location.reload();
}
// 페이지 언어를 따른다 (2026-12-12 소유자 요청): <html lang="en…"> 이면 영어로 표시한다.
function isEn(){return /^en(?:-|$)/i.test(document.documentElement.getAttribute('lang')||'')}
function T(ko,en){return isEn()?en:ko}
function isSiteAdminPath(pathname){
  const parts=String(pathname||'').split('/').filter(Boolean);
  return parts.length>=2&&parts[0]!=='admin'&&parts.slice(1).includes('admin');
}
// SITE-MYPAGE-TABS-001 (2026-12-19 소유자 지시): 로그인 이름은 그 사이트의 마이페이지로 간다. 사이트관리·전체관리 등
// 권한 메뉴는 헤더가 아니라 그 마이페이지 안의 구분 탭([마이페이지·등급] [전체관리] [사이트관리])에 들어간다.
const OWN_MY={ekodichurch:'/ekodichurch/my/',church:'/ekodichurch/my/',ekodimission:'/ekodimission/my/',mission:'/ekodimission/my/',cgma:'/cgma/my/',invest:'/invest/my/',singles:'/singles/my/',gongbang:'/gongbang/my/',mokdaehumun:'/mokdaehumun/my'};
// SITE-MYPAGE-PERSONAL-001 (2026-12-19): 허브·통합·모듈·전문기능 사이트는 사이트 마이페이지가 없다 — 이름은 통합 계정 화면(/my/)으로.
// 서버 목록(site-member-menu.js SITE_MYPAGE_EXCLUDED)의 사본이며 test/site-mypage-personal.test.mjs 가 같은지 확인한다.
const NO_MYPAGE=new Set(['hub','my','space','homepage','promotion','cmpmyi','business-coop','cheonggye','stores','org','community','local-commerce','delivery','notifications','sosik','ai','modu-ai','bible','books','ekodibooks','publishing','journal','author','edu','education','learn','research','life','work','office','energy','insurance','invest','money','pay','ekodipay','trade','business','management','support','messenger','mail','live','video','meet','cloud','media','social','stats','trend','history','policy','pillars','cabinet','proposal','print','mall','ekodimall','shop','funding','experience','travel','volunteer','developer','qtin','gongbang','marketing']);
function siteMyHref(access){
  const first=(location.pathname.split('/').filter(Boolean)[0]||'').toLowerCase();
  if(!siteSubject())return '/my/';
  // 자체 마이페이지 화면이 확인된 사이트는 그 화면을 먼저 쓴다(서버 배포 시점과 무관하게 같은 주소).
  if(access?.canManage===true&&NO_MYPAGE.has(first)&&/^\/[a-z0-9-]+\/(?:my\/\?|\?view=my&)tab=site$/.test(access.adminUrl))return access.adminUrl;
  if(OWN_MY[first])return OWN_MY[first];
  if(NO_MYPAGE.has(first))return '/my/';
  const server=typeof access?.myUrl==='string'&&access.myUrl.startsWith('/')&&!access.myUrl.startsWith('//')?access.myUrl:'';
  // 끝에 / 없는 주소가 정식인 사이트(site-member-menu.js NO_TRAILING_SLASH 와 같은 목록).
  return server||(['stats','trend','history','hub','trade','promotion'].includes(first)?'/'+first+'?view=my':'/'+first+'/?view=my');
}
function ensureSiteMypage(){
  const parts=location.pathname.split('/').filter(Boolean);
  if(NO_MYPAGE.has(String(parts[0]||'').toLowerCase())&&new URLSearchParams(location.search).get('tab')!=='site')return;
  const mine=(parts.length===2&&/^(?:my|mypage)$/i.test(parts[1]))||new URLSearchParams(location.search).get('view')==='my';
  if(!mine||!siteSubject()||document.querySelector('script[src^="/shell/site-mypage.js"]'))return;
  const sc=document.createElement('script');sc.src='/shell/site-mypage.js';sc.defer=true;sc.dataset.ekodiSiteMypageScript='header';(document.body||document.documentElement).append(sc);
}
function actionLink(text,href,kind){
  const link=document.createElement('a');
  link.textContent=text;link.href=href;link.className='ekodi-unified-auth__link';link.dataset.ekodiAuthAction=kind;
  return link;
}
// HEADER-NAME-MYPAGE-001 (2026-12-23 소유자 지시): 로그인하면 이름이 곧 마이페이지 링크이고, 머리글의 별도 「마이페이지」 링크는 두지 않는다.
// 머리글이 이미 가진 마이페이지 링크(예: 마을 마이페이지)는 그 주소를 이름이 이어받고 링크는 숨긴다(로그아웃하면 다시 보인다).
const MY_LABELS=new Set(['마이페이지','My page','My Page','My EKODI']);
function ownMyLinks(header,node){
  return [...header.querySelectorAll('a[href]')].filter(link=>{
    if(node.contains(link)||!(MY_LABELS.has(String(link.textContent||'').replace(/\s+/g,' ').trim())||link.matches('[data-ekodi-home-login="signed-in"]')))return false;
    try{const url=new URL(link.href,location.href);return url.origin===location.origin&&(/\/(?:my|mypage)\/?$/.test(url.pathname)||url.searchParams.get('view')==='my');}catch{return false}
  });
}
function paint(){
  scheduled=false;
  const header=activeUserHeader();
  if(!header)return;
  const container=header.querySelector('[data-ekodi-header-actions],.header-actions,.nav-actions,.top-actions')||header.querySelector('nav')||header;
  let node=header.querySelector('[data-ekodi-unified-auth]');
  if(!node){
    node=document.createElement('span');
    node.className='ekodi-unified-auth';
    node.dataset.ekodiUnifiedAuth='v1';
    container.append(node);
  }
  // SITE-HEADER-ORDER-001 (2026-12-20 소유자 지시): 메인메뉴 오른쪽은 「언어선택 · 이름(→마이페이지) · 로그아웃」 순서.
  const languageControl=header.querySelector('[data-ekodi-language-control],[data-mission-language-control]');
  if(languageControl&&languageControl.nextElementSibling!==node&&languageControl.parentElement)languageControl.insertAdjacentElement('afterend',node);
  // 사이트가 자체 계정 표시(이름·마이페이지·로그아웃)를 이미 그리면 같은 것을 한 번 더 그리지 않는다(마이페이지 중복 제거).
  if(header.querySelector('[data-ekodi-page-account]')){
    const session=canonicalSession();
    try{if(session&&siteAccess(session).platformAdmin===true)document.documentElement.setAttribute('data-ekodi-operator','platform');else document.documentElement.removeAttribute('data-ekodi-operator');}catch{}
    if(node.dataset.ekodiIdentityKey!=='page-account'){node.replaceChildren();node.dataset.ekodiIdentityKey='page-account';}
    node.hidden=true;
    return;
  }
  const session=canonicalSession();
  const id=String(session?.user?.id||'');
  // EKODI-CAPTURE-ALLOW-002: 서버가 확인한 최고관리자는 어느 화면이든 업무 기록용 캡처·인쇄를 한다(소유자 요청 2026-12-04·12-12).
  // 화면 표시용 표지일 뿐 권한이 아니다 — 콘텐츠 보호층(content-guard)이 이 표지가 있으면 캡처 흐림·클립보드 덮어쓰기를 하지 않는다.
  try{if(session&&siteAccess(session).platformAdmin===true)document.documentElement.setAttribute('data-ekodi-operator','platform');else document.documentElement.removeAttribute('data-ekodi-operator');}catch{}
  if(!session){
    for(const own of header.querySelectorAll('[data-ekodi-hidden-by-session="1"]')){own.hidden=false;delete own.dataset.ekodiHiddenBySession;}
    // A page that already shows its own login entry (e.g. the homepage's login
    // button) must not get a second "로그인" next to it.
    if(header.querySelector('[data-ekodi-home-login],[data-ekodi-page-login]')){
      if(node.dataset.ekodiIdentityKey!=='page-owned'){node.replaceChildren();node.dataset.ekodiIdentityKey='page-owned';node.hidden=true;}
      return;
    }
    node.hidden=false;
    const guestKey='guest:'+(isEn()?'en':'ko');
    if(node.dataset.ekodiIdentityKey===guestKey)return;
    const link=document.createElement('a');
    link.textContent=T('로그인','Log in');link.className='ekodi-unified-auth__link';
    link.href=originalPageLogin();
    link.addEventListener('click',()=>{link.href=originalPageLogin();});
    node.replaceChildren(link);
    node.dataset.ekodiIdentityKey=guestKey;
    node.removeAttribute('title');
    return;
  }
  node.hidden=false;
  // AUTH-HEADER-CONSISTENCY-001: never show a page's own '로그인' next to this signed-in 로그아웃.
  // The homepage turns its button into My EKODI; any other page-owned login entry is hidden while signed in.
  try{window.EKODIHomepageAuthState?.refresh?.();}catch{}
  for(const own of header.querySelectorAll('[data-ekodi-page-login]')){if(!own.hidden){own.hidden=true;own.dataset.ekodiHiddenBySession='1';}}
  const ownMy=ownMyLinks(header,node);
  for(const own of ownMy){if(own.dataset.ekodiHiddenBySession!=='1'){own.hidden=true;own.dataset.ekodiHiddenBySession='1';}}
  const cached=displayCache.get(id);
  if(cached&&cached.until<=Date.now())displayCache.delete(id);
  const display=displayCache.get(id)?.name||localName(session);
  const access=siteAccess(session);
  const manageUrl=access.canManage===true&&typeof access.adminUrl==='string'&&access.adminUrl.startsWith('/')?access.adminUrl:'';
  const platformAdmin=access.platformAdmin===true;
  // ADMIN-SITE-SCOPED-001: 최고관리자도 개별 사이트에서는 그 사이트 관리자 메뉴로 관리한다 — 사이트 관리자 화면 안에서는 「최고관리자」 표지를 보인다(화면 표시용).
  const inSiteAdmin=platformAdmin&&isSiteAdminPath(location.pathname);
  try{if(inSiteAdmin)document.documentElement.setAttribute('data-ekodi-operator-context','site-admin');else document.documentElement.removeAttribute('data-ekodi-operator-context');}catch{}
  const ownMyUrl=ownMy.map(link=>{const url=new URL(link.href,location.href);return url.pathname+url.search;})[0];
  const myHref=ownMyUrl||siteMyHref(access);
  // MYPAGE-HEADER-SIMPLE-001 · HEADER-NAME-MYPAGE-001: 사이트 머리글에는 공통 메뉴와 「로그인」 또는 「사용자명(→마이페이지)」·「로그아웃」만 —
  // 개인 AI 칩 없음(personal-ai-switch 가 이 표지를 보고 사이트 머리글에는 달지 않는다).
  const siteHeader=Boolean(siteSubject())&&!inSiteAdmin;
  if(siteHeader){node.dataset.ekodiSiteHeader='1';for(const chip of document.querySelectorAll('[data-ekodi-personal-ai-chip]'))chip.remove();}else delete node.dataset.ekodiSiteHeader;
  const key='member:'+id+':'+display+':'+manageUrl+':'+myHref+':'+(platformAdmin?'p':'-')+(inSiteAdmin?'s':'-')+(siteHeader?'h':'-')+':'+(isEn()?'en':'ko');
  if(node.dataset.ekodiIdentityKey!==key){
    // 이름·사이트관리·전체관리·로그아웃을 모두 링크(a)로 그려, 각 사이트 헤더의 메뉴 글꼴과 크기를 똑같이 따른다.
    const label=document.createElement('a');
    label.href=myHref;label.dataset.ekodiAuthAction='my';
    label.className='ekodi-unified-auth__link ekodi-unified-auth__name';
    // 사람 이름은 사용자 내용이므로 번역하지 않는다. 표시할 이름이 전혀 없을 때만 「마이페이지」라고 쓴다.
    label.textContent=display?shortName(display):T('마이페이지','My page');
    if(display)label.dataset.ekodiUserContent='';
    label.title=(display?display+' · ':'')+T('마이페이지','My page');
    label.setAttribute('aria-label',T('로그인 계정 '+display+' · 마이페이지','Signed in as '+display+' · My page'));
    const parts=[label];
    if(inSiteAdmin){const mark=document.createElement('span');mark.className='ekodi-unified-auth__role';mark.dataset.ekodiOperatorMark='super-admin';mark.textContent=T('최고관리자','Super admin');mark.title=T('최고관리자로 이 사이트를 관리 중입니다','Managing this site as super admin');parts.push(mark);}
    // 사이트관리·플랫폼관리는 마이페이지 구분 탭에서 연다(SITE-MYPAGE-TABS-001). 사이트 밖(통합 화면)에서만 플랫폼관리를 헤더에 둔다(새 창, 2026-12-19).
    if(platformAdmin&&!siteSubject()){const pa=actionLink(T('플랫폼관리','Platform admin'),PLATFORM_ADMIN_ENTRY,'platform-admin');pa.target='_blank';pa.rel='noopener';parts.push(pa);}
    // 페이지에 자체 로그아웃이 이미 있으면 중복으로 넣지 않는다.
    const pageLogout=header.querySelector('[data-ekodi-page-logout]')||[...header.querySelectorAll('a,button')].some(item=>!node.contains(item)&&['로그아웃','Log out','Sign out'].includes(String(item.textContent||'').trim()));
    if(!pageLogout){
      const out=document.createElement('a');
      out.href='#ekodi-logout';out.setAttribute('role','button');
      out.textContent=T('로그아웃','Log out');out.className='ekodi-unified-auth__link ekodi-unified-auth__logout';out.dataset.ekodiAuthAction='logout';
      out.addEventListener('click',event=>{event.preventDefault();if(out.getAttribute('aria-disabled')==='true')return;out.setAttribute('aria-disabled','true');void logout(canonicalSession()||session);});
      parts.push(out);
    }
    node.replaceChildren(...parts);
    node.dataset.ekodiIdentityKey=key;
  }
  if(!displayCache.has(id)&&requestInFlight!==id){
    requestInFlight=id;
    fetch(PROFILE,{headers:{apikey:PUBLISHABLE,authorization:'Bearer '+session.access_token},cache:'no-store',credentials:'omit'})
      .then(async response=>response.ok?response.json():null)
      .then(data=>{
        const name=String(data?.profile?.display_name||'').replace(/\s+/g,' ').trim();
        displayCache.set(id,{name:name||localName(session),until:Date.now()+(name?CACHE_TTL:60_000)});
      })
      .catch(()=>{displayCache.set(id,{name:localName(session),until:Date.now()+60_000});})
      .finally(()=>{requestInFlight='';schedule();});
  }
}
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(paint);}
function installStyle(){
  // Shared user UI already includes the CSP-safe external CSS. Avoid the
  // runtime inline <style> that strict service pages consistently reject.
  if(document.querySelector('link[data-ekodi-user-ui-style],link[href*="/shell/user-ui-shell.css"]'))return;
  if(document.getElementById('ekodi-unified-auth-style'))return;
  const link=document.createElement('link');
  link.id='ekodi-unified-auth-style';
  link.rel='stylesheet';
  link.href='/shell/user-ui-shell.css';
  link.dataset.ekodiUserUiStyle='auth-external-csp-v1';
  (document.head||document.documentElement).append(link);
}
window.EKODIUnifiedUserAuth=Object.freeze({version:1,refresh:schedule});
window.addEventListener('ekodi:user-header-ready',schedule);
window.addEventListener('ekodi:auth-state',schedule);
window.addEventListener('storage',schedule);
window.addEventListener('focus',schedule);
window.addEventListener('pageshow',schedule);
window.addEventListener('popstate',schedule);
// AUTH-HEADER-REFRESH-12485: 같은 탭에서 로그인 토큰이 조용히 갱신되면 storage 이벤트가 오지 않는다.
// 만료 순간 「로그인」으로 그린 뒤 그대로 남지 않도록, 화면이 보일 때와 20초마다 다시 확인한다(바뀐 게 없으면 그리지 않음).
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')schedule();});
setInterval(()=>{if(document.visibilityState!=='hidden')schedule();},20000);
// 페이지가 언어를 바꾸면(<html lang> 변경) 헤더 계정 메뉴를 그 언어로 다시 그린다.
new MutationObserver(schedule).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{installStyle();ensureSiteMypage();schedule();},{once:true});
else {installStyle();ensureSiteMypage();schedule();}
})();
