import {renderBbqcgHeader,renderBbqcgFooter,bbqcgSharedChromeCss} from './bbqcg-shared-chrome.js';
import {groupStoreMenu,storeMenuGroupsCss} from './store-menu-groups.js';
import {renderStorePhotoMenu,storePhotoMenuCss,menuKey} from './store-photo-menu.js';
import {bbqMenuPhoto} from './bbq-menu-photos.js';
// HQ official photos stored same-origin (img.bbq.co.kr does not answer outside BBQ's own apps).
const bbqMenuImage=(item)=>bbqMenuPhoto(item);
const BBQ_MENU_ORDER=['치킨 · 후라이드','치킨 · 양념','치킨 · 구이','치킨 부위 변경','치킨','사이드','안주','음료','주류','소스'];
// 추천 · 인기 탭(2026-12-28 소유자 지시). 매장 판매 집계가 아니라 BBQ 본사 대표·인기 메뉴 중 매장이 파는 것만 고른 목록이다.
const BBQ_FEATURED_MENU=['황금올리브치킨','황양반(황금올리브+양념 반반)','황금올리브치킨 양념','뿜치킹','자메이카 통다리','황금알치즈볼'];
// Shared by the homepage and the QR order page. Names the store hides or no longer sells are skipped; no row is ever invented.
export function featuredBbqMenuGroup(groups){
  const soldByKey=new Map(groups.flatMap(group=>group.items).map(item=>[menuKey(item.name),item]));
  const items=BBQ_FEATURED_MENU.map(key=>soldByKey.get(menuKey(key))).filter(Boolean);
  return items.length?{label:'추천 · 인기',items,featured:true}:null;
}
// Customer-safe BBQ storefront projection. Store identity, access and data remain in EKODI store_user_sites.
export const BBQ_CG_SLUG = 'bbqcg';
const escapeHtml = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const official = 'https://bbq.co.kr/';
function verifiedHttps(url) {
  try { const parsed = new URL(String(url || '')); return parsed.protocol === 'https:' ? parsed.href : ''; } catch { return ''; }
}
function phoneLink(value) { const digits=String(value || '').replace(/[^0-9+]/g, ''); return digits.length >= 8 ? 'tel:' + digits : ''; }
function hoursLabel(value) {
  if (typeof value === 'string') return value.slice(0, 120);
  if (!value || typeof value !== 'object') return '';
  if (typeof value.display === 'string') return value.display.slice(0, 120);
  return '';
}
async function publicSnapshot(env, fetchImpl) {
  if (!env?.SUPABASE_URL || !env?.SUPABASE_PUBLISHABLE_KEY) return null;
  try {
    const response = await fetchImpl(new URL('/rest/v1/rpc/store_user_site_public_snapshot',env.SUPABASE_URL), {
      method:'POST', headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json'},
      body:JSON.stringify({p_slug:BBQ_CG_SLUG})
    });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}
const BBQ_PREMIUM_CSS=[
  ':root{--paper:#fbf7f0;--gold:#d9b26f;--gold-light:#f6ead3}body{background:var(--paper)}',
  '.hero{background:radial-gradient(circle at 78% 46%,rgba(217,178,111,.28),transparent 34%),linear-gradient(115deg,#0b0c26 0%,#14143d 52%,#231d5c 100%)}',
  '.hero:before{background:linear-gradient(90deg,rgba(11,12,38,.0),rgba(11,12,38,0))}',
  '.hero-plate{position:absolute;z-index:-1;right:max(5vw,calc((100% - 1300px)/2 + 20px));top:50%;width:min(360px,32vw);aspect-ratio:1;transform:translateY(-50%);border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.08),transparent 62%),conic-gradient(from 210deg,rgba(255,255,255,.03),rgba(217,178,111,.5),rgba(255,255,255,.05),rgba(217,178,111,.3),rgba(255,255,255,.03));box-shadow:0 40px 90px rgba(0,0,0,.4),inset 0 0 0 1px rgba(249,223,170,.35)}',
  '.hero-seal{display:grid;place-items:center;width:72%;aspect-ratio:1;border-radius:50%;border:1px solid rgba(249,223,170,.45);background:radial-gradient(circle,#1b1a4f,#0b0c26);text-align:center}.hero-seal b{font-size:clamp(44px,6vw,86px);font-weight:950;letter-spacing:-.06em;color:#f3d49b;line-height:.9}.hero-seal small{display:block;margin-top:8px;font-size:14px;font-weight:800;letter-spacing:.18em;color:#d8cfe9}',
  '.verified-menu .section-head h2 small{font-size:15px;color:#9a8a70;font-weight:750;letter-spacing:0}',
  '.hero-inner{min-height:0!important;padding-block:40px 34px!important}.hero-desc{font-size:16px!important;line-height:1.75!important;max-width:460px!important}.launch-note{margin-top:12px!important}',
  '.hero h1{text-shadow:0 6px 30px rgba(0,0,0,.35)}.hero .hero-desc{color:#ded9ea}',
  '.pm-menu{--pm-sticky-top:81px;--pm-sticky-top-mobile:111px;--pm-bg:#fbf7f0;--pm-gold:#b48a45;--pm-mono-a:#14143d;--pm-mono-b:#2c2470;--pm-mono-ink:#f3d49b}',
  '@media(max-width:720px){.pm-menu{--pm-sticky-top:111px}.hero-plate{right:-70px;top:auto;bottom:-60px;transform:none;width:300px;opacity:.55}.hero-inner{align-items:center}}',
  '@media(max-width:720px){.hero-plate{display:none!important}.hero-inner{padding-block:28px 24px!important}.hero h1{margin:8px 0 8px!important}.hero-desc{font-size:16px!important}}',
  '@media(max-width:560px){.verified-menu{width:calc(100vw - 8px);margin-left:calc(50% - 50vw + 4px);padding:14px 0 10px;border:0;border-radius:10px;box-shadow:none}.verified-menu>.section-head{padding:0 8px;margin-bottom:8px}}',
  '@media(max-width:560px){.hero-plate{width:240px;right:-60px;bottom:-40px}.photo-card img{height:128px;width:130px}}',
  // First screen kept short so the menu comes up sooner (owner request 2026-12-28).
  'body main#main{width:100%!important;margin-inline:0!important;padding-inline:0!important;max-width:none!important}',
  '.hero-inner{padding-block:28px 26px!important}.hero h1{margin:8px 0 6px!important}.hero .launch-note{margin-top:8px!important;padding:0;gap:4px 10px;border:0;background:none}.launch-note strong{font-size:14px}.actions{margin-top:16px}#menu{padding-block:28px}',
  '@media(max-width:720px){.hero:after{display:none}.hero-copy{width:100%}.hero-inner{padding-block:18px 18px!important}.hero h1{font-size:clamp(30px,8vw,46px)}.hero .hero-desc{margin-top:4px;font-size:15px!important}.actions{margin-top:12px;flex-wrap:nowrap}.stats{gap:0;padding-block:6px}.stat{gap:10px;padding:6px 4px;border:0;border-radius:0;background:none;box-shadow:none}.stat-icon{flex-basis:28px;width:28px;height:28px;border-radius:8px}.stat-icon svg{width:16px;height:16px}.stat>div{display:flex;align-items:baseline;gap:10px;min-width:0}.stat small{flex:0 0 52px;margin:0}#menu{padding-block:10px 28px}}',
  '@media(max-width:560px){.verified-menu>.section-head{flex-direction:row;align-items:flex-end}.verified-menu .section-kicker{display:none}.verified-menu .section-head h2{font-size:21px}.verified-menu .section-head>a{font-size:13px;padding-bottom:2px}}',
  '.qr-mini{grid-template-columns:130px minmax(0,1fr);padding:14px}.qr-visual{width:130px;height:130px}.qr-mini strong{font-size:17px}.qr-mini p{font-size:13px}.qr-open{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 18px;border-radius:12px;background:var(--navy);color:#fff;font-size:14px;font-weight:850}@media(max-width:560px){.qr-mini{grid-template-columns:104px minmax(0,1fr)}.qr-visual{width:104px;height:104px}}'
].join('');
export function bbqCheonggyeCss() {
  return new Response("\n:root{color-scheme:light;--ink:#191a3e;--muted:#667087;--navy:#101347;--navy2:#29247f;--gold:#e7bf7b;--gold-light:#f9ead2;--red:#ca1730;--paper:#fffaf4;--line:#e8e3dc;--shadow:0 12px 36px rgba(16,19,71,.07)}\n*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:96px}body{margin:0;background:var(--paper);color:var(--ink);font-family:system-ui,-apple-system,\"Apple SD Gothic Neo\",\"Noto Sans KR\",sans-serif;word-break:keep-all;-webkit-font-smoothing:antialiased}a{color:inherit;text-decoration:none}button{font:inherit}img{max-width:100%;display:block}.skip{position:absolute;left:-9999px;top:0}.skip:focus{left:12px;top:12px;z-index:99;background:#fff;padding:12px;border-radius:8px}.wrap{width:min(1300px,calc(100% - 48px));margin-inline:auto}\n\na:focus-visible,button:focus-visible,summary:focus-visible{outline:3px solid #c78e37;outline-offset:4px;border-radius:4px}\n.hero{isolation:isolate;overflow:hidden;position:relative;color:#fff;background:linear-gradient(108deg,#11123e 0%,#1e1c54 59%,#312979 100%)}.hero-photo{position:absolute;inset:0 0 0 42%;width:58%;height:100%;object-fit:cover;object-position:center 52%;opacity:.98;z-index:-2}.hero:before{position:absolute;content:\"\";inset:0;background:linear-gradient(90deg,#121342 0%,#121342 32%,rgba(18,19,66,.88) 47%,rgba(18,19,66,.08) 79%);z-index:-1}.hero:after{content:\"\";position:absolute;left:-130px;bottom:-240px;width:470px;height:470px;border:2px solid rgba(231,191,123,.7);border-radius:50%;pointer-events:none}.hero-inner{display:flex;align-items:center;min-height:445px;padding-block:58px}.hero-copy{position:relative;z-index:1;max-width:590px}.eyebrow{display:flex;align-items:center;gap:10px;font-size:11px;letter-spacing:.18em;font-weight:800;color:#f3cd92}.eyebrow:before{content:\"\";display:block;width:27px;height:1px;background:var(--gold)}.hero h1{font-size:clamp(43px,4.8vw,74px);letter-spacing:-.07em;line-height:1.17;margin:18px 0 14px;font-weight:900;text-wrap:balance}.hero h1 em{font-style:normal;color:var(--gold)}.hero .hero-store{font-size:20px;font-weight:750;color:#fff}.hero .hero-desc{font-size:14px;line-height:1.85;max-width:400px;color:#e8e5ef;margin:10px 0 0}.actions{display:flex;align-items:center;gap:11px;flex-wrap:wrap;margin-top:28px}.btn{display:inline-flex;align-items:center;justify-content:center;border-radius:999px;min-height:47px;padding:12px 27px;font-size:14px;font-weight:850;border:1px solid rgba(255,255,255,.42);transition:transform .18s,box-shadow .18s}.btn.primary{color:#151642;background:linear-gradient(135deg,#f9dfaa,var(--gold));border-color:var(--gold)}.btn.secondary{background:#ffffff13;color:#fff}.btn:hover{transform:translateY(-2px);box-shadow:0 8px 20px #0002}\n.launch-note{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:19px 0 0;padding:12px 16px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.35);border-radius:12px;color:#fff;font-size:13px;line-height:1.6}.launch-note strong{color:#f9dfaa;font-size:15px}.launch-note span{color:#fff}\n.stats-bg{background:#f5efe7;border-bottom:1px solid var(--line)}.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px;padding-block:20px}.stat{display:flex;align-items:center;gap:15px;min-width:0;padding:16px 20px;background:#fff;border:1px solid #e7e1db;border-radius:15px;box-shadow:0 5px 16px #14134209}.stat-icon{display:grid;place-items:center;flex:0 0 46px;width:46px;height:46px;border-radius:13px;background:var(--gold-light);color:#a57b43;font-size:23px}.stat-icon svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.stat small{display:block;font-size:12px;font-weight:750;color:var(--muted);margin-bottom:5px}.stat strong{display:block;overflow-wrap:anywhere;font-size:clamp(13px,1.45vw,19px);line-height:1.45;letter-spacing:-.03em}.stat .store-address{font-size:clamp(12px,1.2vw,16px)}\n.section{padding-block:54px}.section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:24px}.section h2{margin:0;font-size:clamp(25px,3vw,35px);line-height:1.3;letter-spacing:-.05em}.section .section-kicker{margin:0 0 8px;color:#ab8550;font-size:11px;letter-spacing:.15em;font-weight:850}.section p{line-height:1.7;color:var(--muted);margin:0}.section-head>a{font-weight:850;color:var(--navy);font-size:14px;border-bottom:1px solid var(--navy);padding-bottom:5px;white-space:nowrap}.section-subnote{font-size:12px;margin-top:13px!important}\n.showcase{display:grid;grid-template-columns:minmax(0,2.05fr) minmax(285px,1fr);gap:28px;align-items:start}.photo-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px}.photo-card{display:block;overflow:hidden;background:#fff;border-radius:15px;border:1px solid #e9e3dc;box-shadow:var(--shadow)}.photo-card img{width:100%;height:220px;aspect-ratio:4/3;object-fit:cover;transition:transform .3s}.photo-card:hover img{transform:scale(1.045)}.photo-card .photo-caption{padding:13px 14px 16px}.photo-card strong{display:block;font-size:16px;line-height:1.4}.photo-card small{display:block;color:#8c8b92;font-size:11px;margin-top:5px}.photo-card:nth-child(1) img{object-position:center 43%}.photo-card:nth-child(2) img{object-position:center 60%}.photo-card:nth-child(3) img{object-position:center 50%}\n.order-panel{background:#fff;border:1px solid #e5e0d9;border-radius:18px;padding:21px;box-shadow:var(--shadow)}.order-panel h2{font-size:24px;margin:0 0 17px}.order-panel .section-kicker{margin-bottom:8px}.order-option{display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:74px;margin-bottom:9px;padding:14px 16px;background:var(--navy);border-radius:13px;color:#fff}.order-option.phone{color:#1d1d40;background:linear-gradient(125deg,#f6dcac,#e3b771)}.order-option strong{display:block;font-size:16px}.order-option small{display:block;margin-top:4px;font-size:12px;color:#dfdfec}.order-option.phone small{color:#594624}.order-icon{display:grid;place-items:center;flex:0 0 36px;width:36px;height:36px;border:1px solid #ffffff4d;border-radius:12px;font-size:20px}.order-option .arrow{font-size:25px;line-height:1}.qr-mini{display:grid;grid-template-columns:98px minmax(0,1fr);gap:14px;align-items:center;background:#f8f7f8;border:1px solid var(--line);border-radius:13px;padding:10px 12px}.qr-visual{width:92px;height:92px;padding:4px;background:#fff;display:grid;place-items:center}.qr-visual img,.qr-visual canvas{width:100%;height:auto;max-height:100%;object-fit:contain}.qr-mini strong{font-size:15px;display:block}.qr-mini p{font-size:11px;line-height:1.5;margin:5px 0;color:var(--muted)}.qr-actions{display:flex;flex-wrap:wrap;align-items:center;gap:9px;margin-top:6px}.qr-actions button{font-size:12px;font-weight:750;color:#252058;background:transparent;border:0;padding:0;text-decoration:underline;cursor:pointer}.qr-actions small{color:#6a7084;font-size:10px}.qr-actions a{font-size:12px;color:var(--navy);text-decoration:underline}\n.pending-channels{margin-top:12px;border-top:1px solid var(--line);padding-top:12px}.pending-channels summary{font-size:12px;cursor:pointer;color:#73758a;font-weight:750}.pending-list{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:9px}.pending-list span{font-size:11px;color:#797d8d;background:#f4f4f7;border-radius:7px;padding:8px;text-align:center}.pending-list small{display:block;font-size:10px;line-height:1.5}\n.verified-menu{margin-top:22px;border:1px solid var(--line);border-radius:14px;background:#fff;padding:20px}.verified-menu h3{margin:0 0 12px}.verified-menu-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.menu-card{padding:15px;border-radius:12px;background:#f8f7f4;border:1px solid #eceae6}.menu-card strong{display:block;margin:5px 0}.menu-card span,.menu-card p{font-size:12px;color:#697082}.menu-card em{font-style:normal;color:var(--navy);font-weight:800}\n.details-area{padding-block:36px 46px;border-top:1px solid #eee9df}.info-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.info-card{padding:23px;background:#fff;border-radius:16px;border:1px solid var(--line);min-height:168px}.info-card .num{font-size:11px;font-weight:900;letter-spacing:.15em;color:#bd9054}.info-card h3{margin:10px 0;font-size:18px}.info-card p{font-size:13px;line-height:1.75;overflow-wrap:anywhere}.info-card a{display:inline-flex;margin-top:12px;font-size:13px;font-weight:850;color:var(--navy);text-decoration:underline}\n@media(max-width:1100px){.showcase{grid-template-columns:1fr}.photo-card img{height:240px}.order-panel{width:100%;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.order-panel h2,.order-panel .section-kicker,.order-panel .pending-channels{grid-column:1/-1}.order-option{margin:0}.qr-mini{grid-column:1/-1}.stat{padding:14px}.stat-icon{flex-basis:39px;width:39px;height:39px}}\n@media(max-width:720px){.wrap{width:calc(100% - 32px)}.nav::-webkit-scrollbar{display:none}.hero-inner{min-height:415px;align-items:end;padding-block:65px 45px}.hero-photo{inset:0;width:100%;opacity:.55;object-position:60% 50%}.hero:before{background:linear-gradient(90deg,rgba(13,15,54,.98),rgba(13,15,54,.78) 64%,rgba(13,15,54,.45))}.hero h1{font-size:clamp(36px,8.6vw,57px)}.hero .hero-store{font-size:17px}.hero .hero-desc{font-size:13px}.stats{grid-template-columns:1fr;gap:8px;padding-block:11px}.stat{padding:11px 14px}.stat small{margin-bottom:1px}.stat strong{font-size:15px}.stat .store-address{font-size:13px}.section{padding-block:38px}.section-head{align-items:start}.photo-grid{gap:8px}.photo-card img{height:190px}.photo-card .photo-caption{padding:10px}.photo-card strong{font-size:13px}.photo-card small{font-size:10px}.info-grid{grid-template-columns:1fr}.info-card{min-height:0}}\n@media(max-width:560px){.hero-inner{min-height:400px}.hero:after{width:310px;height:310px;left:-120px;bottom:-170px}.photo-grid{grid-template-columns:1fr;gap:12px}.photo-card{display:grid;grid-template-columns:130px minmax(0,1fr);align-items:center;min-height:128px}.photo-card img{height:128px;width:130px;aspect-ratio:1;object-fit:cover}.photo-card .photo-caption{padding:14px}.order-panel{display:block;padding:17px}.order-option{margin-bottom:9px}.qr-mini{grid-template-columns:90px minmax(0,1fr)}.qr-visual{width:85px;height:85px}.verified-menu-grid{grid-template-columns:1fr}.section-head{flex-direction:column;align-items:flex-start}.stat-icon{font-size:20px}.pending-list{grid-template-columns:1fr}.actions .btn{flex:1 1 auto;min-width:110px;padding:11px 17px}}\n@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}.btn,.photo-card img{transition:none!important}}\n"+storeMenuGroupsCss+storePhotoMenuCss+BBQ_PREMIUM_CSS+bbqcgSharedChromeCss(), {headers:{'content-type':'text/css; charset=utf-8','cache-control':'public, max-age=300','x-content-type-options':'nosniff'}});
}

export async function renderBbqCheonggyePage(request,env,profile={},fetchImpl=fetch) {
  const data=await publicSnapshot(env,fetchImpl);
  const store=data?.store||{};
  const name=escapeHtml(profile?.name||'BBQ 무안청계점');
  const address=escapeHtml(store.address||'매장 확인 후 안내');
  const hours=escapeHtml(hoursLabel(store.business_hours)||'매장 확인 후 안내');
  const phone=String(store.phone||'').trim();
  const phoneHref=phoneLink(phone);
  const publicPhone=escapeHtml(phone||'매장 확인 후 안내');
  // 매장 관리자가 「배달앱」 탭에서 등록한 https 주소만 주문 버튼으로 보인다.
  const appLinks=(Array.isArray(data?.channels)?data.channels:[]).filter(c=>c?.provider!=='store'&&verifiedHttps(c?.order_url)).map(c=>`<a class="order-option" href="${escapeHtml(verifiedHttps(c.order_url))}" target="_blank" rel="noopener noreferrer"><span class="order-icon" aria-hidden="true">▤</span><span><strong>${escapeHtml(c.display_name||c.provider)}</strong><small>배달앱에서 우리 매장 바로 주문</small></span><span class="arrow" aria-hidden="true">›</span></a>`).join('');
  const desc=escapeHtml(store.description||'매장 이용 안내를 준비하고 있습니다.');
  const menuGroups=groupStoreMenu(Array.isArray(data?.menu)?data.menu:[],{order:BBQ_MENU_ORDER});
  const menuCount=menuGroups.reduce((sum,group)=>sum+group.items.length,0);
  const featured=featuredBbqMenuGroup(menuGroups);
  const menuHtml=menuCount?`<div class="verified-menu" id="store-menu"><div class="section-head"><div><p class="section-kicker">FULL MENU · 무안청계점</p><h2 id="menu-heading">우리 매장 판매 메뉴 <small>${menuCount}개</small></h2></div><a href="${official}" target="_blank" rel="noopener noreferrer">BBQ 공식 메뉴 ›</a></div>${renderStorePhotoMenu(featured?[featured,...menuGroups]:menuGroups,{idPrefix:'bbq-menu',imageFor:bbqMenuImage,brand:'BBQ',monogram:'BBQ'})}</div>`:'';
  // The tenant is still prelaunch until an authorized operator verifies its public data.
  const hasVerifiedPublicFacts=Boolean(store.address&&store.phone&&hoursLabel(store.business_hours));
  const robots=hasVerifiedPublicFacts?'index,follow':'noindex,nofollow,noarchive';
  const body=`<!doctype html>
<html lang="ko" data-store-entity="bbqcg" data-ekodi-mobile-compact="off">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#111342">
<meta name="robots" content="${robots}">
<meta name="description" content="BBQ 무안청계점 매장정보, BBQ 공식 메뉴, 주문방법과 방문 안내">
<link rel="canonical" href="https://ekodi.kr/bbqcg">
<link rel="stylesheet" href="/bbqcg/assets/site.css?v=20261228b8d4e21c63">
<title>${name} | 매장 안내</title>
</head>
<body>
<a class="skip" href="#main">본문으로 이동</a>
${renderBbqcgHeader()}
<main id="main">
<section class="hero" aria-labelledby="hero-heading">
<div class="hero-plate" aria-hidden="true"><span class="hero-seal"><b>BBQ</b></span></div>
<div class="wrap hero-inner"><div class="hero-copy">
<div class="eyebrow">BBQ MUAN CHEONGGYE</div>
<h1 id="hero-heading">바삭함의 기준,<br>오늘도 <em>BBQ</em></h1>
<p class="hero-desc">가까운 곳에서 만나는 따뜻한 한 끼.</p>
<p class="launch-note"><strong>11월 24일 개점</strong><span>자체 온라인 결제는 준비 중입니다.</span></p>
<div class="actions"><a class="btn primary" href="${phoneHref?escapeHtml(phoneHref):'/bbqcg/order'}">${phoneHref?'전화 주문하기':'메뉴·주문 안내'} <span aria-hidden="true">›</span></a><a class="btn secondary" href="/bbqcg/order">QR 주문하기</a></div>
</div></div></section>
<div class="stats-bg"><section class="wrap stats" id="guide" aria-label="매장 기본 정보">
<div class="stat"><span class="stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/></svg></span><div><small>영업시간</small><strong>${hours}</strong></div></div>
<div class="stat"><span class="stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21 16.4v3a2 2 0 0 1-2.2 2 18 18 0 0 1-16.2-16A2 2 0 0 1 4.6 3h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.8l-1.7 1.5a15 15 0 0 0 5.4 5.4l1.5-1.7a2 2 0 0 1 1.8-.6l2.8.5A2 2 0 0 1 21 16.4Z"/></svg></span><div><small>매장전화</small><strong>${phoneHref?`<a href="${escapeHtml(phoneHref)}">${publicPhone}</a>`:publicPhone}</strong></div></div>
<div class="stat"><span class="stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg></span><div><small>오시는 길</small><strong class="store-address">${address}</strong></div></div>
</section></div>
<section class="wrap section" id="menu" aria-labelledby="menu-heading">
<div class="showcase">
<div class="menu-content">${menuHtml||`<div class="section-head"><div><p class="section-kicker">FULL MENU</p><h2 id="menu-heading">BBQ 메뉴</h2></div><a href="${official}" target="_blank" rel="noopener noreferrer">공식 메뉴 전체보기 ›</a></div>`}
</div>
<aside class="order-panel" id="order" aria-labelledby="order-heading">
<p class="section-kicker">EASY ORDER</p><h2 id="order-heading">간편 주문하기</h2>
<a class="order-option" href="${official}" target="_blank" rel="noopener noreferrer"><span class="order-icon" aria-hidden="true">▤</span><span><strong>BBQ 공식 주문</strong><small>본사에서 무안청계점 선택 후 주문</small></span><span class="arrow" aria-hidden="true">›</span></a>
<a class="order-option phone" href="${phoneHref?escapeHtml(phoneHref):'#guide'}"><span class="order-icon" aria-hidden="true">☎</span><span><strong>전화 주문</strong><small>${publicPhone}</small></span><span class="arrow" aria-hidden="true">›</span></a>
<div class="qr-mini" id="qr-order"><div id="bbqOrderQr" class="qr-visual" role="img" aria-label="BBQ 무안청계점 QR 주문 화면으로 연결되는 QR 코드"></div><div><strong>QR로 주문하기</strong><p>스캔하거나 버튼을 눌러 메뉴를 담으면 주문서가 만들어집니다. 매장 전화나 카운터에서 주문하고 결제는 매장에서 합니다.</p><a class="qr-open" href="/bbqcg/order">QR 주문 화면 열기</a><div class="qr-actions"><button type="button" id="bbqQrDownload">QR 저장</button><small id="bbqQrStatus" aria-live="polite">QR 생성 준비 중</small></div></div></div>
${appLinks||`<details class="pending-channels"><summary>배달앱 주문 채널 확인</summary><div class="pending-list"><span>배달의민족<small>청계점 전용 주문 링크 확인 중</small></span><span>요기요<small>청계점 전용 주문 링크 확인 중</small></span><span>쿠팡이츠<small>청계점 전용 주문 링크 확인 중</small></span></div></details>`}
</aside></div>
</section>
<section class="details-area" id="notice" aria-labelledby="notice-heading"><div class="wrap"><div class="section-head"><div><p class="section-kicker">STORE INFORMATION</p><h2 id="notice-heading">매장 안내</h2></div><p>방문 전 운영 정보를 확인해 주세요.</p></div>
<div class="info-grid" id="directions">
<article class="info-card"><span class="num">01 · LOCATION</span><h3>찾아오시는 길</h3><p>${address}</p><a href="https://map.naver.com/p/search/%EB%AC%B4%EC%95%88%EA%B5%B0%20%EC%B2%AD%EA%B3%84%EB%A9%B4%20%EC%8A%B9%EB%8B%AC%EC%82%B0%EA%B8%B8%2037-1" target="_blank" rel="noopener noreferrer">지도에서 찾기 ›</a></article>
<article class="info-card"><span class="num">02 · NEWS</span><h3>매장 소식</h3><p>${desc}</p></article>
<article class="info-card"><span class="num">03 · ORDER</span><h3>주문 안내</h3><p>온라인 주문은 BBQ 공식 페이지에서 매장 및 배달·포장 가능 여부를 확인해 주세요.</p><a href="${official}" target="_blank" rel="noopener noreferrer">공식 주문으로 이동 ›</a></article>
</div></div></section>
</main>
${renderBbqcgFooter()}
<script defer src="/my/vendor/qrcode.min.js"></script><script defer src="/bbqcg/assets/order-qr.js"></script>
</body></html>`;
  return new Response(request.method==='HEAD'?null:body,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':robots,'x-ekodi-workspace':BBQ_CG_SLUG}});
}

export function bbqCheonggyeQrScript(){
  const js=`(()=>{
    'use strict';
    const target='https://ekodi.kr/bbqcg/order';
    const host=document.getElementById('bbqOrderQr');
    const status=document.getElementById('bbqQrStatus');
    const download=document.getElementById('bbqQrDownload');
    const message=value=>{if(status)status.textContent=value};
    if(!host)return;
    if(typeof QRCode!=='function'){message('QR을 표시할 수 없습니다. 안내 링크를 이용해 주세요.');return}
    try{new QRCode(host,{text:target,width:240,height:240,colorDark:'#171565',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});message('QR 생성 완료')}catch{message('QR 생성 오류. 안내 링크를 이용해 주세요.')}
    download?.addEventListener('click',()=>{
      const canvas=host.querySelector('canvas'),image=host.querySelector('img');
      const source=canvas?.width&&canvas?.height?canvas:(image?.complete&&image?.naturalWidth?image:null);
      if(!source){message('QR 이미지 준비 중입니다.');return}
      try{const c=document.createElement('canvas');c.width=360;c.height=360;const ctx=c.getContext('2d');if(!ctx)throw Error('no-canvas');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,360,360);ctx.imageSmoothingEnabled=false;ctx.drawImage(source,60,60,240,240);
      const link=document.createElement('a');link.href=c.toDataURL('image/png');link.download='BBQ-무안청계점-모바일메뉴-QR.png';link.click();message('QR 이미지 저장 시작')}
      catch{message('이미지 저장을 지원하지 않는 환경입니다.')}
    });
  })();`;
  return new Response(js,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'public, max-age=300','x-content-type-options':'nosniff'}});
}
