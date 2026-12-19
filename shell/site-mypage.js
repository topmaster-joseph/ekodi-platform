(()=>{
'use strict';
// SITE-MYPAGE-TABS-001 (2026-12-19 소유자 지시)
// 에코디의 모든 사이트는 로그인하면 그 사이트의 마이페이지를 제공한다. 사이트 고정 메뉴 밖의 메뉴는 모두
// 로그인 계정의 권한에 따라 마이페이지 안의 구분 탭으로 들어간다:
//   [{사이트} 마이페이지 · 등급]  [전체관리 — 최고관리자]  [사이트관리 — 그 사이트 관리 권한]
// 탭을 누르면 바로 아래에 해당 내용이 열리고, 사이트 머리글·바닥글은 그대로 유지한다.
//  - 자체 마이페이지 화면(/{사이트}/my, /{사이트}/mypage)이 있으면 그 화면 맨 위에 탭을 붙이고, 첫 탭이 그 화면 본문이다.
//  - 없으면 그 사이트 주소에 ?view=my 를 붙여 연다: 같은 머리글·바닥글 안에서 본문 자리에 마이페이지를 보인다.
// 화면 표시용일 뿐 권한이 아니다. 메뉴는 서버(site-chrome/access?view=my)가 로그인 계정 권한으로 계산하고,
// 각 관리 화면·API는 서버에서 권한을 다시 확인한다.
if(window.__EKODI_SITE_MYPAGE_BOOTED)return;
window.__EKODI_SITE_MYPAGE_BOOTED=true;
const PROJECT='renzehysxirjilvdxacv';
const TOKEN_KEY=new RegExp('^sb-'+PROJECT+'-auth-token(?:\\.\\d+)?$');
const SITE_ACCESS='/workspace-api/v1/site-chrome/access';
const RESERVED=new Set(['my','auth','admin','api','shell','workspace-api','privacy','terms','checkin']);
const ALIASES={ekodichurch:'ekodi-church',church:'ekodi-church',ekodimission:'ekodimission',mission:'ekodimission',ekodibiz:'ekodi-biz',biz:'ekodi-biz',ekodilab:'ekodi-lab',lab:'ekodi-lab',cheonggye:'cheonggye-local','cheonggye-merchants':'cgma','cheonggye-merchant-association':'cgma'};
const MEMBER_MENU_SUBJECTS=new Set(['ekodi-church','ekodimission','cgma','ekodi-biz','mnubiz','jubilee','open']);
const TAB_ALIASES={my:'my',site:'site',admin:'site',platform:'platform'};

const parts=location.pathname.split('/').filter(Boolean).map(p=>p.toLowerCase());
const params=new URLSearchParams(location.search);
const first=parts[0]||'';
const ownPage=parts.length===2&&(parts[1]==='my'||parts[1]==='mypage')&&!RESERVED.has(first);
const viewMode=!ownPage&&params.get('view')==='my'&&Boolean(first)&&!RESERVED.has(first);
if(!ownPage&&!viewMode)return;
const explicitSubject=String(document.documentElement.dataset.ekodiSiteSubject||document.body?.dataset?.ekodiSiteSubject||'').trim().toLowerCase();
const subject=/^[a-z0-9][a-z0-9-]{0,60}$/.test(explicitSubject)?explicitSubject:(ALIASES[first]||first);
if(!/^[a-z0-9][a-z0-9-]{0,60}$/.test(subject))return;

// 사이트 CSS가 button·section 에 display 를 정해도, 우리 스타일이 늦게 와도 숨김이 확실하도록 인라인으로도 숨긴다.
function setHidden(n,on){n.hidden=on;if(on)n.style.setProperty('display','none','important');else n.style.removeProperty('display');}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function link(text,href,cls){const a=el('a',cls||'ekodi-mypage__link',text);a.href=href;return a;}
const safeHref=h=>typeof h==='string'&&h.startsWith('/')&&!h.startsWith('//');
const isEn=()=>/^en(?:-|$)/i.test(document.documentElement.getAttribute('lang')||'');
const T=(ko,en)=>isEn()?en:ko;
function session(){
  if(location.origin!=='https://ekodi.kr'&&!window.__EKODI_SITE_MYPAGE_TEST)return null;
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)||'';if(!TOKEN_KEY.test(key))continue;
      const raw=JSON.parse(localStorage.getItem(key)||'null');const s=raw?.currentSession||raw?.session||raw;
      if(s?.access_token&&s?.user?.id&&Number(s.expires_at||0)*1000>Date.now()+15000)return s;
    }
  }catch{}
  return null;
}
function platformAuth(path){return '/auth/?site=admin&direct=1&return_to='+encodeURIComponent('https://ekodi.kr'+(safeHref(path)?path:'/admin/'));}
// 로그인 화면의 사이트 구분은 공통 헤더(/shell/unified-user-auth.js loginSite)와 같은 규칙을 쓴다.
const LOGIN_SITE={ekodichurch:'church',ekodimission:'mission',ekodibiz:'biz',ekodimall:'mall',seonammedi:'seonammedi',cgma:'cgma'};
function loginHref(){const u=new URL('https://ekodi.kr/auth/');u.searchParams.set('site',LOGIN_SITE[first]||first||'portal');u.searchParams.set('return_to',location.origin+location.pathname+location.search);return u.pathname+u.search;}
function ensureStyle(){
  if(document.querySelector('link[data-ekodi-site-mypage-style]'))return;
  const css=document.createElement('link');css.rel='stylesheet';css.href='/shell/site-mypage.css?v=20261219-1';css.dataset.ekodiSiteMypageStyle='v1';
  (document.head||document.documentElement).append(css);
  if(!document.querySelector('link[href^="/shell/site-admin-hub.css"]')){const hub=document.createElement('link');hub.rel='stylesheet';hub.href='/shell/site-admin-hub.css?v=20261219-1';hub.dataset.ekodiSiteMypageStyle='hub';(document.head||document.documentElement).append(hub);}
}
// 사이트 이름(실화면 2026-12-19 확인): og:site_name 은 모든 사이트가 'EKODI' 라 쓸 수 없다.
// ① 사이트명 표지(data-ekodi-header-site-name) ② 머리글 브랜드 강조 글자 ③ 문서 제목 중 사이트를 가리키는 부분 ④ 브랜드 링크 이름.
const GENERIC_NAME=/^(?:ekodi|에코디|홈|home)$/i;
function siteNameFallback(){
  const ok=v=>{const t=String(v||'').replace(/\s+/g,' ').trim();return t&&t.length<=20&&!GENERIC_NAME.test(t)?t:'';};
  const mark=ok(document.querySelector('header [data-ekodi-header-site-name],header [data-ekodi-site-name]')?.textContent);
  if(mark)return mark;
  const brands=[...document.querySelectorAll('header .brand,header .logo,header [class*="brand"]')];
  for(const b of brands){const t=ok(b.querySelector('strong,b')?.textContent);if(t)return t;}
  const parts=String(document.title||'').split(/\s+[|·–—-]\s+/).map(ok).filter(Boolean);
  const named=parts.find(t=>/에코디|EKODI\s\S/i.test(t));
  if(named)return named;
  for(const b of brands){const t=ok(String(b.getAttribute('aria-label')||'').replace(/\s*홈$/,''));if(t)return t;}
  return parts[0]||'';
}

// 머리글·바닥글은 그대로 두고 본문 자리만 바꾼다.
function frameParts(){
  const main=document.querySelector('main');
  const header=document.querySelector('body header');
  const container=main||(header?.parentElement)||document.body;
  return {main,header,container};
}
function contentChildren(container,root){
  return [...container.children].filter(n=>n!==root&&!['HEADER','FOOTER','SCRIPT','STYLE','LINK','NOSCRIPT','TEMPLATE'].includes(n.tagName)&&!n.querySelector('header,footer')&&!n.matches('[data-ekodi-shell-root],[data-ekodi-user-header-root],[data-ekodi-user-header-fixed]'));
}
// 사이트 CSS가 구획마다 display 를 정해 두면 hidden 속성만으로는 숨지 않는다(공방 실화면 2026-12-19) — 인라인 important 로 숨기고 그대로 되돌린다.
function showOriginal(container,root,show){
  for(const n of contentChildren(container,root)){
    if(show){if(n.dataset.ekodiMypageHidden==='1'){n.style.removeProperty('display');delete n.dataset.ekodiMypageHidden;}}
    else if(n.dataset.ekodiMypageHidden!=='1'&&getComputedStyle(n).display!=='none'){n.style.setProperty('display','none','important');n.dataset.ekodiMypageHidden='1';}
  }
}

let root=null,state=null,lastKey='';
function build(){
  const {main,header,container}=frameParts();
  root=el('section','ekodi-mypage');root.dataset.ekodiSiteMypage=subject;root.setAttribute('aria-label',T('마이페이지','My page'));
  if(main)main.prepend(root);else if(header)header.after(root);else document.body.prepend(root);
  const tabs=el('div','ekodi-mypage__tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label',T('마이페이지 구분','My page sections'));
  const panels={};
  const tabButtons={};
  for(const id of ['my','platform','site']){
    const b=el('button','ekodi-mypage__tab');b.type='button';b.setAttribute('role','tab');b.id='ekodi-mypage-tab-'+id;b.dataset.ekodiMypageTab=id;b.setAttribute('aria-controls','ekodi-mypage-panel-'+id);b.setAttribute('aria-selected','false');
    if(id!=='my')setHidden(b,true);
    b.addEventListener('click',()=>select(id,true));
    tabButtons[id]=b;tabs.append(b);
    const p=el('div','ekodi-mypage__panel');p.setAttribute('role','tabpanel');p.id='ekodi-mypage-panel-'+id;p.setAttribute('aria-labelledby',b.id);setHidden(p,true);p.dataset.ekodiMypagePanel=id;
    panels[id]=p;
  }
  root.append(tabs,panels.my,panels.platform,panels.site);
  tabs.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    const visible=[...tabs.querySelectorAll('[role="tab"]')].filter(b=>!b.hidden);const i=visible.indexOf(document.activeElement);if(i<0)return;
    e.preventDefault();const next=e.key==='Home'?visible[0]:e.key==='End'?visible[visible.length-1]:visible[(i+(e.key==='ArrowRight'?1:visible.length-1))%visible.length];
    next.focus();select(next.dataset.ekodiMypageTab,true);
  });
  state={container,tabs,panels,tabButtons,current:''};
}
function select(id,user){
  if(!state)return;
  if(state.tabButtons[id]?.hidden)id='my';
  state.current=id;
  for(const [key,b] of Object.entries(state.tabButtons)){b.setAttribute('aria-selected',String(key===id));b.tabIndex=key===id?0:-1;}
  for(const [key,p] of Object.entries(state.panels))setHidden(p,key!==id||(key==='my'&&ownPage));
  // 자체 마이페이지: 첫 탭은 그 화면 본문. 다른 탭을 고르면 본문을 잠시 숨겨 탭 바로 아래에 내용이 보이게 한다.
  if(ownPage){showOriginal(state.container,root,id==='my');if(id==='my'&&user)restorePageTab();}
  else showOriginal(state.container,root,false);
  if(user){
    try{const next=new URL(location.href);if(id==='my')next.searchParams.delete('tab');else next.searchParams.set('tab',id);if(id!=='site')next.searchParams.delete('admin');history.replaceState(history.state,'',next.pathname+next.search+next.hash);}catch{}
  }
  try{window.dispatchEvent(new CustomEvent('ekodi:site-mypage-tab',{detail:{subject,tab:id}}));}catch{}
}

// 교회·선교회 마이페이지처럼 화면 안에 「관리」 탭이 따로 있으면, 그 관리 메뉴(공통 모듈 /shell/site-admin-hub.js)를
// 「사이트관리」 탭 아래로 옮기고 화면 자체의 관리 탭은 숨긴다(같은 메뉴가 두 번 보이지 않게).
let pageAdminTab=null;
function adoptPageAdminHub(){
  const existing=document.querySelector('[data-ekodi-site-admin-hub]');
  if(!existing||existing.closest('[data-ekodi-site-mypage]'))return existing;
  const oldPanel=existing.closest('[role="tabpanel"]');
  pageAdminTab=(oldPanel?.id&&document.querySelector('[aria-controls="'+CSS.escape(oldPanel.id)+'"]'))||document.querySelector('[data-my-tab="admin"]');
  state.panels.site.append(existing);
  hidePageAdminTab();
  return existing;
}
function hidePageAdminTab(){if(pageAdminTab){pageAdminTab.hidden=true;pageAdminTab.dataset.ekodiMypageMoved='site';}}
function restorePageTab(){
  // 화면 자체에서 (이제 빈) 관리 탭이 골라져 있으면 그 화면의 첫 탭으로 돌린다.
  if(!pageAdminTab||pageAdminTab.getAttribute('aria-selected')!=='true')return;
  const list=pageAdminTab.closest('[role="tablist"]');const other=list&&[...list.querySelectorAll('[role="tab"],button')].find(b=>b!==pageAdminTab&&!b.hidden);
  if(other)other.click();
}
window.addEventListener('ekodi:site-admin-hub',()=>setTimeout(hidePageAdminTab,0));

function renderMy(data,s){
  const p=state.panels.my;p.replaceChildren();
  if(ownPage)return;
  const my=data?.myPage||{};
  const card=el('section','ekodi-mypage__card');
  const name=String(s?.user?.user_metadata?.display_name||s?.user?.user_metadata?.full_name||s?.user?.user_metadata?.name||'').trim()||T('에코디 회원','EKODI member');
  card.append(el('h2','ekodi-mypage__title',T('내 정보','My account')));
  const dl=el('dl','ekodi-mypage__facts');
  const fact=(k,v)=>{dl.append(el('dt','',k),el('dd','',v));};
  fact(T('이름','Name'),name);
  if(s?.user?.email)fact(T('계정','Account'),String(s.user.email));
  fact(T('이 사이트 등급','Role on this site'),String(my.roleLabel||T('회원','Member')));
  card.append(dl);
  const links=el('div','ekodi-mypage__links');
  links.append(link(T('내 계정·프로필 관리','Account & profile'),'/my/'));
  links.append(link(T('사이트 홈으로','Site home'),'/'+first+'/'));
  card.append(links);
  p.append(card);
  // 회원 전용메뉴·참여현황(등록된 사이트): 공통 모듈 /shell/site-member-menu.js 가 서버 권한으로 그린다.
  if(MEMBER_MENU_SUBJECTS.has(subject)){
    const host=el('section','ekodi-member-menu');host.dataset.ekodiSiteMemberMenu=subject;p.append(host);
    loadScript('/shell/site-member-menu.js','memberMenu');
  }
  const hint=el('p','ekodi-mypage__note',T('이 사이트에서 맡은 관리 메뉴는 위의 구분 탭에서 바로 엽니다.','Management menus for this site open from the tabs above.'));
  if(data?.adminHub||data?.platformMenu)p.append(hint);
}
function renderPlatform(data){
  const p=state.panels.platform;p.replaceChildren();
  const groups=(Array.isArray(data?.platformMenu)?data.platformMenu:[]).map(g=>({...g,items:(g.items||[]).filter(i=>safeHref(i.href))})).filter(g=>g.items.length);
  if(data?.platformAdmin!==true||!groups.length){setHidden(state.tabButtons.platform,true);return;}
  setHidden(state.tabButtons.platform,false);
  const top=el('div','ekodi-mypage__top');
  top.append(el('strong','ekodi-mypage__title',T('전체관리 · 최고관리자 전용','Platform admin · super admins only')));
  const home=link(T('전체관리 화면 열기 ↗','Open platform admin ↗'),platformAuth('/admin/'),'ekodi-mypage__link ekodi-mypage__link--primary');home.dataset.ekodiMypagePlatform='home';top.append(home);
  const bar=el('div','ekodi-mypage__subtabs');bar.setAttribute('role','tablist');bar.setAttribute('aria-label',T('전체관리 메뉴','Platform admin menu'));
  const list=el('div','ekodi-mypage__grid');
  const note=el('p','ekodi-mypage__note',T('최고관리자 화면은 최고관리자 인증을 이어받아 그 메뉴로 바로 열립니다.','The platform admin opens at that menu after super-admin sign-in.'));
  function show(g){
    for(const b of bar.children)b.setAttribute('aria-selected',String(b.dataset.ekodiPlatformGroup===g.id));
    list.replaceChildren(...g.items.map(i=>{const a=link(i.label,platformAuth(i.href),'ekodi-mypage__item');a.dataset.ekodiPlatformMenu=i.id;return a;}));
  }
  for(const g of groups){const b=el('button','ekodi-mypage__subtab',g.label);b.type='button';b.setAttribute('role','tab');b.dataset.ekodiPlatformGroup=g.id;b.setAttribute('aria-selected','false');b.addEventListener('click',()=>show(g));bar.append(b);}
  p.append(top,bar,list,note);show(groups[0]);
}
function renderSite(data){
  const has=Boolean(data?.adminHub)||data?.canManage===true||data?.platformAdmin===true;
  setHidden(state.tabButtons.site,!has);
  if(!has)return;
  let host=adoptPageAdminHub();
  if(!host){host=el('section','ekodi-admin-hub');host.dataset.ekodiSiteAdminHub=subject;state.panels.site.append(host);}
  loadScript('/shell/site-admin-hub.js?v=20261219-1','adminHub');
}
const loaded=new Set();
function loadScript(src,key){
  if(loaded.has(key))return;loaded.add(key);
  const base=src.split('?')[0];
  if(document.querySelector('script[src^="'+base+'"]')){try{window.dispatchEvent(new CustomEvent('ekodi:auth-state',{detail:{signedIn:true,source:'site-mypage'}}));}catch{}return;}
  const sc=document.createElement('script');sc.src=src;sc.defer=true;sc.dataset.ekodiSiteMypageScript=key;(document.body||document.documentElement).append(sc);
}
function labels(data){
  const my=data?.myPage||{};
  const site=String(my.label||'').trim()||siteNameFallback();
  const role=String(my.roleLabel||T('회원','Member'));
  const b=state.tabButtons.my;const name=el('span','ekodi-mypage__tab-name',(site?site+' ':'')+T('마이페이지','My page'));
  // 등급 배지는 로그인해 서버가 확인한 뒤에만 보인다.
  if(data){b.replaceChildren(name,el('span','ekodi-mypage__badge',role));b.setAttribute('aria-label',(site?site+' ':'')+T('마이페이지','My page')+' · '+role);}
  else{b.replaceChildren(name);b.setAttribute('aria-label',(site?site+' ':'')+T('마이페이지','My page'));}
  state.tabButtons.platform.textContent=T('전체관리','Platform admin');
  state.tabButtons.site.textContent=T('사이트관리','Site admin');
}
function signedOut(){
  if(!state)build();
  ensureStyle();
  for(const id of ['platform','site'])setHidden(state.tabButtons[id],true);
  labels(null);
  if(viewMode){
    const p=state.panels.my;p.replaceChildren();
    const card=el('section','ekodi-mypage__card');
    card.append(el('h2','ekodi-mypage__title',T('로그인이 필요합니다','Please sign in')),el('p','ekodi-mypage__note',T('로그인하면 이 사이트의 마이페이지와 권한에 맞는 메뉴가 여기에 보입니다.','Sign in to see your page and the menus your role allows.')));
    const l=el('div','ekodi-mypage__links');l.append(link(T('로그인','Sign in'),loginHref(),'ekodi-mypage__link ekodi-mypage__link--primary'));card.append(l);p.append(card);
    select('my',false);
  }else{setHidden(root,true);showOriginal(state.container,root,true);}
}
async function run(){
  const s=session();const key=(s?.user?.id||'-')+':'+subject;if(key===lastKey)return;lastKey=key;
  if(!s){signedOut();return;}
  if(!state)build();
  ensureStyle();setHidden(root,false);labels(null);
  let data=null;
  try{
    const r=await fetch(SITE_ACCESS+'?subject_key='+encodeURIComponent(subject)+'&view=my',{headers:{authorization:'Bearer '+s.access_token,accept:'application/json'},cache:'no-store',credentials:'omit'});
    data=r.ok?await r.json():null;
  }catch{lastKey='';}
  labels(data||{});renderMy(data,s);renderPlatform(data);renderSite(data);
  const wanted=TAB_ALIASES[String(params.get('tab')||'').toLowerCase()]||'my';
  select(wanted,false);
  try{window.dispatchEvent(new CustomEvent('ekodi:site-mypage',{detail:{subject,platform:!state.tabButtons.platform.hidden,site:!state.tabButtons.site.hidden,role:data?.myPage?.role||''}}));}catch{}
}
window.EKODISiteMypage=Object.freeze({version:'2026-12-19.v1',select:id=>select(TAB_ALIASES[id]||'my',true),refresh:()=>{lastKey='';run();}});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run();
window.addEventListener('storage',e=>{if(!e.key||TOKEN_KEY.test(e.key)){lastKey='';run();}});
window.addEventListener('ekodi:auth-state',e=>{if(e?.detail?.source==='site-mypage')return;lastKey='';run();});
})();
