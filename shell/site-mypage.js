(()=>{
'use strict';
// SITE-MYPAGE-TABS-001 (2026-12-19 소유자 지시)
// 에코디의 모든 사이트는 로그인하면 그 사이트의 마이페이지를 제공한다. 사이트 고정 메뉴 밖의 메뉴는 모두
// 로그인 계정의 권한에 따라 마이페이지 안의 구분 탭으로 들어간다:
//   [{사이트} 마이페이지 · 등급]  [사이트관리 — 그 사이트 관리 권한]  [플랫폼관리 ↗ — 최고관리자, 새 창]
// (2026-12-19 회장 결정: 「전체관리」 이름을 「플랫폼관리」로 바꾸고, 누르면 플랫폼 관리자 화면을 새 창으로 연다.)
// 탭을 누르면 바로 아래에 해당 내용이 열리고, 사이트 머리글·바닥글은 그대로 유지한다.
//  - 자체 마이페이지 화면(/{사이트}/my, /{사이트}/mypage)이 있으면 그 화면 맨 위에 탭을 붙이고, 첫 탭이 그 화면 본문이다.
//  - 없으면 그 사이트 주소에 ?view=my 를 붙여 연다: 같은 머리글·바닥글 안에서 본문 자리에 마이페이지를 보인다.
// 화면 표시용일 뿐 권한이 아니다. 메뉴는 서버(site-chrome/access?view=my)가 로그인 계정 권한으로 계산하고,
// 각 관리 화면·API는 서버에서 권한을 다시 확인한다.
// SITE-MYPAGE-PERSONAL-001 (2026-12-19 소유자 지시): 마이페이지 첫 화면은 링크 모음이 아니라 실제 내용(내 정보·내 참여 기록·
// 참여관리 요약)을 바로 보인다. 「사이트관리」는 그 사이트의 실제 관리 메뉴 이름을 탭으로 보이고 바로 아래에 화면을 연다.
// 허브·통합·모듈·전문기능 사이트는 사이트 마이페이지가 없다(아래 NO_MYPAGE — 서버 site-member-menu.js SITE_MYPAGE_EXCLUDED 사본).
if(window.__EKODI_SITE_MYPAGE_BOOTED)return;
window.__EKODI_SITE_MYPAGE_BOOTED=true;
const PROJECT='renzehysxirjilvdxacv';
const TOKEN_KEY=new RegExp('^sb-'+PROJECT+'-auth-token(?:\\.\\d+)?$');
const SITE_ACCESS='/workspace-api/v1/site-chrome/access';
const RESERVED=new Set(['my','auth','admin','api','shell','workspace-api','privacy','terms','checkin']);
const ALIASES={ekodichurch:'ekodi-church',church:'ekodi-church',ekodimission:'ekodimission',mission:'ekodimission',ekodibiz:'ekodi-biz',biz:'ekodi-biz',ekodilab:'ekodi-lab',cafe:'ekodi-cafe',lab:'ekodi-lab',cheonggye:'cheonggye-local','cheonggye-merchants':'cgma','cheonggye-merchant-association':'cgma'};
const NO_MYPAGE=new Set(['hub','my','space','homepage','promotion','cmpmyi','business-coop','cheonggye','stores','org','community','local-commerce','delivery','notifications','sosik','ai','modu-ai','bible','books','ekodibooks','publishing','journal','author','edu','education','learn','research','life','work','office','energy','insurance','invest','money','pay','ekodipay','trade','business','management','support','messenger','mail','live','video','meet','cloud','media','social','stats','trend','history','policy','pillars','cabinet','proposal','print','mall','ekodimall','shop','funding','experience','travel','volunteer','developer','qtin','gongbang','marketing']);
const TAB_ALIASES={my:'my',site:'site',admin:'site',platform:'platform'};

const parts=location.pathname.split('/').filter(Boolean).map(p=>p.toLowerCase());
const params=new URLSearchParams(location.search);
const first=parts[0]||'';
const ownPage=parts.length===2&&(parts[1]==='my'||parts[1]==='mypage')&&!RESERVED.has(first);
const viewMode=!ownPage&&params.get('view')==='my'&&Boolean(first)&&!RESERVED.has(first);
if(!ownPage&&!viewMode)return;
if(NO_MYPAGE.has(first)&&!(params.get('tab')==='site'&&((viewMode&&parts.length===1)||(ownPage&&first==='gongbang'))))return;
// 화면이 이미 같은 구조의 마이페이지 구분 탭을 갖고 있으면(예: 상인회 /cgma/my/ — 2026-12-19 마이페이지 통일) 공통 탭을 겹쳐 그리지 않는다.
if(document.querySelector('[data-ekodi-site-mypage-native]'))return;
const explicitSubject=String(document.documentElement.dataset.ekodiSiteSubject||document.body?.dataset?.ekodiSiteSubject||'').trim().toLowerCase();
const subject=/^[a-z0-9][a-z0-9-]{0,60}$/.test(explicitSubject)?explicitSubject:(first==='ekodibiz'&&parts[1]==='trade'?'ekodi-trade':ALIASES[first]||first);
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
// 스타일: 일부 사이트는 보안 설정(CSP style-src)이 외부 스타일 파일을 막는다(무역·목포노회 등 2026-12-19 실화면).
// 그래서 CSSOM(adoptedStyleSheets)으로 직접 붙인다 — CSP 와 무관하게 적용되고 네트워크 요청도 없다.
// 원본은 shell/site-mypage.css·shell/site-admin-hub.css 이며, 아래 사본과 같은지 test/site-mypage-tabs.test.mjs 가 확인한다.
const MYPAGE_CSS="/* SITE-MYPAGE-TABS-001 (2026-12-19): 모든 사이트 마이페이지 구분 탭 — [마이페이지] [사이트관리] [플랫폼관리 ↗(새 창)].\n   EKODI-MOBILE-COMPACT-001 준수: 좁은 여백, 한눈에 보이는 탭 버튼, 단어 단위 줄바꿈. 폭은 사이트 본문 폭을 따른다. */\n.ekodi-mypage{box-sizing:border-box;width:100%;max-width:var(--ekodi-content-width,var(--content-width,1120px));margin:12px auto;padding:0 12px;color:#172033;text-align:left}\n.ekodi-mypage[hidden],.ekodi-mypage [hidden]{display:none!important}\n.ekodi-mypage__tabs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px;padding:0 0 8px;border-bottom:2px solid #e4e9f1}\n.ekodi-mypage__tab{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:7px 14px;border:1px solid #d8e0ec;border-radius:10px;background:#fff;color:#344256;font:inherit;font-size:14px;font-weight:800;line-height:1.3;cursor:pointer;word-break:keep-all}\n.ekodi-mypage__tab:hover{background:#f2f6fc}\n.ekodi-mypage__tab[aria-selected=\"true\"]{border-color:#1f3c88;background:#1f3c88;color:#fff}\n.ekodi-mypage__tab:focus-visible,.ekodi-mypage__subtab:focus-visible,.ekodi-mypage__link:focus-visible,.ekodi-mypage__item:focus-visible{outline:3px solid #2563eb;outline-offset:2px}\n.ekodi-mypage__tab[data-ekodi-mypage-tab=\"platform\"]{border-color:#c9b6f2;color:#5b2ca0}\n.ekodi-mypage__tab[data-ekodi-mypage-tab=\"platform\"][aria-selected=\"true\"]{background:#5b2ca0;border-color:#5b2ca0;color:#fff}\n.ekodi-mypage__badge{display:inline-block;padding:1px 7px;border-radius:999px;background:#e8eefb;color:#1f3c88;font-size:12px;font-weight:800}\n.ekodi-mypage__tab[aria-selected=\"true\"] .ekodi-mypage__badge{background:rgba(255,255,255,.22);color:#fff}\n.ekodi-mypage__panel{padding:0}\n.ekodi-mypage__card{margin:0 0 10px;padding:14px;border:1px solid #d8e0ec;border-radius:12px;background:#fff}\n.ekodi-mypage__top{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:0 0 8px}\n.ekodi-mypage__title{margin:0 0 8px;font-size:17px;line-height:1.35;word-break:keep-all}\n.ekodi-mypage__top .ekodi-mypage__title{margin:0}\n.ekodi-mypage__note{margin:6px 0 0;color:#5b6678;font-size:12px;line-height:1.45;word-break:keep-all}\n.ekodi-mypage__facts{display:grid;grid-template-columns:max-content 1fr;gap:4px 12px;margin:0 0 10px;font-size:14px}\n.ekodi-mypage__facts dt{color:#5b6678;font-weight:700}\n.ekodi-mypage__facts dd{margin:0;word-break:break-all}\n.ekodi-mypage__links,.ekodi-mypage__subtabs{display:flex;flex-wrap:wrap;gap:6px}\n.ekodi-mypage__subtabs{margin:0 0 8px}\n.ekodi-mypage__subtab{min-height:36px;padding:6px 12px;border:1px solid #d8e0ec;border-radius:999px;background:#fff;color:#344256;font:inherit;font-size:13px;font-weight:700;cursor:pointer;word-break:keep-all}\n.ekodi-mypage__subtab[aria-selected=\"true\"]{border-color:#5b2ca0;background:#f4efff;color:#5b2ca0}\n.ekodi-mypage__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px}\n.ekodi-mypage__link,.ekodi-mypage__item{display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:7px 12px;border:1px solid #d8e0ec;border-radius:9px;background:#fff;color:#1f3c88;font-size:13px;font-weight:700;line-height:1.3;text-align:center;text-decoration:none;word-break:keep-all}\n.ekodi-mypage__item{justify-content:flex-start;text-align:left}\n.ekodi-mypage__link:hover,.ekodi-mypage__item:hover{background:#eef4ff}\n.ekodi-mypage__link--primary{border-color:#1f3c88;background:#1f3c88;color:#fff}\n.ekodi-mypage__link--primary:hover{background:#18306d}\n.ekodi-mypage .ekodi-member-menu{margin:10px 0}\n.ekodi-mypage .ekodi-member-menu__tools{display:none!important}\n@media(max-width:620px){\n  .ekodi-mypage{margin:8px auto;padding:0 8px}\n  .ekodi-mypage__tabs{gap:4px;padding-bottom:6px}\n  .ekodi-mypage__tab{flex:1 1 auto;justify-content:center;min-height:44px;padding:6px 8px;font-size:13px}\n  .ekodi-mypage__card{padding:10px}\n  .ekodi-mypage__grid{grid-template-columns:1fr 1fr}\n  .ekodi-mypage__item,.ekodi-mypage__link{min-height:44px;padding:6px 8px}\n}\n.ekodi-mypage__tab--window{background:#f4f6fa}\n@media(max-width:620px){.ekodi-mypage__tab--window{margin-left:0}}\n\n/* SITE-MYPAGE-PERSONAL-001 (2026-12-19): 첫 화면 실제 내용(내 정보·내 참여 기록·참여관리 요약)과 휴대폰 한 줄 탭. */\n.ekodi-mypage__more{margin-left:auto;color:#1f3c88;font-size:13px;font-weight:700;text-decoration:none;word-break:keep-all}\n.ekodi-mypage__more:hover{text-decoration:underline}\nbutton.ekodi-mypage__more{min-height:34px;padding:5px 11px;border:1px solid #1f3c88;border-radius:8px;background:#fff;font:inherit;font-size:13px;font-weight:800;cursor:pointer}\nbutton.ekodi-mypage__more:hover{background:#eef4ff;text-decoration:none}\n.ekodi-mypage__summary{margin:0 0 6px;color:#1f3c88;font-size:14px;font-weight:800;word-break:keep-all}\n.ekodi-mypage__sub{margin:10px 0 4px;color:#5b6678;font-size:13px;font-weight:800}\n.ekodi-mypage__list{margin:0;padding:0;list-style:none;border-top:1px solid #eef1f6}\n.ekodi-mypage__list li{display:grid;grid-template-columns:minmax(0,10em) minmax(0,1fr) auto;align-items:center;gap:2px 10px;padding:7px 2px;border-bottom:1px solid #eef1f6;font-size:13.5px;line-height:1.4}\n.ekodi-mypage__list li.ekodi-mypage__empty{display:block;color:#5b6678;font-size:13px}\n.ekodi-mypage__when{color:#5b6678;font-variant-numeric:tabular-nums;white-space:nowrap}\n.ekodi-mypage__what{min-width:0;font-weight:700;word-break:keep-all;overflow-wrap:anywhere}\n.ekodi-mypage__state{padding:1px 8px;border-radius:999px;background:#eef4ff;color:#1f3c88;font-size:12px;font-weight:800;white-space:nowrap}\n.ekodi-mypage__state[data-state=\"pending\"]{background:#fff4dc;color:#8a5300}\n.ekodi-mypage__state[data-state=\"absent\"]{background:#fdecec;color:#a12626}\n@media(max-width:620px){\n  .ekodi-mypage__tabs{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}\n  .ekodi-mypage__tabs::-webkit-scrollbar{display:none}\n  .ekodi-mypage__tab{flex:0 1 auto;min-width:0;padding:6px 7px;font-size:12.5px;white-space:nowrap;gap:4px}\n  .ekodi-mypage__tab[data-ekodi-mypage-tab=\"my\"]{flex:1 1 auto}\n  .ekodi-mypage__tab-site{display:none}\n  .ekodi-mypage__badge{padding:1px 5px;font-size:10.5px}\n  .ekodi-mypage__list li{grid-template-columns:minmax(0,1fr) auto}\n  .ekodi-mypage__when{grid-column:1/-1;font-size:12px}\n}\n\n/* SITE-MYPAGE-MEMBERS-001 (2026-12-19): 회원 공간 탭 — [내 정보] [회원 정보·공개 설정] [동문 명단] … 누르면 바로 아래에 보인다. */\n.ekodi-mypage__subtab:hover{background:#f6f2ff}\n.ekodi-mypage__member-frame{display:block;width:100%;min-height:120px;border:0;background:transparent;color-scheme:normal}\n@media(max-width:620px){\n  .ekodi-mypage__subtabs{gap:4px}\n  .ekodi-mypage__subtab{min-height:38px;padding:5px 10px;font-size:12.5px}\n}\n.ekodi-mypage__extras:empty{display:none}\n.ekodi-mypage__extras{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 0}\n.ekodi-mypage__extras a{display:inline-flex;align-items:center;min-height:36px;padding:6px 12px;border:1px solid #d8e0ec;border-radius:999px;background:#fff;color:#1f3c88;font-size:13px;font-weight:700;text-decoration:none}\n";
const HUB_CSS="/* SITE-ADMIN-HUB-001: 마이페이지 「관리」 탭의 사이트관리 메뉴 (EKODI-MOBILE-COMPACT-001: 좁은 여백·탭 버튼·단어 단위 줄바꿈) */\n.ekodi-admin-hub{display:grid;gap:8px;margin:4px 0 0;text-align:left;color:#172033}\n.ekodi-admin-hub[hidden]{display:none!important}\n.ekodi-admin-hub__top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 12px}\n.ekodi-admin-hub__title{font-size:16px;font-weight:800;word-break:keep-all}\n.ekodi-admin-hub__platform{color:#5b2ca0;font-size:13px;font-weight:700;text-decoration:none;word-break:keep-all}\n.ekodi-admin-hub__groups,.ekodi-admin-hub__items{display:flex;flex-wrap:wrap;gap:6px}\n.ekodi-admin-hub__items[hidden]{display:none!important}\n.ekodi-admin-hub__group,.ekodi-admin-hub__item{display:inline-flex;align-items:center;justify-content:center;min-height:38px;padding:6px 12px;border:1px solid #d4dbe6;border-radius:10px;background:#fff;color:#22324a;font:inherit;font-size:13px;font-weight:750;line-height:1.25;cursor:pointer;word-break:keep-all}\n.ekodi-admin-hub__group[aria-selected=\"true\"]{background:#1f3c88;border-color:#1f3c88;color:#fff}\n.ekodi-admin-hub__items{padding:6px;border-radius:10px;background:#f2f5fa}\n.ekodi-admin-hub__item{min-height:34px;padding:5px 10px;font-size:12.5px;background:#fff}\n.ekodi-admin-hub__item[aria-selected=\"true\"]{border-color:#1f3c88;color:#1f3c88;box-shadow:inset 0 -2px 0 #1f3c88}\n.ekodi-admin-hub__group:focus-visible,.ekodi-admin-hub__item:focus-visible{outline:3px solid #2563eb;outline-offset:2px}\n.ekodi-admin-hub__frame{display:block;width:100%;min-height:520px;height:720px;border:1px solid #e1e6ee;border-radius:12px;background:#fff}\n.ekodi-admin-hub__frame[hidden]{display:none!important}\n.ekodi-admin-hub__note{margin:0;color:#667085;font-size:12px;word-break:keep-all}\n@media(max-width:620px){.ekodi-admin-hub{gap:6px}.ekodi-admin-hub__group{flex:1 1 calc(33% - 6px);min-height:42px;padding:6px 6px}.ekodi-admin-hub__item{flex:1 1 calc(50% - 6px);min-height:40px}.ekodi-admin-hub__frame{border-radius:8px;min-height:480px}}\n";
function ensureStyle(){
  if(window.__EKODI_SITE_MYPAGE_STYLED)return;window.__EKODI_SITE_MYPAGE_STYLED=true;
  try{
    if('adoptedStyleSheets' in document&&typeof CSSStyleSheet==='function'&&'replaceSync' in CSSStyleSheet.prototype){
      const sheets=[MYPAGE_CSS,HUB_CSS].map(text=>{const sheet=new CSSStyleSheet();sheet.replaceSync(text);return sheet;});
      document.adoptedStyleSheets=[...document.adoptedStyleSheets,...sheets];
      return;
    }
  }catch{}
  const css=document.createElement('link');css.rel='stylesheet';css.href='/shell/site-mypage.css?v=20261219-6';css.dataset.ekodiSiteMypageStyle='v1';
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
const SKIP_TAGS=['HEADER','FOOTER','SCRIPT','STYLE','LINK','NOSCRIPT','TEMPLATE'];
const keepNode=n=>SKIP_TAGS.includes(n.tagName)||n.matches('[data-ekodi-shell-root],[data-ekodi-user-header-root],[data-ekodi-user-header-fixed],[data-ekodi-site-mypage]');
function contentChildren(container,root){
  const inside=[...container.children].filter(n=>n!==root&&!keepNode(n)&&!n.querySelector('header,footer'));
  // ?view=my: 본문(main) 바깥, 머리글과 본문 사이에 있는 첫 화면 배너(목포노회 등)도 본문으로 보고 숨긴다. 메뉴(nav)는 머리글의 일부라 둔다.
  // 단, 본문 전용 탭(메일 계정 선택 등)이라고 표시한 nav[data-ekodi-mypage-content] 는 본문과 함께 숨긴다.
  if(!viewMode||container.tagName!=='MAIN'||!container.parentElement)return inside;
  const before=[];for(let n=container.previousElementSibling;n;n=n.previousElementSibling){if(n.tagName==='HEADER'||n.querySelector('header'))break;if(!keepNode(n)&&(n.hasAttribute('data-ekodi-mypage-content')||(n.tagName!=='NAV'&&!n.querySelector('nav'))))before.push(n);}
  return [...before,...inside];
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
  for(const id of ['my','site','platform']){
    const b=el('button','ekodi-mypage__tab');b.type='button';b.id='ekodi-mypage-tab-'+id;b.dataset.ekodiMypageTab=id;
    if(id==='platform'){b.classList.add('ekodi-mypage__tab--window');b.setAttribute('aria-haspopup','false');}
    else{b.setAttribute('role','tab');b.setAttribute('aria-controls','ekodi-mypage-panel-'+id);b.setAttribute('aria-selected','false');}
    if(id!=='my')setHidden(b,true);
    b.addEventListener('click',()=>id==='platform'?openPlatform():select(id,true));
    tabButtons[id]=b;tabs.append(b);
    const p=el('div','ekodi-mypage__panel');p.setAttribute('role','tabpanel');p.id='ekodi-mypage-panel-'+id;p.setAttribute('aria-labelledby',b.id);setHidden(p,true);p.dataset.ekodiMypagePanel=id;
    panels[id]=p;
  }
  root.append(tabs,panels.my,panels.site,panels.platform);
  tabs.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    const visible=[...tabs.querySelectorAll('[role="tab"]')].filter(b=>!b.hidden);const i=visible.indexOf(document.activeElement);if(i<0)return;
    e.preventDefault();const next=e.key==='Home'?visible[0]:e.key==='End'?visible[visible.length-1]:visible[(i+(e.key==='ArrowRight'?1:visible.length-1))%visible.length];
    next.focus();select(next.dataset.ekodiMypageTab,true);
  });
  state={container,tabs,panels,tabButtons,current:''};
}
function openPlatform(){try{window.open(platformAuth('/admin/'),'_blank','noopener');}catch{location.href=platformAuth('/admin/');}}
function select(id,user){
  if(!state)return;
  if(id==='platform'||state.tabButtons[id]?.hidden)id='my';
  state.current=id;
  for(const [key,b] of Object.entries(state.tabButtons)){if(key==='platform')continue;b.setAttribute('aria-selected',String(key===id));b.tabIndex=key===id?0:-1;}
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

// 날짜·시각은 한국 시간으로 보인다.
function when(v){try{const d=new Date(v);if(Number.isNaN(d.getTime()))return '';return d.toLocaleString(isEn()?'en-US':'ko-KR',{month:'numeric',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Seoul'});}catch{return '';}}
function day(v){try{const d=new Date(v);if(Number.isNaN(d.getTime()))return '';return d.toLocaleDateString(isEn()?'en-US':'ko-KR',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Seoul'});}catch{return '';}}
// rows: [시각, 제목, 상태, 상태 구분값]
function rowList(rows,empty){
  const ul=el('ul','ekodi-mypage__list');
  if(!rows.length){ul.append(el('li','ekodi-mypage__empty',empty));return ul;}
  for(const [t,what,label,kind] of rows){
    const li=el('li');li.append(el('span','ekodi-mypage__when',t||'—'),el('span','ekodi-mypage__what',String(what||T('이름 없는 모임','Untitled'))));
    if(label){const st=el('span','ekodi-mypage__state',label);if(kind)st.dataset.state=kind;li.append(st);}
    ul.append(li);
  }
  return ul;
}
function cardHead(card,title,action){const top=el('div','ekodi-mypage__top');top.append(el('h2','ekodi-mypage__title',title));if(action)top.append(action);card.append(top);}
async function presence(tenant,query,token){
  try{const r=await fetch('/checkin/api?tenant='+encodeURIComponent(tenant)+query,{headers:{authorization:'Bearer '+token,accept:'application/json'},cache:'no-store',credentials:'omit'});
    return {status:r.status,data:r.ok?await r.json():null};}catch{return {status:0,data:null};}
}
const ATTEND={present:T('출석','Present'),late:T('지각','Late'),excused:T('공결','Excused'),absent:T('결석','Absent')};
const REQUEST={pending:T('승인 대기','Pending'),linked:T('승인됨','Approved'),discarded:T('반려','Declined')};
// 「사이트관리」 탭의 특정 메뉴(예: 참여관리)를 바로 연다.
function openSiteItem(key){
  if(!state||state.tabButtons.site.hidden)return;
  try{const next=new URL(location.href);next.searchParams.set('admin',key);history.replaceState(history.state,'',next.pathname+next.search+next.hash);}catch{}
  select('site',true);
  const hub=state.panels.site.querySelector('[data-ekodi-site-admin-hub]');
  try{hub?.__ekodiHubOpenKey?.(key);}catch{}
  try{root.scrollIntoView({block:'start',behavior:'smooth'});}catch{}
}
// 내 참여 기록(모든 회원)·참여관리 요약(그 사이트 관리자·최고관리자). 숫자와 목록은 서버(Presence)가 로그인 계정 권한으로만 계산한다.
async function renderParticipation(host,part,s,manager){
  const token=s.access_token;
  const [mine,over]=await Promise.all([presence(part.tenant,'&mine=1',token),manager?presence(part.tenant,'&overview=1',token):Promise.resolve({status:0,data:null})]);
  if(!host.isConnected)return;
  host.replaceChildren();
  const year=new Date().getFullYear();
  const card=el('section','ekodi-mypage__card');card.dataset.ekodiMypageCard='participation';
  cardHead(card,T('내 참여 기록','My participation'),link(T('QR로 출석하기','Check in with QR'),'/checkin?site='+encodeURIComponent(part.site),'ekodi-mypage__more'));
  if(mine.status===200&&mine.data){
    const a=Array.isArray(mine.data.attendances)?mine.data.attendances:[];
    const r=Array.isArray(mine.data.requests)?mine.data.requests:[];
    const pending=r.filter(x=>x?.state==='pending');
    card.append(el('p','ekodi-mypage__summary',T(year+'년 참여 '+a.filter(x=>new Date(x.starts_at).getFullYear()===year).length+'회 · 승인 대기 '+pending.length+'건',year+': '+a.filter(x=>new Date(x.starts_at).getFullYear()===year).length+' attended · '+pending.length+' pending')));
    if(pending.length){card.append(el('h3','ekodi-mypage__sub',T('승인 대기','Waiting for approval')));card.append(rowList(pending.slice(0,5).map(x=>[when(x.at),x.title,REQUEST.pending,'pending']),''));}
    card.append(el('h3','ekodi-mypage__sub',T('최근 참여','Recent')));
    card.append(rowList(a.slice(0,8).map(x=>[when(x.starts_at),x.title,ATTEND[x.status]||String(x.status||''),x.status]),T('아직 승인된 참여 기록이 없습니다. 모임에서 QR로 출석하면 관리자 승인 후 여기에 쌓입니다.','No approved attendance yet.')));
  }else card.append(el('p','ekodi-mypage__note',mine.status===401?T('로그인이 만료되었습니다. 다시 로그인하면 참여 기록이 보입니다.','Your session expired. Sign in again to see your records.'):T('참여 기록을 지금 불러오지 못했습니다. 잠시 후 다시 열어 주세요.','Could not load your records right now.')));
  host.append(card);
  if(!manager||over.status!==200||!over.data)return;
  const open=Array.isArray(over.data.open)?over.data.open:[];
  const recent=(Array.isArray(over.data.recent)?over.data.recent:[]).filter(x=>!open.some(o=>o.id===x.id));
  const m=el('section','ekodi-mypage__card');m.dataset.ekodiMypageCard='participation-manage';
  let action=null;
  if(state&&!state.tabButtons.site.hidden){action=el('button','ekodi-mypage__more',T('참여관리 열기','Open attendance'));action.type='button';action.addEventListener('click',()=>openSiteItem('checkin'));}
  cardHead(m,T('참여관리 요약','Attendance overview'),action);
  m.append(el('p','ekodi-mypage__summary',T('열린 모임 '+open.length+'개 · 승인 대기 '+Number(over.data.pending_total||0)+'건',open.length+' open · '+Number(over.data.pending_total||0)+' pending')));
  const count=x=>T('출석 '+Number(x.attended||0)+'명'+(Number(x.pending||0)?' · 대기 '+Number(x.pending)+'건':''),Number(x.attended||0)+' in'+(Number(x.pending||0)?' · '+Number(x.pending)+' pending':''));
  m.append(el('h3','ekodi-mypage__sub',T('열린 모임','Open sessions')));
  m.append(rowList(open.slice(0,6).map(x=>[when(x.starts_at),x.title,count(x),Number(x.pending||0)?'pending':'']),T('지금 열린 모임이 없습니다.','No open sessions.')));
  if(recent.length){m.append(el('h3','ekodi-mypage__sub',T('최근 60일 모임','Last 60 days')));m.append(rowList(recent.slice(0,6).map(x=>[when(x.starts_at),x.title,count(x),'']),''));}
  host.append(m);
}
function renderMy(data,s){
  const panel=state.panels.my;panel.replaceChildren();
  // 사이트 소식지 모듈의 「내 소식지 설정」은 머리글이 아니라 마이페이지 안 이 자리에 들어온다(머리글은 사용자 화면과 같게).
  const letter=el('div','ekodi-mypage__extras');letter.dataset.ekodiNewsletterSlot='my';panel.append(letter);
  if(ownPage)return;
  const my=data?.myPage||{};
  // 회원 공간이 있는 사이트(경영동문회): 첫 화면 내용은 [내 정보] 탭에 담고, 회원 공간 영역을 탭으로 붙인다.
  const p=el('div','ekodi-mypage__home');p.dataset.ekodiMypageHome='';
  const u=s?.user||{};
  const card=el('section','ekodi-mypage__card');card.dataset.ekodiMypageCard='account';
  // 이름: 서버가 확인한 계정 이름 → 세션 정보 → 이메일 앞부분(실화면에서 '에코디 회원'으로만 보이던 문제 보완).
  const meta=u.user_metadata||{};
  const name=String(my.displayName||meta.display_name||meta.full_name||meta.name||meta.nickname||String(u.email||'').split('@')[0]||'').trim()||T('에코디 회원','EKODI member');
  cardHead(card,T('내 정보','My account'),link(T('계정·프로필 관리','Account & profile'),'/my/','ekodi-mypage__more'));
  const dl=el('dl','ekodi-mypage__facts');
  const fact=(k,v)=>{if(v)dl.append(el('dt','',k),el('dd','',v));};
  fact(T('이름','Name'),name);
  fact(T('계정','Account'),String(u.email||''));
  fact(T('이 사이트 등급','Role on this site'),String(my.roleLabel||T('회원','Member')));
  fact(T('가입일','Joined'),day(u.created_at));
  fact(T('최근 로그인','Last sign-in'),when(u.last_sign_in_at));
  card.append(dl);
  p.append(card);
  // 참여 모듈을 쓰는 사이트: 내 참여 기록(과 관리자는 참여관리 요약)을 첫 화면에 바로 보인다.
  const part=my.participation;
  if(part&&typeof part.tenant==='string'&&typeof part.site==='string'&&s?.access_token){
    const host=el('div','ekodi-mypage__participation');host.dataset.ekodiMypageParticipation=part.site;
    const wait=el('section','ekodi-mypage__card');wait.append(el('p','ekodi-mypage__note',T('참여 기록을 불러오는 중입니다…','Loading your records…')));host.append(wait);
    p.append(host);
    // MYPAGE-MEMBER-ONLY-001 (2026-12-20 소유자 지시): 마이페이지는 관리자라도 회원 화면만 — 참여관리 요약은 「사이트관리」 탭에서.
    renderParticipation(host,part,s,false).catch(()=>{});
  }
  const space=my.memberSpace;
  if(space&&typeof space.src==='string'&&safeHref(space.src)&&space.src.startsWith('/')&&Array.isArray(space.sections)&&space.sections.length)mountMemberSpace(panel,p,space);
  else panel.append(p);
  panel.append(letter);
}

// SITE-MYPAGE-MEMBERS-001 (2026-12-19 소유자 지시): 사이트 「회원 공간」을 마이페이지 안 탭으로. [내 정보] 옆에 회원 공간 영역
// (회원 정보·공개 설정, 동문 명단, 회원 관리, 회원 안내 …)이 탭으로 생기고, 누르면 바로 아래에 그 영역만 보인다. 회원 공간 화면은
// 같은 출처 프레임 하나로 한 번만 불러오고(데이터·권한 판단은 그 화면과 서버), 화면이 숨긴 영역(권한 없음)은 탭도 숨긴다.
const MANAGE_SECTIONS=new Set(['admin','manage','members-admin']);
function mountMemberSpace(panel,home,space){
  const bar=el('div','ekodi-mypage__subtabs');bar.setAttribute('role','tablist');bar.setAttribute('aria-label',T('마이페이지 메뉴','My page menu'));
  const wrap=el('div','ekodi-mypage__member');wrap.dataset.ekodiMypageMember='';
  const frame=document.createElement('iframe');
  frame.className='ekodi-mypage__member-frame';frame.title=String(space.label||T('회원 공간','Member space'));frame.setAttribute('scrolling','no');frame.src=space.src;
  wrap.append(frame);
  // MYPAGE-MEMBER-ONLY-001: 회원 관리(admin) 같은 관리 영역은 마이페이지 탭에 두지 않는다(사이트관리·플랫폼관리에서만).
  const tabs=[{key:'home',label:T('내 정보','My info')},...space.sections.filter(x=>x&&/^[a-z0-9-]{1,40}$/.test(String(x.key||''))&&!MANAGE_SECTIONS.has(String(x.key))).map(x=>({key:String(x.key),label:String(x.label||x.key)}))];
  const buttons=Object.create(null);
  for(const t of tabs){
    const b=el('button','ekodi-mypage__subtab',t.label);b.type='button';b.setAttribute('role','tab');b.dataset.ekodiMypageSubtab=t.key;
    if(t.key!=='home')setHidden(b,true);
    b.addEventListener('click',()=>show(t.key,false));
    b.addEventListener('keydown',e=>{if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;const on=tabs.filter(x=>!buttons[x.key].hidden);const i=on.findIndex(x=>x.key===active);const next=on[(i+(e.key==='ArrowRight'?1:-1)+on.length)%on.length];if(next){e.preventDefault();show(next.key,true);}});
    buttons[t.key]=b;bar.append(b);
  }
  panel.append(bar,home,wrap);
  let active='home';
  let wanted='';try{wanted=new URL(location.href).searchParams.get('member')||String(location.hash||'').replace(/^#(?:mb-)?/,'');}catch{}
  const doc=()=>{try{return frame.contentDocument;}catch{return null;}};
  const panes=key=>{const d=doc();return d?[...d.querySelectorAll('[data-ekodi-member-pane]')].filter(n=>n.dataset.ekodiMemberPane===key):[];};
  function fit(){const d=doc();if(!d||!d.body||wrap.hidden)return;const h=Math.ceil(d.body.getBoundingClientRect().height)+4;frame.style.height=Math.max(120,h)+'px';}
  function apply(){const d=doc();if(!d)return;for(const n of d.querySelectorAll('[data-ekodi-member-pane]'))n.toggleAttribute('data-ekodi-member-off',n.dataset.ekodiMemberPane!==active);}
  function show(key,focus){
    if(!buttons[key]||buttons[key].hidden)key='home';
    active=key;
    for(const t of tabs){const on=t.key===key;buttons[t.key].setAttribute('aria-selected',on?'true':'false');buttons[t.key].tabIndex=on?0:-1;}
    setHidden(home,key!=='home');setHidden(wrap,key==='home');
    apply();requestAnimationFrame(fit);
    try{const next=new URL(location.href);if(key==='home')next.searchParams.delete('member');else next.searchParams.set('member',key);history.replaceState(history.state,'',next.pathname+next.search+next.hash);}catch{}
    if(focus)buttons[key].focus();
  }
  function refresh(){
    const d=doc();if(!d||d.documentElement.dataset.ekodiMemberReady!=='1')return;
    for(const t of tabs)if(t.key!=='home')setHidden(buttons[t.key],!panes(t.key).some(n=>!n.hidden));
    if(wanted&&buttons[wanted]&&!buttons[wanted].hidden){const w=wanted;wanted='';show(w,false);return;}
    if(active!=='home'&&buttons[active].hidden)show('home',false);else{apply();fit();}
  }
  frame.addEventListener('load',()=>{
    const d=doc(),w=frame.contentWindow;if(!d||!w)return;
    w.addEventListener('ekodi:member-space-ready',refresh);
    try{new w.MutationObserver(refresh).observe(d.documentElement,{subtree:true,attributes:true,attributeFilter:['hidden','data-ekodi-member-ready']});}catch{}
    try{new w.ResizeObserver(fit).observe(d.body);}catch{}
    refresh();
  });
  show('home',false);
}
// 플랫폼관리: 최고관리자에게만 보이고, 누르면 플랫폼 관리자 화면(최고관리자 인증을 이어받아)을 새 창으로 연다.
function renderPlatform(data){
  state.panels.platform.replaceChildren();
  setHidden(state.tabButtons.platform,data?.platformAdmin!==true);
}
function renderSite(data){
  const has=Boolean(data?.adminHub)||data?.canManage===true||data?.platformAdmin===true;
  setHidden(state.tabButtons.site,!has);
  // 사이트 마이페이지가 없는 모듈(메일 등)의 사이트관리 화면에는 내용 없는 「마이페이지」 탭을 두지 않는다.
  if(viewMode&&NO_MYPAGE.has(first))setHidden(state.tabButtons.my,has);
  if(!has)return;
  let host=adoptPageAdminHub();
  if(!host){host=el('section','ekodi-admin-hub');host.dataset.ekodiSiteAdminHub=subject;state.panels.site.append(host);}
  loadScript('/shell/site-admin-hub.js?v=20261221-1','adminHub');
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
  const b=state.tabButtons.my;const name=el('span','ekodi-mypage__tab-name');
  // 휴대폰에서는 세 버튼이 한 줄에 들어가도록 사이트 이름을 숨기고 「마이페이지 · 등급」만 보인다(CSS).
  if(site)name.append(el('span','ekodi-mypage__tab-site',site+' '));
  name.append(T('마이페이지','My page'));
  // 등급 배지는 로그인해 서버가 확인한 뒤에만 보인다.
  // 2026-12-19 회장 요청: 마이페이지 버튼에는 등급 문구를 붙이지 않는다(등급은 마이페이지 본문 「이 사이트 등급」에 보인다).
  b.replaceChildren(name);b.setAttribute('aria-label',(site?site+' ':'')+T('마이페이지','My page')+(data?' · '+role:''));
  state.tabButtons.platform.textContent=T('플랫폼관리','Platform admin')+' ↗';state.tabButtons.platform.setAttribute('aria-label',T('플랫폼관리 (새 창)','Platform admin (new window)'));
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
window.EKODISiteMypage=Object.freeze({version:'2026-12-19.v3',select:id=>select(TAB_ALIASES[id]||'my',true),refresh:()=>{lastKey='';run();}});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run();
window.addEventListener('storage',e=>{if(!e.key||TOKEN_KEY.test(e.key)){lastKey='';run();}});
window.addEventListener('ekodi:auth-state',e=>{if(e?.detail?.source==='site-mypage')return;lastKey='';run();});
})();
