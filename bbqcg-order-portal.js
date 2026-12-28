import {renderBbqcgHeader,renderBbqcgFooter,bbqcgSharedChromeCss} from './bbqcg-shared-chrome.js';
import {storeTableOrderGuestCss} from './store-table-order-guest.js';
import {storeDepositAccount,tableLabel,renderStoreOrderLayout,renderStoreOrderBar,storeOrderComponentCss,storeOrderClientJs} from './store-qr-order.js';
import {groupStoreMenu} from './store-menu-groups.js';
import {featuredBbqMenuGroup} from './bbq-cheonggye-site.js';
const BBQCG_ORDER_CATEGORY_ORDER=['치킨 · 후라이드','치킨 · 양념','치킨 · 구이','치킨 부위 변경','치킨','사이드','안주','음료','주류','소스'];

// The public QR checkout on-ramp is a read-only customer surface.
// Actual payment/order mutation requires a separate merchant-specific,
// server-confirmed and audited payment/notification adapter. Do not toggle
// this gate just because the catalog or the store's order_enabled flag changes.
export const BBQCG_ORDER_PATH='/bbqcg/order';
export const BBQCG_REAL_PAYMENT_ENABLED=false;
export const BBQCG_ORDER_APPROVAL_NOTE='온라인 결제 및 매장 자동 접수는 아직 준비 중입니다.';
const OFFICIAL='https://bbq.co.kr/';
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text=(value,max=120)=>String(value??'').trim().slice(0,max);

export function verifiedBbqcgMenu(snapshot){
  if(!Array.isArray(snapshot?.menu))return [];
  const unique=new Set();
  return snapshot.menu.filter(row=>{
    const id=text(row?.id,40);
    const name=text(row?.name,80);
    const n=row?.base_price;
    const price=typeof n==='number'?n:Number.NaN;
    const basis=text(row?.source_basis,40);
    if(!uuid.test(id)||unique.has(id)||!name||!Number.isSafeInteger(price)||price<=0||price>500000)return false;
    if(!['brand_official','platform_verified','operator_verified','pos_verified'].includes(basis))return false;
    if(!row?.verified_at||!Number.isFinite(Date.parse(row.verified_at)))return false;
    if(text(row.availability,40).toLowerCase()!=='available')return false;
    unique.add(id);return true;
  }).slice(0,300).map(row=>Object.freeze({
    id:text(row.id,40),name:text(row.name,80),category:text(row.category||'메뉴',40),
    description:text(row.description,240),price:Number(row.base_price)
  }));
}

// Merchant PG credentials, HQ authorization and verified store notification
// have not been established. No customer button may bypass these server gates.
export function bbqcgOrderReadiness(input={}){
  const menu=verifiedBbqcgMenu(input.snapshot);
  return Object.freeze({
    menuCount:menu.length,
    catalogReady:menu.length>0,
    checkoutReady:BBQCG_REAL_PAYMENT_ENABLED &&
      input.storePublished===true && input.orderEnabled===true &&
      input.merchantVerified===true && input.notificationVerified===true &&
      menu.length>0,
    paymentActivation:'merchant_approval_required',
    notificationActivation:'recipient_verification_required'
  });
}

async function publicSnapshot(env,fetchImpl){
  if(!env?.SUPABASE_URL||!env?.SUPABASE_PUBLISHABLE_KEY)return null;
  try{
    const response=await fetchImpl(new URL('/rest/v1/rpc/bbqcg_qr_public_catalog',env.SUPABASE_URL),{
      method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json','cache-control':'no-store'},
      body:JSON.stringify({p_slug:'bbqcg'})
    });
    return response.ok?await response.json():null;
  }catch{return null}
}

function phoneHref(value){
  const digits=String(value??'').replace(/[^0-9+]/g,'');
  return digits.length>=8&&digits.length<=16?'tel:'+digits:'';
}
export function bbqcgOrderPortalCss(){
  return new Response(String.raw`
:root{color-scheme:light;--ink:#191a3e;--paper:#fffaf4;--line:#ece6df}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:system-ui,-apple-system,"Noto Sans KR","Malgun Gothic",sans-serif;line-height:1.6}
a{color:inherit}.skip{position:absolute;left:-9999px}.skip:focus{left:12px;top:12px;background:#fff;z-index:50}
.wrap{width:min(1300px,calc(100% - 48px));margin:0 auto}
.order-hero{background:linear-gradient(120deg,#111342,#25235d);color:#fff;padding:42px 0}
.order-hero p{margin:0;color:#f0d49d;font-size:13px;font-weight:800;letter-spacing:.09em}
.order-hero h1{font-size:clamp(29px,4vw,48px);letter-spacing:-.055em;margin:9px 0}
.order-hero .lead{max-width:700px;color:#e8e7f2;font-size:15px;font-weight:450;letter-spacing:0}
.order-body{padding-top:28px;padding-bottom:58px}
.order-notice{background:#fff3e7;border:1px solid #d2a377;border-radius:14px;padding:16px 18px;color:#5a331c}
.order-notice strong{display:block;font-size:17px}.order-notice p{margin:5px 0 0}
.order-layout{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:25px;margin-top:25px;align-items:start}
.order-layout h2{font-size:23px;margin:0 0 10px;letter-spacing:-.04em}
.order-menu{display:grid;gap:12px}

.order-menu h3{margin:3px 0;font-size:18px}.order-menu small{color:#77718a}.order-menu p{font-size:13px;color:#5c6076;margin:3px 0 0}.order-menu .price{font-weight:850;color:#161746}
.order-menu input{width:72px;height:42px;border:1px solid #aaa7af;border-radius:9px;padding:7px;font-size:16px}
.order-empty{background:#fff;border:1px dashed #bcb5b2;border-radius:15px;padding:24px;line-height:1.8;color:#41495e}
.order-sidebar{background:#fff;border:1px solid var(--line);border-radius:15px;padding:18px;box-shadow:0 5px 23px #1b19400d}
.order-sidebar h2{font-size:20px}.order-sidebar .total{display:flex;justify-content:space-between;gap:12px;border-top:1px solid var(--line);padding:15px 0;margin-top:16px;font-weight:850}
.order-sidebar button{display:block;width:100%;min-height:50px;border:0;border-radius:10px;background:#e5e3e4;color:#56515b;font:inherit;font-weight:800;cursor:not-allowed}
.order-sidebar .help{font-size:12px;color:#5c6174}.order-actions{display:grid;gap:10px;margin-top:13px}
.order-actions a{display:flex;align-items:center;justify-content:center;min-height:44px;padding:9px 16px;background:#161747;color:#fff;border-radius:11px;text-decoration:none;font-weight:800}
.order-actions a.phone{background:#f2d39c;color:#141435}
.order-steps{margin-top:30px;padding:16px 20px;border:1px solid var(--line);border-radius:14px;background:#fff}
.order-steps strong{display:block}.order-steps p{font-size:13px;color:#5b6174;margin:5px 0}
.order-deposit{margin-top:22px;padding:18px 20px;border:1px solid #d9b98a;border-radius:14px;background:#fffaf0}.order-deposit h2{margin:0 0 6px;font-size:19px}.order-deposit p{margin:0 0 8px;font-size:13px;color:#5b6174}.order-deposit dl{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:8px 0;font-size:16px}.order-deposit dt{color:#6b6f80}.order-deposit dd{margin:0}.order-deposit button{margin-left:8px;padding:5px 11px;border:1px solid #c9b48e;border-radius:8px;background:#fff;font:inherit;font-size:12px;cursor:pointer}
.order-body a:focus-visible,.order-body input:focus-visible{outline:3px solid #c7872b;outline-offset:3px}
@media(max-width:820px){.order-layout{grid-template-columns:1fr}.order-sidebar{order:2}}
@media(max-width:560px){.wrap{width:calc(100% - 32px)}.order-hero{padding:30px 0}.order-menu input{width:100%}.order-body{padding-top:20px;padding-bottom:36px}}
`+storeOrderComponentCss+storeTableOrderGuestCss+'.order-menu{margin-top:22px}.order-menu h2{margin:0 0 4px}.order-menu-help{margin:0 0 6px;font-size:13px;color:#5b6174}.order-menu .qo-item{display:flex;padding:12px 14px;border-radius:12px}.qo-nav a[aria-selected=true],.qo-qty button[data-step="1"],.qo-actions .qo-call,.qo-bar{background:#161747;border-color:#161747;color:#fff}.qo-item.on{border-color:#161747;box-shadow:0 0 0 1px #161747 inset;background:#f6f6fc}.qo-summary{border-color:#161747}.qo-summary h2 small{color:#161747}.qo-total-row strong{color:#c8102e}.qo-bar strong{color:#fff}body main#main{width:100%!important;max-width:none!important;margin-inline:0!important;padding-inline:0!important}.order-hero{padding:16px 0}.order-hero h1{margin:4px 0;font-size:clamp(24px,4vw,38px);line-height:1.25}.order-hero .lead{font-size:14px}.order-body{padding-top:14px}.order-menu{margin-top:0}.order-notice{margin-top:22px;padding:12px 16px;font-size:13px}.order-notice strong{font-size:13px}.qo-group,.qo-summary{scroll-margin-top:110px}@media(min-width:900px){.qo-summary{top:100px;max-height:calc(100vh - 116px)}}'+bbqcgSharedChromeCss(),{headers:{'content-type':'text/css; charset=utf-8','cache-control':'public, max-age=300','x-content-type-options':'nosniff'}});
}

export function bbqcgOrderClientScript(){
  const script=storeOrderClientJs+String.raw`
document.getElementById('bbqcgCopyAccount')?.addEventListener('click',async event=>{const button=event.currentTarget;try{await navigator.clipboard.writeText(button.dataset.account);button.textContent='복사됨'}catch{button.textContent='복사 실패'}});`;
  return new Response(script,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'public, max-age=300','x-content-type-options':'nosniff'}});
}

export async function renderBbqcgOrderPortal(request,env={},fetchImpl=fetch){
  if(!['GET','HEAD'].includes(request.method)){
    return new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}});
  }
  const snapshot=await publicSnapshot(env,fetchImpl);
  const menu=verifiedBbqcgMenu(snapshot);
  const phone=phoneHref(snapshot?.store?.phone);
  const readablePhone=phone?esc(snapshot.store.phone):'';
  const deposit=storeDepositAccount('bbqcg',env);
  const depositHtml=`<section class="order-deposit" aria-labelledby="bbqcgDepositTitle"><h2 id="bbqcgDepositTitle">입금 안내</h2><p>온라인 주문결제가 열리기 전까지는 매장 결제 또는 계좌이체로 결제합니다.</p>${deposit?`<dl><dt>은행</dt><dd>${esc(deposit.bank)}</dd><dt>계좌번호</dt><dd><b>${esc(deposit.number)}</b><button type="button" id="bbqcgCopyAccount" data-account="${esc(deposit.number)}">계좌 복사</button></dd><dt>예금주</dt><dd>${esc(deposit.holder)}</dd></dl><p>입금자명에 주문자 이름(또는 테이블 번호)을 적고, 이체 후 매장에 주문서를 보여 주거나 전화로 알려 주세요.</p>`:`<p><b>입금계좌는 매장에서 안내합니다.</b></p>`}</section>`;
  const groups=groupStoreMenu(menu.map(row=>({...row,base_price:row.price})),{order:BBQCG_ORDER_CATEGORY_ORDER});
  const featured=featuredBbqMenuGroup(groups);
  const table=tableLabel(request.url);
  const menuMarkup=renderStoreOrderLayout(featured?[featured,...groups]:groups,{storeName:'BBQ 무안청계점',table,phone,phoneText:phone?snapshot.store.phone:'',note:'담은 메뉴는 매장으로 자동 전송되지 않습니다. 주문서를 전화로 불러 주시거나 카운터에 보여 주세요. 부위 변경·쿠폰은 매장에서 최종 확인합니다.',extraActions:`<a href="${OFFICIAL}" target="_blank" rel="noopener noreferrer">BBQ 공식 메뉴·주문</a><button type="button" disabled aria-disabled="true">온라인 결제 준비 중</button>`},'<div class="order-empty"><strong>판매 메뉴 등록을 준비하고 있습니다.</strong><p>매장 승인 메뉴·실제 판매가격이 확인되면 이 화면에서 상품을 직접 선택할 수 있습니다. 지금은 BBQ 공식 주문 사이트에서 메뉴와 가격을 확인해 주세요.</p></div>');
  const cartHtml=renderStoreOrderBar();
  const html=`<!doctype html><html lang="ko" data-store-entity="bbqcg" data-ekodi-mobile-compact="off"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive"><meta name="theme-color" content="#161747">
<meta name="description" content="BBQ 무안청계점 QR 주문 — 매장 판매 메뉴와 가격을 고르고 주문서를 만들어 전화 또는 카운터에서 주문합니다.">
<link rel="canonical" href="https://ekodi.kr/bbqcg/order">
<link rel="stylesheet" href="/bbqcg/assets/order.css?v=20261228td">
<title>QR 주문 | BBQ 무안청계점</title></head><body>
<a class="skip" href="#main">본문으로 이동</a>${renderBbqcgHeader()}
<main id="main"><section class="order-hero"><div class="wrap"><p>BBQ MUAN CHEONGGYE · QR ORDER</p><h1 id="catalogTitle">BBQ 무안청계점 QR 주문</h1><p class="lead">메뉴를 담으면 주문서가 만들어집니다. ${table?`<b data-qo-table>테이블 ${esc(table)}</b> 주문서를 카운터에 보여 주시거나`:'주문서를'} 매장 전화로 불러 주세요. 결제는 매장에서 합니다.</p></div></section>
<div class="wrap order-body"><section class="order-menu" aria-labelledby="catalogTitle">${menuMarkup}</section>${depositHtml}<section class="order-notice" role="status"><strong>${BBQCG_ORDER_APPROVAL_NOTE}</strong></section></div></main>
${renderBbqcgFooter()}${cartHtml}<script defer src="/bbqcg/assets/order-client.js?v=20261228td"></script></body></html>`;
  return new Response(request.method==='HEAD'?null:html,{headers:{
    'content-type':'text/html; charset=utf-8','cache-control':'no-store',
    'x-robots-tag':'noindex,nofollow,noarchive','x-ekodi-workspace':'bbqcg','x-ekodi-order-mode':'read-only-until-verified'
  }});
}
