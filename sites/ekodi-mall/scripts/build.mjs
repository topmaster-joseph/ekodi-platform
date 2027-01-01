import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderMallHeader } from '../../../mall-shared-header.js';
import { trackedAgodaPartnerSearch } from '../assets/affiliate-share.js';
import { loadDigitalProducts, subscriptionMallProducts, DIGITAL_POLICY_PATH, REFUND_POLICY_URL, SELLER } from './digital-products.mjs';
import { loadBookstoreProducts, mergeBookstoreProducts } from './bookstore-products.mjs';
import { isPublicStaticSale, isPublicBookInformation, isPublicIndexableProduct } from '../api/public-sale-visibility.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const read = (relative) => readFile(path.join(root, relative), 'utf8');
const readJson = async (relative) => JSON.parse(await read(relative));
const esc = (value = '') => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');
const fill = (template, values) => Object.entries(values).reduce(
  (html, [key, value]) => html.replaceAll(`{{${key}}}`, String(value ?? '')),
  template
);
const ensureDir = (dir) => mkdir(dir, { recursive: true });
const write = async (relative, content) => {
  const target = path.join(dist, relative);
  await ensureDir(path.dirname(target));
  await writeFile(target, content, 'utf8');
};
const formatPrice = (price) => Number.isFinite(price) ? `${new Intl.NumberFormat('ko-KR').format(price)}원` : '가격 확정 전';
const saleTypeLabels = {
  direct: '에코디몰 직접판매',
  affiliate: '외부 제휴판매',
  inquiry: '상담·문의형',
  publisher: '에코디서점 발행 도서',
  local: '지역상생 기획',
  content: '콘텐츠 상품',
  subscription: '에코디비즈 직접판매 · 월 구독',
  curation: '큐레이션 준비'
};

const [site, productsRaw, pages, storesRaw, regionsConfig, affiliateHubsRaw, indexTemplate, productTemplate, pageTemplate, storeTemplate, sellerTemplate, checkoutTemplate, affiliateHubTemplate] = await Promise.all([
  readJson('content/site.json'),
  readJson('content/products.json'),
  readJson('content/pages.json'),
  readJson('content/stores.json'),
  readJson('content/regions.json'),
  readJson('content/affiliate-hubs.json'),
  read('src/index.template.html'),
  read('src/product.template.html'),
  read('src/page.template.html'),
  read('src/store.template.html'),
  read('src/seller.template.html'),
  read('src/checkout.template.html'),
  read('src/affiliate-hub.template.html')
]);

const stores = storesRaw.filter((store) => store.published);
const storeMap = new Map(stores.map((store) => [store.id, store]));
const publishedStoreIds = new Set(stores.map((store) => store.id));
const bookstoreMirror = await loadBookstoreProducts(root);
// MALL-SUBSCRIPTION-LISTING-001: 홈페이지 구독도 도서처럼 정본에서 매장 카테고리로 입점한다.
const subscriptionListing = subscriptionMallProducts({ listed: site.digitalGoods?.subscriptionsListed === true });
const products = [...mergeBookstoreProducts(productsRaw, bookstoreMirror), ...subscriptionListing].filter((product) => product.published && publishedStoreIds.has(product.storeId));
const saleProducts = products.filter(isPublicStaticSale);
// Public, owner-authorized book metadata is stable; only each Buy CTA is live-verified.
const catalogProducts = products.filter(product => isPublicStaticSale(product) || isPublicBookInformation(product));
const saleStores = stores.filter((store) => catalogProducts.some((product) => product.storeId === store.id));
// Keep all published preparation records in the existing seller mirror and stable detail pages.
const affiliateHubs = affiliateHubsRaw.filter((hub) => hub.published);
const baseUrl = site.seo.baseUrl.replace(/\/$/, '');
const basketHref = site.platform?.basketHref || '/checkout/';
const regions = Array.isArray(regionsConfig?.regions) ? regionsConfig.regions : [];
const regionMap = new Map(regions.map((region) => [region.id, region]));
const regionOptions = regions.filter((region) => region.selectable).map((region) => `<option value="${esc(region.id)}" data-path="${esc((region.path || []).join(','))}" data-full-name="${esc(region.fullName || region.label)}">${esc(region.fullName || region.label)}</option>`).join('');
const heroParts = site.hero.title.split('|');
const heroTitle = heroParts.length >= 3
  ? `${esc(heroParts[0])}<br><em>${esc(heroParts[1])}</em><br>${esc(heroParts.slice(2).join(''))}`
  : esc(site.hero.title);

/** 목록용 한 줄 요약: 첫 문장, 최대 46자. 자세한 설명은 상세페이지에서 본다. */
export function shortSummary(text, max = 46) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  const first = (clean.match(/^.+?[.!?。](?=\s|$)/) || [clean])[0];
  return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first;
}

const subscriptionPrice = (product) => `${product.priceUnit} ${formatPrice(product.price)}`;

function productCard(product, options = {}) {
  const href = `/products/${product.slug}/`;
  const store = storeMap.get(product.storeId);
  const region = product.region || {};
  const regionIds = Array.isArray(region.regionIds) ? region.regionIds.filter((id) => regionMap.has(id)) : [];
  const isBookInfo = isPublicBookInformation(product);
  const activeBookCard = isBookInfo && (options.withData !== false || options.bookstoreActive === true);
  const searchable = `${product.name} ${product.badge} ${product.description} ${isBookInfo ? '에코디서점 전자책' : product.status} ${store?.name || ''} ${region.label || ''}`.toLowerCase();
  const data = options.withData === false ? '' : ` data-product="${esc(product.id)}" data-category="${esc(product.category)}" data-region-ids="${esc(regionIds.join(','))}" data-primary-region="${esc(region.primaryRegionId || '')}" data-region-label="${esc(region.label || '')}" data-local-relationship="${esc(region.relationship || '')}" data-region-verified="${region.verified ? 'true' : 'false'}" data-search="${esc(searchable)}" data-name="${esc(product.name)}" data-status="${esc(isBookInfo ? '전자책 · 판매 상태 확인' : product.status)}" data-href="${href}"`;
  // Informational book cards are rendered at build time from owner-allowlisted
  // metadata. The commerce quote authorizes ONLY the matching purchase CTA.
  const bookData = activeBookCard
    ? ` data-bookstore-runtime-id="${esc(product.source.bookId)}" data-bookstore-quote-pending="true" data-bookstore-informational="true" data-sale-ready="false"`
    : '';
  const regionChip = region.label ? `<p class="region-chip">지역 · ${esc(region.label)}${region.verified ? ' · 확인됨' : ''}</p>` : '';
  const heart = options.withHeart === false ? '' : `<button class="heart" data-wish="${esc(product.id)}" aria-label="${esc(product.name)} 관심상품" aria-pressed="false">♡</button>`;
  const storeKicker = store ? `<p class="store-kicker"><a href="/stores/${esc(store.slug)}/">${esc(store.name)}</a></p>` : '';
  const image = product.image ? `<img src="${esc(product.image)}" alt="${esc(product.name)}" loading="lazy" decoding="async">` : '';
  // Catalog price is only bibliographic information, never a live checkout quote.
  const bookPrice = Number.isSafeInteger(Number(product.price)) && Number(product.price) > 0
    ? `정가 ${formatPrice(Number(product.price))}` : '도서 가격 확인';
  const status = isBookInfo ? `${bookPrice} · 에코디서점 발행`
    : product.saleType === 'subscription' ? `${subscriptionPrice(product)} · ${product.displayStatus}`
    : `${product.category === 'book' && Number(product.price) > 0 ? formatPrice(Number(product.price)) + ' · ' : ''}${product.status}`;
  const buyButton = activeBookCard
    ? '<a class="smallbtn mall-book-buy" data-bookstore-buy aria-disabled="true" tabindex="-1">구매 상태 확인 중</a>' : '';
  return `<article class="card"${data}${bookData}><div class="thumb ${esc(product.category)}${image ? ' has-image' : ''}"><a class="thumb-link" href="${href}" aria-label="${esc(product.name)} 자세히 보기">${image}</a><span class="badge">${esc(product.badge)}</span>${heart}</div><div class="card-body">${storeKicker}<h3><a href="${href}">${esc(product.name)}</a></h3><p class="card-summary">${esc(shortSummary(product.description, product.category === 'book' ? 34 : 46))}</p>${regionChip}<div class="meta"><span class="status">${esc(status)}</span><a class="smallbtn" href="${href}">자세히</a>${buyButton}</div></div></article>`;
}

function productDetailSections(product, store, requiresLiveQuote) {
  if (product.saleType === 'subscription') {
    return [
      ['INCLUDED', '무엇이 포함되나요', product.description],
      ['PRICE', '요금', `월납 ${formatPrice(product.price)} / 월, 연납 ${formatPrice(product.annual)} / 12개월(2개월분 할인). 부가세 포함이며 제작비는 없습니다.`],
      ['DELIVERY', '어떻게 받나요', product.terms.delivery],
      ['PERIOD', '이용 기간', product.terms.period],
      ['REFUND', '취소·환불', product.terms.refund],
      ['SELLER', '판매자', SELLER]
    ].map(([label, title, body]) => `<article class="product-info-block"><small>${label}</small><h3>${title}</h3><p>${esc(body)}</p></article>`).join('');
  }
  const saleLabel = saleTypeLabels[product.saleType] || product.saleType || '준비 중';
  const statusText = requiresLiveQuote ? '에코디서점에서 판매 상태를 확인할 수 있습니다.' : `${product.status}. ${store.name}에서 운영·검토하는 상품입니다.`;
  const transactionText = product.saleType === 'publisher'
    ? (product.action?.type === 'external' ? '에코디서점이 직접 발행한 도서입니다. 구매 버튼을 누르면 공식 전자책 판매처로 이동해 구매합니다.' : '에코디서점이 직접 발행한 도서입니다. 판매처 등록이 끝나면 이곳에서 바로 구매하실 수 있습니다.')
    : product.saleType === 'affiliate'
    ? '구매 버튼을 누르면 외부 제휴 판매처로 이동하며 주문·결제·배송·반품은 해당 판매처에서 처리합니다.'
    : product.saleType === 'direct'
      ? '직접판매 상품은 판매자 확인과 주문·결제·정산 연결이 완료된 뒤 에코디몰에서 거래됩니다.'
      : '현재는 상품 문의와 상담을 중심으로 거래를 준비합니다.';
  const sections = [
    { label: 'PURPOSE', title: '무엇을 제안하나요', body: product.description },
    ...(product.region?.label ? [{ label: 'LOCAL', title: '어느 지역과 연결되나요', body: `${product.region.label}${product.region.verified ? ' · 지역 연결 확인됨' : ' · 지역 연결 확인 필요'}` }] : []),
    { label: 'STATUS', title: '지금 어디까지 준비됐나요', body: statusText },
    { label: 'COMMERCE', title: '어떻게 거래되나요', body: requiresLiveQuote ? '판매 상태와 가격은 에코디서점에서 확인할 수 있습니다.' : `${saleLabel}. ${transactionText} ${Number.isFinite(product.price) ? `현재 표시 가격은 ${formatPrice(product.price)}입니다.` : '가격과 최종 판매 조건은 아직 확정되지 않았습니다.'}` }
  ];

  const highlights = Array.isArray(product.detail?.highlights) ? product.detail.highlights : [];
  highlights.slice(0, 4).forEach((highlight) => {
    if (typeof highlight === 'string') sections.push({ label: 'HIGHLIGHT', title: '상품 포인트', body: highlight });
    else if (highlight?.title && highlight?.body) sections.push({ label: 'HIGHLIGHT', title: highlight.title, body: highlight.body });
  });
  if (product.detail?.story) sections.push({ label: 'STORY', title: product.detail.story.title || '상품 뒤의 이야기', body: product.detail.story.body || '' });
  if (product.detail?.fulfillment) sections.push({ label: 'FULFILLMENT', title: '받는 방법', body: product.detail.fulfillment });

  return sections
    .filter((section) => section.body)
    .map((section) => `<article class="product-info-block"><small>${esc(section.label)}</small><h3>${esc(section.title)}</h3><p>${esc(section.body)}</p></article>`)
    .join('');
}

const categoryFilters = site.categories.map((category, index) =>
  `<button class="${index === 0 ? 'active' : ''}" data-filter="${esc(category.id)}">${esc(category.label)}</button>`
).join('');
const filters = `${categoryFilters}<button data-filter="local" data-filter-kind="region">${esc(site.local?.filterLabel || '내 로컬')}</button>`;

const productCards = catalogProducts.map((product) => productCard(product)).join('');

const storeCards = saleStores.map((store) => {
  const href = `/stores/${store.slug}/`;
  const count = catalogProducts.filter((product) => product.storeId === store.id).length;
  return `<a class="store-card" href="${href}"><div class="store-card-mark">${esc(store.name.slice(0, 1))}</div><div><p class="store-badge">${esc(store.badge || store.kind)}</p><h3>${esc(store.name)}</h3><p>${esc(store.description)}</p><span>${count}개 상품 · ${esc(store.status)}</span></div></a>`;
}).join('');

const standards = site.standards.map((item) =>
  `<article><span>${esc(item.number)}</span><h3>${esc(item.title)}</h3><p>${esc(item.body)}</p></article>`
).join('');

const journal = (pages.journal || []).map((item) =>
  `<article><small>${esc(item.status || 'JOURNAL')}</small><h3>${esc(item.title)}</h3><p>${esc(item.summary)}</p></article>`
).join('');

const policies = (pages.policies || []).map((policy) =>
  `<a class="policy" href="/pages/${esc(policy.slug)}/"><h3>${esc(policy.title)}</h3><p>${esc(policy.summary)}</p></a>`
).join('');

const footerPolicyLinks = (pages.policies || []).map((policy) =>
  `<p><a href="/pages/${esc(policy.slug)}/">${esc(policy.title)}</a></p>`
).join('');

const business = site.business || {};
const businessCore = `<p><strong>상호</strong> ${esc(business.name || '')} &nbsp; ${esc(business.representative || '')}</p>`;
const legalFieldsComplete = business.registrationNumber && business.commerceRegistrationNumber && business.address && business.customerService;
const businessInfo = legalFieldsComplete
  ? `${businessCore}<p><strong>사업자등록번호</strong> ${esc(business.registrationNumber)} &nbsp; <strong>통신판매업 신고번호</strong> ${esc(business.commerceRegistrationNumber)}</p><p>${esc(business.address)} · ${esc(business.customerService)}${business.email ? ` · ${esc(business.email)}` : ''}</p>`
  : `${businessCore}<p>정식 결제 오픈 전 사업자등록번호, 통신판매업 신고번호, 사업장 주소와 고객센터 정보를 등록합니다.</p>`;

const localTitle = site.local.title.split('|').map(esc).join('<br>');
const sellerStudioHref = site.platform?.sellerStudioHref || '/seller/';
const indexHtml = fill(indexTemplate, {
  MALL_HEADER: renderMallHeader({ home: true, sellerHref: sellerStudioHref }),
  SEO_TITLE: esc(site.seo.title),
  SEO_DESCRIPTION: esc(site.seo.description),
  BASE_URL: esc(baseUrl),
  NOTICE: esc(site.notice),
  HERO_EYEBROW: esc(site.hero.eyebrow),
  HERO_TITLE: heroTitle,
  HERO_DESCRIPTION: esc(site.hero.description),
  HERO_PRIMARY_LABEL: esc(site.hero.primaryLabel),
  HERO_PRIMARY_HREF: esc(site.hero.primaryHref),
  HERO_SECONDARY_LABEL: esc(site.hero.secondaryLabel),
  HERO_SECONDARY_HREF: esc(site.hero.secondaryHref),
  FILTERS: filters,
  PRODUCTS: productCards,
  STORES: storeCards,
  STORE_COUNT: saleStores.length,
  SELLER_STUDIO_HREF: esc(sellerStudioHref),
  BASKET_HREF: esc(basketHref),
  LOCAL_EYEBROW: esc(site.local.eyebrow),
  LOCAL_TITLE: localTitle,
  LOCAL_DESCRIPTION: esc(site.local.description),
  LOCAL_SELECTION_TITLE: esc(site.local.selectionTitle || '내 로컬을 직접 선택하세요'),
  LOCAL_SELECTION_DESCRIPTION: esc(site.local.selectionDescription || ''),
  LOCAL_PRIVACY_NOTE: esc(site.local.privacyNote || ''),
  REGION_OPTIONS: regionOptions,
  STANDARDS: standards,
  JOURNAL: journal,
  POLICIES: policies,
  INQUIRY_URL: esc(site.links.inquiry),
  TAGLINE: esc(site.brand.tagline),
  FOOTER_POLICY_LINKS: footerPolicyLinks,
  BUSINESS_INFO: businessInfo,
  BETA_MESSAGE: esc(site.commerce.betaMessage)
});

await rm(dist, { recursive: true, force: true });
await ensureDir(dist);
await write('index.html', indexHtml);
await write('category-availability.json', JSON.stringify({
  // Matches the source-of-truth sale-ready projection, not all draft categories.
  categories: [...new Set(catalogProducts.map(product => product.category).filter(Boolean))].sort(),
  hasLocal: catalogProducts.some(product => Array.isArray(product.region?.regionIds) && product.region.regionIds.length > 0)
}));

// Operator Seller Studio displays the same publisher-approved bookstore mirror
// as the Mall storefront. This read-only public projection is not a seller row.
await write('provider-bookstore.json', JSON.stringify({
  products: products.filter((p) => p.source?.system === 'ekodi-bookstore').map((p) => ({
    id: p.id, bookId: p.source.bookId, slug: p.slug, name: p.name, price: p.price,
    image: p.image || '', description: p.description || '',
    detailUrl: p.source.detailUrl,
    saleReady: p.action?.type === 'external' && p.status === '판매 중'
  }))
}));

await cp(path.join(root, 'assets'), path.join(dist, 'assets'), { recursive: true });
await cp(path.join(root, '_headers'), path.join(dist, '_headers'));
await cp(path.join(root, '_redirects'), path.join(dist, '_redirects'));

for (const product of products) {
  const productUrl = `${baseUrl}/products/${product.slug}/`;
  const store = storeMap.get(product.storeId);
  const isAffiliate = product.saleType === 'affiliate';
  const isBookstoreBook = product.source?.system === 'ekodi-bookstore';
  const isSubscription = product.saleType === 'subscription';
  const isPublisherSale = product.saleType === 'publisher' && product.action?.type === 'external';
  const isDirectPublisherSale = isPublisherSale && /^https:\/\/ekodi\.kr\/(?:ekodimall\/checkout\/book|books\/buy)\//.test(product.action?.url || '');
  const requiresLiveQuote = isBookstoreBook && (!isPublisherSale || isDirectPublisherSale);
  const related = saleProducts
    .filter((item) => item.id !== product.id)
    .sort((a, b) => Number(b.category === product.category) - Number(a.category === product.category))
    .slice(0, 3)
    .map((item) => productCard(item, { withData: false, withHeart: false }))
    .join('');
  const basketAction = isSubscription
    ? `<a class="btn ghost" href="${esc(product.cartPath)}">장바구니 담기</a>`
    : site.commerce?.inquiryBasketEnabled && !isAffiliate && product.saleType !== 'publisher'
    ? `<button class="btn primary" type="button" data-add-basket data-product-id="${esc(product.id)}" data-product-name="${esc(product.name)}" data-store-name="${esc(store.name)}" data-product-status="${esc(product.status)}" data-product-href="/products/${esc(product.slug)}/">${site.commerce.paymentsEnabled && Number.isFinite(product.price) ? '구매목록에 담기' : '상담목록에 담기'}</button>`
    : '';
  const transactionNote = isSubscription
    ? '「구독 신청하기」에서 신청을 접수합니다. 장바구니의 카드 정기결제는 토스페이먼츠 심사 중이라 테스트 결제창으로만 열리며 실제 청구되지 않습니다.'
    : requiresLiveQuote
    ? '에코디서점(출처)이 출판한 전자책을 에코디몰에서 바로 구매합니다. 구매한 전자책은 로그인 후 내 서재의 온라인 리더에서 열람합니다.'
    : product.saleType === 'publisher'
    ? (isDirectPublisherSale ? '에코디서점(출처)이 출판한 전자책을 에코디몰에서 바로 구매합니다. 구매한 전자책은 로그인 후 내 서재의 온라인 리더에서 열람합니다.' : isPublisherSale ? '에코디서점 발행 도서입니다. 외부 공식 판매처를 이용하는 경우 결제와 다운로드는 그 판매처에서 처리합니다.' : '에코디서점이 발행한 도서입니다. 판매 준비가 완료되면 구매 버튼이 열립니다. 도서 정보를 먼저 확인할 수 있습니다.')
    : isAffiliate
    ? '이 상품은 외부 제휴 판매처에서 구매합니다. 구매 버튼을 누르면 제휴 링크로 이동하며, 에코디는 제휴 활동을 통해 일정 수수료를 제공받을 수 있습니다. 주문·결제·배송·반품은 해당 판매처에서 처리합니다.'
    : product.saleType === 'direct'
      ? '직접판매 상품은 판매자 확인과 결제·주문·정산 시스템 검증 후 에코디몰 결제를 활성화합니다. 현재 판매 준비 상태를 확인해 주세요.'
      : '에코디몰은 상품과 스토어의 관계, 판매 준비 상태를 분리 표시합니다. 가격과 판매 조건이 확정되지 않은 상품은 결제 가능한 상품처럼 표시하지 않습니다.';
  // Preserve the full indexed title while keeping the visible book heading readable.
  const hasBookSubtitle = product.category === 'book' && product.name.includes(' — ');
  const [productHeading, ...subtitleParts] = hasBookSubtitle ? product.name.split(' — ') : [product.name];
  const productSubtitle = subtitleParts.join(' — ');
  const html = fill(productTemplate, {
    PRODUCT_NAME: esc(product.name),
    PRODUCT_HEADING: esc(productHeading),
    PRODUCT_SUBTITLE: productSubtitle ? `<p class="detail-subtitle">${esc(productSubtitle)}</p>` : '',
    PRODUCT_DESCRIPTION: esc(product.description),
    PRODUCT_URL: esc(productUrl),
    ROBOTS_DIRECTIVE: isPublicIndexableProduct(product) ? 'index,follow,max-image-preview:large' : 'noindex,follow',
    BOOK_SOURCE_ATTR: isBookstoreBook ? `data-bookstore-book-id="${esc(product.source.bookId)}"` : '',
    BOOK_STATUS_ATTR: isBookstoreBook ? 'data-bookstore-sale-status' : '',
    BOOK_PRICE_ATTR: requiresLiveQuote ? 'data-bookstore-price' : '',
    BOOK_ACTION_ATTR: isBookstoreBook ? 'data-bookstore-purchase-link' : '',
    BOOK_TRANSACTION_ATTR: isBookstoreBook ? 'data-bookstore-transaction-note' : '',
    BOOKSTORE_LIVE_SCRIPT: isBookstoreBook ? '<script src="/assets/bookstore-live.js" defer></script>' : '',
    PRODUCT_CATEGORY: esc(product.category),
    PRODUCT_BADGE: esc(product.badge),
    PRODUCT_STATUS: esc(requiresLiveQuote ? '판매 상태 확인 필요' : product.displayStatus || product.status),
    SALE_TYPE_LABEL: esc(saleTypeLabels[product.saleType] || product.saleType || '준비 중'),
    PRICE_LABEL: esc(requiresLiveQuote ? '가격 확인 필요' : isSubscription ? `${subscriptionPrice(product)} (부가세 포함 · 연납 ${formatPrice(product.annual)})` : formatPrice(product.price)),
    ACTION_LABEL: esc(requiresLiveQuote ? '에코디서점에서 상태 확인' : product.action?.label || (isAffiliate ? '외부 판매처에서 구매' : '문의하기')),
    ACTION_URL: esc(requiresLiveQuote ? `https://ekodi.kr/books/book/?id=${encodeURIComponent(product.source.bookId)}` : product.action?.url || site.links.inquiry),
    ACTION_CLASS: !requiresLiveQuote && (isAffiliate || isPublisherSale || isSubscription) ? 'primary' : 'ghost',
    DETAIL_ART_CLASS: product.image ? ' has-image' : '',
    DETAIL_ART_IMAGE: product.image ? `<img src="${esc(product.image)}" alt="${esc(product.name)} ${isSubscription ? '대표 이미지' : '표지'}" loading="eager" decoding="async">` : '',
    ACTION_REL: product.saleType === 'publisher' || isSubscription ? 'noopener' : 'noopener sponsored',
    TRANSACTION_NOTE: esc(transactionNote),
    STORE_NAME: esc(store.name),
    STORE_OPERATOR: esc(store.operator),
    STORE_STATUS: esc(store.status),
    STORE_URL: `/stores/${esc(store.slug)}/`,
    BASKET_ACTION: basketAction,
    PRODUCT_DETAIL_SECTIONS: productDetailSections(product, store, requiresLiveQuote),
    RELATED_PRODUCTS: related || '<p class="empty">함께 볼 다른 상품을 준비 중입니다.</p>',
    NOTICE: esc(site.notice)
  });
  // Public bookstore titles remain searchable as *information* even when the
  // static catalogue predates a valid, file-bound runtime publishing approval.
  // Checkout remains guarded by the bookstore API and is never inferred from SEO.
  await write(`products/${product.slug}/index.html`, html);
}

for (const store of stores) {
  const storeUrl = `${baseUrl}/stores/${store.slug}/`;
  const storeProducts = catalogProducts.filter((product) => product.storeId === store.id);
  const cards = storeProducts.map((product) => productCard(product, { withData: false, withHeart: false, bookstoreActive: store.id === 'store-ekodi-books' })).join('');
  const html = fill(storeTemplate, {
    STORE_NAME: esc(store.name),
    STORE_BOOKS_ATTR: store.id === 'store-ekodi-books' ? 'data-bookstore-store="true"' : '',
    STORE_STATUS_ATTR: store.id === 'store-ekodi-books' ? 'data-bookstore-store-status' : '',
    STORE_COUNT_ATTR: store.id === 'store-ekodi-books' ? 'data-bookstore-public-count' : '',
    STORE_BOOK_GRID_ATTR: store.id === 'store-ekodi-books' ? 'data-bookstore-store-grid' : '',
    STORE_BOOKS_SCRIPT: store.id === 'store-ekodi-books' ? '<script src="/assets/bookstore-live.js" defer></script>' : '',
    STORE_DESCRIPTION: esc(store.description),
    STORE_URL: esc(storeUrl),
    STORE_BADGE: esc(store.badge || store.kind),
    STORE_STATUS: esc(store.status),
    STORE_OPERATOR: esc(store.operator),
    STORE_PRODUCTS: cards || '<p class="empty">현재 공개된 상품이 없습니다.</p>',
    STORE_PRODUCT_COUNT: storeProducts.length,
    STORE_CONTACT_URL: esc(store.contactUrl || site.links.inquiry),
    NOTICE: esc(site.notice)
  });
  await write(`stores/${store.slug}/index.html`, html);
}

const moduleDescriptions = {
  'Store': '스토어별 운영 주체와 상품 소유 관계를 분리합니다.',
  'Product Studio': '판매자가 상품 정보를 구조화하고 콘텐츠 초안을 만듭니다.',
  'Affiliate Routing': '제휴상품은 에코디 결제 없이 등록된 외부 제휴링크로 안전하게 이동합니다.',
  'Inquiry Basket': '결제 전에 여러 상품 상담 목록을 안전하게 정리합니다.',
  'Orders': 'Mall 전용 주문 API가 준비되면 연결합니다.',
  'CRM': '고객 동의를 전제로 관계·재구매 흐름을 연결합니다.',
  'Marketing AI': '상품 데이터를 마케팅 콘텐츠 생성 입력으로 재사용합니다.',
  'Settlement': '실제 결제 계약과 정산 규칙 확정 후 Finance API로 연결합니다.'
};
const platformModules = (site.platform?.modules || []).map((module, index) =>
  `<article><span>${String(index + 1).padStart(2, '0')}</span><h3>${esc(module)}</h3><p>${esc(moduleDescriptions[module] || '독립 모듈로 연결합니다.')}</p></article>`
).join('');
const sellerHtml = fill(sellerTemplate, {
  PLATFORM_NAME: esc(site.platform?.name || 'EKODI Commerce Platform'),
  REGION_OPTIONS: regionOptions,
  PLATFORM_MODULES: platformModules,
  INQUIRY_URL: esc(site.links.inquiry),
  NOTICE: esc(site.notice)
});
await write('seller/index.html', sellerHtml);

const checkoutHtml = fill(checkoutTemplate, {
  BASKET_LABEL: esc(site.commerce?.basketLabel || '상담 바구니'),
  BASKET_MESSAGE: esc(site.commerce?.betaMessage || '상품 상담 준비를 위한 목록입니다.'),
  ORDER_MODE_LABEL: site.commerce?.orderMode === 'inquiry-only' ? '상담 준비 모드' : '주문 준비 모드',
  CHECKOUT_LABEL: esc(site.commerce?.checkoutLabel || '상담 요청 준비'),
  INQUIRY_URL: esc(site.links.inquiry),
  BETA_MESSAGE: esc(site.commerce?.betaMessage || ''),
  PAYMENT_STATUS: site.commerce?.paymentsEnabled ? '결제 게이트웨이 연결 상태를 확인해 주세요.' : '온라인 결제 비활성',
  NOTICE: esc(site.notice)
});
await write('checkout/index.html', checkoutHtml);

// MALL-BOOKS-DIRECT-CHECKOUT-001: 책·배움 전자책은 에코디몰 화면에서 바로 결제한다(출처 표시: 에코디서점).
const bookCheckoutTemplate = await read('src/book-checkout.template.html');
const bookCheckoutPages = {
  'checkout/book/index.html': {
    MODE: 'checkout', PAGE_TITLE: '전자책 바로 구매',
    TOSS_SCRIPT: '<script src="https://js.tosspayments.com/v2/standard" defer></script>',
    BODY: `<div id="bcBody" class="bc-grid">
        <div class="bc-cover" id="bcCover"></div>
        <div class="bc-info">
          <a class="bc-source" id="bcSource" href="https://ekodi.kr/books/" target="_blank" rel="noopener">출처 · 에코디서점 ↗</a>
          <h1 id="bcTitle">도서를 불러오는 중입니다</h1>
          <p class="bc-sub" id="bcSubtitle" hidden></p>
          <p class="bc-author" id="bcAuthor"></p>
          <p class="bc-small">이 도서는 에코디서점이 출판·승인한 판본을 에코디몰에서 직접 판매합니다. 결제는 에코디몰에서 바로 진행되고, 구매한 전자책은 같은 EKODI 계정의 내 서재에서 열람합니다.</p>
          <p class="bc-small" id="bcExtras" hidden></p>
        </div>
        <aside class="bc-buy" aria-label="구매">
          <p class="eyebrow">PURCHASE</p>
          <div class="bc-price"><span id="bcPrice">—</span><del id="bcListPrice"></del></div>
          <p class="bc-small" id="bcTier"></p>
          <a class="bc-owned" id="bcOwned" href="https://ekodi.kr/books/library/" hidden>이미 내 서재에 있는 도서입니다 · 내 서재로 가기 →</a>
          <div id="bcPayArea">
            <div class="bc-login" id="bcLogin" hidden></div>
            <p class="bc-small" id="bcSignedIn" hidden><b id="bcBuyer"></b> 계정으로 구매합니다. <button type="button" class="linklike" id="bcSignOut">로그아웃</button></p>
            <label class="bc-consent"><input type="checkbox" id="bcConsent"><span>전자책은 제공 개시 전 법정 청약철회 기간에 전액 환불할 수 있고, 제공 개시 후에는 법령에 따라 제한될 수 있음을 확인했습니다. 콘텐츠 하자·제공 불가 시 환불받을 수 있습니다.</span></label>
            <button type="button" class="bc-pay" id="bcPay" disabled>불러오는 중</button>
            <div id="bcWidget" hidden><div id="bcMethods"></div><div id="bcAgreement"></div><button type="button" class="bc-pay" id="bcWidgetPay" disabled>결제 진행</button></div>
            <p class="bc-msg" id="bcMsg" role="alert"></p>
            <p class="bc-small" id="bcNote"></p>
          </div>
        </aside>
      </div>
      <div id="bcError" hidden><h1>도서를 찾을 수 없습니다</h1><p id="bcErrorText"></p><a class="btn ghost" href="/?category=book">책·배움 보기</a></div>`
  },
  'checkout/book/success/index.html': {
    MODE: 'success', PAGE_TITLE: '결제 확인', TOSS_SCRIPT: '',
    BODY: `<div class="bc-result"><div class="bc-seal">✓</div><h1 id="bcTitle">결제를 확인하고 있습니다</h1><p id="bcText">잠시만 기다려 주세요. 창을 닫지 마세요.</p>
      <div class="bc-actions" id="bcActions" hidden><a class="btn primary" id="bcLibrary" href="https://ekodi.kr/books/library/">내 서재에서 읽기</a><a class="btn ghost" href="/?category=book">책·배움 더 보기</a></div></div>`
  },
  'checkout/book/fail/index.html': {
    MODE: 'fail', PAGE_TITLE: '결제 미완료', TOSS_SCRIPT: '',
    BODY: `<div class="bc-result"><div class="bc-seal">!</div><h1 id="bcTitle">결제가 완료되지 않았습니다</h1><p id="bcText">청구된 금액은 없습니다.</p>
      <div class="bc-actions"><a class="btn primary" id="bcRetry" href="/?category=book">다시 구매하기</a><a class="btn ghost" href="/?category=book">책·배움 보기</a></div></div>`
  }
};
for (const [file, values] of Object.entries(bookCheckoutPages)) await write(file, fill(bookCheckoutTemplate, values));

for (const hub of affiliateHubs) {
  const hubPath = hub.path || hub.id;
  const pageUrl = `${baseUrl}/${hubPath}/`;
  const referralUrl = hub.mode === 'stay' ? trackedAgodaPartnerSearch(hub.directReferralUrl, hub.campaignTag) : '';
  const directReferral = referralUrl
    ? `<section class="affiliate-direct-referral" aria-label="아고다 공식 제휴 검색"><div><strong>아고다에서 전체 숙소 검색</strong><p>제공된 아고다 파트너 링크로 이동합니다. 실제 숙소·가격·예약·취소 조건은 아고다에서 확인하세요.</p></div><a class="btn primary" href="${esc(referralUrl)}" target="_blank" rel="noopener noreferrer sponsored">아고다에서 숙소 찾기</a></section>`
    : '';
  const agodaPanel = hub.mode === 'stay' ? await readFile(new URL('../src/agoda-search-panel.fragment.html', import.meta.url), 'utf8') : '';
  const html = fill(affiliateHubTemplate, {
    MALL_HEADER: renderMallHeader({ home: false, sellerHref: sellerStudioHref }),
    NAME: esc(hub.name),
    EYEBROW: esc(hub.eyebrow),
    TITLE: esc(hub.title),
    DESCRIPTION: esc(hub.description),
    PROMPT: esc(hub.prompt),
    PROVIDER_KEYS: esc((hub.providerKeys || []).join(',')),
    MODE: esc(hub.mode || 'shopping'),
    SEARCH_LABEL: esc(hub.searchLabel || '찾는 조건을 입력하세요'),
    SEARCH_BUTTON: hub.mode === 'stay' ? '숙소 검색' : '상품 검색',
    RESULTS_EYEBROW: esc(hub.resultsEyebrow || 'AFFILIATE RECOMMENDATIONS'),
    RESULTS_TITLE: esc(hub.resultsTitle || '추천'),
    RESULTS_INTRO: esc(hub.resultsIntro || '현재 연결된 제휴망에서 조건에 맞는 후보를 확인합니다.'),
    LOADING_LABEL: esc(hub.loadingLabel || '후보를 불러오고 있습니다.'),
    DISCLOSURE: esc(hub.disclosure),
    DIRECT_REFERRAL: directReferral,
    AGODA_SEARCH_PANEL: agodaPanel,
    AGODA_SEARCH_SCRIPT: hub.mode === 'stay' ? '<script src="/assets/agoda-live-search.js" defer></script>' : '',
    PAGE_URL: esc(pageUrl),
    NOTICE: esc(site.notice)
  });
  await write(`${hubPath}/index.html`, html);
}

// MALL-DIGITAL-GOODS-001: 무형(디지털)상품 진열 — 무형 전용 상점아이디 심사 대비.
// 가격·내용은 각 서비스 정본에서만 가져오고, 결제는 무형 전용 상점이 등록될 때만 연다.
const digitalProducts = await loadDigitalProducts(root, { subscriptionsListed: site.digitalGoods?.subscriptionsListed === true });
const won = n => `${new Intl.NumberFormat('ko-KR').format(n)}원`;
const digitalGroups = [...new Set(digitalProducts.map(item => item.group))];
const digitalCards = digitalGroups.map(group => `<section class="dg-group" aria-labelledby="dg-${esc(group)}"><h2 id="dg-${esc(group)}">${esc(group)}</h2><div class="dg-grid">${
  digitalProducts.filter(item => item.group === group).map(item => `<article class="dg-card" id="${esc(item.id)}" data-digital-product="${esc(item.id)}" data-digital-kind="${esc(item.kind)}">
  ${item.image ? `<img class="dg-cover" src="${esc(item.image)}" alt="${esc(item.name)} 표지" loading="lazy" width="120" height="170">` : `<div class="dg-cover dg-cover-text" aria-hidden="true">${esc(item.sourceId)}</div>`}
  <div class="dg-body"><p class="dg-kicker">무형상품 · ${esc(item.group)}</p><h3>${esc(item.name)}</h3>
  <p class="dg-price"><strong>${won(item.price)}</strong> / ${esc(item.priceUnit)} <small>(부가세 포함)</small></p>
  <dl class="dg-facts">
    <div><dt>제공 내용</dt><dd>${esc(item.provides)}</dd></div>
    <div><dt>제공 방법</dt><dd>${esc(item.delivery)}</dd></div>
    <div><dt>이용 기간</dt><dd>${esc(item.period)}</dd></div>
    <div><dt>취소·환불</dt><dd>${esc(item.refund)} <a href="${REFUND_POLICY_URL}">환불정책</a></dd></div>
    <div><dt>판매자</dt><dd>에코디비즈(EKODIBIZ)</dd></div>
  </dl>
  ${item.kind === 'subscription'
    ? `<div class="dg-actions"><a class="btn primary" data-subscribe-link="${esc(item.sourceId)}" href="${esc(item.checkoutPath)}">구독 신청 · 장바구니 담기</a><a class="btn ghost" href="${esc(item.detailUrl)}">서비스 자세히</a></div>
  <p class="dg-note">월 ${won(item.price)} 또는 연납 ${won(item.annual)}(12개월). 카드 자동결제(정기결제)로 매월 같은 날 결제되며 언제든 해지할 수 있습니다.</p>`
    : `<div class="dg-actions"><a class="btn primary" data-ebook-cart-link="${esc(item.sourceId)}" href="/digital/cart/?book=${encodeURIComponent(item.sourceId)}">장바구니 담기</a><a class="btn ghost" href="${esc(item.detailUrl)}">상품 자세히</a></div>
  <p class="dg-note">결제 즉시 내 서재에서 열람합니다. 무형상품 결제 상점 심사 중에는 테스트 결제로 진행되어 실제 청구되지 않습니다.</p>`}
  </div></article>`).join('')}</div></section>`).join('');
await write('digital/index.html', fill(pageTemplate, {
  PAGE_TITLE: '디지털·구독 상품',
  PAGE_SUMMARY: `에코디비즈가 직접 판매하는 무형상품(${digitalGroups.join('·')})입니다. 배송 없이 온라인으로 제공되며, 결제는 에코디몰에서 진행합니다.`,
  PAGE_URL: esc(`${baseUrl}/digital/`),
  PAGE_BODY: `<link rel="stylesheet" href="/assets/digital-goods.css">${digitalCards}
  <section class="dg-policy"><h2>무형상품 공통 안내</h2><ul>
  <li>모든 상품은 배송 없이 온라인으로 제공되는 무형(디지털) 상품이며, 가격은 부가세 포함 금액입니다.</li>
  <li>결제는 에코디몰에서 토스페이먼츠로 진행되고, 비회원도 이메일 확인 후 구매할 수 있습니다.</li>
  <li>청약철회·환불 기준은 <a href="${DIGITAL_POLICY_PATH}">디지털·구독 상품 이용·환불 안내</a>와 <a href="${REFUND_POLICY_URL}">에코디비즈 환불정책</a>을 따릅니다.</li>
  <li>판매자: ${esc(SELLER)}</li></ul></section>
  <script src="/assets/digital-goods.js" defer></script>`,
  PAGE_ACTION: '',
  NOTICE: esc(site.notice)
}));
// MALL-SUBSCRIPTION-BILLING-001: 홈페이지 구독(정기결제) 신청 흐름 — 토스 정기결제 심사 화면(상품 선택·장바구니·로그인/비회원·주문서·카드 등록).
{
  const subscribeTemplate = await read('src/subscribe.template.html');
  const subPlans = Object.fromEntries(digitalProducts.filter(i => i.kind === 'subscription').map(i => [i.sourceId, { id: i.sourceId, name: i.name.replace('에코디 홈페이지 구독 ', ''), monthly: i.price, annual: i.annual, scope: i.provides, image: i.image }]));
  const plansJson = JSON.stringify(subPlans).replace(/</g, '\\u003c');
  const testKey = /^test_ck_[A-Za-z0-9]+$/.test(String(site.digitalGoods?.billingTestClientKey || '')) ? site.digitalGoods.billingTestClientKey : '';
  const pagesOut = {
    'subscribe/cart/index.html': { MODE: 'cart', PAGE_TITLE: '장바구니 · 홈페이지 구독', TOSS_SCRIPT: '', BODY: `
    <section class="sb-card"><h1>장바구니</h1>
      <p id="sbEmpty" hidden>장바구니가 비어 있습니다. <a href="/digital/">디지털·구독 상품 보기</a></p>
      <div id="sbCart" hidden>
        <table class="sb-table"><thead><tr><th>상품 정보</th><th>결제 주기(옵션)</th><th>수량</th><th>상품 금액</th><th></th></tr></thead>
        <tbody><tr><td><div class="sb-prod"><img id="sbImg" alt="" width="96" height="68"><div><b id="sbName"></b><small id="sbScope"></small></div></div></td>
        <td class="sb-opt"><label><input type="radio" name="sbContract" value="monthly"> <span id="sbMonthlyLabel"></span></label><label><input type="radio" name="sbContract" value="annual"> <span id="sbAnnualLabel"></span></label></td>
        <td>1</td><td id="sbLine"></td><td><button type="button" class="sb-btn ghost" style="min-width:0;padding:6px 10px" id="sbRemove">삭제</button></td></tr></tbody></table>
        <div class="sb-sum"><span>배송비 0원(온라인 제공)</span><span>결제 예정 금액 <strong id="sbTotal"></strong></span></div>
        <div class="sb-actions"><a class="sb-btn ghost" href="/digital/">계속 둘러보기</a><button type="button" class="sb-btn" id="sbToLogin">주문하기</button></div>
      </div>
    </section>
    <section class="sb-card" id="sbLogin" hidden><div class="sb-login"><h2>로그인 · 비회원 구매</h2>
      <a class="sb-btn" id="sbLoginLink" href="https://ekodi.kr/auth/">로그인</a>
      <div class="sb-actions"><button type="button" class="sb-btn ghost" id="sbGuest">비회원 구매</button></div>
      <p>비회원은 주문서에서 이름·이메일·휴대폰 번호만 입력하면 구독을 신청할 수 있습니다. 아직 회원이 아니라면 로그인 화면에서 Google·네이버·카카오로 바로 가입할 수 있습니다.</p></div></section>` },
    'subscribe/order/index.html': { MODE: 'order', PAGE_TITLE: '주문서 · 홈페이지 구독', TOSS_SCRIPT: '<script src="https://js.tosspayments.com/v2/standard" defer></script>' + (testKey ? `<script>window.__SB_BILLING__={clientKey:${JSON.stringify(testKey)}};</script>` : ''), BODY: `
    <p id="sbOrderEmpty" class="sb-card" hidden>주문할 상품이 없습니다. <a href="/digital/">디지털·구독 상품 보기</a></p>
    <div class="sb-grid" id="sbOrder">
      <div>
        <section class="sb-card"><h2>주문 상품 정보</h2><div class="sb-prod"><img id="sbOImg" alt="" width="96" height="68"><div><b id="sbOName"></b><small id="sbOOption"></small><small>수량 1 · <span id="sbOPrice"></span></small></div></div></section>
        <section class="sb-card"><h2>주문자 정보</h2>
          <label class="sb-field">이름<input id="sbBuyerName" autocomplete="name" maxlength="40"></label>
          <label class="sb-field">이메일<input id="sbBuyerEmail" type="email" autocomplete="email" maxlength="120"></label>
          <label class="sb-field">휴대폰 번호<input id="sbBuyerPhone" type="tel" autocomplete="tel" inputmode="numeric" maxlength="13"></label>
          <p class="sb-mode" style="background:#eef5f1;color:#173f35">배송 정보는 필요 없습니다. 홈페이지는 결제 확인 후 온라인으로 개설·공개됩니다.</p></section>
      </div>
      <aside class="sb-card sb-pay"><h2>주문 요약</h2>
        <dl><dt>상품 가격</dt><dd id="sbSumPrice"></dd><dt>배송비</dt><dd>0원</dd><dt>할인</dt><dd>0원</dd><dt class="total">결제 금액</dt><dd class="total" id="sbSumPay"></dd><dt>다음 자동결제일</dt><dd id="sbNext"></dd></dl>
        <div class="sb-method">결제수단 · 신용/체크카드 자동결제(정기결제)</div>
        <label class="sb-agree"><input type="checkbox" id="sbAgreeBilling"><span>매 결제 주기마다 위 금액이 등록한 카드로 자동결제되는 데 동의합니다(해지 전까지).</span></label>
        <label class="sb-agree"><input type="checkbox" id="sbAgreeRefund"><span><a href="#refund">정기결제 환불 규정</a>(남은 기간 날짜 계산 환불)과 개인정보 수집·이용(주문 처리 목적)에 동의합니다.</span></label>
        <button type="button" class="sb-btn" style="width:100%" id="sbPay">카드 등록하고 결제하기</button>
        <p class="sb-msg" id="sbMsg" role="alert"></p><p class="sb-mode" id="sbMode"></p>
      </aside>
    </div>` },
    'subscribe/billing/success/index.html': { MODE: 'success', PAGE_TITLE: '구독 신청 결과', TOSS_SCRIPT: '', BODY: `<section class="sb-card sb-result"><div class="seal">✓</div><h1 id="sbResultTitle">카드 등록을 확인하고 있습니다</h1><p id="sbResultText">잠시만 기다려 주세요.</p><div class="sb-actions"><a class="sb-btn" id="sbManage" href="/digital/" hidden>내 구독 관리(해지·환불 조회)</a><a class="sb-btn ghost" href="/digital/">디지털·구독 상품 보기</a></div><p class="sb-mode" id="sbManageNote" hidden>구독 관리 링크를 즐겨찾기에 저장해 두세요. 해지·환불 조회·다음 결제일 확인에 쓰입니다.</p></section>` },
    'subscribe/manage/index.html': { MODE: 'manage', PAGE_TITLE: '내 구독 관리', TOSS_SCRIPT: '', BODY: `<section class="sb-card"><h1>내 구독 관리</h1><p class="sb-msg" id="sbMMsg" role="status"></p>
      <div id="sbManageBox" hidden><table class="sb-table"><tbody>
      <tr><th>상품</th><td id="sbMPlan"></td></tr><tr><th>상태</th><td id="sbMStatus"></td></tr><tr><th>등록 카드</th><td id="sbMCard"></td></tr>
      <tr><th>다음 자동결제일</th><td id="sbMNext"></td></tr><tr><th>해지 시 환불</th><td id="sbMRefund"></td></tr></tbody></table>
      <div class="sb-actions"><button type="button" class="sb-btn ghost" id="sbCancel" hidden>구독 해지</button></div></div></section>` },
    'subscribe/billing/fail/index.html': { MODE: 'fail', PAGE_TITLE: '카드 등록 미완료', TOSS_SCRIPT: '', BODY: `<section class="sb-card sb-result"><div class="seal">!</div><h1>카드 등록이 완료되지 않았습니다</h1><p>청구된 금액은 없습니다. 다시 시도해 주세요.</p><div class="sb-actions"><a class="sb-btn" href="/subscribe/order/">주문서로 돌아가기</a></div></section>` },
  };
  const subRefund = await read('src/partials/subscription-refund.html');
  for (const [file, values] of Object.entries(pagesOut)) await write(file, fill(subscribeTemplate, { STEP4: '카드 등록', SCRIPT: 'subscribe.js', CART_LINK: '/subscribe/cart/', REFUND_HTML: subRefund, ...values, PLANS_JSON: plansJson }));

  // MALL-DIGITAL-TEST-CHECKOUT-001: 전자책(무형상품) 구매 흐름 — 무형상품 상점 심사 화면(장바구니·로그인/비회원·주문서·결제창).
  const ebooks = Object.fromEntries(digitalProducts.filter(i => i.kind === 'ebook').map(i => [i.sourceId, { id: i.sourceId, name: i.name, price: i.price, provides: i.provides, image: i.image }]));
  const ebooksJson = JSON.stringify(ebooks).replace(/</g, '\\u003c');
  const ebookRefund = await read('src/partials/ebook-refund.html');
  const common = { STEP4: '결제', SCRIPT: 'digital-buy.js', CART_LINK: '/digital/cart/', REFUND_HTML: ebookRefund, PLANS_JSON: ebooksJson };
  const ebookPages = {
    'digital/cart/index.html': { MODE: 'ebook-cart', PAGE_TITLE: '장바구니 · 전자책', TOSS_SCRIPT: '', BODY: pagesOut['subscribe/cart/index.html'].BODY
      .replace(/<td class="sb-opt">[\s\S]*?<\/td>/, '<td class="sb-opt">전자책(EPUB)<br>1회 결제 · 내 서재 영구 열람</td>').replace('결제 주기(옵션)', '상품 유형') },
    'digital/order/index.html': { MODE: 'ebook-order', PAGE_TITLE: '주문서 · 전자책', TOSS_SCRIPT: pagesOut['subscribe/order/index.html'].TOSS_SCRIPT, BODY: pagesOut['subscribe/order/index.html'].BODY
      .replace('<dt>다음 자동결제일</dt><dd id="sbNext"></dd>', '')
      .replace('결제수단 · 신용/체크카드 자동결제(정기결제)', '결제수단 · 신용/체크카드(1회 결제)')
      .replace(/<label class="sb-agree"><input type="checkbox" id="sbAgreeBilling">[\s\S]*?<\/label>/, '')
      .replace(/<span><a href="#refund">정기결제 환불 규정<\/a>[^<]*<\/span>/, '<span><a href="#refund">전자책 청약철회·환불 안내</a>와 개인정보 수집·이용(주문 처리 목적)에 동의합니다.</span>')
      .replace('카드 등록하고 결제하기', '결제하기')
      .replace('홈페이지는 결제 확인 후 온라인으로 개설·공개됩니다.', '전자책은 결제 즉시 같은 EKODI 계정의 내 서재에서 열람합니다.') },
    'digital/pay/success/index.html': { MODE: 'ebook-success', PAGE_TITLE: '결제 결과', TOSS_SCRIPT: '', BODY: `<section class="sb-card sb-result"><div class="seal">✓</div><h1>테스트 결제창 진행이 끝났습니다</h1><p>무형상품 결제 상점 심사 중이라 테스트 결제로 진행되어 실제 구매·청구는 되지 않았습니다. 상점 승인 후에는 이 단계에서 결제가 승인되고 전자책이 내 서재에 담깁니다.</p><div class="sb-actions"><a class="sb-btn" href="/digital/">디지털·구독 상품 보기</a></div></section>` },
    'digital/pay/fail/index.html': { MODE: 'ebook-fail', PAGE_TITLE: '결제 미완료', TOSS_SCRIPT: '', BODY: `<section class="sb-card sb-result"><div class="seal">!</div><h1>결제가 완료되지 않았습니다</h1><p>청구된 금액은 없습니다.</p><div class="sb-actions"><a class="sb-btn" href="/digital/order/">주문서로 돌아가기</a></div></section>` },
  };
  for (const [file, values] of Object.entries(ebookPages)) await write(file, fill(subscribeTemplate, { ...common, ...values }));
}

await write('digital/products.json', JSON.stringify({ category: 'digital', currency: 'KRW', taxIncluded: true, checkout: 'digital-merchant-required', products: digitalProducts }, null, 2));

for (const policy of pages.policies || []) {
  const pageUrl = `${baseUrl}/pages/${policy.slug}/`;
  const body = policy.body.map((paragraph) => `<div class="body-block"><p>${esc(paragraph)}</p></div>`).join('');
  const action = policy.action ? `<a class="btn primary" href="${esc(policy.action.url)}" target="_blank" rel="noopener">${esc(policy.action.label)}</a>` : '';
  const html = fill(pageTemplate, {
    PAGE_TITLE: esc(policy.title),
    PAGE_SUMMARY: esc(policy.summary),
    PAGE_URL: esc(pageUrl),
    PAGE_BODY: body,
    PAGE_ACTION: action,
    NOTICE: esc(site.notice)
  });
  await write(`pages/${policy.slug}/index.html`, html);
}

const urls = [
  `${baseUrl}/`,
  ...saleStores.map((store) => `${baseUrl}/stores/${store.slug}/`),
  ...products.filter(isPublicIndexableProduct).map((product) => `${baseUrl}/products/${product.slug}/`),
  ...(pages.policies || []).map((policy) => `${baseUrl}/pages/${policy.slug}/`),
  `${baseUrl}/digital/`,
  ...affiliateHubs.map((hub) => `${baseUrl}/${hub.path || hub.id}/`),
  // Server-rendered weekly picks (site-worker, ekodi.kr/ekodimall/picks)
  `${baseUrl}/picks`
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `  <url><loc>${esc(url)}</loc></url>`).join('\n')}\n</urlset>\n`;
await write('sitemap.xml', sitemap);
await write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`);
await write('build-meta.json', JSON.stringify({
  version: site.version,
  stores: stores.length,
  products: products.length,
  publiclyListedProducts: saleProducts.length,
  publiclyIndexableProductPages: products.filter(isPublicIndexableProduct).length,
  temporarilyHiddenProducts: products.length - saleProducts.length,
  policies: (pages.policies || []).length,
  affiliateHubs: affiliateHubs.length,
  platformMode: site.platform?.mode || 'unknown',
  inquiryBasket: Boolean(site.commerce?.inquiryBasketEnabled),
  paymentsEnabled: Boolean(site.commerce?.paymentsEnabled),
  commerceOsVersion: site.commerce?.orchestrationMode === 'commerce-os-v1' ? 1 : 0,
  paymentProviderAuthority: site.commerce?.paymentProviderAuthority || 'unknown',
  highImpactExecution: site.commerce?.highImpactExecution || 'unknown',
  affiliateExternalRouting: site.platform?.sellerPolicy?.affiliateRouting === 'external'
}, null, 2));

console.log(`EKODI Commerce Platform built: ${stores.length} stores, ${products.length} products, Commerce OS + Seller Studio + affiliate routing + inquiry basket -> dist/`);
