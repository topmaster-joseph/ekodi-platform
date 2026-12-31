import { publicImages } from './product-media.js';
import { PUBLIC_SALE_LISTING_WHERE } from './public-sale-visibility.js';
import core from './worker.js';
import { maskPublicProductFields } from './supplier-mask.js';
import { runSupplyCuration, runSupplyGate } from './worker.js';
import { withMerchantKeys, keyDiagnostics } from '../../../ekodipay-core.js';
import { digitalReadiness } from './digital-gateway.js';
import { handleSubscriptionRequest, runSubscriptionBilling } from './subscription-billing.js';
import { handleTransactionRehearsal, transactionRehearsalEnabled } from './transaction-rehearsal.js';
import { handleSourcingRequest, sourcingSchemaReady } from './sourcing.js';
import { handleSourcingPlanRequest } from './sourcing-plan.js';
import { handleFulfillmentRequest, fulfillmentSchemaReady } from './fulfillment.js';
import { handleVerificationRequest, verificationSchemaReady } from './verification.js';
import { handleSupplierPilotRequest, supplierPilotSchemaReady } from './supplier-pilot.js';
import { handleSupplierDiscoveryRequest, supplierDiscoverySchemaReady } from './supplier-discovery.js';
import { handleDomemaeRequest, domemaeConnectorReady } from './domemae.js';
import { probeDomeggookKey, syncSupplyProducts, backfillSupplyImages } from './domeggook-import.js';
import { probeOwnerclan } from './ownerclan.js';
import { submitProductIndexNow } from './seo-indexnow.js';
import { placeSupplierOrders, trackSupplierOrders, autoOrderEnabled, autoOrderSince, maxAutoOrderKrw, probeDomeggookLogin } from './domeggook-order.js';
import { handleAnalyticsRequest } from './analytics.js';
import { handleStorefrontRequest } from './storefront.js';
import { commerceEventSchemaReady } from './commerce-events.js';
import { reconcileMallPayments, inventorySchemaReady } from './payment-reconciliation.js';
import { sweepExpiryWindow } from './shelf-life.js';
import { handleCommerceOperationsRequest } from './commerce-operations.js';
import { handleOrderOpsRequest } from './order-ops.js';
import { deliverOperatorNotices } from './operator-notify.js';
import { handleAmazonRequest, amazonRuntimeStatus, amazonCostSchemaReady, amazonConnectionSchemaReady } from './amazon.js';
import { handleAmazonReadonlyRequest, amazonReadSyncSchemaReady } from './amazon-readonly-sync.js';
import { handleAgodaPublicRequest } from './agoda-public.js';
import { handlePublicSupplierSearch } from './public-supplier-search.js';
import { handleMarketingOrdersRequest } from './marketing-orders.js';

const FEE_RATES = Object.freeze({ direct: 7, marketplace: 8, ai: 9 });
const ATTRIBUTION_WINDOW_DAYS = 7;
const DEFAULT_ALLOWED_ORIGINS = ['https://ekodi.kr','https://ekodi-mall.pages.dev'];

const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);
const nowIso = () => new Date().toISOString();
const addDaysIso = (days) => new Date(Date.now() + days * 86400000).toISOString();
const randomCode = (length = 24) => {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
};
const visitId = () => `av_${crypto.randomUUID().replaceAll('-', '')}`;

function origins(env) {
  const configured = clean(env?.ALLOWED_ORIGINS, 1200).split(',').map((item) => item.trim()).filter(Boolean);
  return new Set(configured.length ? configured : DEFAULT_ALLOWED_ORIGINS);
}
function headers(origin, env) {
  const h = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'access-control-allow-headers': 'authorization, content-type, x-ekodi-mall-internal-token, x-ekodi-mall-ops-token',
    'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'access-control-max-age': '86400',
    vary: 'Origin'
  });
  if (origin && origins(env).has(origin)) h.set('access-control-allow-origin', origin);
  return h;
}
function reply(data, status, origin, env) { return new Response(JSON.stringify(data), { status, headers: headers(origin, env) }); }
function parseJson(value, fallback = []) { try { return JSON.parse(value || '') || fallback; } catch { return fallback; } }
function publicCategory(value) { return ['general','living','book','gift'].includes(String(value || '').trim()) ? String(value).trim() : 'general'; }

export function feeForFirstTouch({ sellerType = 'individual', businessStoreVerified = false, sourceType = 'marketplace' } = {}) {
  if (sellerType === 'business' && businessStoreVerified) return 10;
  return FEE_RATES[sourceType] || FEE_RATES.marketplace;
}
export function trustedSource(sourceType = '') { return sourceType === 'direct' || sourceType === 'ai' ? sourceType : 'marketplace'; }

const PUBLIC_SELECT = `SELECT p.id,p.share_code,p.public_url,p.seller_type,p.seller_display_name,p.sale_type,p.category,p.name,p.audience,p.one_line,p.price,
  p.benefits_json,p.specs_json,p.story,p.fulfillment,p.contact,p.affiliate_url,p.checkout_ready,p.published_at,p.store_id,
  p.primary_region_id,p.region_ids_json,p.region_label,p.local_relationship,p.region_verified,p.images_json,
  s.name AS store_name,s.slug AS store_slug,s.verification_status AS store_verification_status
  FROM products p LEFT JOIN stores s ON s.id=p.store_id`;

function publicProduct(row) {
  if (!row) return null;
  const verifiedBusinessStore = row.seller_type === 'business' && Boolean(row.store_id) && row.store_verification_status === 'verified';
  return {
    shareCode: row.share_code,
    publicUrl: row.public_url,
    seller: { type: row.seller_type, displayName: row.seller_display_name },
    store: row.store_id ? { name: row.store_name || '', slug: row.store_slug || '', verificationStatus: row.store_verification_status || 'unverified' } : null,
    product: maskPublicProductFields({
      saleType: row.sale_type, category: publicCategory(row.category), region: row.primary_region_id ? { primaryRegionId: row.primary_region_id, regionIds: parseJson(row.region_ids_json), label: row.region_label || '', relationship: row.local_relationship || 'seller-declared', verified: Boolean(row.region_verified) } : null, name: row.name, audience: row.audience || '', oneLine: row.one_line || '', price: row.price,
      benefits: parseJson(row.benefits_json), specs: parseJson(row.specs_json), story: row.story || '', fulfillment: row.fulfillment || '',
      contact: row.contact || '', affiliateUrl: row.sale_type === 'affiliate' ? row.affiliate_url || '' : ''
    }),
    // MALL-LIST-IMAGE-001: 판매자가 올린 첫 사진을 목록 대표이미지로 쓴다(없으면 빈 값 — 이미지를 만들어내지 않음).
    image: (row.images_json ? publicImages(row.images_json, null)[0]?.url : '') || '',
    businessStoreVerified: verifiedBusinessStore,
    checkoutReady: Boolean(row.checkout_ready) && (row.seller_type !== 'business' || verifiedBusinessStore),
    paymentsEnabled: false,
    publishedAt: row.published_at
  };
}

// EKODI-MALL-PROMOTABLE-001: 자동 홍보 대상 직접판매 상품 — 공개·재고 있음·사진 있음·제휴링크 없음.
export async function listPromotableDirectProducts(env, limitValue) {
  const limit = Math.max(1, Math.min(48, Math.trunc(Number(limitValue) || 48)));
  const result = await env.DB.prepare(`SELECT p.share_code,p.public_url,p.name,p.one_line,p.category,p.price,p.images_json,p.stock_quantity FROM products p
    WHERE ${PUBLIC_SALE_LISTING_WHERE} AND p.sale_type='direct' AND COALESCE(p.affiliate_url,'')='' AND p.images_json<>'[]'
    ORDER BY published_at DESC LIMIT ?`).bind(limit).all();
  return (result.results || []).map(row => {
    const image = publicImages(row.images_json, env.MALL_BASE_URL)[0];
    return image ? { shareCode: row.share_code, publicUrl: row.public_url, name: row.name, oneLine: row.one_line || '', category: publicCategory(row.category), price: Number(row.price || 0), imageUrl: image.url } : null;
  }).filter(Boolean);
}

export async function listProductIndex(env, limitValue) {
  const limit = Math.max(1, Math.min(5000, Math.trunc(Number(limitValue) || 5000)));
  const rows = await env.DB.prepare(`SELECT p.share_code,p.name,p.one_line,p.published_at,p.updated_at FROM products p WHERE ${PUBLIC_SALE_LISTING_WHERE}
    ORDER BY published_at DESC LIMIT ?`).bind(limit).all();
  return (rows.results || []).map((r) => ({ shareCode: r.share_code, product: maskPublicProductFields({ name: r.name, oneLine: r.one_line || '' }), publishedAt: r.published_at, updatedAt: r.updated_at }));
}

async function listPublicProducts(env, limitValue, offsetValue = 0, categoryValue = '') {
  const limit = Math.max(1, Math.min(60, Math.trunc(Number(limitValue) || 24)));
  const offset = Math.max(0, Math.min(2000, Math.trunc(Number(offsetValue) || 0)));
  const requested = String(categoryValue || '').trim();
  const category = ['general','living','book','gift'].includes(requested) ? requested : '';
  const result = await env.DB.prepare(`${PUBLIC_SELECT} WHERE ${PUBLIC_SALE_LISTING_WHERE} AND (?='' OR p.category=?) ORDER BY p.published_at DESC,p.id DESC LIMIT ? OFFSET ?`).bind(category, category, limit, offset).all();
  return (result.results || []).map(publicProduct);
}

async function firstTouch(env, input = {}) {
  const shareCode = clean(input.shareCode, 80);
  const visitorId = clean(input.visitorId, 96);
  const refCode = clean(input.refCode || input.ref, 80);
  if (!shareCode || !visitorId) return { status: 400, body: { error: 'shareCode와 anonymous visitorId가 필요합니다.' } };
  const row = await env.DB.prepare(`${PUBLIC_SELECT} WHERE p.share_code=? AND p.status='published'`).bind(shareCode).first();
  if (!row) return { status: 404, body: { error: '공개 상품을 찾을 수 없습니다.' } };
  const now = nowIso();
  const existing = await env.DB.prepare(`SELECT id,attribution_token AS token,source_type AS sourceType,channel,fee_rate_percent AS feeRatePercent,
    first_seen_at AS firstSeenAt,last_seen_at AS lastSeenAt,expires_at AS expiresAt FROM attribution_visits WHERE product_id=? AND visitor_id=?`).bind(row.id, visitorId).first();
  if (existing && existing.expiresAt > now) {
    await env.DB.prepare('UPDATE attribution_visits SET last_seen_at=? WHERE id=?').bind(now, existing.id).run();
    return { status: 200, body: { attribution: { ...existing, lastSeenAt: now, windowDays: ATTRIBUTION_WINDOW_DAYS, firstTouchPreserved: true } } };
  }
  let sourceType = 'marketplace'; let channel = 'mall'; let shareLinkCode = null;
  if (refCode) {
    const link = await env.DB.prepare(`SELECT code,source_type AS sourceType,channel FROM share_links WHERE code=? AND product_id=? AND active=1 AND (expires_at IS NULL OR expires_at>?)`).bind(refCode, row.id, now).first();
    if (link) { sourceType = trustedSource(link.sourceType); channel = clean(link.channel, 30) || 'unknown'; shareLinkCode = link.code; }
  }
  const verifiedBusinessStore = row.seller_type === 'business' && Boolean(row.store_id) && row.store_verification_status === 'verified';
  const feeRatePercent = feeForFirstTouch({ sellerType: row.seller_type, businessStoreVerified: verifiedBusinessStore, sourceType });
  const token = `att_${randomCode(24)}`; const expiresAt = addDaysIso(ATTRIBUTION_WINDOW_DAYS); const id = existing?.id || visitId();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO attribution_tokens (token,product_id,source_type,channel,created_at,expires_at) VALUES (?,?,?,?,?,?)').bind(token, row.id, sourceType, channel, now, expiresAt),
    env.DB.prepare(`INSERT INTO attribution_visits
      (id,product_id,visitor_id,attribution_token,share_link_code,source_type,channel,fee_rate_percent,first_seen_at,last_seen_at,expires_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(product_id,visitor_id) DO UPDATE SET attribution_token=excluded.attribution_token,share_link_code=excluded.share_link_code,
      source_type=excluded.source_type,channel=excluded.channel,fee_rate_percent=excluded.fee_rate_percent,first_seen_at=excluded.first_seen_at,
      last_seen_at=excluded.last_seen_at,expires_at=excluded.expires_at`).bind(id, row.id, visitorId, token, shareLinkCode, sourceType, channel, feeRatePercent, now, now, expiresAt),
    env.DB.prepare("INSERT INTO product_events (product_id,event_type,attribution_type,channel,session_token,occurred_at) VALUES (?,'view',?,?,?,?)").bind(row.id, sourceType, channel, token, now)
  ]);
  return { status: existing ? 200 : 201, body: { attribution: { id, token, sourceType, channel, feeRatePercent, firstSeenAt: now, lastSeenAt: now, expiresAt, windowDays: ATTRIBUTION_WINDOW_DAYS, firstTouchPreserved: false } } };
}

async function attributionSchemaReady(env) {
  try { const row = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='attribution_visits'").first(); return row?.name === 'attribution_visits'; }
  catch { return false; }
}

export class MallCatalog {
  constructor(state, env) { this.state = state; this.env = env; }
  async fetch() {
    return new Response(JSON.stringify({ error: 'LEGACY_MALL_CATALOG_RETIRED', message: 'Legacy MallCatalog storage is preserved but no longer serves EKODI Mall traffic.' }), {
      status: 410, headers: { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', 'x-content-type-options':'nosniff' }
    });
  }
}

// EKODIPAY-CORE-001: 에코디몰은 공통 결제 모듈의 'mall' 상점(MID q_ekodib62hb) 키만 사용한다.
export const MALL_MERCHANT_PROFILE = 'mall';

// EKODI-MALL-KEY-MODE-001: expose only whether the installed Toss keys are
// test or live (and whether they pair correctly) — never the key values.
function paymentKeyMode(rawEnv, profileId) {
  try {
    const d = keyDiagnostics(rawEnv, profileId);
    const mode = (prefix) => String(prefix || '').startsWith('live_') ? 'live' : String(prefix || '').startsWith('test_') ? 'test' : 'none';
    return { client: d.client?.present ? mode(d.client.prefix) : 'missing', secret: d.secret?.present ? mode(d.secret.prefix) : 'missing',
      widgetPair: /_gck_$/.test(d.client?.prefix || '') && /_gsk_$/.test(d.secret?.prefix || '') };
  } catch { return { client: 'unknown', secret: 'unknown', widgetPair: false }; }
}

export default {
  async fetch(request, rawEnv, ctx) {
    const env = withMerchantKeys(rawEnv, rawEnv?.EKODIPAY_PROFILE || MALL_MERCHANT_PROFILE);
    const origin = request.headers.get('origin') || '';
    if (origin && !origins(env).has(origin)) return reply({ error:'허용되지 않은 요청입니다.' },403,origin,env);
    const url = new URL(request.url);

    // The apex Mall gateway preserves /api/* paths; reuse the public health
    // contract there without falling through to seller authentication.
    if (url.pathname === '/api/public/health' && request.method !== 'GET') {
      const response = reply({ error:'Method not allowed' },405,origin,env);
      response.headers.set('allow','GET');
      return response;
    }
    // MALL-SUBSCRIPTION-BILLING-SERVER-001: 홈페이지 구독 정기결제(테스트 키 전용으로 시작).
    if (url.pathname.startsWith('/api/subscriptions') || url.pathname.startsWith('/subscriptions')) {
      const sub = await handleSubscriptionRequest(request, rawEnv);
      if (sub) return reply(sub.body, sub.status, origin, env);
    }
    // MALL-DIGITAL-GOODS-001: 무형상품 결제 가능 여부(키·MID 값 비노출). rawEnv로 판단해 'mall' 키가 섞이지 않게 한다.
    if (url.pathname === '/api/public/digital-readiness') {
      if (request.method !== 'GET') { const r = reply({ error:'Method not allowed' },405,origin,env); r.headers.set('allow','GET'); return r; }
      return reply(digitalReadiness(rawEnv),200,origin,env);
    }
    if (request.method === 'GET' && ['/health','/api/public/health'].includes(url.pathname)) {
      const healthRequest = url.pathname === '/health' ? request : new Request(new URL('/health',url),request);
      const coreResponse = await core.fetch(healthRequest, env);
      const coreBody = await coreResponse.clone().json().catch(() => ({}));
      const firstTouchReady = Boolean(env.DB) && await attributionSchemaReady(env);
      const sourcingReady = Boolean(env.DB) && await sourcingSchemaReady(env);
      const fulfillmentReady = Boolean(env.DB) && await fulfillmentSchemaReady(env);
      const verificationReady = Boolean(env.DB) && await verificationSchemaReady(env);
      const supplierPilotReady = Boolean(env.DB) && await supplierPilotSchemaReady(env);
      const supplierDiscoveryReady = Boolean(env.DB) && await supplierDiscoverySchemaReady(env);
      const domemaeReady = Boolean(env.DB) && await domemaeConnectorReady(env);
      const commerceEventsReady = Boolean(env.DB) && await commerceEventSchemaReady(env);
      const inventoryReady = Boolean(env.DB) && await inventorySchemaReady(env);
      const amazon = await amazonRuntimeStatus(env);
      const amazonCostReady = Boolean(env.DB) && await amazonCostSchemaReady(env);
      const amazonConnectionReady = Boolean(env.DB) && await amazonConnectionSchemaReady(env);
      const amazonReadSyncReady = Boolean(env.DB) && await amazonReadSyncSchemaReady(env);
      const ok = coreResponse.ok && firstTouchReady && sourcingReady && fulfillmentReady && verificationReady && supplierPilotReady && supplierDiscoveryReady && domemaeReady && commerceEventsReady;
      return reply({
        ...coreBody, ok, version:3, environment:env.ENVIRONMENT || 'unknown', paymentMerchant:{ profile:env.EKODIPAY_PROFILE, mid:env.EKODIPAY_MID, keyMode:paymentKeyMode(rawEnv, env.EKODIPAY_PROFILE) }, firstTouchSchemaReady:firstTouchReady,
        sourcingSchemaReady:sourcingReady, fulfillmentSchemaReady:fulfillmentReady, verificationSchemaReady:verificationReady,
        supplierPilotSchemaReady:supplierPilotReady, supplierDiscoverySchemaReady:supplierDiscoveryReady, domemaeConnectorReady:domemaeReady,
        commerceEventSchemaReady:commerceEventsReady, commerceOsVersion:1,
        inventorySchemaReady:inventoryReady, paymentWebhookPath:'/api/public/payments/webhook', paymentReconciliation:'cron-10m',
        amazonConnector:amazon, amazonCostSchemaReady:amazonCostReady, amazonConnectionSchemaReady:amazonConnectionReady, amazonReadSyncSchemaReady:amazonReadSyncReady,
        domemaeLookupEnabled:String(env.DOMEMAE_LOOKUP_ENABLED || '').toLowerCase() === 'true', domemaeOrderEnabled:false, domeggookKeyConfigured:Boolean(env.DOMEMAE_API_KEY), domeggookAutoOrderReady:autoOrderEnabled(env), domeggookMaxOrderKrw:maxAutoOrderKrw(env), domeggookAutoOrderSince:autoOrderSince(env) || null,
        attributionWindowDays:ATTRIBUTION_WINDOW_DAYS,
        operationsReviewConfigured:Boolean(env.MALL_OPERATIONS_TOKEN || env.MALL_OPERATIONS_EMAILS), operationsEmailAllowlistConfigured:Boolean(env.MALL_OPERATIONS_EMAILS),
        transactionRehearsalEnabled:transactionRehearsalEnabled(env),
        buyerPiiReleaseEnabled:String(env.BUYER_PII_RELEASE_ENABLED || '').toLowerCase() === 'true',
        supplierForwardEnabled:String(env.SUPPLIER_FORWARD_ENABLED || '').toLowerCase() === 'true', supplierPayoutExecutionEnabled:false, refundExecutionEnabled:false
      }, ok ? 200 : 503, origin, env);
    }

    if (request.method === 'GET' && url.pathname === '/api/public/promotable') {
      if (!env.DB) return reply({ error:'Mall 전용 데이터베이스 연결이 없습니다.' },503,origin,env);
      return reply({ products:await listPromotableDirectProducts(env,url.searchParams.get('limit')) },200,origin,env);
    }
    // EKODI-MALL-SEO-INDEX-001: 사이트맵·IndexNow 용 전체 공개 상품 목록(가벼운 필드만).
    if (request.method === 'GET' && url.pathname === '/api/public/products/index') {
      if (!env.DB) return reply({ error:'Mall 전용 데이터베이스 연결이 없습니다.' },503,origin,env);
      return reply({ products:await listProductIndex(env,url.searchParams.get('limit')) },200,origin,env);
    }
    if (request.method === 'GET' && url.pathname === '/api/public/products') {
      if (!env.DB) return reply({ error:'Mall 전용 데이터베이스 연결이 없습니다.' },503,origin,env);
      return reply({ products:await listPublicProducts(env,url.searchParams.get('limit'),url.searchParams.get('offset'),url.searchParams.get('category')) },200,origin,env);
    }
    if (request.method === 'GET' && url.pathname === '/api/public/fees') return reply({ individual:FEE_RATES,businessStore:10,pgIncluded:true,vatIncluded:true,proAiSubscriptionSeparate:true,attributionWindowDays:ATTRIBUTION_WINDOW_DAYS,serverAuthoritative:true },200,origin,env);
    if (request.method === 'POST' && url.pathname === '/api/public/attribution/visit') {
      if (!env.DB) return reply({ error:'Mall 전용 데이터베이스 연결이 없습니다.' },503,origin,env);
      let body=null; try { body=await request.json(); } catch {}
      if (!body) return reply({ error:'Invalid JSON' },400,origin,env);
      const result=await firstTouch(env,body); return reply(result.body,result.status,origin,env);
    }

    // EKODI-MALL-SUPPLIER-SEARCH-001: provider-owned read-only catalog reference.
    // Disabled unless rights, query quota guard and official API key are approved.
    const publicSupplierSearch = await handlePublicSupplierSearch(request,env);
    if (publicSupplierSearch) return reply(publicSupplierSearch.body, publicSupplierSearch.status, origin, env);

    // Verified, safe public Agoda lookup; remains disabled until Partner Center rights and TLS approval.
    const agodaPublic = await handleAgodaPublicRequest(request,env,ctx);
    if (agodaPublic) return reply(agodaPublic.body,agodaPublic.status,origin,env);

    // Phase 8: 마케팅 수익 리포트용 내부 주문 조회(읽기 전용, INTERNAL_ATTRIBUTION_TOKEN).
    const marketingOrders = await handleMarketingOrdersRequest(request, env);
    if (marketingOrders) return reply(marketingOrders.body, marketingOrders.status, origin, env);

    const rehearsal = await handleTransactionRehearsal(request, env);
    if (rehearsal) return reply(rehearsal.body, rehearsal.status, origin, env);

    const storefront = await handleStorefrontRequest(request, env);
    if (storefront) return reply(storefront.body, storefront.status, origin, env);

    const analytics = await handleAnalyticsRequest(request, env);
    if (analytics) return reply(analytics.body, analytics.status, origin, env);

    const verification = await handleVerificationRequest(request, env);
    if (verification) return reply(verification.body, verification.status, origin, env);

    const orderOps = await handleOrderOpsRequest(request, env);
    if (orderOps) return reply(orderOps.body, orderOps.status, origin, env);
    const commerceOperations = await handleCommerceOperationsRequest(request, env);
    if (commerceOperations) return reply(commerceOperations.body, commerceOperations.status, origin, env);

    const amazonReadonly = await handleAmazonReadonlyRequest(request, env);
    if (amazonReadonly) return reply(amazonReadonly.body, amazonReadonly.status, origin, env);

    const amazon = await handleAmazonRequest(request, env);
    if (amazon) return reply(amazon.body, amazon.status, origin, env);

    const domemae = await handleDomemaeRequest(request, env);
    if (domemae) return reply(domemae.body, domemae.status, origin, env);

    const supplierDiscovery = await handleSupplierDiscoveryRequest(request, env);
    if (supplierDiscovery) return reply(supplierDiscovery.body, supplierDiscovery.status, origin, env);

    const supplierPilot = await handleSupplierPilotRequest(request, env);
    if (supplierPilot) return reply(supplierPilot.body, supplierPilot.status, origin, env);

    if (url.pathname.startsWith('/api/fulfillment/') || url.pathname.startsWith('/api/internal/fulfillment/')) {
      const fulfillment = await handleFulfillmentRequest(request, env);
      if (fulfillment) return reply(fulfillment.body, fulfillment.status, origin, env);
    }
    if (url.pathname.startsWith('/api/sourcing/')) {
      const plan = await handleSourcingPlanRequest(request, env);
      if (plan) return reply(plan.body, plan.status, origin, env);
    }
    if (url.pathname.startsWith('/api/sourcing/') || url.pathname.startsWith('/api/internal/sourcing/')) {
      const result = await handleSourcingRequest(request, env);
      if (result) return reply(result.body, result.status, origin, env);
    }
    return core.fetch(request, env);
  },

  // EKODI-MALL-PAY-RECON-001: 10분마다 결제대기 주문을 토스 재조회로 대사하고 만료 주문의 재고를 되돌린다.
  async scheduled(controller, rawEnv, ctx) {
    const env = withMerchantKeys(rawEnv, rawEnv?.EKODIPAY_PROFILE || MALL_MERCHANT_PROFILE);
    // EKODI-MALL-SHELF-LIFE-001: 소비기한 3개월 미만 직접판매 상품 자동 품절(결제 활성화 여부와 무관하게 실행).
    const expirySweep = env?.DB ? sweepExpiryWindow(env).then(summary => {
      if (summary.soldOut) console.log('mall expiry sold-out sweep', JSON.stringify(summary));
    }).catch(error => console.error('mall expiry sweep failed', error)) : Promise.resolve();
    if (ctx?.waitUntil) ctx.waitUntil(expirySweep); else await expirySweep;
    // EKODI-MALL-DOMEGGOOK-IMPORT-001: 키 동작 확인(6시간 1회) + 위탁상품 가격·재고 동기화.
    const supplySync = env?.DB ? probeDomeggookLogin(env).then(() => placeSupplierOrders(env)).then(summary => {
      if (summary.placed || summary.failed || summary.unknown) console.log('mall supplier auto-order', JSON.stringify(summary));
      return trackSupplierOrders(env);
    }).then(() => probeOwnerclan(env)).then(() => probeDomeggookKey(env)).then(() => syncSupplyProducts(env)).then(summary => {
      if (summary.synced) console.log('mall supply sync', JSON.stringify(summary));
      return backfillSupplyImages(env).then(r => { if (r.tried) console.log('mall supply images', JSON.stringify(r)); }).catch(e => console.error('mall supply images failed', e));
    }).then(() => {
      return runSupplyCuration(env);
    }).then(summary => {
      if (summary?.imported || summary?.discovery) console.log('mall supply curation', JSON.stringify(summary));
      return runSupplyGate(env);
    }).then(result => {
      if (result?.gate?.held || result?.gate?.released || result?.ratchet?.minScore) console.log('mall supply gate', JSON.stringify(result));
    }).catch(error => console.error('mall supply sync failed', error)) : Promise.resolve();
    if (ctx?.waitUntil) ctx.waitUntil(supplySync); else await supplySync;
    // EKODI-MALL-SEO-INDEX-001: 공개 상품 변경분을 1시간마다 IndexNow 로 알림.
    const indexNow = env?.DB ? submitProductIndexNow(env).then(r => { if (r.submitted || r.status) console.log('mall indexnow', JSON.stringify(r)); }).catch(e => console.error('mall indexnow failed', e)) : Promise.resolve();
    if (ctx?.waitUntil) ctx.waitUntil(indexNow); else await indexNow;
    // EKODI-OPERATOR-NOTIFY-001: 내부 자동운영 진행상황을 운영자에게 메시지로 전달(즉시·재알림·일일 요약).
    const operatorNotice = env?.DB ? deliverOperatorNotices(env).then(r => { if (r.sent || r.failed || r.waiting || r.daily) console.log('mall operator notice', JSON.stringify(r)); }).catch(e => console.error('mall operator notice failed', e?.message)) : Promise.resolve();
    if (ctx?.waitUntil) ctx.waitUntil(operatorNotice); else await operatorNotice;
    // MALL-SUBSCRIPTION-BILLING-SERVER-001: 정기결제(만기 결제·3일 간격 3회 재시도·연납 10일 전 알림). 준비 전에는 아무것도 하지 않는다.
    const subscriptionRun = runSubscriptionBilling(rawEnv).then(r => { if (r.charged || r.failed || r.notices) console.log('mall subscription billing', JSON.stringify(r)); }).catch(e => console.error('mall subscription billing failed', e?.message));
    if (ctx?.waitUntil) ctx.waitUntil(subscriptionRun); else await subscriptionRun;
    if (!['1','true','yes','on'].includes(String(env.PAYMENTS_ENABLED || '').toLowerCase())) return;
    const run = reconcileMallPayments(env).then(summary => {
      if (summary.checked || summary.errors) console.log('mall payment reconciliation', JSON.stringify(summary));
    }).catch(error => console.error('mall payment reconciliation failed', error));
    if (ctx?.waitUntil) ctx.waitUntil(run); else await run;
  }
};
