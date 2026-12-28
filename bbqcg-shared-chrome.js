// One canonical public chrome for the BBQ Muan Cheonggye customer site.
// Both the storefront and the service guide render this exact markup and CSS.
// Independent store identity, workspace access, and data policies live elsewhere.
export const BBQCG_CHROME_VERSION = 'bbqcg-shared-chrome-v1';
// Store contact shown big in the header and footer (owner direction 2026-12-12).
export const BBQCG_STORE_PHONE = '061-453-8295';
export const BBQCG_STORE_ADDRESS = '전남광주 무안군 청계면 승달산길 37-1';

export const BBQCG_PUBLIC_NAV = Object.freeze([
  // One link per destination (owner direction 2026-12-12): 매장안내 covers
  // hours, phone and directions, so separate 매장소식/오시는 길 links are gone.
  {label:'메뉴·가격',href:'/bbqcg#menu'},
  {label:'주문하기',href:'/bbqcg/order'},
  {label:'매장안내',href:'/bbqcg#notice'},
  {label:'품질약속·자료실',href:'/bbqcg/service-guide'}
]);

export function renderBbqcgHeader(){
  const links=BBQCG_PUBLIC_NAV.map(item=>`<a href="${item.href}">${item.label}</a>`).join('');
  return `<header class="header" data-ekodi-user-header-root="bbqcg-v1"><div class="wrap head">
<a class="logo" href="/bbqcg" aria-label="BBQ 무안청계점 홈"><span class="logo-mark" aria-hidden="true">BBQ</span><span class="logo-copy">무안청계점</span></a>
<a class="head-tel" href="tel:${BBQCG_STORE_PHONE.replace(/-/g,'')}" aria-label="매장 전화 ${BBQCG_STORE_PHONE}"><span aria-hidden="true">☎</span>${BBQCG_STORE_PHONE}</a>
<nav class="nav" aria-label="주요 메뉴">${links}<span class="bbqcg-account-slot" data-ekodi-header-actions aria-label="회원 계정"></span></nav>
</div></header>`;
}

export function renderBbqcgFooter(){
  const year=new Date().getUTCFullYear();
  return `<footer class="foot"><div class="wrap foot-inner"><div class="foot-copy">© ${year} EKODI (에코디). All rights reserved.</div><div class="foot-brand"><a class="foot-tel" href="tel:${BBQCG_STORE_PHONE.replace(/-/g,'')}" aria-label="매장 전화 ${BBQCG_STORE_PHONE}">${BBQCG_STORE_PHONE}</a><address class="foot-meta">${BBQCG_STORE_ADDRESS}</address></div><nav class="links" aria-label="매장 운영 링크"><a href="https://bbq.co.kr/" target="_blank" rel="noopener noreferrer">BBQ 공식 사이트</a><a href="/bbqcg/admin">매장 운영관리</a></nav></div></footer>`;
}

// Style rules must be defined here once, then appended after each page's own
// content stylesheet. Page-specific styles must not redefine .header/.foot.
export function bbqcgSharedChromeCss(){
  return `
/* bbqcg-shared-chrome-v1: identical storefront and service-guide chrome */
body .header{position:sticky!important;top:0!important;z-index:30!important;background:#fff!important;color:#191a3e!important;border-bottom:3px solid #e7bf7b!important;box-shadow:0 4px 18px #10134709!important}
body .header .wrap,body .foot .wrap{width:min(1300px,calc(100% - 48px))!important;margin-inline:auto!important;max-width:1300px!important;min-width:0!important}
body .header .head{display:flex!important;align-items:center!important;justify-content:space-between!important;flex-wrap:nowrap!important;gap:22px!important;min-height:78px!important;padding:10px 0!important}
body .header .logo{display:flex!important;align-items:center!important;gap:16px!important;min-width:0!important;color:#191a3e!important;text-decoration:none!important;white-space:nowrap!important}
body .header .logo-mark{font:1000 39px/1 Arial,sans-serif!important;letter-spacing:-.09em!important;color:#ca1730!important;white-space:nowrap!important}
body .header .logo-copy{display:block!important;border-left:1px solid #d8d9df!important;padding-left:15px!important;font-size:21px!important;line-height:1.4!important;font-weight:900!important;letter-spacing:-.06em!important;color:#191a3e!important;white-space:nowrap!important}
body .header .logo-copy small{display:block!important;margin-top:2px!important;font-size:10px!important;letter-spacing:.03em!important;font-weight:650!important;color:#626a7c!important}
body .header .nav{display:flex!important;align-items:center!important;justify-content:flex-end!important;flex-wrap:nowrap!important;gap:clamp(10px,1.8vw,30px)!important;font-size:14px!important;font-weight:800!important;white-space:nowrap!important;min-width:0!important;color:#191a3e!important}
body .header .nav a{display:inline-flex!important;align-items:center!important;min-height:44px!important;padding:9px 0!important;color:#191a3e!important;text-decoration:none!important;white-space:nowrap!important;font-weight:800!important}
body .header .nav a:hover{color:#a1192d!important}
body .header .bbqcg-account-slot{display:inline-flex!important;align-items:center!important;justify-content:flex-end!important;min-width:0!important;min-height:44px!important;white-space:nowrap!important}
body .header .nav a:not(:last-child):after{content:"";display:inline-block;width:1px;height:12px;margin-left:clamp(10px,1.8vw,30px);background:#d8d6dc;vertical-align:middle}
body .foot{display:block!important;background:#151639!important;color:#e8e8f2!important;padding:25px 0!important;border-top:0!important;font-size:12px!important;line-height:1.7!important;min-height:0!important}
body .foot .foot-inner{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;align-items:center!important;gap:22px!important}
body .foot .foot-copy{font-size:12px!important;color:#d4d6e6!important;text-align:left!important}
body .foot .foot-brand{display:flex!important;align-items:center!important;justify-content:center!important;flex-direction:column!important;gap:4px!important;padding:0 20px!important;text-align:center!important;border-left:1px solid #77799880!important;border-right:1px solid #77799880!important}
body .foot .foot-note{font-size:14px!important;font-weight:850!important;color:#fff!important}
body .foot .foot-meta{font-size:11px!important;color:#c6c8db!important}
body .foot .links{display:flex!important;align-items:center!important;justify-content:flex-end!important;gap:18px!important;flex-wrap:wrap!important}
body .foot .links a{color:#eff0f9!important;font-size:12px!important;font-weight:750!important;text-decoration:none!important}
body .foot .links a:hover{text-decoration:underline!important;text-underline-offset:4px!important}
body .header a:focus-visible,body .foot a:focus-visible{outline:3px solid #c78e37!important;outline-offset:4px!important;border-radius:4px!important}
body .header .head-tel{display:inline-flex!important;align-items:center!important;gap:6px!important;margin:0 auto 0 18px!important;color:#a1192d!important;font-size:22px!important;font-weight:950!important;letter-spacing:-.02em!important;text-decoration:none!important;white-space:nowrap!important;font-variant-numeric:tabular-nums!important}
body .header .head-tel span{font-size:.8em!important}
/* bbqcg-header-no-overlap: logo and phone never shrink under each other */
body .header .logo,body .header .head-tel{flex:0 0 auto!important}
body .header .head-tel{margin:0 auto!important} /* phone centred between store name and menu */
body .header .nav{flex:0 1 auto!important;gap:16px!important;font-size:13px!important}
body .header .nav>a,body .header .bbqcg-account-slot{flex:0 0 auto!important}
body .header .nav a,body .header .bbqcg-account-slot a,body .header .bbqcg-account-slot span{font-size:13px!important}
/* bbqcg-footer-v2: store contact left, links right; copyright and visit counts share one quiet bottom row */
body .foot{padding:22px 0 18px!important}
body .foot .foot-inner{grid-template-columns:minmax(0,1fr) auto!important;grid-template-areas:"brand links" "copy traffic"!important;align-items:center!important;column-gap:0!important;row-gap:14px!important}
body .foot .foot-brand{grid-area:brand!important;flex-direction:row!important;flex-wrap:wrap!important;align-items:baseline!important;justify-content:flex-start!important;gap:4px 18px!important;padding:0!important;border:0!important;text-align:left!important}
body .foot .links{grid-area:links!important;justify-content:flex-end!important;gap:8px!important}
body .foot .links a{display:inline-flex!important;align-items:center!important;min-height:34px!important;padding:6px 14px!important;border:1px solid #ffffff38!important;border-radius:999px!important}
body .foot .links a:hover{background:#ffffff14!important;text-decoration:none!important}
body .foot .foot-copy{grid-area:copy!important;align-self:stretch!important;display:flex!important;align-items:center!important;padding-top:12px!important;border-top:1px solid #ffffff24!important;font-size:12px!important;color:#b9bcd3!important}
body footer.foot .foot-inner>.ekodi-footer-traffic{display:flex!important;flex-wrap:wrap!important;align-items:baseline!important;grid-area:traffic!important;grid-column:auto!important;justify-self:stretch!important;justify-content:flex-end!important;width:auto!important;margin:0!important;padding:12px 0 0 18px!important;border-top:1px solid #ffffff24!important;column-gap:18px!important;row-gap:2px!important;font-size:12px!important;opacity:.9!important;text-align:right!important}
body footer.foot .foot-inner>.ekodi-footer-traffic .ekodi-footer-traffic__note{flex-basis:auto!important;margin:0!important;font-size:11px!important}
body .header .nav a:not(:last-child):after{margin-left:16px!important}
body .foot{padding:18px 0!important}
body .foot .foot-tel{color:#fff!important;font-size:24px!important;font-weight:950!important;letter-spacing:-.01em!important;text-decoration:none!important;font-variant-numeric:tabular-nums!important}
body .foot address.foot-meta{font-style:normal!important;font-size:13px!important;color:#d8daea!important}
@media(max-width:1180px){
 body .header .head{flex-wrap:wrap!important;row-gap:0!important;padding-bottom:0!important}
 body .header .nav{width:100%!important;max-width:100%!important;justify-content:center!important;flex-wrap:wrap!important;border-top:1px solid #efe7da!important}
}
@media(max-width:1100px){
 body .header .head{min-height:72px!important;gap:14px!important}
 body .header .logo-mark{font-size:31px!important}
 body .header .logo-copy{font-size:18px!important}
 body .header .nav{font-size:12px!important}
}
@media(max-width:820px){
 body .header .head{flex-wrap:wrap!important;gap:7px 14px!important}
 body .header .head-tel{margin-left:auto!important;font-size:20px!important}
 body .header .nav{width:100%!important;max-width:100%!important;overflow-x:auto!important;justify-content:flex-start!important;flex-wrap:nowrap!important;scrollbar-width:none!important;gap:16px!important}
 body .header .nav::-webkit-scrollbar{display:none}
 body .header .nav a{padding:7px 0 10px!important}
 body .header .nav a:not(:last-child):after{margin-left:16px!important}
 body .foot .foot-inner{grid-template-columns:1fr!important;grid-template-areas:"brand" "links" "copy" "traffic"!important;gap:10px!important;align-items:start!important}
 body .foot .foot-brand{align-items:baseline!important;border:0!important;text-align:left!important;padding:0!important}
 body .foot .links{justify-content:flex-start!important}
 body footer.foot .foot-inner>.ekodi-footer-traffic{justify-content:flex-start!important;padding:0!important;border-top:0!important;text-align:left!important}
}
@media(max-width:600px){
 body .header .wrap,body .foot .wrap{width:calc(100% - 32px)!important}
 body .header .head{min-height:68px!important}
 body .header .logo{gap:11px!important}
 body .header .logo-mark{font-size:30px!important}
 body .header .logo-copy{font-size:16px!important;padding-left:11px!important}
 body .header .logo-copy small{font-size:9px!important}
}
/* BBQCG-MYPAGE-WIDTH-001: 마이페이지에서는 머리글·본문·바닥글이 같은 폭과 같은 선에 놓인다. */
body:has(.ekodi-mypage:not([hidden])) .header .wrap,body:has(.ekodi-mypage:not([hidden])) .foot .wrap,body .ekodi-mypage:not([hidden]){box-sizing:border-box!important;width:min(1120px,calc(100% - 48px))!important;max-width:1120px!important;margin-inline:auto!important;padding-inline:0!important}
@media(max-width:600px){body:has(.ekodi-mypage:not([hidden])) .header .wrap,body:has(.ekodi-mypage:not([hidden])) .foot .wrap,body .ekodi-mypage:not([hidden]){width:calc(100% - 24px)!important}}
@media print{body .header .nav,body .foot .links{display:none!important}body .header{position:static!important;box-shadow:none!important}}
@media(prefers-reduced-motion:reduce){body .header .nav a{transition:none!important}}
`;
}
