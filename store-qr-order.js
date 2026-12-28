// Generic, read-only QR menu ordering surface for EKODI restaurant storefronts.
// Customers pick items, see the total and hand the order to the store by phone
// or by showing the order sheet at the counter. No payment, no server-side
// order mutation and no notifications happen here: real checkout needs a
// merchant-specific, server-verified payment adapter and must not be toggled on
// from this module.
import { groupStoreMenu } from './store-menu-groups.js';

export const STORE_QR_ORDER_REAL_PAYMENT_ENABLED = false;
export const STORE_QR_ORDER_STORES = Object.freeze({
  pizzamaru: Object.freeze({
    slug: 'pizzamaru', name: '피자마루 목포대점', brand: '피자마루', kicker: 'PIZZAMARU MOKPO UNIV · QR ORDER',
    fallbackPhone: '061-453-8295', address: '전남광주 무안군 청계면 승달산길 37-1', theme: '#0f6b3a', accent: '#f39a1e',
    order: ['레귤러 클래식', '레귤러 몬스터', '레귤러 옵션', '투탑박스', '점보(', '점보 옵션', '클래식(L)', '클래식(L) 옵션', '반반피자', '몬스터(L)', '골드(L)', '바이트(L)', '시카고', '1인 피자', '원형 1인', '피자 사이드', '소스', '음료', '주류'],
    aliases: { '클래식': '클래식(L)' }
  })
});
export const STORE_QR_ORDER_ASSET_VERSION = '20261229d';
// Bank transfer details shown until online payment is approved. Only fill these
// with details confirmed by the store owner; never guess an account number.
// Env override: STORE_DEPOSIT_<SLUG> = "은행|계좌번호|예금주".
export const STORE_DEPOSIT_ACCOUNTS = Object.freeze({
  // Confirmed by the store owner on 2026-11-30.
  pizzamaru: Object.freeze({ bank: '신한은행', number: '110-248-100718', holder: '박은희' }),
  bbqcg: Object.freeze({ bank: '신한은행', number: '110-248-100718', holder: '박은희' })
});
export function storeDepositAccount(slug, env = {}) {
  const raw = String(env?.[`STORE_DEPOSIT_${String(slug).toUpperCase()}`] || '').trim();
  if (raw) {
    const [bank, number, holder] = raw.split('|').map((v) => v.trim());
    if (bank && /^[0-9-]{6,30}$/.test(number || '') && holder) return Object.freeze({ bank, number, holder });
  }
  const fixed = STORE_DEPOSIT_ACCOUNTS[slug];
  return fixed && fixed.bank && fixed.number && fixed.holder ? fixed : null;
}
const VERIFIED_BASIS = ['brand_official', 'platform_verified', 'operator_verified', 'pos_verified'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const text = (value, max = 120) => String(value ?? '').trim().slice(0, max);

export function storeQrOrderPath(slug) { return `/${slug}/order`; }
export function isStoreQrOrderSlug(slug) { return Object.prototype.hasOwnProperty.call(STORE_QR_ORDER_STORES, slug); }

export function verifiedStoreOrderMenu(snapshot, limit = 300) {
  if (!Array.isArray(snapshot?.menu)) return [];
  const seen = new Set();
  return snapshot.menu.filter((row) => {
    const id = text(row?.id, 40);
    const price = typeof row?.base_price === 'number' ? row.base_price : Number.NaN;
    if (!uuid.test(id) || seen.has(id) || !text(row?.name, 80)) return false;
    if (!Number.isSafeInteger(price) || price <= 0 || price > 500000) return false;
    if (!VERIFIED_BASIS.includes(text(row?.source_basis, 40))) return false;
    if (!row?.verified_at || !Number.isFinite(Date.parse(row.verified_at))) return false;
    const availability = text(row?.availability ?? 'available', 40).toLowerCase();
    if (availability === 'hidden' || availability === 'sold_out') return false;
    seen.add(id); return true;
  }).slice(0, limit).map((row) => Object.freeze({
    id: text(row.id, 40), name: text(row.name, 80), category: text(row.category || '메뉴', 40),
    description: text(row.description, 240), base_price: Number(row.base_price), availability: 'available'
  }));
}

function phoneHref(value) {
  const digits = String(value ?? '').replace(/[^0-9+]/g, '');
  return digits.length >= 8 && digits.length <= 16 ? 'tel:' + digits : '';
}

export function tableLabel(url) {
  try {
    const raw = new URL(url).searchParams.get('table') || '';
    const clean = raw.replace(/[^0-9A-Za-z가-힣-]/g, '').slice(0, 12);
    return clean;
  } catch { return ''; }
}

async function loadSnapshot(slug, env, fetchImpl) {
  if (!env?.SUPABASE_URL || !env?.SUPABASE_PUBLISHABLE_KEY) return null;
  try {
    const response = await fetchImpl(new URL('/rest/v1/rpc/store_user_site_public_snapshot', env.SUPABASE_URL), {
      method: 'POST', headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: JSON.stringify({ p_slug: slug })
    });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}

export function renderStoreOrderTabs(groups) {
  if (!Array.isArray(groups) || !groups.length) return '';
  const nav = groups.map((group, index) => `<a href="#qo-${index}" role="tab" id="qo-tab-${index}" aria-controls="qo-${index}" aria-selected="${index === 0 ? 'true' : 'false'}" data-tab="${index}">${esc(group.label)} <small>${group.items.length}</small></a>`).join('');
  const sections = groups.map((group, index) => `<section class="qo-group" id="qo-${index}" role="tabpanel" aria-labelledby="qo-tab-${index}" data-panel="${index}"><h2>${esc(group.label)} <small>${group.items.length}개</small></h2>${group.items.map((item) => `<article class="qo-item"><div><h3>${esc(item.name)}</h3>${item.description ? `<p>${esc(item.description)}</p>` : ''}<strong>${item.base_price.toLocaleString('ko-KR')}원</strong></div><div class="qo-qty" data-id="${esc(item.id)}"><button type="button" data-step="-1" aria-label="${esc(item.name)} 빼기">−</button><output data-qty-for="${esc(item.id)}" data-name="${esc(item.name)}" data-price="${item.base_price}" data-item-price="${item.base_price}">0</output><button type="button" data-step="1" aria-label="${esc(item.name)} 담기">+</button></div></article>`).join('')}</section>`).join('');
  return `<nav class="qo-nav" role="tablist" aria-label="메뉴 분류">${nav}</nav>${sections}`;
}

// Tables per store (owner direction 2026-12-28: 12 each). A guest who changes seats picks the new number here
// or scans the new table's QR; the order sheet then shows both numbers so staff can follow the move.
export const STORE_TABLE_COUNT = 12;
function tableOptions(table) {
  const numbers = Array.from({ length: STORE_TABLE_COUNT }, (_, i) => String(i + 1));
  if (table && !numbers.includes(table)) numbers.push(table);
  return `<option value="">번호 없음·포장</option>${numbers.map((n) => `<option value="${esc(n)}"${n === table ? ' selected' : ''}>테이블 ${esc(n)}</option>`).join('')}`;
}

export function renderStoreOrderSummary({ slug = '', storeName, table = '', phone = '', phoneText = '', extraActions = '', note = '온라인 결제는 지원하지 않습니다. 금액은 매장 판매가 기준이며 옵션·쿠폰은 매장에서 최종 확인합니다.' }) {
  return `<aside class="qo-summary" id="qo-summary" aria-labelledby="qo-summary-h" data-store="${esc(storeName)}" data-table="${esc(table)}" data-slug="${esc(slug)}"><div id="qo-sent" class="qo-sent" aria-live="polite"></div><h2 id="qo-summary-h">🛒 주문 내역<small id="qo-table-now">${table ? `테이블 ${esc(table)}` : ''}</small></h2><div class="qo-table"><label for="qo-table">테이블 번호</label><select id="qo-table">${tableOptions(table)}</select><p>자리를 옮기셨으면 번호를 바꿔 주세요. 이미 주문하셨다면 직원에게도 꼭 알려 주세요.</p></div><ol id="qo-lines" class="qo-lines"><li class="qo-line qo-line-empty">메뉴의 + 버튼을 눌러 담아 주세요.</li></ol><div class="qo-total-row"><span>합계 <b class="qo-count-val" id="qo-count">0</b>개</span><strong class="qo-total-val" id="qo-total">0원</strong></div><button type="button" id="qo-send" class="qo-send" hidden>매장으로 주문 보내기</button><p class="qo-paycheck"><strong>결제확인</strong><span>매장 직원 확인 전</span></p><p class="qo-note" id="qo-note">${esc(note)}</p><div class="qo-actions"><button type="button" id="qo-copy">주문서 복사</button>${phone ? `<a class="qo-call" href="${esc(phone)}" aria-label="매장 전화 ${esc(phoneText)}">📞 전화 주문</a>` : ''}${extraActions}<button type="button" id="qo-clear">비우기</button></div></aside>`;
}

export function renderStoreOrderBar() {
  return `<a class="qo-bar" href="#qo-summary" aria-label="주문 내역으로 이동"><span>🛒 주문 내역 <b class="qo-count-val">0</b>개</span><strong class="qo-total-val">0원</strong><em>보기 ↓</em></a><div id="qo-toast" role="status" aria-live="polite"></div>`;
}

// Menu column + order summary. Mobile: tabs (all visible) → selected category → order summary at the bottom.
// Wide screens: order summary becomes a sticky right-hand column.
export function renderStoreOrderLayout(groups, summaryOptions, emptyHtml = '') {
  const menu = Array.isArray(groups) && groups.length ? renderStoreOrderTabs(groups) : emptyHtml;
  return `<div class="qo-layout"><div class="qo-menu">${menu}</div>${renderStoreOrderSummary(summaryOptions)}</div>`;
}


// Same footer as the store's home page (phone · address · legal · copyright). Marked as the service's own
// footer so the platform does not append its generic "Space" footer (owner request 2026-12-28).
export function renderStoreOrderFooter(store, phone = '', phoneText = '') {
  return `<footer class="qo-foot" data-ekodi-service-footer="true"><strong>${esc(store.name)}</strong>${phone ? `<a class="qo-foot-tel" href="${esc(phone)}" aria-label="매장 전화 ${esc(phoneText)}">${esc(phoneText)}</a>` : ''}${store.address ? `<address>${esc(store.address)}</address>` : ''}<nav aria-label="법적 고지"><a href="https://ekodi.kr/privacy">개인정보처리방침</a><a href="https://ekodi.kr/terms">이용약관</a></nav><small>© ${new Date().getUTCFullYear()} EKODI (에코디). All rights reserved.</small></footer>`;
}

export async function renderStoreQrOrderPage(request, env = {}, slug, fetchImpl = fetch) {
  const store = STORE_QR_ORDER_STORES[slug];
  if (!store) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { allow: 'GET, HEAD', 'cache-control': 'no-store' } });
  const snapshot = await loadSnapshot(slug, env, fetchImpl);
  const menu = verifiedStoreOrderMenu(snapshot);
  const groups = groupStoreMenu(menu, { order: store.order, aliases: store.aliases });
  const phoneText = text(snapshot?.store?.phone || store.fallbackPhone, 20);
  const phone = phoneHref(phoneText);
  const table = tableLabel(request.url);
  const deposit = storeDepositAccount(slug, env);
  const empty = '<div class="qo-empty"><strong>판매 메뉴를 불러오지 못했습니다.</strong><p>잠시 후 다시 열거나 매장으로 전화 주문해 주세요.</p></div>';
  const html = `<!doctype html><html lang="ko" data-store-order="${esc(slug)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="color-scheme" content="light dark"><meta name="theme-color" content="${esc(store.theme)}"><meta name="description" content="${esc(store.name)} QR 주문 — 매장 판매 메뉴와 가격을 고르고 주문서를 만들어 전화 또는 카운터에서 주문합니다."><link rel="canonical" href="https://ekodi.kr${storeQrOrderPath(slug)}"><link rel="stylesheet" href="/_ekodi/space/store-order.css?v=${STORE_QR_ORDER_ASSET_VERSION}"><title>QR 주문 | ${esc(store.name)}</title></head><body>
<a class="qo-skip" href="#qo-main">본문으로 이동</a>
<header class="qo-hero"><div class="qo-wrap"><p>${esc(store.kicker)}</p><h1>${esc(store.name)} QR 주문</h1><p class="qo-lead" data-qo-lead>메뉴를 담으면 주문서가 만들어집니다. ${table ? `<b data-qo-table>테이블 ${esc(table)}</b> 주문서로 카운터에 보여 주시거나` : '주문서를'} 매장 전화로 불러 주세요. 결제는 매장에서 합니다.</p><a class="qo-back" href="/${esc(slug)}">매장 홈으로</a></div></header>
<main id="qo-main" class="qo-wrap">${renderStoreOrderLayout(groups, { slug, storeName: store.name, table, phone, phoneText }, empty)}<section class="qo-deposit" aria-labelledby="qo-deposit-h"><h2 id="qo-deposit-h">입금 안내</h2><p>온라인 주문결제가 열리기 전까지는 매장 결제 또는 계좌이체로 결제합니다.</p>${deposit ? `<dl><dt>은행</dt><dd>${esc(deposit.bank)}</dd><dt>계좌번호</dt><dd><b id="qo-account">${esc(deposit.number)}</b> <button type="button" id="qo-copy-account" data-account="${esc(deposit.number)}">계좌 복사</button></dd><dt>예금주</dt><dd>${esc(deposit.holder)}</dd></dl><p class="qo-note">입금자명에 주문자 이름(또는 테이블 번호)을 적고, 이체 후 매장에 주문서를 보여 주거나 전화로 알려 주세요.</p>` : `<p class="qo-note"><b>입금계좌는 매장에서 안내합니다.</b> ${phone ? `<a href="${esc(phone)}">${esc(phoneText)}</a>로 문의해 주세요.` : '카운터에 문의해 주세요.'}</p>`}</section></main>
${renderStoreOrderFooter(store, phone, phoneText)}
${renderStoreOrderBar()}
<script defer src="/_ekodi/space/store-order.js?v=${STORE_QR_ORDER_ASSET_VERSION}"></script></body></html>`;
  return new Response(request.method === 'HEAD' ? null : html, { headers: {
    'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex,nofollow,noarchive',
    'x-ekodi-workspace': slug, 'x-ekodi-order-mode': 'menu-sheet-no-payment'
  } });
}

export const storeOrderComponentCss = String.raw`.qo-layout{display:block}.qo-menu{min-width:0}
.qo-nav{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 4px;padding:0}.qo-nav a{display:inline-flex;align-items:center;gap:4px;padding:8px 12px;border:1px solid #ddd6ca;border-radius:999px;background:#fff;color:#1c2421;text-decoration:none;font-size:13px;font-weight:750;line-height:1.25}.qo-nav a[aria-selected=true]{background:#0f6b3a;border-color:#0f6b3a;color:#fff}.qo-nav small{opacity:.7;font-weight:600}
.qo-group{scroll-margin-top:16px;margin:12px 0 18px}.qo-group[hidden]{display:none}.qo-group h2{font-size:18px;margin:6px 0 10px;color:#1c2421}.qo-group h2 small{font-size:12px;color:#6c7270;font-weight:600}.qo-group>.qo-item{margin-bottom:8px}
.qo-item{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 14px;background:#fff;border:1px solid #ece5da;border-radius:12px}.qo-item>div:first-child{min-width:0}.qo-item h3{margin:0;font-size:15px;line-height:1.35;color:#1c2421}.qo-item p{margin:3px 0 2px;font-size:12px;line-height:1.45;color:#6c7270}.qo-item strong{display:block;margin-top:2px;font-size:15px;color:#1c2421}.qo-item.on{border-color:#0f6b3a;box-shadow:0 0 0 1px #0f6b3a inset;background:#f5fbf7}
.qo-qty{display:flex;align-items:center;gap:4px;flex:none}.qo-qty button{width:38px;height:38px;border-radius:10px;border:1px solid #cfc7ba;background:#fff;color:#1c2421;font-size:20px;line-height:1;cursor:pointer;padding:0}.qo-qty button[data-step="1"]{background:#0f6b3a;border-color:#0f6b3a;color:#fff}.qo-qty output{min-width:24px;text-align:center;font-weight:850;font-size:15px;color:#1c2421}
.qo-empty{background:#fff;border:1px dashed #c8bfb2;border-radius:12px;padding:20px}
.qo-summary{margin:18px 0 10px;padding:16px;background:#fff;border:2px solid #0f6b3a;border-radius:14px;color:#1c2421;scroll-margin-top:16px}.qo-summary h2{margin:0 0 8px;font-size:17px;color:#1c2421}.qo-summary h2 small{font-size:12px;font-weight:700;color:#0f6b3a}
.qo-table{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:6px 12px;margin:0 0 10px;padding:10px 12px;border-radius:11px;background:#f6f4ef;color:#1c2421}.qo-table label{font-size:14px;font-weight:800}.qo-table select{min-height:44px;padding:0 10px;border:1px solid #cfc7ba;border-radius:10px;background:#fff;color:#1c2421;font:inherit;font-size:16px;font-weight:800}.qo-table p{grid-column:1/-1;margin:0;font-size:12px;line-height:1.5;color:#5d6361}
.qo-send{display:block;width:100%;min-height:56px;margin:10px 0 0;border:0;border-radius:12px;background:#c8102e;color:#fff;font:inherit;font-size:18px;font-weight:900;cursor:pointer}.qo-send[hidden]{display:none}.qo-send:disabled{opacity:.55}.qo-send:focus-visible,.qo-ord button:focus-visible{outline:3px solid #f39a1e;outline-offset:2px}
.qo-ord{margin:0 0 14px;padding:14px;border:2px solid #0f7a43;border-radius:12px;background:#f1faf4;color:#1c2421}.qo-ord.wait{border-color:#c77700;background:#fff8ea}.qo-ord.end{border-color:#cfc7ba;background:#f7f5f0}.qo-ord strong{display:block;font-size:19px;color:#1c2421!important}.qo-ord p{margin:4px 0 0;font-size:14px;line-height:1.5;color:#1c2421!important}.qo-ord .qo-pay{font-size:18px;font-weight:900}.qo-ord div{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.qo-ord button{flex:1 1 130px;min-height:46px;border:1px solid #8f8a80;border-radius:10px;background:#fff;color:#1c2421;font:inherit;font-size:15px;font-weight:800;cursor:pointer}
.qo-paycheck{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 12px;margin:10px 0;padding:10px 14px;border:2px solid #1c2421;border-radius:11px;background:#fff;color:#1c2421}.qo-summary .qo-paycheck{margin:12px 0}.qo-summary .qo-paycheck strong{font-size:24px;font-weight:900;letter-spacing:-.02em;color:#1c2421!important}.qo-summary .qo-paycheck span{font-size:14px;font-weight:800;color:#b3261e}.qo-summary h2 small{margin-left:6px}@media(prefers-color-scheme:light){.qo-table select{background:#fff!important;border-color:#cfc7ba!important;color:#1c2421!important}}
.qo-lines{margin:0;padding:0;list-style:none;font-size:14px}.qo-line{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px dashed #eee6d8;color:#1c2421}.qo-line span{min-width:0}.qo-line b{white-space:nowrap}.qo-line-empty{color:#6c7270;justify-content:center}
.qo-total-row{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:12px 0 4px;font-weight:800;color:#1c2421}.qo-total-row strong{font-size:22px;color:#0f6b3a}
.qo-note{font-size:12px;color:#6c7270;margin:8px 0}.qo-actions{display:flex;flex-wrap:wrap;gap:8px}.qo-actions button,.qo-actions a{flex:1 1 130px;display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 12px;border-radius:11px;border:1px solid #cfc7ba;background:#fff;font:inherit;font-weight:800;color:#1c2421;text-decoration:none;cursor:pointer;text-align:center;white-space:nowrap;font-size:15px}.qo-actions .qo-call{background:#0f6b3a;border-color:#0f6b3a;color:#fff}.qo-actions button[disabled]{opacity:.55;cursor:not-allowed}
.qo-bar{position:fixed;left:0;right:0;bottom:0;z-index:50;display:flex;align-items:center;gap:10px;padding:14px max(16px,env(safe-area-inset-left)) calc(14px + env(safe-area-inset-bottom));background:#0f6b3a;color:#fff;text-decoration:none;font-weight:800;box-shadow:0 -6px 20px rgba(0,0,0,.12)}.qo-bar strong{margin-left:auto;font-size:18px}.qo-bar em{font-style:normal;font-size:12px;opacity:.9}
.qo-deposit{margin:22px 0 10px;padding:16px;border:1px solid #e3d9c6;border-radius:12px;background:#fffdf6;color:#1c2421}.qo-deposit h2{margin:0 0 6px;font-size:17px;color:#1c2421}.qo-deposit p{margin:0 0 8px;font-size:13px}.qo-deposit dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:8px 0;font-size:15px}.qo-deposit dt{color:#6c7270}.qo-deposit dd{margin:0;color:#1c2421}.qo-deposit button{margin-left:6px;padding:4px 10px;border:1px solid #cfc7ba;border-radius:8px;background:#fff;color:#1c2421;font:inherit;font-size:12px;cursor:pointer}
#qo-toast{position:fixed;left:50%;bottom:90px;z-index:60;transform:translateX(-50%);background:#1c2421;color:#fff;padding:9px 14px;border-radius:10px;font-size:13px;opacity:0;transition:opacity .2s;pointer-events:none}#qo-toast.show{opacity:1}
.qo-nav a:focus-visible,.qo-qty button:focus-visible,.qo-actions :focus-visible,.qo-bar:focus-visible{outline:3px solid #f39a1e;outline-offset:2px}
@media(max-width:899px){body{padding-bottom:76px!important}}
@media(min-width:900px){.qo-layout{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:24px;align-items:start}.qo-summary{position:sticky;top:16px;margin-top:12px;max-height:calc(100vh - 32px);overflow:auto}.qo-lines{max-height:46vh;overflow:auto}.qo-bar{display:none}.qo-nav a{font-size:14px;padding:9px 14px}#qo-toast{bottom:24px}}
@media(min-width:1180px){.qo-group:not([hidden]){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.qo-group h2{grid-column:1/-1}.qo-group>.qo-item{margin:0}}
@media(prefers-reduced-motion:reduce){#qo-toast{transition:none}}
@media(prefers-color-scheme:dark){html[data-store-order]{color-scheme:dark}html[data-store-order] .qo-table{background:#202a25;color:#eef3ef}html[data-store-order] .qo-table select{background:#18201c!important;border-color:#3a4a41!important;color:#eef3ef!important}html[data-store-order] .qo-table p{color:#a9b8af}html[data-store-order] body{background:#0f1512;color:#eef3ef}html[data-store-order] .qo-hero{background:#0c4d2b}html[data-store-order] .qo-nav a{background:#18201c;border-color:#2d3b33;color:#eef3ef}html[data-store-order] .qo-nav a[aria-selected=true]{background:#1f8a4f;border-color:#1f8a4f;color:#fff}html[data-store-order] .qo-group h2,html[data-store-order] .qo-summary h2,html[data-store-order] .qo-total-row{color:#f2f6f3}html[data-store-order] .qo-group h2 small{color:#9fb0a6}html[data-store-order] .qo-item{background:#18201c;border-color:#2b3a32}html[data-store-order] .qo-item h3,html[data-store-order] .qo-item strong,html[data-store-order] .qo-qty output{color:#f2f6f3}html[data-store-order] .qo-item p{color:#a9b8af}html[data-store-order] .qo-item.on{background:#163323;border-color:#2fa868;box-shadow:0 0 0 1px #2fa868 inset}html[data-store-order] .qo-qty button{background:#202a25;border-color:#3a4a41;color:#eef3ef}html[data-store-order] .qo-qty button[data-step="1"]{background:#1f8a4f;border-color:#1f8a4f;color:#fff}html[data-store-order] .qo-empty{background:#18201c;border-color:#3a4a41;color:#eef3ef}html[data-store-order] .qo-summary{background:#141b17;border-color:#2fa868;color:#eef3ef}html[data-store-order] .qo-summary h2 small,html[data-store-order] .qo-total-row strong{color:#5fd394}html[data-store-order] .qo-note,html[data-store-order] .qo-line-empty{color:#a9b8af}html[data-store-order] .qo-line{border-color:#2b3a32;color:#eef3ef}html[data-store-order] .qo-actions button,html[data-store-order] .qo-actions a{background:#202a25;border-color:#3a4a41;color:#eef3ef}html[data-store-order] .qo-actions .qo-call{background:#1f8a4f;border-color:#1f8a4f;color:#fff}html[data-store-order] .qo-bar{background:#1f8a4f}html[data-store-order] .qo-deposit{background:#1d1a12;border-color:#4a3f28;color:#f3ead6}html[data-store-order] .qo-deposit h2,html[data-store-order] .qo-deposit dd,html[data-store-order] .qo-deposit p{color:#f3ead6}html[data-store-order] .qo-deposit dt{color:#c9bc9c}html[data-store-order] .qo-deposit button{background:#2a2518;border-color:#5a4c30;color:#f3ead6}html[data-store-order] .qo-deposit a{color:#ffd58a}}`;
const storeOrderPageCss = String.raw`:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:#fbf8f2;color:#1c2421;font-family:system-ui,-apple-system,"Noto Sans KR","Malgun Gothic",sans-serif;line-height:1.55}
.qo-skip{position:absolute;left:-9999px}.qo-skip:focus{left:10px;top:10px;background:#fff;padding:8px;z-index:9}
.qo-wrap{width:min(980px,calc(100% - 28px));margin:0 auto}
.qo-hero{background:#0f6b3a;color:#fff;padding:18px 0 16px}.qo-hero p{margin:0;font-size:11px;font-weight:800;letter-spacing:.08em;opacity:.85}.qo-hero h1{margin:4px 0;font-size:clamp(22px,5.5vw,32px);line-height:1.2;letter-spacing:-.03em}.qo-hero .qo-lead{font-size:13px;letter-spacing:0;font-weight:500;opacity:.95}.qo-back{display:inline-block;margin-top:6px;color:#fff;font-size:13px}
.qo-foot{display:grid;justify-items:center;gap:4px;margin-top:20px;padding:18px 16px 20px;background:#0c3a22;color:#e6efe8;text-align:center}.qo-foot>strong{font-size:15px;color:#f1d9a6}.qo-foot-tel{color:#fff;font-size:26px;font-weight:900;line-height:1.25;text-decoration:none;font-variant-numeric:tabular-nums}.qo-foot address{font-style:normal;font-size:14px;color:#d9e6dc}.qo-foot nav{display:flex;gap:18px}.qo-foot nav a{padding:6px 0;color:#f1d9a6;font-size:13px;font-weight:700;text-decoration:none}.qo-foot>small{font-size:12px;color:#b9cbbe}html[data-store-order] .qo-foot a:not(.qo-foot-tel){color:#f1d9a6!important}.qo-foot a:focus-visible{outline:3px solid #f39a1e;outline-offset:2px}
@media(max-width:899px){html[data-store-order] body{padding-bottom:0!important}html[data-store-order] .qo-foot{padding-bottom:calc(76px + env(safe-area-inset-bottom))}html[data-store-order] .qo-bar{padding-right:52px}}
html[data-store-order][data-store-order] body{background:#fbf8f2!important}@media(prefers-color-scheme:dark){html[data-store-order][data-store-order] body{background:#0f1512!important}}
`;
export function storeQrOrderCss() {
  return new Response(storeOrderPageCss + storeOrderComponentCss, { headers: { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } });
}

// Sending an order (STORE-TABLE-ORDER-001). Runs inside the cart script. The button appears only while the store has
// turned ordering on; otherwise the page stays a show-to-staff sheet. The order key lives only in this phone's browser.
const storeOrderSendJs = String.raw`
const slug=summary.dataset.slug,sendBtn=document.getElementById('qo-send'),sentBox=document.getElementById('qo-sent'),SENT='ekodi-qo-sent:'+slug,DRAFT='ekodi-qo-draft:'+slug;
const lead=document.querySelector('[data-qo-lead]'),leadText=lead?.textContent||'';
let sentList=[],views=new Map(),open=false,sending=false;
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},put=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch{}};
async function api(path,body){const r=await fetch('/api/store-orders/'+path,{method:'POST',headers:{'content-type':'application/json','x-ekodi-intake-request':'1'},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(12000)}).catch(()=>null);const d=r?await r.json().catch(()=>null):null;
 if(r&&r.ok&&d?.ok)return {order:d.order};return {code:d?.code||'offline',error:d?.error||'연결이 고르지 않습니다. 주문이 전달됐는지 확인하지 못했습니다.'}}
const live=v=>v&&(v.status==='pending'||v.status==='confirmed');
const hhmm=v=>new Date(v).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false});
function drawSent(){sentBox.replaceChildren(...sentList.map(s=>{const v=views.get(s.k);if(!v)return null;const c=document.createElement('section'),h=document.createElement('strong'),add=(t,cls)=>{const p=document.createElement('p');p.textContent=t;if(cls)p.className=cls;c.append(p)};
 const late=v.status==='pending'&&Date.now()-s.at>180000;c.className='qo-ord '+(v.status==='pending'?'wait':live(v)?'':'end');
 h.textContent=v.no+'번 주문 · '+({pending:late?'직원에게 이 화면을 보여 주세요':'매장 확인을 기다리고 있습니다',confirmed:'매장에서 접수했습니다',completed:'완료된 주문입니다',cancelled:'취소된 주문입니다'}[v.status]||'확인 중');c.append(h);
 if(late)add('3분이 지나도 매장에서 접수하지 않았습니다.');
 add((v.table_first!==v.table?'테이블 '+v.table_first+' → '+v.table+' 자리 이동':'테이블 '+v.table)+' · '+v.items.map(i=>i.name+' × '+i.quantity).join(', ')+' · '+won(v.total));
 if(v.status!=='cancelled')add(v.paid_at?'결제확인 · 매장에서 '+hhmm(v.paid_at)+'에 확인':'결제확인 · 매장 직원 확인 전','qo-pay');
 if(live(v)){const row=document.createElement('div'),b=(t,f)=>{const x=document.createElement('button');x.type='button';x.textContent=t;x.onclick=async()=>{x.disabled=true;await f();x.disabled=false};row.append(x)};
  if(table&&table!==v.table)b('이 주문을 테이블 '+table+'번으로 옮기기',()=>moveOrder(s));
  if(v.status==='pending')b('주문 취소',async()=>{if(!confirm(v.no+'번 주문을 취소할까요?'))return;const r=await api('guest',{key:s.k,action:'cancel'});if(r.order)views.set(s.k,r.order);else say(r.error);await poll()});
  if(row.children.length)c.append(row)}
 return c}).filter(Boolean))}
async function moveOrder(s){const r=await api('guest',{key:s.k,action:'move',table});if(r.order){views.set(s.k,r.order);say('매장에 테이블 '+table+'번으로 알렸습니다.')}else say(r.error);drawSent()}
async function poll(){for(const s of [...sentList]){const v=views.get(s.k);if(v&&!live(v))continue;const r=await api('guest',{key:s.k,action:'status'});if(r.order)views.set(s.k,r.order);else if(r.code==='order_not_found'){sentList=sentList.filter(x=>x!==s);put(SENT,sentList)}}drawSent()}
async function checkOpen(){const r=await fetch('/api/store-orders/open?slug='+encodeURIComponent(slug),{cache:'no-store'}).then(x=>x.ok?x.json():null).catch(()=>null);open=r?.open===true;sendBtn.hidden=!open;if(lead)lead.textContent=open?'메뉴를 담고 「매장으로 주문 보내기」를 눌러 주세요. 결제는 매장에서 합니다.':leadText;const n=document.getElementById('qo-note');if(n)n.hidden=open}
function remember(k,order){sentList=[{k,at:Date.parse(order.created_at)||Date.now()},...sentList.filter(x=>x.k!==k)].slice(0,8);put(SENT,sentList);put(DRAFT,null);views.set(k,order);qty.clear();from='';showTable();render();save();drawSent();sentBox.scrollIntoView({behavior:'smooth',block:'center'})}
async function send(){if(sending)return;const r=render();if(!r.items){say('메뉴를 먼저 담아 주세요.');return}
 if(!table){say('테이블 번호를 먼저 골라 주세요.');select?.focus();return}
 if(!confirm('테이블 '+table+'번 · '+r.items+'개 · '+won(r.sum)+'\n매장으로 주문을 보낼까요?'))return;
 sending=true;sendBtn.disabled=true;sendBtn.textContent='보내는 중…';
 try{const old=get(DRAFT,null);
  // 지난번에 응답을 못 받은 주문이 실제로는 들어갔을 수 있다. 먼저 확인해 두 번 들어가지 않게 한다.
  if(old){const o=await api('guest',{key:old,action:'status'});if(o.order){remember(old,o.order);say('앞서 보낸 주문이 이미 매장에 전달되어 있습니다.');return}if(o.code!=='order_not_found'){say(o.error);return}}
  const key=[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');put(DRAFT,key);
  const items=[...qty].filter(x=>x[1]>0&&document.querySelector('output[data-qty-for="'+CSS.escape(x[0])+'"]')).map(([id,q])=>({id,q}));
  const o=await api('submit',{slug,key,table,items,total:r.sum});
  if(o.order){remember(key,o.order);say('매장으로 주문을 보냈습니다.')}
  else{if(!['offline','unavailable'].includes(o.code))put(DRAFT,null);say(o.error);if(o.code==='not_accepting')checkOpen()}
 }finally{sending=false;sendBtn.disabled=false;sendBtn.textContent='매장으로 주문 보내기'}}
if(slug&&sendBtn&&sentBox){sentList=get(SENT,[]).filter(s=>s&&/^[0-9a-f]{64}$/.test(s.k)&&Date.now()-s.at<43200000);
 sendBtn.addEventListener('click',send);checkOpen();if(sentList.length)poll();
 select?.addEventListener('change',async()=>{for(const s of sentList){const v=views.get(s.k);if(live(v)&&table&&table!==v.table)await moveOrder(s)}drawSent()});
 setInterval(()=>{if(!document.hidden&&sentList.some(s=>!views.get(s.k)||live(views.get(s.k))))poll()},7000);
 setInterval(()=>{if(!document.hidden)checkOpen()},60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkOpen();if(sentList.length)poll()}})}`;

export const storeOrderClientJs = String.raw`(()=>{'use strict';
const summary=document.querySelector('.qo-summary');if(!summary)return;
const lines=document.getElementById('qo-lines'),toast=document.getElementById('qo-toast');
const qty=new Map();let timer;
// The cart lives only in this phone's browser for 3 hours, so scanning the new table's QR keeps the order.
// Picking a table by hand also rewrites ?table=, or a reload would silently fall back to the scanned QR's table.
const KEY='ekodi-qo:'+summary.dataset.store,TTL=3*60*60*1000,select=document.getElementById('qo-table'),now=document.getElementById('qo-table-now');
let table=summary.dataset.table||'',from='';
try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s&&Date.now()-s.at<TTL&&Array.isArray(s.q)&&s.q.length){for(const [id,n] of s.q)if(Number.isInteger(n)&&n>0&&n<=20)qty.set(String(id),n);const old=String(s.t||'');from=String(s.f||'');if(!table)table=old;else if(old&&old!==table&&!from)from=old}}catch{}
function save(){try{const q=[...qty].filter(x=>x[1]>0);if(q.length)localStorage.setItem(KEY,JSON.stringify({at:Date.now(),t:table,f:from,q}));else localStorage.removeItem(KEY)}catch{}}
const place=()=>table?(from&&from!==table?'테이블 '+from+' → '+table+' 자리 이동':'테이블 '+table):'';
function showTable(){if(from===table)from='';if(select){if(table&&![...select.options].some(o=>o.value===table))select.add(new Option('테이블 '+table,table));select.value=table}summary.dataset.table=table;if(now)now.textContent=place();document.querySelectorAll('[data-qo-table]').forEach(el=>{el.textContent=table?'테이블 '+table:'번호 없음'})}
select?.addEventListener('change',()=>{const has=[...qty.values()].some(n=>n>0);if(has&&table&&!from)from=table;table=select.value;if(!table)from='';try{const u=new URL(location.href);if(table)u.searchParams.set('table',table);else u.searchParams.delete('table');history.replaceState(null,'',u)}catch{}showTable();save();if(table)say(from&&from!==table?'테이블 '+table+'번으로 옮겼습니다. 직원에게도 알려 주세요.':'테이블 '+table+'번입니다.')});
const say=m=>{if(!toast)return;toast.textContent=m;toast.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>toast.classList.remove('show'),2600)};
const won=n=>n.toLocaleString('ko-KR')+'원';
const tabs=[...document.querySelectorAll('.qo-nav [data-tab]')],panels=[...document.querySelectorAll('[data-panel]')];
function show(i,reveal){tabs.forEach(t=>t.setAttribute('aria-selected',String(t.dataset.tab===String(i))));let active;panels.forEach(p=>{p.hidden=p.dataset.panel!==String(i);if(!p.hidden)active=p});if(reveal&&active){const top=active.getBoundingClientRect().top;if(top<0||top>window.innerHeight*0.7)window.scrollTo({top:Math.max(0,top+window.scrollY-12),behavior:'smooth'})}}
tabs.forEach(t=>t.addEventListener('click',e=>{e.preventDefault();show(t.dataset.tab,true)}));
if(tabs.length)show(0,false);
function render(){let sum=0,items=0;const seen=new Set();lines.textContent='';for(const out of document.querySelectorAll('output[data-qty-for]')){const q=qty.get(out.dataset.qtyFor)||0;out.textContent=String(q);out.closest('.qo-item')?.classList.toggle('on',q>0);if(!q||seen.has(out.dataset.qtyFor))continue;seen.add(out.dataset.qtyFor);const price=Number.parseInt(out.dataset.price,10);if(!Number.isSafeInteger(price))continue;sum+=q*price;items+=q;const li=document.createElement('li');li.className='qo-line';const n=document.createElement('span');n.textContent=out.dataset.name+' × '+q;const a=document.createElement('b');a.textContent=won(q*price);li.append(n,a);li.dataset.sheet=out.dataset.name+' × '+q+' = '+won(q*price);lines.append(li)}
if(!items){const e=document.createElement('li');e.className='qo-line qo-line-empty';e.textContent='메뉴의 + 버튼을 눌러 담아 주세요.';lines.append(e)}
document.querySelectorAll('.qo-total-val').forEach(el=>{el.textContent=won(sum)});document.querySelectorAll('.qo-count-val').forEach(el=>{el.textContent=String(items)});return {sum,items}}
document.addEventListener('click',e=>{const b=e.target.closest('.qo-qty button');if(!b)return;const id=b.parentElement.dataset.id;const next=Math.max(0,Math.min(20,(qty.get(id)||0)+Number(b.dataset.step)));qty.set(id,next);render();save()});
function sheet(){const r=render();if(!r.items)return '';const head=summary.dataset.store+' 주문'+(place()?' ('+place()+')':'');return [head,...[...lines.children].filter(li=>li.dataset.sheet).map(li=>'- '+li.dataset.sheet),'합계 '+won(r.sum),'[결제확인] 매장 직원 확인 전'].join('\n')}
document.getElementById('qo-copy')?.addEventListener('click',async()=>{const t=sheet();if(!t){say('메뉴를 먼저 담아 주세요.');return}try{await navigator.clipboard.writeText(t);say('주문서를 복사했습니다.')}catch{say('복사하지 못했습니다. 화면을 보여 주세요.')}});
document.getElementById('qo-copy-account')?.addEventListener('click',async e=>{try{await navigator.clipboard.writeText(e.currentTarget.dataset.account);say('계좌번호를 복사했습니다.')}catch{say('복사하지 못했습니다.')}});
document.getElementById('qo-clear')?.addEventListener('click',()=>{qty.clear();from='';showTable();render();save();say('주문서를 비웠습니다.')});
${storeOrderSendJs}
showTable();render();})();`;
export function storeQrOrderScript() {
  return new Response(storeOrderClientJs, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } });
}

// Renders a scannable QR to the store's order page into [data-store-order-qr] hosts.
export function storeQrOrderQrScript() {
  return new Response(String.raw`(()=>{'use strict';
const hosts=document.querySelectorAll('[data-store-order-qr]');if(!hosts.length)return;
for(const host of hosts){const target=new URL(host.dataset.storeOrderQr,location.origin).href;const msg=host.parentElement?.querySelector('[data-qr-status]');
if(typeof QRCode!=='function'){if(msg)msg.textContent='QR을 표시할 수 없습니다. 아래 링크를 이용해 주세요.';continue}
try{new QRCode(host,{text:target,width:200,height:200,colorDark:'#0f3d24',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});if(msg)msg.textContent='휴대폰 카메라로 스캔하세요.'}catch{if(msg)msg.textContent='QR 생성 오류. 아래 링크를 이용해 주세요.'}}
})();`, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } });
}
export function storeQrOrderBanner(slug) {
  if (!isStoreQrOrderSlug(slug)) return '';
  const path = storeQrOrderPath(slug);
  return `<div class="sm-qr" id="qr-order"><div class="sm-qr-code" data-store-order-qr="${path}" role="img" aria-label="QR 주문 화면으로 연결되는 QR 코드"></div><div><h3>QR로 주문하기</h3><p>스캔하거나 버튼을 눌러 메뉴를 담으면 주문서가 만들어집니다. 매장 전화나 카운터에서 주문하고 결제는 매장에서 합니다.</p><p class="sm-qr-status" data-qr-status>QR 코드를 준비하고 있습니다.</p><a class="rs-action primary" href="${path}">QR 주문 화면 열기</a></div></div>`;
}
export const storeQrOrderBannerCss = '.sm-qr{display:grid;grid-template-columns:auto 1fr;gap:16px;align-items:center;margin:0 0 16px;padding:16px;border:1px solid #d9e6dc;border-radius:14px;background:#f3faf5}.sm-qr-code{width:150px;height:150px;padding:6px;background:#fff;border-radius:10px;display:grid;place-items:center}.sm-qr-code img,.sm-qr-code canvas{width:100%;height:auto}.sm-qr h3{margin:0 0 6px;font-size:17px}.sm-qr p{margin:0 0 8px;font-size:13px;color:#55615a}.sm-qr-status{font-size:12px!important}@media(max-width:560px){.sm-qr{grid-template-columns:1fr}.sm-qr-code{margin:0 auto}}';
