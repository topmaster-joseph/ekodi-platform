import { restaurantStorefrontCss, renderRestaurantStorefrontPage as renderV2 } from './restaurant-storefront-v2.js';
import { groupStoreMenu } from './store-menu-groups.js';
import { renderStorePhotoMenu } from './store-photo-menu.js';
import { pizzamaruMenuImage, pizzamaruRecommended } from './pizzamaru-menu-images.js';
import { PIZZAMARU_CATALOG_SNAPSHOT } from './pizzamaru-catalog-snapshot.js';
import { storeQrOrderBanner, STORE_QR_ORDER_STORES } from './store-qr-order.js';
// One source for the store phone/address: the home page and the QR order page show the same footer details.
const PIZZAMARU_STORE_PHONE=STORE_QR_ORDER_STORES.pizzamaru.fallbackPhone;
const PIZZAMARU_STORE_ADDRESS=STORE_QR_ORDER_STORES.pizzamaru.address;
import { loadPizzamaruOfficialCatalog, PIZZAMARU_CATEGORIES, PIZZAMARU_SOCIALS, PIZZAMARU_CATALOG_VERIFIED_AT } from './pizzamaru-catalog.js';

export { restaurantStorefrontCss };

const esc=(value)=>String(value??'').replace(/[&<>"']/g,(char)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const won=(value)=>Number.isFinite(Number(value))?`${Number(value).toLocaleString('ko-KR')}원`:'가격 확인';
const categoryId=(label)=>`pm-${String(label||'menu').replace(/[^0-9A-Za-z가-힣]+/g,'-').replace(/^-+|-+$/g,'').toLowerCase()}`;

function pizzamaruProductCard(item,index){
  return `<article class="rs-menu-card" data-pm-product="${esc(item.name)}"><div class="rs-menu-media"><img src="${esc(item.image_url)}" alt="${esc(item.name)}" loading="lazy" referrerpolicy="no-referrer"></div><div class="rs-menu-body"><div class="rs-menu-meta"><span>${esc(item.category)}</span><small>피자마루 본사 공식</small></div><h3>${esc(item.name)}</h3><p>${esc(item.description)}</p><div class="rs-base"><span>본사 기준가</span><strong>${esc(won(item.price))}</strong></div><div class="rs-price-empty">목포대점 판매 여부·옵션·배달앱 가격은 주문 시 최종 확인해 주세요.</div><a class="rs-action" href="${esc(item.product_url)}" target="_blank" rel="noopener noreferrer">본사 제품 상세 ↗</a></div></article>`;
}
function pizzamaruFullMenu(catalog){
  const items=Array.isArray(catalog?.items)?catalog.items:[];
  const nav=PIZZAMARU_CATEGORIES.map((row)=>`<a class="rs-action" href="#${esc(categoryId(row.label))}">${esc(row.label)}</a>`).join('');
  const groups=PIZZAMARU_CATEGORIES.map((row)=>{
    const categoryItems=items.filter((item)=>item.category===row.label);
    const categoryUrl=`https://www.pizzamaru.co.kr/menu/${row.id}/`;
    return `<section id="${esc(categoryId(row.label))}" class="rs-info-card" data-pm-category="${esc(row.label)}"><div class="rs-section-head"><h2>${esc(row.label)} <small>${categoryItems.length}개</small></h2><a class="rs-action" href="${esc(categoryUrl)}" target="_blank" rel="noopener noreferrer">본사 카테고리 ↗</a></div>${categoryItems.length?`<div class="rs-menu">${categoryItems.map(pizzamaruProductCard).join('')}</div>`:'<div class="rs-price-empty">본사 메뉴를 불러오는 중입니다. 본사 카테고리에서 최신 메뉴를 확인할 수 있습니다.</div>'}</section>`;
  }).join('');
  const status=catalog?.complete?`본사 공식 메뉴 ${items.length}종 · ${PIZZAMARU_CATALOG_VERIFIED_AT} 확인`:`본사 공식 메뉴 ${items.length}종 확인 · 일부 카테고리 갱신 중`;
  return `<details id="all-menu" class="rs-pm-full rs-pm-hq"><summary><span><b>피자마루 전체메뉴</b><small>본사 공식 메뉴 ${items.length}종 · 참고용</small></span><i aria-hidden="true">＋</i></summary><div class="rs-section-head"><h2>피자마루 전체메뉴</h2><p>피자마루 본사 공식 제품 이미지와 본사 기준가격을 사용합니다. 본사 가격은 포장 주문·매장 내 취식 기준이며, 목포대점 판매 여부와 배달가격은 주문앱 또는 매장에서 최종 확인합니다.</p></div><div class="rs-price-empty"><strong>${esc(status)}</strong></div><div class="rs-actions">${nav}</div>${groups}</details>`;
}
const PIZZAMARU_STORE_MENU_ORDER=['레귤러 클래식','레귤러 몬스터','레귤러 옵션','투탑박스','점보(','점보 옵션','클래식(L)','클래식(L) 옵션','반반피자','몬스터(L)','골드(L)','바이트(L)','시카고','1인 피자','원형 1인','피자 사이드','소스','음료','주류'];
async function loadStoreMenu(slug,env){
  if(!env?.SUPABASE_URL||!env?.SUPABASE_PUBLISHABLE_KEY)return [];
  try{
    const response=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/store_user_site_public_snapshot`,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json'},body:JSON.stringify({p_slug:slug})});
    if(!response.ok)return [];
    const data=await response.json().catch(()=>null);
    return Array.isArray(data?.menu)?data.menu:[];
  }catch{return []}
}
export function pizzamaruStoreMenu(rows){
  const groups=groupStoreMenu(rows,{order:PIZZAMARU_STORE_MENU_ORDER,aliases:{'클래식':'클래식(L)'}});
  const count=groups.reduce((sum,group)=>sum+group.items.length,0);
  if(!count)return '';
  const recommended=pizzamaruRecommended(groups);
  const tabs=recommended.length?[{label:'인기추천',items:recommended,featured:true},...groups]:groups;
  // Same first-screen structure as BBQ 무안청계점 (owner direction 2026-12-12): the sales menu sits
  // centre-left and the order guide (전화 주문 · QR 주문 · 배달앱) sits on the right.
  const tel=PIZZAMARU_STORE_PHONE.replace(/-/g,'');
  return `<div class="rs-pm-layout"><div id="store-menu" class="rs-pm-full rs-pm-store"><div class="rs-section-head"><p class="rs-kicker">FULL MENU · 목포대점</p><h2>목포대점 판매 메뉴 <small>${count}개</small></h2><p>실제 판매 중인 메뉴와 매장 가격입니다. 배달앱 가격·쿠폰·배달비는 각 앱 화면이 기준입니다.</p></div>${renderStorePhotoMenu(tabs,{idPrefix:'pm-store-menu',imageFor:pizzamaruMenuImage,brand:'피자마루',monogram:'PIZZA'})}</div><aside class="rs-pm-side" aria-labelledby="pm-order-heading"><p class="rs-kicker">EASY ORDER</p><h2 id="pm-order-heading">간편 주문하기</h2><a class="rs-pm-call" href="tel:${tel}" aria-label="매장 전화 주문 ${PIZZAMARU_STORE_PHONE}"><i aria-hidden="true">☎</i><span><b>전화 주문</b><small>${PIZZAMARU_STORE_PHONE}</small></span><strong aria-hidden="true">›</strong></a>${storeQrOrderBanner('pizzamaru')}<!--pm-delivery--></aside></div>`;
}
function pizzamaruSocials(){
  return `<section id="social" class="rs-main rs-social"><div class="rs-shell"><div class="rs-section-head"><h2>피자마루 공식 소셜채널</h2></div><div class="rs-social-grid">${PIZZAMARU_SOCIALS.map((row)=>`<a class="rs-social-chip" href="${esc(row.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(row.label)} ↗</b><small>${esc(row.handle)}</small></a>`).join('')}</div></div></section>`;
}

export async function renderRestaurantStorefrontPage(request,env,resolved,slug){
  const response=await renderV2(request,env,resolved,slug);
  if(!response.headers.get('content-type')?.includes('text/html'))return response;
  let html=await response.text();
  const storefrontCssVersion=slug==='yogurt'?'20260912-yogurt-v4':'20261228-v11';
  html=html.replace('/_ekodi/space/restaurant-storefront.css?v=20260911-v1',`/_ekodi/space/storefront.css?v=${storefrontCssVersion}`);
  html=html.replace(`<html lang="ko" data-restaurant-theme="${slug==='pizzamaru'?'pizza':'yogurt'}">`,`<html lang="ko" data-store-page="${slug}"${slug==='pizzamaru'?' data-ekodi-progressive-home="off"':''} data-restaurant-theme="${slug==='pizzamaru'?'pizza':'yogurt'}">`);
  html=html.replace('<div class="rs-actions">',`<div class="rs-actions"><a class="rs-action primary" href="${slug==='pizzamaru'?'#all-menu':'#menu'}">메뉴·가격 보기</a>`);
  html=html.replace('class="rs-action primary" href="tel:','class="rs-action " href="tel:');
  html=html.replace('<h2>대표 메뉴</h2>','<h2>메뉴와 앱별 가격</h2>');
  if(slug==='pizzamaru'){
    const catalog=await loadPizzamaruOfficialCatalog().catch(()=>({items:[],complete:false,failed:PIZZAMARU_CATEGORIES.map((row)=>row.label)}));
    const storeMenuHtml=pizzamaruStoreMenu(await loadStoreMenu(slug,env));
    html=html.replace('<a href="#menu">메뉴·가격</a>',`<a href="#menu">메뉴·가격</a><a href="#all-menu">전체메뉴</a>`);
    if(storeMenuHtml){html=html.replace('<a href="#menu">대표메뉴</a>','<a href="#menu">메뉴·가격</a>');html=html.replace('<nav class="rs-mobile"><a href="#all-menu">전체메뉴</a>','<nav class="rs-mobile"><a href="#store-menu">메뉴</a>');}
    // The store's full sales menu takes the place of the representative cards; the delivery-app order panel stays.
    if(storeMenuHtml)html=html.replace(/<div id="menu" class="rs-section-head">[\s\S]*?<aside id="order" class="rs-order-side">/,()=>`<span id="menu" class="rs-anchor"></span>${storeMenuHtml}<div class="rs-showcase rs-order-only"><aside id="order" class="rs-order-side">`);
    // Move the delivery-app order links into the right-hand order guide next to the menu.
    if(storeMenuHtml){
      const delivery=html.match(/<div class="rs-showcase rs-order-only"><aside id="order" class="rs-order-side">([\s\S]*?)<\/aside><\/div>/);
      if(delivery&&html.includes('<!--pm-delivery-->')){
        html=html.replace(delivery[0],'');
        // Keep the '배달앱 주문' heading: the release gate expects that phrase on /pizzamaru.
        html=html.replace('<!--pm-delivery-->',()=>`<div id="order" class="rs-pm-delivery">${delivery[1]}</div>`);
      }
    }
    if(storeMenuHtml)html=html.replace('class="rs-action primary" href="#all-menu">메뉴·가격 보기','class="rs-action primary" href="#store-menu">메뉴·가격 보기');
    html=html.replace('<a href="#order">배달주문</a>','<a href="#order">배달주문</a><a href="#social">공식채널</a>');
    html=html.replace('<div id="store" class="rs-info">',`${pizzamaruFullMenu(catalog)}<div id="store" class="rs-info">`);
    html=html.replace('<footer class="rs-footer">',`${pizzamaruSocials()}<footer class="rs-footer">`);
    // Header/footer without repeated titles; the store phone is shown big; footer carries the address
    // (owner direction 2026-12-12). The footer is the page's own service footer, so the platform does
    // not append a second one with the operator's personal number.
    html=html.replace(/<span class="rs-logo-copy"><b>[^<]*<\/b><small>[^<]*<\/small><\/span><\/a>/,`<span class="rs-logo-copy"><b>피자마루 목포대점</b></span></a><a class="rs-head-tel" href="tel:${PIZZAMARU_STORE_PHONE.replace(/-/g,'')}" aria-label="매장 전화 ${PIZZAMARU_STORE_PHONE}">${PIZZAMARU_STORE_PHONE}</a>`);
    html=html.replace(/<a class="rs-call" href="[^"]*">전화 주문<\/a>/,'');
    html=html.replace(/<p class="rs-lead">[^<]*<\/p>/,'');
    html=html.replace(/(<div class="rs-hero-statement">)<small>[^<]*<\/small>/,'$1');
    html=html.replace(/<footer class="rs-footer">[\s\S]*?<\/footer>/,`<footer class="rs-footer rs-store-footer" data-ekodi-service-footer="true"><a class="rs-foot-tel" href="tel:${PIZZAMARU_STORE_PHONE.replace(/-/g,'')}" aria-label="매장 전화 ${PIZZAMARU_STORE_PHONE}">${PIZZAMARU_STORE_PHONE}</a><address>${PIZZAMARU_STORE_ADDRESS}</address><nav aria-label="법적 고지"><a href="https://ekodi.kr/privacy">개인정보처리방침</a><a href="https://ekodi.kr/terms">이용약관</a></nav><small>© ${new Date().getUTCFullYear()} EKODI (에코디). All rights reserved.</small></footer>`);
    if(storeMenuHtml)html=html.replace('</body>','<script defer src="/my/vendor/qrcode.min.js"></script><script defer src="/_ekodi/space/store-order-qr.js?v=20261130a"></script></body>');
    html=html.replace('<nav class="rs-mobile"><a href="#menu">메뉴</a>',`<nav class="rs-mobile"><a href="${storeMenuHtml?'#store-menu':'#all-menu'}">메뉴</a>`);
    // Real HQ product photography in the hero instead of the abstract fallback art.
    const heroPhoto=PIZZAMARU_CATALOG_SNAPSHOT.find((row)=>row.category==='클래식'&&row.name==='콤비네이션 피자')?.image_url;
    if(heroPhoto)html=html.replace('<div class="rs-hero-media no-image"><div class="rs-art"></div>',`<div class="rs-hero-media rs-hero-photo"><img src="${esc(heroPhoto)}" alt="피자마루 콤비네이션 피자 본사 공식 제품 사진" fetchpriority="high" referrerpolicy="no-referrer">`);
    // Premium storefront: drop the internal "verification principle" strip; the photo menu speaks for itself.
    html=html.replace(/<section class="rs-features">[\s\S]*?<\/section>\n?/,'');
    html=html.replace(`<a href="#all-menu">전체메뉴</a>`,`<a href="#all-menu">본사메뉴</a>`);
  }
  if(slug==='yogurt'){
    html=html.replace('<h3>배달앱 주문</h3>','<h3>배달앱에서 바로 주문</h3>');
    if(!html.includes('본사 등록명 ‘무안목포대점’'))html=html.replace('요거트퍼플 목포대점 안내</h3>','요거트퍼플 목포대점 안내</h3><p style="margin:-7px 0 14px;color:var(--muted);font-size:9px">본사 등록명 ‘무안목포대점’</p>');
  }
  const headers=new Headers(response.headers);headers.delete('content-length');headers.delete('content-encoding');headers.delete('etag');
  return new Response(html,{status:response.status,statusText:response.statusText,headers});
}
