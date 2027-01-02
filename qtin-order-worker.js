// EKODI-QTIN-GROUP-ORDER-001
// 큐티인(QTIN) 월간 공동구매 — 에코디교회·에코디선교회 공용 신청서.
//  • 매월 15일(KST) 다음달호 신청을 열고 25일 23:59에 마감한다.
//  • 신청 도서와 가격·표지는 QTM 쇼핑몰(qtm.or.kr)의 온라인 판매가격 그대로 자동 수집한다.
//  • 토스페이먼츠 결제 승인이 서버에서 확인된 신청만 '완료(paid)'로 기록·집계한다.
//  • 관리자(ekodi.kr/qtin/admin)는 월별·기관별 발주 수량, 결제, 수령 현황을 관리한다.
import {
  ORGS, FULFILLMENT, QTM_ORIGIN, PENDING_TTL_MS,
  clean, escapeHtml, kstParts, kstToUtc, campaignId, parseCampaignId, addMonth, defaultWindow, effectiveCampaignWindow, targetIssueFor,
  inPreparationWindow, campaignState, formatKst, formatWon, parseIssueTitle, titleMatchesIssue, isQtinFamily,
  extractItemIds, parseProductDetail, parseProductIntro, seriesSortOrder, qtinAudienceGroup, buildOrderDraft, newOrderId, isValidTossOrderId,
  assessConfirmation, maskName, csvEscape, absoluteQtmUrl, SHIPPING_FEE, DELIVERY_METHODS, CHURCH_PICKUP_ADDRESS,
} from './qtin-order-core.js';
import * as ekodipay from './ekodipay-core.js';
import { handlePrintPay, PRINT_PAY_BASE } from './print-pay-worker.js';
import { handleEkodiPayLink, LINK_BASE } from './ekodipay-link.js';
import { handleSubscriptions, runBillingCycle, SUB_PAGE } from './ekodipay-subscriptions.js';
import { withFooterTraffic } from './footer-traffic-guarantee.js';

const BASE = '/qtin';
const API = '/qtin/api';
const ADMIN_PATH = '/qtin/admin';
const CENTRAL_SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
const CENTRAL_PUBLISHABLE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const CHURCH_PASTOR_API = 'https://renzehysxirjilvdxacv.supabase.co/functions/v1/church-pastor-api';
const STAFF_ROLES = new Set(['senior_pastor', 'pastor', 'staff']);
const USER_AGENT = 'EKODI-QTIN-GroupOrder/1.0 (+https://ekodi.kr/qtin; contact joseph@ekodibiz.kr)';
const MAX_SYNC_FETCHES = 40;
const PII_RETENTION_DAYS = 400;

const STAGING_PRODUCTS = Object.freeze([
  { id: 'staging:1', qtm_item_id: '0000000001', name: '큐티인(QTIN)(작은글씨) 샘플호', series: '큐티인(QTIN)(작은글씨)', sale_price: 3600, list_price: 4000, image_url: '', product_url: QTM_ORIGIN, active: 1, sort_order: 10 },
  { id: 'staging:2', qtm_item_id: '0000000002', name: '어린이 큐티인(고학년) 샘플호', series: '어린이 큐티인(고학년)', sale_price: 4500, list_price: 5000, image_url: '', product_url: QTM_ORIGIN, active: 1, sort_order: 60 },
]);

// ---------- env helpers ----------
const flag = value => ['1', 'true', 'yes', 'on'].includes(String(value || '').toLowerCase());
const isStaging = env => !env?.DB || String(env?.DATA_MODE || '') === 'isolated-staging';
const publicBase = env => clean(env?.PUBLIC_BASE_URL, 200) || 'https://ekodi.kr/qtin';
function paymentReadiness(env, profileId) {
  // EKODIPAY-CORE-001: shared readiness; profile defaults to EKODIPAY_PROFILE ('ekodi').
  return ekodipay.readiness(env, { profileId: profileId || ekodipay.activeProfileId(env), staging: isStaging(env) });
}
// Test keys never take real money. While the client key is a test_ key, only signed-in
// operators/staff may create (clearly labelled) test orders; the public page stays closed
// and test orders are kept out of order totals, product counts and the CSV export.
const TEST_ORDER_PREFIX = 'QTINTEST-';
// 30분마다: 결제완료·발주승인 알림만 처리(QTM 동기화·만료 처리는 하루 두 번 cron에서만).
export const NOTICE_CRON = '15,45 * * * *';
const NOT_TEST_ORDER = `o.id NOT LIKE '${TEST_ORDER_PREFIX}%'`;
const publicPaymentReady = env => paymentReadiness(env).publicReady;
const testPaymentReady = env => paymentReadiness(env).testReady;
const orderProfile = orderId => ekodipay.profileFromOrderId(orderId);
function operatorEmails(env) {
  return new Set(String(env?.OPERATOR_EMAILS || '').split(',').map(v => v.trim().toLowerCase()).filter(Boolean));
}

// ---------- responses ----------
function nonce() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/[^A-Za-z0-9]/g, '');
}
function securityHeaders(extra = {}) {
  return {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-frame-options': 'DENY',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    ...extra,
  };
}
function html(body, { status = 200, method = 'GET', scriptNonce = '', env, googleIdentity = false, sameOriginFrame = false } = {}) {
  // 신청 화면은 공통 로그인(/auth/)을 쓰므로 구글 장치를 싣지 않는다. 관리자 화면만 허용한다(헌법 3A-1).
  const google = path => googleIdentity ? ` https://accounts.google.com/gsi/${path}` : '';
  const csp = [
    "default-src 'self'",
    "img-src 'self' data: https://www.qtm.or.kr https://qtm.or.kr https://*.tosspayments.com https://*.toss.im",
    `style-src 'self' 'unsafe-inline'${google('style')}`,
    `script-src 'self' ${scriptNonce ? `'nonce-${scriptNonce}'` : ''} https://js.tosspayments.com${google('client')}`,
    `connect-src 'self' https://*.tosspayments.com https://*.toss.im ${CENTRAL_SUPABASE_URL}${google('')}`,
    `frame-src https://*.tosspayments.com https://*.toss.im${google('')}`,
    `frame-ancestors ${sameOriginFrame ? "'self'" : "'none'"}`,
    "base-uri 'self'",
    "form-action 'self' https://*.tosspayments.com https://*.toss.im",
  ].join('; ');
  const headers = securityHeaders({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': csp, ...(sameOriginFrame ? { 'x-frame-options': 'SAMEORIGIN' } : {}) });
  if (isStaging(env)) headers['x-ekodi-data-mode'] = 'isolated-staging';
  return new Response(method === 'HEAD' ? null : body, { status, headers });
}
function json(data, status = 200, env, method = 'GET') {
  const headers = securityHeaders({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  if (isStaging(env)) headers['x-ekodi-data-mode'] = 'isolated-staging';
  return new Response(method === 'HEAD' ? null : JSON.stringify(data), { status, headers });
}
async function readJson(request, limit = 20000) {
  const text = await request.text();
  if (text.length > limit) return null;
  try { return JSON.parse(text); } catch { return null; }
}
async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value)));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function randomToken(bytes = 24) {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function audit(env, targetId, actor, action, detail = '') {
  try {
    await env.DB.prepare('INSERT INTO qtin_audit_logs (target_id, actor, action, detail, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(clean(targetId, 160), clean(actor, 320), clean(action, 80), clean(typeof detail === 'string' ? detail : JSON.stringify(detail), 2000), new Date().toISOString()).run();
  } catch (error) {
    console.error('qtin audit', error);
  }
}

// ---------- campaigns & products ----------
async function getCampaign(env, id) {
  const row = await env.DB.prepare('SELECT * FROM qtin_campaigns WHERE id=?').bind(id).first();
  return effectiveCampaignWindow(row);
}
async function ensureCampaign(env, year, month) {
  const id = campaignId(year, month);
  const existing = await getCampaign(env, id);
  if (existing) {
    // Upgrade only the historical default 20th opening (never a custom window).
    const previous = addMonth(year, month, -1);
    const legacyOpen = kstToUtc(previous.year, previous.month, 20).toISOString();
    const canonical = defaultWindow(year, month);
    await env.DB.prepare('UPDATE qtin_campaigns SET opens_at=?, updated_at=? WHERE id=? AND opens_at=? AND closes_at=?')
      .bind(canonical.opensAt, new Date().toISOString(), id, legacyOpen, canonical.closesAt).run();
    return existing;
  }
  const { opensAt, closesAt } = defaultWindow(year, month);
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT OR IGNORE INTO qtin_campaigns (id, target_year, target_month, opens_at, closes_at, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'scheduled', ?, ?)`).bind(id, year, month, opensAt, closesAt, now, now).run();
  await audit(env, id, 'system:scheduler', 'campaign.create', { opensAt, closesAt });
  return getCampaign(env, id);
}
async function listProducts(env, campaign, includeInactive = false) {
  const rows = await env.DB.prepare(`SELECT * FROM qtin_products WHERE campaign_id=? ${includeInactive ? '' : 'AND active=1'} ORDER BY sort_order ASC, name ASC`).bind(campaign).all();
  return rows.results || [];
}
/** The campaign to show publicly: the open one, else the next scheduled, else the latest. */
async function currentCampaign(env, now = new Date()) {
  const target = targetIssueFor(now);
  const candidates = [target.id, campaignId(kstParts(now).year, kstParts(now).month)];
  for (const id of candidates) {
    const row = await getCampaign(env, id);
    if (row && campaignState(row, now) === 'open') return row;
  }
  const forced = await env.DB.prepare("SELECT * FROM qtin_campaigns WHERE manual_state='force_open' ORDER BY id DESC LIMIT 1").first();
  if (forced) return effectiveCampaignWindow(forced);
  const row = await getCampaign(env, target.id);
  if (row) return row;
  const { opensAt, closesAt } = defaultWindow(target.year, target.month);
  return { id: target.id, target_year: target.year, target_month: target.month, opens_at: opensAt, closes_at: closesAt, status: 'scheduled', manual_state: '', virtual: true };
}

async function fetchQtm(url) {
  const response = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml', 'accept-language': 'ko-KR,ko;q=0.9' },
    redirect: 'follow',
    cf: { cacheTtl: 0, cacheEverything: false },
  });
  if (!response.ok) throw new Error(`QTM_HTTP_${response.status}`);
  const text = await response.text();
  if (text.length > 3_000_000) throw new Error('QTM_PAGE_TOO_LARGE');
  return text;
}

async function upsertProduct(env, campaign, product, source = 'qtm-sync') {
  const parsed = parseIssueTitle(product.name);
  const id = `${campaign}:${product.qtmItemId}`;
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO qtin_products (id, campaign_id, qtm_item_id, name, series, sale_price, list_price, image_url, product_url, sort_order, active, source, fetched_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, series=excluded.series, sale_price=excluded.sale_price, list_price=excluded.list_price,
      image_url=CASE WHEN excluded.image_url<>'' THEN excluded.image_url ELSE qtin_products.image_url END,
      product_url=excluded.product_url, fetched_at=excluded.fetched_at, updated_at=excluded.updated_at`)
    .bind(id, campaign, product.qtmItemId, product.name, parsed?.series || '', product.salePrice, product.listPrice || 0, product.imageUrl || '', product.productUrl, seriesSortOrder(product.name), source, now, now, now).run();
  return id;
}

/**
 * Discover next month's QTIN-family issues on qtm.or.kr and store their online prices.
 * Search pages first, then known item ids (seed + previous campaigns), then their prev/next links.
 */
export async function syncCampaign(env, campaignRow, { fetchPage = fetchQtm, actor = 'system:scheduler' } = {}) {
  const { year, month } = parseCampaignId(campaignRow.id);
  const startedAt = new Date().toISOString();
  const queue = [];
  const queued = new Set();
  const enqueue = (id, front = false) => {
    if (!/^\d{6,14}$/.test(id) || queued.has(id)) return;
    queued.add(id);
    front ? queue.unshift(id) : queue.push(id);
  };
  const notes = [];
  let fetches = 0;
  for (const q of [`${year}년 ${month}월호`, '큐티인']) {
    if (fetches >= MAX_SYNC_FETCHES) break;
    try {
      fetches += 1;
      const page = await fetchPage(`${QTM_ORIGIN}/shop/search.php?q=${encodeURIComponent(q)}`);
      extractItemIds(page).sort((a, b) => Number(b) - Number(a)).forEach(id => enqueue(id));
    } catch (error) {
      notes.push(`search:${q}:${error.message}`);
    }
  }
  const seeds = String(env.QTM_SEED_ITEM_IDS || '').split(',').map(v => v.trim()).filter(Boolean);
  const known = await env.DB.prepare('SELECT DISTINCT qtm_item_id FROM qtin_products ORDER BY campaign_id DESC LIMIT 40').all();
  for (const id of [...seeds, ...(known.results || []).map(r => r.qtm_item_id)]) enqueue(id);

  const found = new Map();
  while (queue.length && fetches < MAX_SYNC_FETCHES) {
    const id = queue.shift();
    let page;
    try {
      fetches += 1;
      page = await fetchPage(`${QTM_ORIGIN}/shop/${id}`);
    } catch (error) {
      notes.push(`item:${id}:${error.message}`);
      continue;
    }
    const detail = parseProductDetail(page, id);
    if (!detail) continue;
    const family = isQtinFamily(detail.name);
    if (family && titleMatchesIssue(detail.name, year, month)) found.set(id, { ...detail, intro: parseProductIntro(page) });
    // Follow prev/next links only from QTIN-family pages so the crawl stays on the periodical shelf.
    if (family) extractItemIds(page).sort((a, b) => Number(b) - Number(a)).forEach(next => enqueue(next));
  }

  for (const detail of found.values()) {
    await upsertProduct(env, campaignRow.id, detail);
    await saveIntro(env, detail.qtmItemId, detail.intro);
  }
  // An auto-synced product whose QTM page no longer shows this issue (QTM reused the item for another month) is hidden.
  const autoRows = await env.DB.prepare("SELECT id, qtm_item_id FROM qtin_products WHERE campaign_id=? AND source='qtm-sync' AND active=1").bind(campaignRow.id).all();
  let hidden = 0;
  const exhausted = queue.length === 0;
  // Hide only after a complete crawl, so a capped or partial crawl never removes valid books.
  if (found.size && exhausted) {
    for (const row of autoRows.results || []) {
      if (!found.has(row.qtm_item_id)) {
        await env.DB.prepare('UPDATE qtin_products SET active=0, updated_at=? WHERE id=?').bind(new Date().toISOString(), row.id).run();
        hidden += 1;
      }
    }
  }
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM qtin_products WHERE campaign_id=? AND active=1').bind(campaignRow.id).first();
  const status = found.size ? 'ok' : 'empty';
  const detailText = JSON.stringify({ found: found.size, hidden, fetches, exhausted, notes: notes.slice(0, 8) });
  await env.DB.prepare('UPDATE qtin_campaigns SET last_sync_at=?, last_sync_status=?, last_sync_detail=?, product_count=?, updated_at=? WHERE id=?')
    .bind(startedAt, status, detailText.slice(0, 2000), Number(count?.n || 0), new Date().toISOString(), campaignRow.id).run();
  await audit(env, campaignRow.id, actor, 'campaign.sync', detailText);
  return { status, found: found.size, hidden, fetches, notes, productCount: Number(count?.n || 0) };
}

async function expirePending(env, now = new Date()) {
  const result = await env.DB.prepare("UPDATE qtin_orders SET status='expired', updated_at=? WHERE status='payment_pending' AND expires_at < ?")
    .bind(now.toISOString(), now.toISOString()).run();
  return result?.meta?.changes || 0;
}

async function anonymizeOld(env, now = new Date()) {
  const cutoff = new Date(now.getTime() - PII_RETENTION_DAYS * 86400000).toISOString();
  const result = await env.DB.prepare(`UPDATE qtin_orders SET applicant_name='(보관기간 경과)', phone='', email='', department='', memo='', lookup_token_hash='', anonymized_at=?, updated_at=?
    WHERE anonymized_at='' AND created_at < ?`).bind(now.toISOString(), now.toISOString(), cutoff).run();
  // Saved checkout details of buyers who have not ordered for the retention period are removed too.
  await env.DB.prepare('DELETE FROM qtin_buyer_profiles WHERE updated_at < ?').bind(cutoff).run();
  return result?.meta?.changes || 0;
}

export async function runScheduled(env, now = new Date(), options = {}) {
  if (isStaging(env)) return { skipped: 'isolated-staging' };
  const report = { expired: await expirePending(env, now), anonymized: 0, sync: null, operatorNotices: null };
  try { report.operatorNotices = await dispatchDueQtinNotices(env, now); }
  catch { report.operatorNotices = { error: 'OUTBOX_UNAVAILABLE' }; }
  try { report.approvals = await runApprovalCycle(env, now); }
  catch { report.approvals = { error: 'APPROVAL_UNAVAILABLE' }; }
  if (options.noticesOnly) return report;
  // EKODIPAY-SUBSCRIPTIONS-001: 구독 갱신 안내·결제·재시도·해지 효력(하루 두 번, 멱등). 상점이 닫혀 있으면 상태 정리만.
  try { report.billing = await runBillingCycle(env, now.getTime()); }
  catch { report.billing = { error: 'BILLING_CYCLE_UNAVAILABLE' }; }
  if (kstParts(now).day === 1) report.anonymized = await anonymizeOld(env, now);
  if (inPreparationWindow(now)) {
    const target = targetIssueFor(now);
    const campaign = await ensureCampaign(env, target.year, target.month);
    if (campaignState(campaign, now) !== 'closed' || Number(campaign.product_count || 0) === 0) {
      report.sync = await syncCampaign(env, campaign, options);
    }
  }
  return report;
}

// ---------- 마감 후 최종 발주 승인 (EKODI-QTIN-ORDER-APPROVAL-001) ----------
// 신청이 마감되면 결제완료 집계를 만들어 운영자 휴대폰(웹 푸시)으로 알리고,
// 관리자 화면에서 '최종 발주 승인'을 눌러야 QTM 단체 발주를 진행한다.
// 알림에는 건수·권수·금액·도서명만 담는다(개인정보 없음). 승인 전까지 하루 한 번 다시 알린다.
const APPROVAL_LOOKBACK_MS = 20 * 86400000;
const APPROVAL_REMINDER_MS = 24 * 3600000;
const APPROVAL_MAX_NOTICES = 7;

export async function approvalSnapshot(env, id) {
  const paid = `o.campaign_id=? AND o.status='paid' AND ${NOT_TEST_ORDER}`;
  const total = await env.DB.prepare(`SELECT COUNT(*) AS orders, COALESCE(SUM(o.total_quantity),0) AS qty, COALESCE(SUM(o.total_amount),0) AS amount FROM qtin_orders o WHERE ${paid}`).bind(id).first();
  const books = await env.DB.prepare(`SELECT i.product_name AS name, SUM(i.quantity) AS qty FROM qtin_order_items i JOIN qtin_orders o ON o.id=i.order_id WHERE ${paid} GROUP BY i.product_name ORDER BY qty DESC, name ASC`).bind(id).all();
  const parcel = await env.DB.prepare(`SELECT COUNT(*) AS n FROM qtin_order_delivery d JOIN qtin_orders o ON o.id=d.order_id WHERE ${paid} AND d.method='parcel'`).bind(id).first().catch(() => ({ n: 0 }));
  return {
    orders: Number(total?.orders || 0), quantity: Number(total?.qty || 0), amount: Number(total?.amount || 0),
    parcel: Number(parcel?.n || 0),
    books: (books.results || []).map(b => ({ name: clean(b.name, 120), qty: Number(b.qty) })),
  };
}

function approvalNotice(id, snap, reminder) {
  const parsed = parseCampaignId(id);
  const issue = parsed ? `${parsed.year}년 ${parsed.month}월호` : id;
  const link = `https://ekodi.kr/qtin/admin?campaign=${id}#approval`;
  if (!snap.orders) {
    return { source: 'qtin', subject: `큐티인 ${issue} 신청 마감 · 결제완료 신청 없음`, lines: ['결제완료 신청이 없어 발주할 도서가 없습니다.'], link };
  }
  return {
    source: 'qtin',
    subject: `${reminder ? '[다시 알림] ' : ''}큐티인 ${issue} 마감 · 최종 발주 승인 필요`,
    lines: [
      `결제완료 ${snap.orders}건 · ${snap.quantity}권 · ${formatWon(snap.amount)}${snap.parcel ? ` · 택배 ${snap.parcel}건` : ''}`,
      ...snap.books.slice(0, 6).map(b => `${b.name} ${b.qty}권`),
      '관리자 화면에서 최종 발주 승인을 눌러 주세요. 승인 전에는 발주하지 않습니다.',
    ],
    link,
  };
}

/** 마감된 신청 월마다 승인 대기 항목을 한 번 만든다. */
export async function prepareClosedApprovals(env, now = new Date()) {
  const since = new Date(now.getTime() - APPROVAL_LOOKBACK_MS).toISOString();
  const rows = (await env.DB.prepare('SELECT * FROM qtin_campaigns WHERE closes_at >= ? ORDER BY id').bind(since).all()).results || [];
  let created = 0;
  for (const raw of rows) {
    const campaign = effectiveCampaignWindow(raw);
    if (campaign.status === 'cancelled' || campaignState(campaign, now) !== 'closed') continue;
    const at = now.toISOString();
    const result = await env.DB.prepare(`INSERT OR IGNORE INTO qtin_order_approvals (campaign_id, status, summary_json, notice_next_at, created_at, updated_at) VALUES (?, 'pending', '{}', ?, ?, ?)`)
      .bind(campaign.id, at, at, at).run();
    if (result?.meta?.changes) created += 1;
  }
  return created;
}

/** 승인 대기 알림 발송. 휴대폰 푸시가 실제로 접수돼야만 '보냄'으로 기록한다. */
export async function dispatchApprovalNotices(env, now = new Date()) {
  if (isStaging(env) || !flag(env?.QTIN_OPERATOR_NOTIFY_ENABLED)) return { skipped: 'disabled', sent: 0 };
  const at = now.toISOString();
  const lease = new Date(now.getTime() + 5 * 60000).toISOString();
  const rows = (await env.DB.prepare(`SELECT * FROM qtin_order_approvals WHERE status='pending' AND notice_next_at <= ? AND notice_count < ? ORDER BY campaign_id LIMIT 10`)
    .bind(at, APPROVAL_MAX_NOTICES).all()).results || [];
  let sent = 0, failed = 0;
  for (const row of rows) {
    const reserved = await env.DB.prepare(`UPDATE qtin_order_approvals SET notice_next_at=?, updated_at=? WHERE campaign_id=? AND status='pending' AND notice_next_at <= ?`)
      .bind(lease, at, row.campaign_id, at).run();
    if (!reserved?.meta?.changes) continue;
    const snap = await approvalSnapshot(env, row.campaign_id);
    const empty = snap.orders === 0;
    let outcome = { ok: false, code: 'NOTIFIER_UNAVAILABLE' };
    try { if (env.OPERATOR_NOTIFY?.notify) outcome = await env.OPERATOR_NOTIFY.notify(approvalNotice(row.campaign_id, snap, Number(row.notice_count) > 0)); }
    catch { outcome = { ok: false, code: 'NOTIFIER_RPC_FAILED' }; }
    if (outcome?.push === true) {
      await env.DB.prepare(`UPDATE qtin_order_approvals SET status=?, summary_json=?, notice_count=notice_count+1, notified_at=?, notice_next_at=?, notice_last_error='', updated_at=? WHERE campaign_id=? AND status='pending'`)
        .bind(empty ? 'empty' : 'pending', JSON.stringify(snap), at, new Date(now.getTime() + APPROVAL_REMINDER_MS).toISOString(), at, row.campaign_id).run();
      sent += 1;
    } else {
      // 발송 실패는 횟수에 넣지 않고 짧은 간격으로 다시 시도한다(최대 1시간 간격).
      const tries = Math.max(1, Number(row.notice_count) + 1);
      const retryAt = new Date(now.getTime() + Math.min(60, 5 * 2 ** Math.min(tries, 4)) * 60000).toISOString();
      await env.DB.prepare(`UPDATE qtin_order_approvals SET summary_json=?, notice_next_at=?, notice_last_error=?, updated_at=? WHERE campaign_id=? AND status='pending'`)
        .bind(JSON.stringify(snap), retryAt, clean(outcome?.code || 'NOTIFIER_FAILED', 60), at, row.campaign_id).run();
      failed += 1;
      console.warn('qtin approval push queued for retry', clean(outcome?.code, 60));
    }
  }
  return { sent, failed };
}

export async function runApprovalCycle(env, now = new Date()) {
  if (isStaging(env)) return { skipped: 'isolated-staging' };
  const created = await prepareClosedApprovals(env, now);
  const notices = await dispatchApprovalNotices(env, now);
  return { created, ...notices };
}

async function approvalState(env, id) {
  const row = await env.DB.prepare('SELECT * FROM qtin_order_approvals WHERE campaign_id=?').bind(id).first().catch(() => null);
  if (!row) return null;
  let summary = {}; try { summary = JSON.parse(row.summary_json || '{}'); } catch {}
  return { status: row.status, summary, noticeCount: Number(row.notice_count), notifiedAt: row.notified_at, noticeError: row.notice_last_error, approvedBy: row.approved_by, approvedAt: row.approved_at };
}

// ---------- Toss Payments ----------
async function tossRequest(env, path, options = {}, profileId) {
  // EKODIPAY-CORE-001: every Toss call goes through the shared module with the order's merchant profile.
  return ekodipay.tossRequest(env, profileId || ekodipay.activeProfileId(env), path, options);
}
// QTIN source events use the pre-existing private Control API OperatorNotifier.
// The outbox has NO applicant name, phone, email, payment key, or receipt token.
export async function dispatchDueQtinNotices(env, now = new Date(), onlyOrderId = null) {
  if (isStaging(env) || !flag(env?.QTIN_OPERATOR_NOTIFY_ENABLED)) return { skipped: 'disabled', sent: 0 };
  const at = now.toISOString();
  const leaseUntil = new Date(now.getTime() + 5 * 60 * 1000).toISOString();
  // Recover any worker lost after reserving a send (Cron retries are bounded).
  await env.DB.prepare("UPDATE qtin_operator_notice_outbox SET status='retry' WHERE status='sending' AND next_attempt_at <= ?").bind(at).run();
  const sql = `SELECT n.order_id, n.attempt_count, o.org, o.campaign_id, o.total_quantity, o.total_amount
    FROM qtin_operator_notice_outbox n JOIN qtin_orders o ON o.id=n.order_id
    WHERE n.status IN ('pending','retry') AND n.next_attempt_at <= ? AND o.status='paid'
      AND o.id NOT LIKE '${TEST_ORDER_PREFIX}%'
      ${onlyOrderId ? 'AND n.order_id=?' : ''}
    ORDER BY n.created_at ASC LIMIT 20`;
  const query = env.DB.prepare(sql).bind(...(onlyOrderId ? [at, onlyOrderId] : [at]));
  const rows = (await query.all()).results || [];
  let sent = 0, failed = 0;
  for (const row of rows) {
    const reserved = await env.DB.prepare(`UPDATE qtin_operator_notice_outbox
      SET status='sending', attempt_count=attempt_count+1, next_attempt_at=?
      WHERE order_id=? AND status IN ('pending','retry') AND next_attempt_at <= ?`)
      .bind(leaseUntil, row.order_id, at).run();
    if (!reserved?.meta?.changes) continue;
    let outcome = { ok: false, code: 'NOTIFIER_UNAVAILABLE' };
    try {
      if (env.OPERATOR_NOTIFY?.notify) {
        outcome = await env.OPERATOR_NOTIFY.notify({
          source: 'qtin',
          subject: '큐티인 결제완료 신청 1건',
          lines: [
            `${row.campaign_id}월호 · ${ORGS[row.org]?.label || '기타'}`,
            `${Number(row.total_quantity)}권 · ${formatWon(row.total_amount)} · 결제승인 완료`
          ],
          link: 'https://ekodi.kr/qtin/admin'
        });
      }
    } catch { outcome = { ok: false, code: 'NOTIFIER_RPC_FAILED' }; }
    // Only gateway-accepted Web Push counts as phone alert; email alone is insufficient.
    if (outcome?.push === true) {
      await env.DB.prepare("UPDATE qtin_operator_notice_outbox SET status='sent', sent_at=?, last_error='' WHERE order_id=? AND status='sending'")
        .bind(at, row.order_id).run();
      sent += 1;
    } else {
      const tries = Number(row.attempt_count) + 1;
      const retryAt = new Date(now.getTime() + Math.min(12 * 60, 5 * 2 ** Math.min(tries - 1, 7)) * 60 * 1000).toISOString();
      const reason = clean(outcome?.code || 'NOTIFIER_FAILED', 60);
      await env.DB.prepare("UPDATE qtin_operator_notice_outbox SET status='retry', next_attempt_at=?, last_error=? WHERE order_id=? AND status='sending'")
        .bind(retryAt, reason, row.order_id).run();
      failed += 1;
      console.warn('qtin paid operator push queued for retry', reason);
    }
  }
  return { sent, failed };
}

async function markPaid(env, order, payment, actor) {
  const now = new Date().toISOString();
  const result = await env.DB.prepare(`UPDATE qtin_orders SET status='paid', payment_key=?, payment_method=?, approved_at=?, receipt_url=?, updated_at=?
    WHERE id=? AND status IN ('payment_pending','expired','payment_failed')`)
    .bind(clean(payment.paymentKey, 220), clean(payment.method, 60), clean(payment.approvedAt, 60) || now, clean(payment.receipt?.url, 500), now, order.id).run();
  const changed = result?.meta?.changes || 0;
  await audit(env, order.id, actor, 'order.paid', { method: payment.method, amount: payment.totalAmount, status: payment.status });
  if (changed && !order.id.startsWith(TEST_ORDER_PREFIX) && flag(env?.QTIN_OPERATOR_NOTIFY_ENABLED)) {
    try {
      await env.DB.prepare(`INSERT OR IGNORE INTO qtin_operator_notice_outbox
        (order_id, status, attempt_count, next_attempt_at, created_at)
        VALUES (?, 'pending', 0, ?, ?)`).bind(order.id, now, now).run();
      await dispatchDueQtinNotices(env, new Date(), order.id);
    } catch (error) {
      // Payment truth remains authoritative even if the private alert channel fails.
      console.warn('qtin paid alert outbox unavailable', clean(error?.code || 'OUTBOX_FAILED', 60));
    }
  }
  return changed;
}

export async function confirmPayment(env, { paymentKey, orderId, amount }, now = new Date()) {
  const profileId = orderProfile(orderId);
  const readiness = paymentReadiness(env, profileId);
  if (!readiness.ready) return { ok: false, status: 503, code: 'PAYMENTS_NOT_READY', message: '온라인 결제가 아직 준비되지 않았습니다.' };
  if (!isValidTossOrderId(orderId) || !clean(paymentKey, 220)) return { ok: false, status: 400, code: 'BAD_REQUEST', message: '결제 정보가 올바르지 않습니다.' };
  const order = await env.DB.prepare('SELECT * FROM qtin_orders WHERE id=?').bind(orderId).first();
  if (order?.status === 'paid') {
    if (order.payment_key === paymentKey) return { ok: true, order, idempotent: true };
    return { ok: false, status: 409, code: 'ALREADY_PAID', message: '이미 다른 결제로 완료된 신청입니다.' };
  }
  const guard = assessConfirmation(order, Number(amount), now);
  if (!guard.ok) return { ...guard, ok: false };
  let payment;
  try {
    payment = await tossRequest(env, '/v1/payments/confirm', { method: 'POST', body: { paymentKey, orderId, amount: Math.trunc(Number(amount)) }, idempotencyKey: `qtin-confirm-${orderId}` }, profileId);
  } catch (error) {
    await audit(env, orderId, 'payment-provider:toss', 'payment.confirm_failed', { code: error.code, status: error.status });
    if (error.code === 'ALREADY_PROCESSED_PAYMENT') {
      payment = await tossRequest(env, `/v1/payments/${encodeURIComponent(paymentKey)}`, {}, profileId).catch(() => null);
    }
    if (!payment) return { ok: false, status: 402, code: error.code || 'CONFIRM_FAILED', message: error.message || '결제 승인에 실패했습니다.' };
  }
  if (payment.orderId !== orderId || Math.trunc(Number(payment.totalAmount)) !== Math.trunc(Number(order.total_amount))) {
    await audit(env, orderId, 'payment-provider:toss', 'payment.mismatch', { orderId: payment.orderId, totalAmount: payment.totalAmount });
    return { ok: false, status: 409, code: 'PAYMENT_MISMATCH', message: '결제 정보가 신청 내역과 일치하지 않아 관리자 확인이 필요합니다.' };
  }
  if (payment.status !== 'DONE') {
    await audit(env, orderId, 'payment-provider:toss', 'payment.not_done', { status: payment.status, method: payment.method });
    return { ok: false, status: 202, code: `PAYMENT_${payment.status}`, message: '결제가 아직 완료되지 않았습니다. 입금이 확인되면 자동으로 완료 처리됩니다.' };
  }
  await markPaid(env, order, payment, 'payment-provider:toss');
  return { ok: true, order: await env.DB.prepare('SELECT * FROM qtin_orders WHERE id=?').bind(orderId).first() };
}

/** Toss webhook (no signature for payment events): re-verify through the Payment Query API. */
export async function handleWebhook(env, body) {
  const data = body?.data || {};
  const paymentKey = clean(data.paymentKey, 220);
  const orderId = clean(data.orderId, 80);
  if (!paymentKey || !isValidTossOrderId(orderId)) {
    if (!paymentReadiness(env).ready) return { status: 503, result: 'not-ready' };
    return { status: 200, result: 'ignored' };
  }
  const profileId = orderProfile(orderId);
  if (!paymentReadiness(env, profileId).ready) return { status: 503, result: 'not-ready' };
  const order = await env.DB.prepare('SELECT * FROM qtin_orders WHERE id=?').bind(orderId).first();
  if (!order) return { status: 200, result: 'unknown-order' };
  const payment = await tossRequest(env, `/v1/payments/${encodeURIComponent(paymentKey)}`, {}, profileId);
  if (payment.orderId !== orderId) return { status: 200, result: 'mismatch' };
  if (payment.status === 'DONE') {
    if (Math.trunc(Number(payment.totalAmount)) !== Math.trunc(Number(order.total_amount))) {
      await audit(env, orderId, 'payment-provider:toss-webhook', 'payment.mismatch', { totalAmount: payment.totalAmount });
      return { status: 200, result: 'amount-mismatch' };
    }
    if (order.status !== 'paid') await markPaid(env, order, payment, 'payment-provider:toss-webhook');
    return { status: 200, result: 'paid' };
  }
  if (['CANCELED', 'PARTIAL_CANCELED'].includes(payment.status) && order.status === 'paid') {
    await env.DB.prepare("UPDATE qtin_orders SET status='cancelled', updated_at=? WHERE id=?").bind(new Date().toISOString(), orderId).run();
    await audit(env, orderId, 'payment-provider:toss-webhook', 'order.cancelled', { status: payment.status });
    return { status: 200, result: 'cancelled' };
  }
  return { status: 200, result: `noop:${payment.status}` };
}

// ---------- public API ----------
async function saveIntro(env, qtmItemId, intro) {
  if (!intro) return;
  await env.DB.prepare(`INSERT INTO qtin_product_intros (qtm_item_id, intro, fetched_at) VALUES (?, ?, ?)
    ON CONFLICT(qtm_item_id) DO UPDATE SET intro=excluded.intro, fetched_at=excluded.fetched_at`).bind(qtmItemId, intro, new Date().toISOString()).run();
}
const INTRO_MAX_AGE_MS = 30 * 86400000;
/** Book introduction for a product we list; fetched from QTM once and kept (only for listed items). */
async function productIntro(env, qtmItemId, { fetchPage = fetchQtm } = {}) {
  const product = await env.DB.prepare('SELECT name, product_url FROM qtin_products WHERE qtm_item_id=? ORDER BY campaign_id DESC LIMIT 1').bind(qtmItemId).first();
  if (!product) return null;
  const row = await env.DB.prepare('SELECT intro, fetched_at FROM qtin_product_intros WHERE qtm_item_id=?').bind(qtmItemId).first();
  let intro = row?.intro || '';
  if (!intro || Date.now() - Date.parse(row.fetched_at) > INTRO_MAX_AGE_MS) {
    try {
      const fresh = parseProductIntro(await fetchPage(`${QTM_ORIGIN}/shop/${qtmItemId}`));
      if (fresh) { intro = fresh; await saveIntro(env, qtmItemId, fresh); }
    } catch (error) {
      console.error('qtin intro fetch', error);
    }
  }
  return { qtmItemId, name: product.name, productUrl: product.product_url, intro };
}
function publicProduct(p) {
  return { id: p.id, qtmItemId: p.qtm_item_id, name: p.name, series: p.series, salePrice: Number(p.sale_price), listPrice: Number(p.list_price || 0), imageUrl: p.image_url ? absoluteQtmUrl(p.image_url) : '', productUrl: p.product_url };
}
async function catalog(env, now = new Date()) {
  if (isStaging(env)) {
    const target = targetIssueFor(now);
    const { opensAt, closesAt } = defaultWindow(target.year, target.month);
    return { campaign: { id: target.id, year: target.year, month: target.month, state: 'open', opensAt, closesAt }, products: STAGING_PRODUCTS.map(publicProduct), payment: paymentReadiness(env), dataMode: 'isolated-staging' };
  }
  const campaign = await currentCampaign(env, now);
  const products = campaign.virtual ? [] : await listProducts(env, campaign.id);
  return {
    campaign: { id: campaign.id, year: campaign.target_year, month: campaign.target_month, state: campaignState(campaign, now), opensAt: campaign.opens_at, closesAt: campaign.closes_at },
    products: products.map(publicProduct),
    payment: { ready: publicPaymentReady(env), mode: paymentReadiness(env).mode, testMode: testPaymentReady(env), widget: Boolean(paymentReadiness(env).widget) },
  };
}

async function createOrder(env, body, now = new Date(), request = null) {
  if (isStaging(env)) return { status: 403, data: { error: 'isolated-staging: 운영 신청은 스테이징에서 저장되지 않습니다.', dataMode: 'isolated-staging' } };
  const readiness = paymentReadiness(env);
  if (!readiness.ready) return { status: 503, data: { error: '온라인 결제 준비 중입니다. 결제가 열리면 신청할 수 있습니다.' } };
  // EKODI-QTIN-GOOGLE-CHECKOUT-004: 회원은 Google 인증 EKODI 계정으로 신청.
  // EKODI-QTIN-GUEST-001 (2026-12-19 소유자 요청): 비회원도 이름·연락처·배송지만으로 신청·결제할 수 있다.
  //   같은 출처(ekodi.kr)에서 온 요청만, 공개 쓰기 속도 제한 적용. 금액·결제 승인·신청 확인 토큰은 회원과 동일하다.
  const guest = body?.guest === true;
  let buyer;
  if (guest) {
    const origin = request?.headers?.get('origin') || '';
    if (origin !== 'https://ekodi.kr' && origin !== new URL(publicBase(env)).origin) return { status: 403, data: { error: '허용되지 않은 요청입니다.' } };
    try {
      if (env.PLATFORM_PUBLIC_WRITE_RATE_LIMITER?.limit) {
        const ip = request?.headers?.get('cf-connecting-ip') || 'unknown';
        const { success } = await env.PLATFORM_PUBLIC_WRITE_RATE_LIMITER.limit({ key: `qtin-guest:${ip}` });
        if (!success) return { status: 429, data: { error: '요청이 많습니다. 잠시 후 다시 시도해 주세요.' } };
      }
    } catch { /* 속도 제한 장애가 신청을 막지 않는다(금액은 서버 기준) */ }
    buyer = { data: { guest: true, userId: '', email: '' } };
  } else {
    buyer = request ? await buyerIdentity(request) : { error: 'login_required', status: 401 };
    if (buyer.error) return { status: 401, data: { error: '로그인 후 신청할 수 있습니다. 로그인 없이 신청하려면 「비회원으로 신청하기」를 선택해 주세요.', code: 'login_required' } };
  }
  let testActor = '';
  if (readiness.mode !== 'live') {
    const session = request ? await adminSession(request, env) : { error: 'no-session' };
    if (session.error || !session.data?.canWrite) return { status: 503, data: { error: '온라인 결제 준비 중입니다. 결제가 열리면 신청할 수 있습니다.' } };
    testActor = session.data.email;
  }
  const campaign = await currentCampaign(env, now);
  if (campaign.virtual || campaignState(campaign, now) !== 'open' || clean(body?.campaignId, 10) !== campaign.id) {
    return { status: 409, data: { error: '지금은 신청 기간이 아닙니다. 매월 15일~25일에 다음달호를 신청할 수 있습니다.' } };
  }
  const products = await listProducts(env, campaign.id);
  const result = buildOrderDraft({ ...body, email: clean(body?.email, 160) || buyer.data.email || '' }, products);
  if (!result.ok) return { status: 400, data: { error: result.errors[0], errors: result.errors } };
  const draft = result.draft;
  const baseOrderId = testActor ? newOrderId(campaign.id).replace(/^QTIN-/, TEST_ORDER_PREFIX) : newOrderId(campaign.id);
  const orderId = ekodipay.tagOrderId(baseOrderId, readiness.profile);
  const lookupToken = randomToken();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + PENDING_TTL_MS).toISOString();
  const statements = [
    env.DB.prepare(`INSERT INTO qtin_orders (id, campaign_id, org, applicant_name, phone, email, department, memo, total_amount, total_quantity, order_name, status, lookup_token_hash, privacy_consent_at, expires_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'payment_pending', ?, ?, ?, ?, ?)`)
      .bind(orderId, campaign.id, draft.org, draft.applicantName, draft.phone, draft.email, draft.department, draft.memo, draft.totalAmount, draft.totalQuantity, draft.orderName, await sha256(lookupToken), createdAt, expiresAt, createdAt, createdAt),
    ...draft.lines.map(line => env.DB.prepare(`INSERT INTO qtin_order_items (order_id, product_id, qtm_item_id, product_name, unit_price, quantity, line_amount) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(orderId, line.productId, line.qtmItemId, line.productName, line.unitPrice, line.quantity, line.lineAmount)),
    env.DB.prepare(`INSERT INTO qtin_order_delivery (order_id, method, shipping_fee, recipient_name, recipient_phone, postal_code, address1, address2, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(orderId, draft.delivery.method, draft.delivery.shippingFee, draft.delivery.recipientName || null, draft.delivery.recipientPhone || null,
        draft.delivery.postalCode || null, draft.delivery.address1 || null, draft.delivery.address2 || null, createdAt),
    ...(guest ? [] : [
      env.DB.prepare('INSERT INTO qtin_order_buyers (order_id, user_id, google_email, created_at) VALUES (?, ?, ?, ?)')
        .bind(orderId, buyer.data.userId, buyer.data.email, createdAt),
      env.DB.prepare(`INSERT INTO qtin_buyer_profiles (user_id, google_email, name, phone, email, department, org, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET google_email=excluded.google_email, name=excluded.name, phone=excluded.phone, email=excluded.email,
          department=excluded.department, org=excluded.org, updated_at=excluded.updated_at`)
        .bind(buyer.data.userId, buyer.data.email, draft.applicantName, draft.phone, draft.email, draft.department, draft.org, createdAt, createdAt),
    ]),
  ];
  await env.DB.batch(statements);
  if (testActor) await audit(env, orderId, testActor, 'order.test_created', { mode: readiness.mode });
  if (guest) await audit(env, orderId, 'guest', 'order.guest_created', { amount: draft.totalAmount });
  const base = publicBase(env);
  return {
    status: 201,
    data: {
      orderId, amount: draft.totalAmount, orderName: draft.orderName, customerName: draft.applicantName, customerEmail: draft.email || undefined,
      guest, customerMobilePhone: draft.phone.replace(/-/g, ''), clientKey: ekodipay.merchantKeys(env, readiness.profile).clientKey, customerKey: `qtin-${crypto.randomUUID()}`,
      widgetVariant: widgetVariantKey(env),
      successUrl: `${base}/payment/success?t=${encodeURIComponent(lookupToken)}`,
      failUrl: `${base}/payment/fail?orderId=${encodeURIComponent(orderId)}`,
      expiresAt,
    },
  };
}

async function orderForReceipt(env, orderId, token) {
  if (!isValidTossOrderId(orderId) || !token) return null;
  const order = await env.DB.prepare('SELECT * FROM qtin_orders WHERE id=?').bind(orderId).first();
  if (!order || !order.lookup_token_hash || order.lookup_token_hash !== await sha256(token)) return null;
  const items = await env.DB.prepare('SELECT * FROM qtin_order_items WHERE order_id=? ORDER BY product_name').bind(orderId).all();
  return { order, items: items.results || [] };
}

// ---------- pages ----------
const BRAND_CSS = `:root{--ink:#1f2a24;--muted:#66736b;--line:#e3e8e3;--paper:#fbfaf6;--card:#fff;--accent:#2f6b4f;--accent-ink:#fff;--warm:#b5692d;--soft:#eef4ef;--danger:#b4372f}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:"Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;line-height:1.55;-webkit-font-smoothing:antialiased}
a{color:var(--accent)}.wrap{width:min(1080px,calc(100% - 32px));margin:0 auto}
header.top{padding:40px 0 18px}.eyebrow{font-size:13px;letter-spacing:.14em;color:var(--warm);font-weight:700}
h1{font-size:clamp(28px,5vw,42px);letter-spacing:-.04em;margin:6px 0 10px;line-height:1.2}.lead{color:var(--muted);margin:0;max-width:640px}
.status{display:inline-flex;gap:8px;align-items:center;margin-top:16px;padding:8px 14px;border-radius:999px;background:var(--soft);font-weight:700;font-size:14px}
.status.closed{background:#f4ece4;color:#7a4a22}.dot{width:8px;height:8px;border-radius:50%;background:var(--accent)}.status.closed .dot{background:var(--warm)}
.orgs{display:flex;gap:10px;margin:22px 0 6px;flex-wrap:wrap}fieldset.orgs{border:0;padding:0;margin:0 0 16px}fieldset.orgs legend{font-weight:700;font-size:14px;margin-bottom:8px}.choice{flex:1 1 180px;display:flex;gap:10px;align-items:flex-start;border:1.5px solid var(--line);background:#fff;border-radius:14px;padding:12px 14px;cursor:pointer}.choice input{margin-top:4px;width:18px;height:18px;accent-color:var(--accent)}.choice span{display:flex;flex-direction:column}.choice small{color:var(--muted)}.choice:has(input:checked){border-color:var(--accent);box-shadow:0 0 0 3px rgba(47,107,79,.12)}button.cover{border:0;padding:0;width:100%;cursor:zoom-in;position:relative;font:inherit}.peek{position:absolute;right:8px;bottom:8px;background:rgba(31,42,36,.78);color:#fff;font-size:12px;font-weight:700;padding:4px 9px;border-radius:999px}dialog#payDialog{position:fixed;inset:0;margin:auto;z-index:1001;border:0;border-radius:18px;padding:0;width:min(640px,calc(100% - 16px));max-height:92vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.25)}.paybackdrop{position:fixed;inset:0;z-index:1000;background:rgba(20,28,24,.55)}#widgetPay{margin:6px 0 16px}dialog#intro{border:0;border-radius:18px;padding:0;width:min(640px,calc(100% - 24px));max-height:86vh}dialog#intro::backdrop{background:rgba(20,28,24,.55)}.introbox{margin:0;padding:18px 20px 8px;display:flex;flex-direction:column;max-height:86vh}.introhead{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.introhead h2{font-size:18px;margin:0;line-height:1.4}.x{border:0;background:var(--soft);border-radius:10px;width:36px;height:36px;font-size:22px;cursor:pointer;flex:none}.introbody{overflow:auto;margin-top:12px}.introbody img{float:right;width:120px;margin:0 0 10px 12px;border-radius:8px}.introtext{white-space:pre-line;font-size:14.5px;line-height:1.75}.org{flex:1 1 200px;border:1.5px solid var(--line);background:var(--card);border-radius:14px;padding:14px 16px;cursor:pointer;font:inherit;text-align:left}
.org strong{display:block;font-size:17px}.org span{color:var(--muted);font-size:13px}.org[aria-pressed=true]{border-color:var(--accent);box-shadow:0 0 0 3px rgba(47,107,79,.12)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:18px;margin:22px 0}
@media (max-width:560px){.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.info{padding:10px 10px 12px}.info h3{font-size:14px}.price{font-size:15px}.qty button{width:32px;height:34px}.qty input{width:100%;min-width:0;height:34px}.org{flex-basis:100%}.bar .wrap{gap:8px}.pay{width:100%}.pay .btn{flex:1}}
.book{background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden;display:flex;flex-direction:column}
.cover{aspect-ratio:3/4.3;background:#f1efe8;display:flex;align-items:center;justify-content:center;overflow:hidden}.cover img{width:100%;height:100%;object-fit:cover}
.cover .ph{color:var(--muted);font-size:13px;padding:16px;text-align:center}.info{padding:14px 14px 16px;display:flex;flex-direction:column;gap:6px;flex:1}
.info h3{font-size:15.5px;margin:0;line-height:1.4;letter-spacing:-.02em}.price{font-weight:800;font-size:17px}.price s{color:var(--muted);font-weight:400;font-size:13px;margin-left:6px}
.qty{display:flex;align-items:center;gap:6px;margin-top:auto}.qty button{width:36px;height:36px;border-radius:10px;border:1px solid var(--line);background:#fff;font-size:18px;cursor:pointer}
.qty input{width:52px;height:36px;text-align:center;border:1px solid var(--line);border-radius:10px;font:inherit;font-weight:700}
.panel{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:22px;margin:26px 0}.panel h2{margin:0 0 14px;font-size:20px}
.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}.fields[hidden],label.f[hidden]{display:none!important}.fields+ .fields{margin-top:12px}label.f input[readonly]{background:var(--soft);color:var(--ink);cursor:default}label.f{display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:600}
label.f input,label.f textarea{border:1px solid var(--line);border-radius:10px;padding:11px 12px;font:inherit;font-weight:400;background:#fff}
.consent{display:flex;gap:10px;align-items:flex-start;margin-top:16px;font-size:14px;color:var(--muted)}.consent input{margin-top:4px;width:18px;height:18px}
.bar{position:sticky;bottom:0;background:rgba(251,250,246,.96);backdrop-filter:blur(8px);border-top:1px solid var(--line);padding:12px 0;z-index:5}
.bar .wrap{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}.total{font-size:15px}.total b{font-size:22px;letter-spacing:-.02em}
.pay{display:flex;gap:8px}.btn{border:0;border-radius:12px;padding:13px 18px;font:inherit;font-weight:800;cursor:pointer;background:var(--accent);color:var(--accent-ink)}
.btn.alt{background:#fff;color:var(--accent);border:1.5px solid var(--accent)}.btn[disabled]{opacity:.45;cursor:not-allowed}
.msg{margin:12px 0 0;color:var(--danger);font-weight:600;min-height:1em}.acct{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0;font-weight:700}.acct .dot{width:8px;height:8px;border-radius:50%;background:var(--accent);display:inline-block}button.link{background:none;border:0;color:var(--accent);text-decoration:underline;font:inherit;font-weight:600;cursor:pointer;padding:0}.mine{border-top:1px solid var(--line);padding:10px 0;font-size:14px}.mine b{font-size:15px}.note{font-size:13px;color:var(--muted)}footer{padding:28px 0 90px;color:var(--muted);font-size:13px}
table.r{width:100%;border-collapse:collapse;margin:12px 0}table.r td,table.r th{border-bottom:1px solid var(--line);padding:9px 6px;text-align:left;font-size:14px}
.empty{padding:40px 20px;text-align:center;background:var(--card);border:1px dashed var(--line);border-radius:16px;color:var(--muted)}
.staging{background:#173e2e;color:#fff;padding:10px 14px;border-radius:12px;margin-top:12px;font-size:14px}`;


// Site-specific navigation/identity follows the Church and Mission public shells;
// the underlying QTIN order, auth and payment service remains a single tenant-safe module.
const QTIN_PORTAL_CSS="\n/* QTIN is one ordering engine with two site-specific shells. Keep purchase logic unchanged. */\n.wrap{width:min(1160px,calc(100% - 32px))}\n.qtin-site-header{position:sticky;top:0;z-index:40;width:100%;background:#faf9f5;border-bottom:1px solid #e0e5df;color:#173730}\n.qtin-site-header--mission{background:#f7f3ea;color:#172019}\n.qtin-site-header-inner{width:min(1160px,calc(100% - 32px));min-height:74px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:clamp(9px,1.5vw,20px)}\n.qtin-site-brand{display:flex;align-items:center;gap:10px;flex:0 0 auto;color:inherit;text-decoration:none;white-space:nowrap}\n.qtin-site-brand-mark{width:36px;height:36px;display:grid;place-items:center;flex:0 0 auto;border:1px solid #40665c;border-radius:50%;font:21px/1 Georgia,serif}\n.qtin-site-header--mission .qtin-site-brand-mark{background:#315c46;color:#fff;border-color:#315c46}\n.qtin-site-brand-mark svg{width:23px;height:23px;display:block}\n.qtin-site-brand-text{display:flex;flex-direction:column;gap:2px}\n.qtin-site-brand-text strong{font-family:'Gowun Batang','Noto Serif KR',serif;font-size:clamp(17px,1.65vw,21px);line-height:1.2}\n.qtin-site-brand-text small{font:700 9px/1.3 system-ui,sans-serif;letter-spacing:.16em;color:#6b8177}\n.qtin-site-menu{margin-left:auto;min-width:0}\n.qtin-site-menu summary{display:none}\n.qtin-site-menu nav{display:flex;gap:clamp(9px,1.25vw,20px);align-items:center;justify-content:flex-end}\n.qtin-site-menu nav a{font-size:clamp(12px,.92vw,14px);font-weight:750;color:#315347;text-decoration:none;white-space:nowrap}\n.qtin-site-menu nav a[aria-current=page]{color:#173730;text-decoration:underline;text-underline-offset:5px}\n.qtin-site-menu nav a:hover{text-decoration:underline;text-underline-offset:4px}\n.qtin-site-account{border:1px solid #d3e1d9;background:#fff;color:#315347;border-radius:999px;min-height:36px;padding:7px 12px;font-size:12px;font-weight:750;white-space:nowrap;text-decoration:none}\n.qtin-site-account:hover{background:#edf4ee}\n.qtin-site-footer{width:100%;background:#faf9f5;border-top:1px solid #dfe7df;margin:0;color:#445c50;padding:28px 0 24px;font-size:13px}\n.qtin-site-footer--mission{background:#f7f3ea;color:#46564d}\n.qtin-site-footer-inner{width:min(1120px,calc(100% - 32px));margin:auto;display:grid;gap:13px}\n.qtin-site-footer-brand{font:700 17px/1.4 'Gowun Batang',serif;color:#21473a}\n.qtin-site-footer-info,.qtin-site-footer-legal,.qtin-site-footer-bottom{display:flex;gap:10px 22px;align-items:center;flex-wrap:wrap}\n.qtin-site-footer-info a,.qtin-site-footer-legal a,.qtin-site-footer-bottom a{color:inherit;text-decoration:none}\n.qtin-site-footer-legal a:hover,.qtin-site-footer-info a:hover{text-decoration:underline}\n.qtin-site-footer-bottom{border-top:1px solid #e0e7df;padding-top:12px;justify-content:space-between;font-size:12px}\n.qtin-site-footer--mission .qtin-site-footer-inner{grid-template-columns:1fr auto;align-items:center}\n.qtin-site-footer--mission p{margin:3px 0 0;line-height:1.65}\n.qtin-order-legal{margin:20px auto 32px;color:#61766b;font-size:12px;line-height:1.7}\nheader.top{padding-top:28px}\n.qtin-catalog{margin:20px 0 28px}\n.qtin-catalog-head{display:flex;align-items:end;justify-content:space-between;gap:15px;margin:0 0 13px}\n.qtin-catalog-head h2{font-size:clamp(20px,2.4vw,27px);margin:3px 0 0;letter-spacing:-.035em}\n.qtin-catalog-head p{color:var(--muted);margin:4px 0 0;font-size:13px}\n.qtin-catalog-count{display:inline-flex;white-space:nowrap;padding:7px 11px;border-radius:999px;border:1px solid #d7e4db;background:#eef4ef;color:#1c533e;font-weight:750;font-size:13px}\n.qtin-catalog-tabs{position:sticky;top:74px;z-index:25;padding:12px 0;background:rgba(251,250,246,.98);display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:12px 0 8px}\n.qtin-catalog-tabs [role=tab]{scroll-margin-top:110px;display:inline-flex;gap:7px;align-items:center;justify-content:center;white-space:nowrap;min-height:42px;padding:8px 15px;border:1px solid #dbe4dd;border-radius:999px;background:#fff;color:#3b5949;font:inherit;font-size:14px;font-weight:750;line-height:1.4;cursor:pointer}\n.qtin-catalog-tabs [role=tab] span{color:#687b70;font-size:12px;font-weight:700}\n.qtin-catalog-tabs [role=tab][aria-selected=true]{background:#234e3a;border-color:#234e3a;color:#fff}\n.qtin-catalog-tabs [role=tab][aria-selected=true] span{color:#dfebe2}\n.qtin-catalog-tabs [role=tab]:focus-visible{outline:3px solid #d6b579;outline-offset:2px}\n.qtin-catalog-result{color:#607367;font-size:13px;margin:6px 0}\n.qtin-catalog .grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin:16px 0 0}\n.qtin-catalog .book[hidden]{display:none!important}\n.qtin-catalog .book{min-width:0}\n.qtin-catalog .book .info h3{min-height:2.9em}\n/* PC: 접힌 details 의 내용을 브라우저가 숨기므로(::details-content) 가로 메뉴는 항상 보이게 한다. */\n@media(min-width:761px){.qtin-site-menu::details-content{content-visibility:visible}}\n@media(max-width:1060px){\n .qtin-site-menu nav{gap:10px}\n .qtin-site-account{display:none}\n .qtin-catalog .grid{grid-template-columns:repeat(3,minmax(0,1fr))}\n}\n@media(max-width:760px){\n .qtin-site-header-inner{min-height:65px;flex-wrap:wrap;gap:8px;position:relative}\n .qtin-site-brand-text strong{font-size:18px}\n .qtin-site-menu{margin-left:auto}\n .qtin-site-menu summary{display:inline-flex;align-items:center;justify-content:center;min-height:38px;padding:7px 14px;border:1px solid #d8e4da;border-radius:9px;background:#fff;color:#234a39;font-weight:750;cursor:pointer;list-style:none}\n .qtin-site-menu summary::-webkit-details-marker{display:none}\n .qtin-site-menu nav{display:none;position:absolute;right:0;top:calc(100% - 1px);min-width:min(290px,calc(100vw - 24px));max-width:calc(100vw - 24px);padding:13px;border:1px solid #dae3da;box-shadow:0 15px 30px rgba(23,55,48,.12);border-radius:0 0 14px 14px;background:#faf9f5;flex-direction:column;align-items:stretch;z-index:50}\n .qtin-site-menu[open] nav{display:flex}\n .qtin-site-menu nav a{padding:9px 12px;font-size:14px}\n .qtin-site-account{display:none}\n .qtin-site-footer--mission .qtin-site-footer-inner{grid-template-columns:1fr}\n .qtin-catalog .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}\n .qtin-catalog-tabs{top:65px;flex-wrap:nowrap;overflow-x:auto;padding:3px 2px 8px;scrollbar-width:thin;scroll-snap-type:x proximity}\n .qtin-catalog-tabs [role=tab]{flex:0 0 auto;scroll-snap-align:start;min-height:44px;padding:8px 12px;font-size:13px}\n .qtin-catalog-head h2{font-size:22px}\n}\n@media(max-width:370px){\n .qtin-catalog .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}\n .qtin-catalog .book .info{padding:10px}\n .qtin-catalog .book .info h3{font-size:12px}\n .qtin-catalog-tabs [role=tab]{font-size:12px}\n .qtin-site-footer-info{gap:7px 14px}\n}\n";
const QTIN_PORTAL_HEADERS=Object.freeze({"church":"<header class=\"qtin-site-header qtin-site-header--church\" id=\"top\"><div class=\"qtin-site-header-inner\">\n<a class=\"qtin-site-brand\" href=\"/ekodichurch/\" aria-label=\"에코디교회 홈\"><span class=\"qtin-site-brand-mark\" aria-hidden=\"true\">E</span><span class=\"qtin-site-brand-text\"><strong>에코디교회</strong><small>EKODI CHURCH</small></span></a>\n<details class=\"qtin-site-menu\"><summary>메뉴</summary><nav aria-label=\"에코디교회 주요 메뉴\">\n<a href=\"/ekodichurch/history\">연혁</a><a href=\"/ekodichurch/notices/\">공지</a><a href=\"/ekodichurch/devotion/\">묵상</a><a href=\"/ekodichurch/#worship\">예배</a><a href=\"/ekodichurch/schedule/\">일정</a><a href=\"/ekodichurch/#together\">동행</a><a href=\"/qtin/church\" aria-current=\"page\">큐티인 신청</a></nav></details>\n<a class=\"qtin-site-account\" id=\"qtinShellAccount\" href=\"#account\">로그인 · 신청</a>\n</div></header>","mission":"<header class=\"qtin-site-header qtin-site-header--mission\" id=\"top\"><div class=\"qtin-site-header-inner\">\n<a class=\"qtin-site-brand\" href=\"/ekodimission\" aria-label=\"에코디선교회 홈\"><span class=\"qtin-site-brand-mark\" aria-hidden=\"true\"><svg viewBox=\"0 0 64 64\" fill=\"none\" focusable=\"false\"><path d=\"M10 25 H54 M20 25 V46 M44 25 V46 M13 48 Q32 57 51 48\" stroke=\"currentColor\" stroke-width=\"5.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg></span><span class=\"qtin-site-brand-text\"><strong>에코디선교회</strong><small>EKODI MISSION</small></span></a>\n<details class=\"qtin-site-menu\"><summary>메뉴</summary><nav aria-label=\"에코디선교회 주요 메뉴\">\n<a href=\"/ekodimission/history\">연혁</a><a href=\"/ekodimission#notices\">공지</a><a href=\"/ekodimission/devotion\">묵상</a><a href=\"/ekodimission#schedule\">일정</a><a href=\"/ekodimission/live\">방송</a><a href=\"/ekodimission/activities\">활동</a><a href=\"/qtin/mission\" aria-current=\"page\">큐티인 신청</a></nav></details>\n<a class=\"qtin-site-account\" id=\"qtinShellAccount\" href=\"#account\">로그인 · 신청</a>\n</div></header>","other":"<header class=\"qtin-site-header\" id=\"top\"><div class=\"qtin-site-header-inner\"><a class=\"qtin-site-brand\" href=\"/qtin\"><span class=\"qtin-site-brand-mark\" aria-hidden=\"true\">E</span><span class=\"qtin-site-brand-text\"><strong>에코디 큐티인</strong><small>EKODI QTIN</small></span></a><details class=\"qtin-site-menu\"><summary>메뉴</summary><nav aria-label=\"큐티인 조직 선택\"><a href=\"/qtin/church\">에코디교회</a><a href=\"/qtin/mission\">에코디선교회</a></nav></details><a class=\"qtin-site-account\" id=\"qtinShellAccount\" href=\"#account\">로그인 · 신청</a></div></header>"});
const qtinPortalHeader=org=>QTIN_PORTAL_HEADERS[org]||QTIN_PORTAL_HEADERS.other;
// EKODI-QTIN-FOOTER-002 (2026-12-19 소유자 요청 「푸터 내용 개선」): 신청 안내·문의·판매자(구매대행) 정보·운영 단체를
// 한 푸터에 모으고, 본문 아래 따로 있던 법적 고지 문단을 흡수한다. 교회/선교회/공용 브랜드 구분은 유지.
const QTIN_FOOTER_ORGS=Object.freeze({
  church:{brand:'에코디교회 큐티인',tagline:'날마다 같은 말씀 앞에 서는 에코디교회 공동체의 큐티인 함께 구입',
    org:'<li>에코디교회 정찬균</li><li>고유번호 307-82-82097</li><li><a href="mailto:ekodichurch@gmail.com">ekodichurch@gmail.com</a></li><li><a href="/ekodichurch/">에코디교회 홈</a></li>'},
  mission:{brand:'에코디선교회 큐티인',tagline:'말씀대로 살아내고, 곁을 내어주며, 사람과 공동체를 살려내는 선교 — 에코디선교회',
    org:'<li>에코디선교회</li><li><a href="/ekodimission">에코디선교회 홈</a></li><li><a href="mailto:ekodimission@gmail.com">ekodimission@gmail.com</a></li>'},
  other:{brand:'EKODI QTIN',tagline:'에코디교회와 에코디선교회가 매월 다음 달 큐티인을 함께 모아 구입합니다',
    org:'<li><a href="/ekodichurch/">에코디교회</a></li><li><a href="/ekodimission">에코디선교회</a></li>'},
});
const qtinPortalFooter=org=>{
  const key=QTIN_FOOTER_ORGS[org]?org:'other', o=QTIN_FOOTER_ORGS[key];
  return `<footer class="qtin-site-footer qtin-site-footer--${key} qf" aria-label="큐티인 신청 안내와 판매자 정보"><div class="qtin-site-footer-inner">`
  +`<div class="qf-brand"><strong class="qtin-site-footer-brand">${o.brand}</strong><p>${o.tagline}</p></div>`
  +`<div class="qf-cols">`
  +`<section><h3>신청 안내</h3><ul><li>매월 15일~25일 다음 달 호 신청</li><li>결제가 확인된 신청만 완료</li><li>교회 수령 무료 · 택배 ${formatWon(SHIPPING_FEE)}</li><li>마감 후 큐티선교회(QTM)에 일괄 주문</li></ul></section>`
  +`<section><h3>문의 · 취소</h3><ul><li>전화 <a href="tel:01035018542">010-3501-8542</a></li><li><a href="mailto:ekodibiz@gmail.com">ekodibiz@gmail.com</a></li><li>신청 확인은 결제 후 받은 주소에서</li><li>취소·환불은 전화나 메일로 문의해 주세요</li></ul></section>`
  +`<section><h3>판매 · 구매대행</h3><ul><li>에코디비즈(EKODIBIZ) · 대표 정찬균</li><li>사업자등록번호 213-13-01959</li><li>통신판매업 2023-전남무안-0153</li><li>전남광주통합특별시 무안군 청계면 백련동1길 17-4, 1층</li></ul></section>`
  +`<section><h3>운영</h3><ul>${o.org}</ul></section>`
  +`</div>`
  +`<nav class="qtin-site-footer-legal" aria-label="법적 고지"><a href="/privacy">개인정보처리방침</a><a href="/terms">이용약관</a><a href="${QTM_ORIGIN}/" target="_blank" rel="noopener">QTM 큐티선교회</a></nav>`
  +`<div class="qtin-site-footer-bottom"><span>© 2027 EKODIBIZ · 표지·가격 출처 QTM 큐티선교회 온라인 스토어 · 결제는 토스페이먼츠로 안전하게 처리됩니다</span><a href="#top">맨 위로 ↑</a></div>`
  +`</div></footer>`;
};
const QTIN_FOOTER_CSS=`
.qf .qtin-site-footer-inner{grid-template-columns:1fr!important;gap:14px}
.qf-brand p{margin:3px 0 0;line-height:1.6;color:#566b60}
.qf-cols{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px 22px}
.qf-cols h3{margin:0 0 6px;font-size:13px;font-weight:800;color:#21473a}
.qf-cols ul{list-style:none;margin:0;padding:0;display:grid;gap:3px;font-size:12.5px;line-height:1.55}
.qf-cols a{color:inherit}
@media(max-width:900px){.qf-cols{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:480px){.qf-cols{grid-template-columns:1fr}}
`;

function shell(title, body, scriptNonce = '', extraHead = '') {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><meta name="robots" content="noindex"><style>${BRAND_CSS}</style>${extraHead}</head><body>${body}</body></html>`;
}

// QTIN-MYPAGE-EMBED-001 (2027-01-03 소유자 지시): 교회 마이페이지 「큐티인 신청」 탭 안에서 도서·배송을 고른다.
// 같은 출처(ekodi.kr) 화면만 이 신청 화면을 품을 수 있다. 결제·결과·내역 화면은 품을 수 없고(DENY), 결제 단계는 전체 화면으로 옮긴다.
const QTIN_EMBED_CSS = `
.qtin-site-footer,[data-ekodi-footer-traffic],header.top .eyebrow,header.top .lead{display:none!important}
header.top{padding:14px 0 6px!important}header.top h1{font-size:20px!important;margin:0 0 6px!important}
.wrap{width:calc(100% - 24px)!important}.qtin-steps{top:0!important}body[data-qtin-step="1"] .qtin-catalog-tabs{top:64px!important}
`;
export function renderOrderPage(data, { org = '', scriptNonce = '', embed = false } = {}) {
  const { campaign, products, payment } = data;
  const state = campaign.state;
  const open = state === 'open';
  const issue = `${campaign.year}년 ${campaign.month}월호`;
  const statusLine = open
    ? `신청 중 · ${escapeHtml(formatKst(campaign.closesAt))} 마감`
    : state === 'scheduled' ? `${escapeHtml(formatKst(campaign.opensAt))} 신청 시작` : `신청 마감 · 다음 신청은 매월 15일에 열립니다`;
  const cards = products.map(p => `<article class="book" data-id="${escapeHtml(p.id)}" data-price="${p.salePrice}" data-audience="${qtinAudienceGroup(p.series,p.name)}">
    <button type="button" class="cover" data-intro="${escapeHtml(p.qtmItemId || '')}" data-name="${escapeHtml(p.name)}" data-img="${escapeHtml(p.imageUrl || '')}" aria-label="${escapeHtml(p.name)} 책 소개 보기">${p.imageUrl ? `<img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)} 표지" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ph">표지 준비 중</span>`}<span class="peek">책 소개</span></button>
    <div class="info"><h3>${escapeHtml(p.name)}</h3>
      <div class="price">${formatWon(p.salePrice)}${p.listPrice > p.salePrice ? `<s>${formatWon(p.listPrice)}</s>` : ''}</div>
      <div class="qty"><button type="button" data-step="-1" aria-label="${escapeHtml(p.name)} 수량 줄이기"${open ? '' : ' disabled'}>−</button>
      <input type="number" min="0" max="50" value="0" inputmode="numeric" aria-label="${escapeHtml(p.name)} 수량"${open ? '' : ' disabled'}>
      <button type="button" data-step="1" aria-label="${escapeHtml(p.name)} 수량 늘리기"${open ? '' : ' disabled'}>+</button></div>
    </div></article>`).join('');
  const audienceTabs = [
    { key: 'all', label: '전체 도서', count: products.length },
    { key: 'adult', label: '일반·큰글씨', count: products.filter(p => qtinAudienceGroup(p.series,p.name)==='adult').length },
    { key: 'youth', label: '청소년·청년', count: products.filter(p => qtinAudienceGroup(p.series,p.name)==='youth').length },
    { key: 'children', label: '어린이', count: products.filter(p => qtinAudienceGroup(p.series,p.name)==='children').length },
    { key: 'preschool', label: '유아·새싹', count: products.filter(p => qtinAudienceGroup(p.series,p.name)==='preschool').length }
  ].filter(tab => tab.count>0);
  const catalogTabs = audienceTabs.map(tab => `<button type="button" role="tab" id="qtin-tab-${tab.key}" data-qtin-tab="${tab.key}" aria-controls="qtinBookGrid" aria-selected="${tab.key==='all'}" tabindex="${tab.key==='all'?'0':'-1'}">${tab.label} <span>${tab.count}</span></button>`).join('');
  const orgChoices = Object.values(ORGS).map(o => `<label class="choice"><input type="radio" name="org" value="${o.id}"${org === o.id ? ' checked' : ''}><span><strong>${o.label}</strong><small>${o.id === 'church' ? '교회 성도·부서' : o.id === 'mission' ? '선교회 회원·사역자' : '다른 교회·단체·개인'}</small></span></label>`).join('');
  const paymentNote = payment.ready ? '' : `<p class="note">온라인 결제 연결을 준비하고 있습니다. 결제가 열리면 바로 신청하실 수 있습니다.</p>${payment.testMode ? '<p class="note" id="testNote" hidden><strong>테스트 결제 모드(관리자 전용)</strong> · 실제 금액이 청구되지 않으며, 이 신청은 집계·발주에 포함되지 않습니다.</p>' : ''}`;
  const body = `${embed ? '' : qtinPortalHeader(org)}<header class="top"><div class="wrap">
  <div class="eyebrow">EKODI · 큐티인 함께 구입</div>
  <h1>${escapeHtml(issue)} 큐티인 신청</h1>
  <p class="lead">날마다 같은 말씀 앞에 서는 기쁨을 함께 나눕니다. 에코디교회와 에코디선교회가 매월 다음달 큐티인을 한 번에 모아 구입합니다. 가격은 QTM 온라인 판매가격 그대로이며, 결제가 확인된 신청만 완료됩니다.</p>
  <div class="status${open ? '' : ' closed'}"><span class="dot"></span>${statusLine}</div>
  ${data.dataMode === 'isolated-staging' ? '<div class="staging">ISOLATED STAGING · 샘플 데이터이며 신청·결제가 저장되지 않습니다.</div>' : ''}
</div></header>
<main class="wrap">
  ${products.length ? QTIN_STEP_NAV : ''}
  ${products.length ? `<section class="qtin-catalog" aria-labelledby="qtinCatalogTitle"><div class="qtin-catalog-head"><div><p>BOOK SELECTION · ${escapeHtml(issue)}</p><h2 id="qtinCatalogTitle" class="qtin-sr">도서 선택</h2><p>대상별 탭으로 찾아보세요. 탭을 바꿔도 선택한 도서와 수량은 유지됩니다.</p></div><span class="qtin-catalog-count">전체 ${products.length}종</span></div><div class="qtin-catalog-tabs" role="tablist" aria-label="대상별 큐티인 도서">${catalogTabs}</div><p class="qtin-catalog-result" id="qtinCatalogResult" role="status" aria-live="polite">전체 ${products.length}종</p><div id="qtinBookGrid" class="grid" role="tabpanel" aria-labelledby="qtin-tab-all" tabindex="0">${cards}</div></section>` : `<div class="empty">${open || state === 'scheduled' ? `${escapeHtml(issue)} 도서 정보를 QTM에서 확인하고 있습니다. 잠시 후 다시 열어 주세요.` : '이번 달 신청이 마감되었습니다. 매월 15일에 다음달호 큐티인 신청이 열립니다.'}</div>`}
  ${products.length ? '<div class="qtin-mode" id="qtinMode" role="group" aria-label="신청 방법"><button type="button" data-qtin-mode="member" aria-pressed="true">회원으로 신청하기</button><button type="button" data-qtin-mode="guest" aria-pressed="false">비회원으로 신청하기</button></div>' : ''}
  <section class="panel" id="account" aria-labelledby="accountTitle"><h2 id="accountTitle">회원으로 신청하기 · 로그인</h2>
    <div id="signedOut">
      <p class="note">편한 방법으로 로그인하시면 됩니다. 고르신 책과 입력하신 내용은 로그인하고 돌아와도 그대로 있습니다.</p>
      <button class="btn" id="ekodiLogin" type="button">로그인</button>
      <p class="note" id="accountStatus"></p>
    </div>
    <div id="signedIn" hidden><p class="acct"><span class="dot"></span><span id="accountEmail"></span> 로그인됨 <button type="button" class="link" id="logout">로그아웃</button></p></div>
  </section>
  <section class="panel" id="buyerForm" aria-labelledby="who" hidden><h2 id="who">연락처와 추가 정보</h2>
    ${org ? '' : `<fieldset class="orgs" aria-label="신청 구분"><legend>신청 구분</legend>${orgChoices}</fieldset>`}
    <fieldset class="orgs" aria-label="수령 방법"><legend>수령 방법</legend>
      <label class="choice"><input type="radio" name="delivery" id="delPickup" value="pickup" checked><span><strong>${DELIVERY_METHODS.pickup}</strong><small>에코디교회에서 수령 · 무료</small></span></label>
      <label class="choice"><input type="radio" name="delivery" id="delParcel" value="parcel"><span><strong>${DELIVERY_METHODS.parcel}</strong><small>지정한 주소로 배송 · 배송비 ${formatWon(SHIPPING_FEE)}</small></span></label>
    </fieldset>
    <div class="fields">
      <label class="f">이름<input id="name" autocomplete="name" maxlength="40" required></label>
    </div>
    <div class="fields" id="pickupFields">
      <label class="f">수령 주소(수정 불가)<input id="pickupAddress" value="${escapeHtml(CHURCH_PICKUP_ADDRESS)}" readonly aria-readonly="true"></label>
    </div>
    <div class="fields" id="shipFields" hidden>
      <label class="f">우편번호<input id="postalCode" autocomplete="shipping postal-code" inputmode="numeric" maxlength="5" placeholder="5자리"></label>
      <label class="f">배송 주소<input id="address1" autocomplete="shipping address-line1" maxlength="160" placeholder="도로명 주소"></label>
      <label class="f">상세 주소<input id="address2" autocomplete="shipping address-line2" maxlength="120" placeholder="동·호수 등"></label>
    </div>
    <div class="fields">
      <label class="f">휴대전화<input id="phone" autocomplete="tel" inputmode="tel" placeholder="010-0000-0000" maxlength="13" required></label>
      <label class="f">연락받을 이메일(영수증 수신, 선택)<input id="email" type="email" autocomplete="email" maxlength="160"></label>
      <label class="f" id="departmentRow" hidden><span id="departmentLabel">소속 교회·단체 이름(필수)</span><input id="department" maxlength="80" placeholder="예: ○○교회 청년부, 개인"></label>
    </div>
    <label class="f" style="margin-top:14px">요청사항(선택)<textarea id="memo" rows="2" maxlength="300"></textarea></label>
    <label class="consent"><input type="checkbox" id="consent"><span>[필수] 신청·결제·수령 안내를 위해 로그인 계정 이메일(회원 신청 시), 이름, 휴대전화, 이메일, 신청 구분, 배송지(택배 선택 시)를 수집·이용하는 데 동의합니다. 신청자는 만 14세 이상이거나 보호자입니다. 만 14세 미만은 보호자가 대신 신청해 주세요. 보관기간: 신청일로부터 약 1년(이후 자동 비식별 처리). 결제·구매대행: EKODIBIZ.</span></label>
    ${paymentNote}
  </section>
  <section class="panel" id="reviewPanel" aria-labelledby="reviewTitle"><h2 id="reviewTitle">주문 내역 확인</h2><div id="reviewBody"></div><p class="note">내용이 맞으면 아래 결제 버튼을 눌러 주세요. 고칠 곳이 있으면 위의 「도서 선택」·「배송 선택」을 누르면 됩니다.</p></section>
  <section class="panel" id="myOrders" hidden><h2>내 신청 내역</h2><div id="myOrderList"></div></section>
  <p class="msg wrapmsg" id="msg" role="alert"></p>
</main>
<div id="payBackdrop" class="paybackdrop" hidden></div>
<dialog id="payDialog" aria-labelledby="payTitle"><div class="introbox">
  <div class="introhead"><h2 id="payTitle">결제 수단 선택</h2><button type="button" class="x" id="payClose" aria-label="닫기">×</button></div>
  <div class="introbody"><p class="note" id="paySummary"></p><div id="paymentMethods"></div><div id="agreement"></div></div>
  <p class="msg" id="payMsg" role="alert"></p>
  <button class="btn" id="widgetPay" type="button" disabled>결제하기</button>
</div></dialog>
<dialog id="intro" aria-labelledby="introTitle"><form method="dialog" class="introbox">
  <div class="introhead"><h2 id="introTitle"></h2><button class="x" value="close" aria-label="닫기">×</button></div>
  <div class="introbody"><img id="introImg" alt="" referrerpolicy="no-referrer" hidden><div id="introText" class="introtext">책 소개를 불러오고 있습니다.</div></div>
  <p class="note"><a id="introLink" href="${QTM_ORIGIN}/" target="_blank" rel="noopener">QTM 스토어에서 자세히 보기</a></p>
</form></dialog>
<div class="bar"><div class="wrap"><div class="total">합계 <b id="total">0원</b> · <span id="count">0권</span></div>
  <div class="pay"><button class="btn" id="stepNext" type="button">배송 선택 →</button><button class="btn" id="loginCta" type="button" disabled>로그인하고 신청</button><button class="btn" id="payCard" type="button" hidden disabled>카드로 결제</button><button class="btn alt" id="payTransfer" type="button" hidden disabled>계좌이체</button></div></div></div>
${embed ? '' : qtinPortalFooter(org)}
<script nonce="${scriptNonce}">window.__QTIN__=${JSON.stringify({ campaignId: campaign.id, open, paymentReady: Boolean(payment.ready), testMode: Boolean(payment.testMode), widget: Boolean(payment.widget), org, embed, shippingFee: SHIPPING_FEE }).replace(/</g, '\\u003c')};</script>
<script src="https://js.tosspayments.com/v2/standard"></script>
<script nonce="${scriptNonce}">${clientScript(orderClient)}</script>
${products.length ? `<script nonce="${scriptNonce}">${clientScript(qtinStepsClient)}</script>` : ''}`;
  return shell(`${issue} 큐티인 신청 · EKODI`, body, scriptNonce, `<style>${QTIN_PORTAL_CSS}${QTIN_FOOTER_CSS}${products.length ? QTIN_STEPS_CSS : ''}${embed ? QTIN_EMBED_CSS : ''}</style>${embed ? '<base target="_top">' : ''}`);
}

// Wrangler bundles with esbuild keepNames, which inserts __name(fn, "name") calls into
// nested functions. Those calls survive Function.prototype.toString(), so every
// serialised browser function gets a private helper in its own IIFE (repo convention).
export const CLIENT_NAME_PRELUDE = '(()=>{const __name=(target,value)=>Object.defineProperty(target,"name",{value,configurable:true});\n';
export function clientScript(fn) {
  return `${CLIENT_NAME_PRELUDE}(${fn.toString()})();})();`;
}

/* Browser code (serialised into the page). */
// ---------- 신청 3단계: 도서 선택 → 배송 선택 → 결제 선택 (EKODI-QTIN-STEPS-001, 2026-12-19 소유자 요청) ----------
// 기존 주문·결제 로직(orderClient)은 그대로 두고, 화면만 단계별로 나눠 보여 준다.
export const QTIN_STEP_NAV = '<nav class="qtin-steps" aria-label="신청 단계"><button type="button" data-qtin-step="1" aria-current="step">① 도서 선택</button><span aria-hidden="true">→</span><button type="button" data-qtin-step="2">② 배송 선택</button><span aria-hidden="true">→</span><button type="button" data-qtin-step="3">③ 결제 선택</button></nav>';
export const QTIN_STEPS_CSS = `
.qtin-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.qtin-steps{position:sticky;top:74px;z-index:30;display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:18px 0 4px;padding:10px 0;background:rgba(251,250,246,.98)}
.qtin-steps button{min-height:44px;padding:8px 16px;border:1px solid #cfdcd3;border-radius:999px;background:#fff;color:#2f5243;font:inherit;font-size:15px;font-weight:800;cursor:pointer}
.qtin-steps button[aria-current=step]{background:#234e3a;border-color:#234e3a;color:#fff}
.qtin-steps span{color:#7b8f84;font-weight:800}
body[data-qtin-step="1"] .qtin-catalog-tabs{top:140px}
body[data-qtin-step="1"] #account,body[data-qtin-step="1"] #buyerForm,body[data-qtin-step="1"] #reviewPanel{display:none!important}
body[data-qtin-step="2"] .qtin-catalog,body[data-qtin-step="2"] #reviewPanel,body[data-qtin-step="2"] #myOrders{display:none!important}
body[data-qtin-step="3"] .qtin-catalog,body[data-qtin-step="3"] #account,body[data-qtin-step="3"] #buyerForm{display:none!important}
body[data-qtin-step="1"] #loginCta,body[data-qtin-step="1"] #payCard,body[data-qtin-step="1"] #payTransfer,
body[data-qtin-step="2"] #payCard,body[data-qtin-step="2"] #payTransfer,body[data-qtin-step="2"] #loginCta{display:none!important}
body[data-qtin-step="3"] #stepNext{display:none!important}
.qtin-mode{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 10px}
.qtin-mode button{flex:1 1 0;min-width:0;min-height:48px;padding:10px 8px;border:1px solid #cfdcd3;border-radius:12px;background:#fff;color:#2f5243;font:inherit;font-size:15px;font-weight:800;cursor:pointer}
.qtin-mode button[aria-pressed=true]{background:#234e3a;border-color:#234e3a;color:#fff}
body[data-qtin-step="1"] #qtinMode,body[data-qtin-step="3"] #qtinMode{display:none!important}
body[data-qtin-mode="guest"] #account{display:none!important}
.qtin-review{width:100%;border-collapse:collapse;font-size:14px}.qtin-review td,.qtin-review th{padding:7px 4px;border-bottom:1px solid #e6ece7;text-align:left}.qtin-review td.n,.qtin-review th.n{text-align:right;white-space:nowrap}
.qtin-review tfoot td{font-weight:800;font-size:16px;border-bottom:0}
.qtin-review-who{margin:10px 0 0;font-size:14px;line-height:1.7;color:#30473c}
@media(max-width:760px){.qtin-steps{top:65px;flex-wrap:nowrap;overflow-x:auto}.qtin-steps button{flex:0 0 auto;padding:8px 12px;font-size:14px}body[data-qtin-step="1"] .qtin-catalog-tabs{top:125px}}
`;
function qtinStepsClient() {
  const $ = id => document.getElementById(id);
  const cfg = window.__QTIN__ || {};
  const won = v => `${Math.trunc(Number(v) || 0).toLocaleString('ko-KR')}원`;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const navs = [...document.querySelectorAll('[data-qtin-step]')];
  const say = t => { const m = $('msg'); if (m) m.textContent = t; };
  const chosen = () => [...document.querySelectorAll('.book')].map(b => ({ name: b.querySelector('h3')?.textContent.trim() || '', price: Number(b.dataset.price) || 0,
    qty: Math.max(0, Math.min(50, Math.trunc(Number(b.querySelector('input')?.value) || 0))) })).filter(x => x.qty > 0);
  const parcel = () => Boolean($('delParcel')?.checked);
  const orgLabel = () => { const r = document.querySelector('input[name="org"]:checked'); return r ? r.closest('label')?.querySelector('strong')?.textContent || '' : ({ church: '에코디교회', mission: '에코디선교회', other: '기타' }[cfg.org] || ''); };
  function check(to) {
    if (to >= 2 && !chosen().length) { say('먼저 신청할 큐티인을 1권 이상 골라 주세요.'); return 1; }
    if (to >= 3) {
      if ($('buyerForm')?.hidden) { say('「회원으로 신청하기」에서 로그인하거나 「비회원으로 신청하기」를 눌러 주세요.'); return 2; }
      if (!cfg.org && !document.querySelector('input[name="org"]:checked')) { say('신청 구분(에코디교회·에코디선교회·기타)을 선택해 주세요.'); return 2; }
      if (($('name')?.value || '').trim().length < 2) { say('이름을 입력해 주세요.'); return 2; }
      if (!/\d{2,3}-?\d{3,4}-?\d{4}/.test($('phone')?.value || '')) { say('휴대전화 번호를 입력해 주세요.'); return 2; }
      if (parcel() && (!/^\d{5}$/.test(($('postalCode')?.value || '').trim()) || ($('address1')?.value || '').trim().length < 5)) { say('택배로 받으시려면 우편번호 5자리와 주소를 입력해 주세요.'); return 2; }
      if (!$('consent')?.checked) { say('개인정보 수집·이용 동의에 체크해 주세요.'); return 2; }
    }
    return to;
  }
  function review() {
    const list = chosen(), ship = parcel() && list.length ? Number(cfg.shippingFee) || 0 : 0;
    const books = list.reduce((s, x) => s + x.price * x.qty, 0);
    const rows = list.map(x => `<tr><td>${esc(x.name)}</td><td class="n">${x.qty}권</td><td class="n">${won(x.price * x.qty)}</td></tr>`).join('');
    const where = parcel() ? `택배 · ${esc(($('postalCode')?.value || '').trim())} ${esc($('address1')?.value || '')} ${esc($('address2')?.value || '')}` : '교회에서 받기 · 무료';
    $('reviewBody').innerHTML = `<table class="qtin-review"><thead><tr><th>도서</th><th class="n">수량</th><th class="n">금액</th></tr></thead><tbody>${rows}</tbody>`
      + `<tfoot>${ship ? `<tr><td colspan="2">배송비</td><td class="n">${won(ship)}</td></tr>` : ''}<tr><td colspan="2">결제 금액</td><td class="n">${won(books + ship)}</td></tr></tfoot></table>`
      + `<p class="qtin-review-who">신청 구분: ${esc(orgLabel())}<br>받는 분: ${esc($('name')?.value || '')} · ${esc($('phone')?.value || '')}<br>수령: ${where}</p>`;
  }
  function go(n, scroll = true) {
    const step = check(n);
    if (step === n) say('');
    document.body.dataset.qtinStep = String(step);
    for (const b of navs) { if (Number(b.dataset.qtinStep) === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }
    const next = $('stepNext');
    if (next) next.textContent = step === 1 ? '배송 선택 →' : '결제 선택 →';
    if (step === 3) review();
    if (scroll) (document.querySelector('.qtin-steps') || document.body).scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  // 회원/비회원 선택 (EKODI-QTIN-GUEST-001)
  const modes = [...document.querySelectorAll('[data-qtin-mode]')];
  function setMode(mode) {
    const guest = mode === 'guest' && !(window.__qtinSignedIn?.());
    document.body.dataset.qtinMode = guest ? 'guest' : 'member';
    for (const m of modes) m.setAttribute('aria-pressed', String(m.dataset.qtinMode === (guest ? 'guest' : 'member')));
    window.__qtinSetGuest?.(guest);
    say(guest ? '비회원 신청: 이름·연락처·수령 방법을 입력하면 바로 결제할 수 있습니다. 결제 후 나오는 신청 확인 주소를 저장해 두세요.' : '');
  }
  for (const m of modes) m.addEventListener('click', () => setMode(m.dataset.qtinMode));
  document.body.dataset.qtinMode = 'member';
  for (const b of navs) b.addEventListener('click', () => go(Number(b.dataset.qtinStep)));
  window.__qtinGo = step => go(Math.max(1, Math.min(3, Number(step) || 1)), false);
  $('stepNext')?.addEventListener('click', () => go(Number(document.body.dataset.qtinStep || 1) + 1));
  go(1, false);
}

function orderClient() {
  const cfg = window.__QTIN__ || {};
  const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const IDENTITY = SUPABASE_URL + '/functions/v1/identity-api';
  const BUYER_KEY = 'ekodi-qtin-buyer-session';
  const CENTRAL_KEY = 'sb-renzehysxirjilvdxacv-auth-token';
  const SIGNED_OUT_KEY = 'ekodi-qtin-signed-out';
  const ORG = { church: '에코디교회', mission: '에코디선교회', other: '기타' };
  const STATUS = { paid: '결제 완료', payment_pending: '결제 대기', cancelled: '취소' };
  const FUL = { waiting: '발주 대기', ordered: 'QTM 발주 완료', received: '교회 도착', distributed: '전달·배송 완료' };
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = v => `${Math.trunc(Number(v) || 0).toLocaleString('ko-KR')}원`;
  let org = cfg.org || '';
  let busy = false;
  let session = null;
  let guestMode = false; // EKODI-QTIN-GUEST-001: 비회원 신청
  const books = [...document.querySelectorAll('.book')];
  const audienceButtons = [...document.querySelectorAll('[data-qtin-tab]')];
  const catalogPanel = document.getElementById('qtinBookGrid');
  const catalogResult = document.getElementById('qtinCatalogResult');
  function setAudience(active, shouldFocus=false) {
    const chosen=audienceButtons.find(button=>button.dataset.qtinTab===active);
    if(!chosen)return;
    let visible=0;
    for(const book of books){
      book.hidden=active!=='all'&&book.dataset.audience!==active;
      if(!book.hidden)visible++;
    }
    for(const button of audienceButtons){
      const selected=button===chosen;
      button.setAttribute('aria-selected',String(selected));
      button.tabIndex=selected?0:-1;
    }
    if(catalogPanel)catalogPanel.setAttribute('aria-labelledby',chosen.id);
    if(catalogResult)catalogResult.textContent=chosen.textContent.trim()+' · '+visible+'종 표시';
    if(shouldFocus)chosen.focus();
  }
  for(const [index,button] of audienceButtons.entries()){
    button.addEventListener('click',()=>setAudience(button.dataset.qtinTab));
    button.addEventListener('keydown',event=>{
      const key=event.key;
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(key))return;
      event.preventDefault();
      const target=key==='Home'?0:key==='End'?audienceButtons.length-1:
        (index+(key==='ArrowRight'?1:-1)+audienceButtons.length)%audienceButtons.length;
      setAudience(audienceButtons[target].dataset.qtinTab,true);
    });
  }
  if(audienceButtons.length)setAudience('all');



  // ---- session (verified central EKODI account) ----
  function read(store, key) { try { return JSON.parse(store.getItem(key) || 'null'); } catch { return null; } }
  function normalize(d, c = {}) { return { accessToken: d.access_token || d.accessToken || '', refreshToken: d.refresh_token || d.refreshToken || c.refreshToken || '', expiresAt: Number(d.expires_at || d.expiresAt || 0) || Math.floor(Date.now() / 1000) + Number(d.expires_in || 3600) }; }
  function clearSignedOut() { try { localStorage.removeItem(SIGNED_OUT_KEY); sessionStorage.removeItem(SIGNED_OUT_KEY); } catch {} }
  function save(v) { try { localStorage.setItem(BUYER_KEY, JSON.stringify(v)); clearSignedOut(); } catch {} }
  function forget() { try { localStorage.removeItem(BUYER_KEY); localStorage.setItem(SIGNED_OUT_KEY, '1'); sessionStorage.setItem(SIGNED_OUT_KEY, '1'); } catch {} }
  function centralStored() {
    const storedValue = read(localStorage, CENTRAL_KEY);
    const s = storedValue?.currentSession || storedValue?.session || storedValue;
    return s?.access_token ? normalize(s) : null;
  }
  function saveCentralSession(v, newlyVerified = null) {
    try {
      const value = read(localStorage, CENTRAL_KEY) || {};
      const token = { access_token: v.accessToken, refresh_token: v.refreshToken, expires_at: v.expiresAt };
      if (newlyVerified) {
        // Fresh login replaces the entire previous principal; never keep a former user's profile.
        localStorage.setItem(CENTRAL_KEY, JSON.stringify({ ...newlyVerified, ...token }));
      } else if (value?.currentSession) {
        localStorage.setItem(CENTRAL_KEY, JSON.stringify({ ...value, currentSession: { ...value.currentSession, ...token } }));
      } else if (value?.session) {
        localStorage.setItem(CENTRAL_KEY, JSON.stringify({ ...value, session: { ...value.session, ...token } }));
      } else localStorage.setItem(CENTRAL_KEY, JSON.stringify({ ...value, ...token }));
      localStorage.removeItem(BUYER_KEY);
      clearSignedOut();
    } catch {}
  }
  function stored() {
    // Explicit QTIN logout remains local until the user deliberately signs in again.
    if (read(localStorage, SIGNED_OUT_KEY) || read(sessionStorage, SIGNED_OUT_KEY)) return null;
    // A previous QTIN / site-admin login must not mask the current unified identity.
    const central = centralStored();
    if (central?.accessToken) return { ...central, source: 'central' };
    const admin = read(sessionStorage, 'ekodi-qtin-admin-session');
    if (admin?.accessToken) return { ...admin, source: 'admin' };
    const own = read(localStorage, BUYER_KEY);
    return own?.accessToken ? { ...own, source: 'legacy' } : null;
  }
  async function bounded(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try { return await fetch(url, { ...options, signal: controller.signal }); }
    catch (e) { throw new Error(e?.name === 'AbortError' ? '서버 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.' : '서버 연결에 실패했습니다. 네트워크를 확인해 주세요.'); }
    finally { clearTimeout(timer); }
  }
  async function post(url, body) {
    const r = await bounded(url, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error_description || d.msg || d.error || '인증에 실패했습니다.'); e.code = d.error || ''; throw e; }
    return d;
  }
  async function validSession() {
    let v = stored();
    if (!v?.accessToken) return null;
    if (!v.expiresAt || v.expiresAt > Math.floor(Date.now() / 1000) + 60) return v;
    if (!v.refreshToken) { if (v.source === 'central') return null; forget(); return null; }
    try {
      const refreshed = normalize(await post(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, { refresh_token: v.refreshToken }), v);
      if (v.source === 'central') saveCentralSession(refreshed);
      else if (v.source === 'admin') {
        try { sessionStorage.setItem('ekodi-qtin-admin-session', JSON.stringify(refreshed)); } catch {}
      } else save(refreshed);
      return { ...refreshed, source: v.source };
    } catch (error) {
      // Never fall back to a different historical identity on refresh failure.
      // A transient network outage must not destroy the central EKODI session.
      if (v.source === 'central') {
        if (/^(invalid_grant|refresh_token_not_found|invalid_refresh_token|bad_jwt)$/.test(String(error.code || ''))) {
          try { localStorage.removeItem(CENTRAL_KEY); localStorage.removeItem(BUYER_KEY); } catch {}
        }
        return null;
      }
      forget(); return null;
    }
  }
  async function api(path) {
    const r = await bounded('/qtin/api' + path, { headers: { authorization: 'Bearer ' + session.accessToken }, cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { if (session?.source === 'central') { try { localStorage.removeItem(CENTRAL_KEY); } catch {} } forget(); session = null; showSignedOut(); throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.'); }
    if (!r.ok) throw new Error(d.error || '정보를 불러오지 못했습니다.');
    return d;
  }

  // ---- 공통 로그인(EKODI-QTIN-COMMON-LOGIN-001, 2026-12-31): /auth/ 에서 방법을 고르고 이 화면으로 돌아온다 ----
  function setStatus(text, error = false) { const n = $('accountStatus'); n.textContent = text || ''; n.style.color = error ? 'var(--danger)' : ''; }
  // 로그인하러 다녀오는 동안만 이 탭에 보관한다. 한 번 되살리면 지우고, 30분이 지나면 버린다. 동의 체크는 되살리지 않는다.
  const DRAFT_KEY = 'ekodi-qtin-login-draft';
  const DRAFT_FIELDS = ['name', 'phone', 'email', 'department', 'memo', 'postalCode', 'address1', 'address2'];
  const sessionMark = () => String(centralStored()?.accessToken || '').slice(-12);
  function saveDraft() {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ at: Date.now(), campaignId: cfg.campaignId, path: location.pathname, org, prior: sessionMark(),
        step: Number(document.body?.dataset?.qtinStep) || 1, parcel: deliveryMethod() === 'parcel',
        items: items().map(i => [i.productId, i.quantity]), fields: DRAFT_FIELDS.map(id => [id, $(id)?.value || '']), consent: Boolean(cfg.embed && $('consent')?.checked), guest: Boolean(cfg.embed && guestMode) }));
    } catch {}
  }
  function takeDraft() {
    const d = read(sessionStorage, DRAFT_KEY);
    try { sessionStorage.removeItem(DRAFT_KEY); } catch {}
    return d && d.campaignId === cfg.campaignId && d.path === location.pathname && Date.now() - Number(d.at) < 30 * 60 * 1000 ? d : null;
  }
  function restoreDraft(d) {
    const quantity = new Map(d.items || []);
    for (const b of books) if (quantity.has(b.dataset.id)) b.querySelector('input').value = Math.max(0, Math.min(50, Math.trunc(Number(quantity.get(b.dataset.id))) || 0));
    for (const [id, value] of d.fields || []) if (DRAFT_FIELDS.includes(id) && $(id) && value) $(id).value = String(value);
    if (d.parcel && $('delParcel')) $('delParcel').checked = true;
    if (!cfg.org && d.org) chooseOrg(d.org);
    // 마이페이지 안에서 방금 체크한 동의와 비회원 선택은 전체 화면 결제 단계로 이어진다.
    if (d.consent && $('consent')) $('consent').checked = true;
    if (d.guest && !session) document.querySelector('[data-qtin-mode="guest"]')?.click();
    refresh();
    window.__qtinGo?.(d.step);
  }
  function startLogin() {
    if (busy) return;
    saveDraft();
    const signedOutHere = Boolean(read(localStorage, SIGNED_OUT_KEY) || read(sessionStorage, SIGNED_OUT_KEY));
    const target = new URL('/auth/', location.origin);
    // 여기서 로그아웃한 뒤 다시 로그인할 때는 다른 계정도 고를 수 있어야 한다.
    target.searchParams.set('site', signedOutHere ? 'portal' : 'qtin');
    if (signedOutHere) target.searchParams.set('select_account', '1');
    target.searchParams.set('return_to', cfg.embed ? location.origin + '/ekodichurch/my/?tab=qtin' : location.origin + location.pathname + location.search);
    setStatus('로그인 화면으로 이동합니다.');
    (cfg.embed ? window.top : window).location.assign(target.href);
  }
  // 공통 로그인은 같은 출처에 세션을 저장하고 돌아온다. 일회용 토큰이 붙어 오면 주소에서 바로 지우고, 세션이 없을 때만 쓴다.
  async function consumeReturn() {
    const p = new URLSearchParams(String(location.hash || '').slice(1));
    const token = p.get('ekodi_token');
    if (!token) return;
    history.replaceState(null, '', location.pathname + location.search);
    clearSignedOut();
    if (centralStored()) return;
    try {
      const verified = await post(SUPABASE_URL + '/auth/v1/verify', { token_hash: token, type: p.get('ekodi_type') || 'email' });
      if (verified.access_token) saveCentralSession(normalize(verified), verified);
    } catch { setStatus('로그인을 확인하지 못했습니다. 다시 로그인해 주세요.', true); }
  }
  function showSignedOut() {
    if($('qtinShellAccount'))$('qtinShellAccount').textContent='로그인 · 신청';
    $('signedOut').hidden = false; $('signedIn').hidden = true; $('buyerForm').hidden = !guestMode; $('myOrders').hidden = true;
    refresh();
  }
  function fill(id, value) { const el = $(id); if (el && !el.value && value) el.value = value; }
  function chooseOrg(next) {
    if (!ORG[next]) return;
    org = next;
    document.querySelectorAll('input[name="org"]').forEach(r => { r.checked = r.value === next; });
    const other = next === 'other';
    $('departmentRow').hidden = !other;
    $('departmentLabel').textContent = '소속 교회·단체 이름(필수)';
  }
  async function onSignedIn(focusForm) {
    if($('qtinShellAccount'))$('qtinShellAccount').textContent='내 신청';
    $('signedOut').hidden = true; $('signedIn').hidden = false; $('buyerForm').hidden = false;
    if (cfg.testMode && !cfg.paymentReady) { const n = $('testNote'); if (n) n.hidden = false; }
    refresh();
    try {
      const me = await api('/me');
      $('accountEmail').textContent = me.account?.email || '';
      const p = me.profile || {};
      fill('name', p.name); fill('phone', p.phone); fill('email', p.email || me.account?.email);
      if (org === 'other') fill('department', p.department);
      if (!org && p.org) chooseOrg(p.org);
      const orders = me.orders || [];
      $('myOrders').hidden = orders.length === 0;
      $('myOrderList').innerHTML = orders.map(o => `<div class="mine"><b>${esc(o.orderName)}</b> · ${o.totalQuantity}권 · ${won(o.totalAmount)}<br>${esc(ORG[o.org] || o.org)} · ${esc(o.campaignId)} · ${esc(STATUS[o.status] || o.status)}${o.status === 'paid' ? ' · ' + esc(FUL[o.fulfillmentStatus] || o.fulfillmentStatus) : ''}</div>`).join('');
      if (focusForm) $('buyerForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      $('msg').textContent = e.message || '';
    }
  }

  // ---- selection & payment ----
  function items() { return books.map(b => ({ productId: b.dataset.id, quantity: Math.max(0, Math.min(50, Math.trunc(Number(b.querySelector('input').value) || 0))), price: Number(b.dataset.price) })).filter(i => i.quantity > 0); }
  function deliveryMethod() { return $('delParcel')?.checked ? 'parcel' : 'pickup'; }
  ['delPickup', 'delParcel'].forEach(id => $(id)?.addEventListener?.('change', () => refresh()));
  function canPay() { return cfg.paymentReady || (cfg.testMode && Boolean(session)); }
  function refresh() {
    const list = items();
    const parcel = deliveryMethod() === 'parcel';
    if ($('shipFields')) $('shipFields').hidden = !parcel;
    if ($('pickupFields')) $('pickupFields').hidden = parcel;
    const booksAmt = list.reduce((s, i) => s + i.price * i.quantity, 0);
    $('total').textContent = won(booksAmt + (parcel && list.length ? cfg.shippingFee : 0)) + (parcel && list.length ? ' (배송비 포함)' : '');
    $('count').textContent = `${list.reduce((s, i) => s + i.quantity, 0)}권`;
    const signedIn = Boolean(session) || guestMode;
    $('loginCta').hidden = signedIn; $('payCard').hidden = !signedIn; if ($('payTransfer')) $('payTransfer').hidden = !signedIn;
    $('loginCta').disabled = !cfg.open || busy;
    const ok = cfg.open && canPay() && list.length > 0 && !busy && signedIn;
    $('payCard').disabled = !ok; if ($('payTransfer')) $('payTransfer').disabled = !ok;
  }
  books.forEach(b => {
    const input = b.querySelector('input');
    b.querySelectorAll('button[data-step]').forEach(btn => btn.addEventListener('click', () => { input.value = Math.max(0, Math.min(50, (Number(input.value) || 0) + Number(btn.dataset.step))); refresh(); }));
    input.addEventListener('input', refresh);
  });
  document.querySelectorAll('input[name="org"]').forEach(r => r.addEventListener('change', () => chooseOrg(r.value)));
  if (org) chooseOrg(org);

  // ---- book introduction (cover click) ----
  const introCache = new Map();
  document.querySelectorAll('button.cover').forEach(btn => btn.addEventListener('click', async () => {
    const dialog = $('intro');
    $('introTitle').textContent = btn.dataset.name || '';
    const img = $('introImg');
    img.hidden = !btn.dataset.img; if (btn.dataset.img) img.src = btn.dataset.img;
    $('introText').textContent = '책 소개를 불러오고 있습니다.';
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    const id = btn.dataset.intro;
    if (!id) { $('introText').textContent = '이 도서의 소개가 아직 준비되지 않았습니다.'; return; }
    try {
      if (!introCache.has(id)) {
        const r = await bounded(`/qtin/api/products/${encodeURIComponent(id)}/intro`, { cache: 'no-store' });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || '책 소개를 불러오지 못했습니다.');
        introCache.set(id, d);
      }
      const d = introCache.get(id);
      $('introText').textContent = d.intro || 'QTM 스토어에 등록된 책 소개가 아직 없습니다.';
      if (d.productUrl) $('introLink').href = d.productUrl;
    } catch (e) {
      $('introText').textContent = e.message || '책 소개를 불러오지 못했습니다.';
    }
  }));
  $('loginCta').addEventListener('click', startLogin);
  $('ekodiLogin').addEventListener('click', startLogin);
  $('logout').addEventListener('click', () => {
    forget(); session = null;
    if (cfg.embed) { location.reload(); return; }
    location.replace(org === 'mission' ? '/ekodimission/' : '/ekodichurch/');
  });
  // ---- Toss 결제위젯 (결제위젯 연동 키 gck/gsk). 결제 UI(=정산 MID)는 서버가 주는 variantKey(기본 'qtin')를 따른다. ----
  let widgetRequest = null;
  let widgetSdk = null;
  async function openWidget(data, request) {
    const dialog = $('payDialog');
    $('payMsg').textContent = '';
    $('widgetPay').disabled = true;
    $('paySummary').textContent = `${data.orderName} · ${won(data.amount)}`;
    $('paymentMethods').replaceChildren(); $('agreement').replaceChildren();
    // Non-modal on purpose: a modal <dialog> makes everything outside it inert, which hid and
    // blocked the payment window Toss opens on requestPayment (토스페이·카드 인증 화면).
    $('payBackdrop').hidden = false;
    if (typeof dialog.show === 'function') dialog.show(); else dialog.setAttribute('open', '');
    widgetSdk = window.TossPayments(data.clientKey).widgets({ customerKey: data.customerKey });
    await widgetSdk.setAmount({ currency: 'KRW', value: data.amount });
    await Promise.all([
      widgetSdk.renderPaymentMethods({ selector: '#paymentMethods', variantKey: data.widgetVariant || 'qtin' }),
      widgetSdk.renderAgreement({ selector: '#agreement', variantKey: 'AGREEMENT' }),
    ]);
    widgetRequest = request;
    $('widgetPay').disabled = false;
  }
  $('widgetPay').addEventListener('click', async () => {
    if (!widgetSdk || !widgetRequest) return;
    $('widgetPay').disabled = true; $('payMsg').textContent = '';
    try { await widgetSdk.requestPayment(widgetRequest); }
    catch (error) { $('payMsg').textContent = error?.message || '결제를 진행하지 못했습니다.'; $('widgetPay').disabled = false; }
  });
  function closePay() { const d = $('payDialog'); if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); $('payBackdrop').hidden = true; }
  $('payClose').addEventListener('click', closePay);
  $('payBackdrop').addEventListener('click', closePay);
  if (cfg.widget) { $('payCard').textContent = '결제하기'; $('payTransfer').remove(); }

  async function pay(method) {
    $('msg').textContent = '';
    if (!session && !guestMode) { $('account').scrollIntoView({ behavior: 'smooth', block: 'center' }); $('msg').textContent = '회원은 로그인 후, 비회원은 「비회원으로 신청하기」를 눌러 결제하실 수 있습니다.'; return; }
    if (!session && ($('name').value.trim().length < 2 || !/[0-9]{2,3}-?[0-9]{3,4}-?[0-9]{4}/.test($('phone').value))) { $('msg').textContent = '비회원 신청은 이름과 휴대전화 번호가 꼭 필요합니다.'; return; }
    if (!org) { $('msg').textContent = '소속(에코디교회·에코디선교회·기타)을 선택해 주세요.'; $('buyerForm').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (org === 'other' && $('department').value.trim().length < 2) { $('msg').textContent = '기타 소속을 선택하셨다면 소속 교회·단체 이름을 입력해 주세요.'; $('department').focus(); return; }
    if (deliveryMethod() === 'parcel' && (!/^[0-9]{5}$/.test($('postalCode').value.trim()) || $('address1').value.trim().length < 5)) { $('msg').textContent = '택배로 받으시려면 우편번호 5자리와 주소를 입력해 주세요.'; $('postalCode').focus(); return; }
    if (!$('consent').checked) { $('msg').textContent = '개인정보 수집·이용에 동의해 주세요.'; return; }
    // 결제창은 다른 화면 안에서 열지 않는다. 고른 내용을 그대로 들고 전체 화면 결제 단계로 옮긴다(신청은 아직 만들지 않았다).
    if (cfg.embed) { saveDraft(); window.top.location.assign(location.pathname); return; }
    busy = true; refresh();
    try {
      if (session) session = (await validSession()) || session;
      const asGuest = !session;
      const headers = { 'content-type': 'application/json' };
      if (!asGuest) headers.authorization = 'Bearer ' + session.accessToken;
      const response = await bounded('/qtin/api/orders', { method: 'POST', headers, body: JSON.stringify({
        guest: asGuest, campaignId: cfg.campaignId, org, name: $('name').value, phone: $('phone').value, email: $('email').value,
        department: org === 'other' ? $('department').value : '', memo: $('memo').value, privacyConsent: true,
        delivery: deliveryMethod() === 'parcel' ? { method: 'parcel',
          postalCode: $('postalCode').value, address1: $('address1').value, address2: $('address2').value } : { method: 'pickup' },
        items: items().map(i => ({ productId: i.productId, quantity: i.quantity })) }) });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401 && !asGuest) { forget(); session = null; showSignedOut(); throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.'); }
      if (!response.ok) throw new Error(data.error || '신청을 저장하지 못했습니다.');
      if (typeof window.TossPayments !== 'function') throw new Error('결제 모듈을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.');
      const request = { orderId: data.orderId, orderName: data.orderName, successUrl: data.successUrl, failUrl: data.failUrl,
        customerName: data.customerName, customerMobilePhone: data.customerMobilePhone };
      if (data.customerEmail) request.customerEmail = data.customerEmail;
      if (/^(test|live)_gck_/.test(String(data.clientKey || ''))) {
        await openWidget(data, request);
      } else {
        const payment = window.TossPayments(data.clientKey).payment({ customerKey: data.customerKey });
        await payment.requestPayment({ ...request, method, amount: { currency: 'KRW', value: data.amount } });
      }
    } catch (error) {
      $('msg').textContent = error?.message || '결제를 시작하지 못했습니다.';
    } finally { busy = false; refresh(); }
  }
  // 단계 화면(qtinStepsClient)에서 회원/비회원을 고르면 호출된다.
  window.__qtinSetGuest = on => {
    guestMode = Boolean(on) && !session;
    if (guestMode) { $('buyerForm').hidden = false; }
    else if (!session) { $('buyerForm').hidden = true; }
    refresh();
    return guestMode;
  };
  window.__qtinSignedIn = () => Boolean(session);
  $('payCard').addEventListener('click', () => pay('CARD'));
  if ($('payTransfer')) $('payTransfer').addEventListener('click', () => pay('TRANSFER'));
  refresh();
  (async () => {
    await consumeReturn();
    const draft = takeDraft();
    // 여기서 로그아웃했던 분은 실제로 새로 로그인하고 돌아왔을 때만 다시 로그인된 것으로 본다(취소하고 돌아오면 그대로 로그아웃).
    if (draft && sessionMark() && sessionMark() !== draft.prior) clearSignedOut();
    session = await validSession();
    // 손님이 적던 내용을 먼저 되살려, 저장된 지난 신청 정보가 덮어쓰지 않게 한다.
    if (draft) restoreDraft(draft);
    if (session) { await onSignedIn(false); if (draft) window.__qtinGo?.(draft.step); } else showSignedOut();
  })();
}

export function renderReceipt({ order, items }, { title, message, ok = true } = {}) {
  const org = ORGS[order.org]?.label || order.org;
  const statusLabel = { paid: '결제 완료 · 신청 완료', payment_pending: '결제 대기', expired: '결제 시간 만료', cancelled: '취소됨', payment_failed: '결제 실패' }[order.status] || order.status;
  const fulfillLabel = { waiting: '발주 대기', ordered: 'QTM 발주 완료', received: '교회 도착', distributed: '전달·배송 완료' }[order.fulfillment_status] || order.fulfillment_status;
  const rows = items.map(i => `<tr><td>${escapeHtml(i.product_name)}</td><td>${i.quantity}권</td><td>${formatWon(i.line_amount)}</td></tr>`).join('');
  // 책값 합계와 결제 금액의 차이는 택배 배송비다(교회 수령은 0원).
  const shipping = Math.max(0, Math.trunc(Number(order.total_amount)) - items.reduce((sum, i) => sum + Math.trunc(Number(i.line_amount)), 0));
  const shippingRow = shipping ? `<tr><td>택배 배송비</td><td>-</td><td>${formatWon(shipping)}</td></tr>` : '';
  const body = `<header class="top"><div class="wrap"><div class="eyebrow">EKODI · 큐티인 함께 구입</div>
  <h1>${escapeHtml(title || statusLabel)}</h1><p class="lead">${escapeHtml(message || '')}</p>
  <div class="status${ok ? '' : ' closed'}"><span class="dot"></span>${escapeHtml(statusLabel)}${order.status === 'paid' ? ` · ${escapeHtml(fulfillLabel)}` : ''}</div></div></header>
  <main class="wrap"><section class="panel"><h2>신청 내역</h2>
  <p class="note">신청번호 ${escapeHtml(order.id)} · ${escapeHtml(org)} · ${escapeHtml(maskName(order.applicant_name))}</p>
  <table class="r"><thead><tr><th>도서</th><th>수량</th><th>금액</th></tr></thead><tbody>${rows}${shippingRow}</tbody>
  <tfoot><tr><th>합계</th><th>${order.total_quantity}권</th><th>${formatWon(order.total_amount)}</th></tr></tfoot></table>
  ${order.receipt_url ? `<p><a href="${escapeHtml(order.receipt_url)}" target="_blank" rel="noopener">결제 영수증 보기</a></p>` : ''}
  <p class="note">이 화면의 주소를 저장해 두시면 진행 상황(발주·도착·전달)을 다시 확인하실 수 있습니다.</p>
  <p><a href="${BASE}">큐티인 신청 첫 화면으로</a></p></section></main>`;
  return shell(`${title || statusLabel} · 큐티인 신청`, body);
}

function simplePage(title, message, link = BASE) {
  return shell(title, `<header class="top"><div class="wrap"><div class="eyebrow">EKODI · 큐티인 함께 구입</div><h1>${escapeHtml(title)}</h1><p class="lead">${escapeHtml(message)}</p><p><a href="${link}">큐티인 신청 화면으로 돌아가기</a></p></div></header>`);
}

// ---------- admin ----------
function bearer(request) {
  const value = String(request.headers.get('authorization') || '');
  return value.toLowerCase().startsWith('bearer ') ? value.slice(7).trim() : '';
}
/** Any verified central EKODI account (buyer), whichever login method was used. Rights are not implied. */
async function buyerIdentity(request) {
  const token = bearer(request);
  if (!token || token.length > 8192) return { error: 'login_required', status: 401 };
  const response = await fetch(`${CENTRAL_SUPABASE_URL}/auth/v1/user`, { headers: { apikey: CENTRAL_PUBLISHABLE_KEY, authorization: `Bearer ${token}` }, cache: 'no-store' });
  const identity = response.ok ? await response.json().catch(() => null) : null;
  if (!identity?.id || !identity?.email || !identity?.email_confirmed_at) return { error: 'login_required', status: 401 };
  const meta = identity.user_metadata || {};
  return { data: { userId: String(identity.id), email: String(identity.email).toLowerCase(), displayName: clean(meta.full_name || meta.name, 40) } };
}

async function buyerOverview(env, buyer) {
  const profile = await env.DB.prepare('SELECT name, phone, email, department, org FROM qtin_buyer_profiles WHERE user_id=?').bind(buyer.userId).first();
  const orders = await env.DB.prepare(`SELECT o.id, o.campaign_id, o.org, o.order_name, o.total_amount, o.total_quantity, o.status, o.fulfillment_status, o.approved_at, o.created_at
    FROM qtin_order_buyers b JOIN qtin_orders o ON o.id=b.order_id
    WHERE b.user_id=? AND o.status IN ('paid','cancelled','payment_pending') ORDER BY o.created_at DESC LIMIT 12`).bind(buyer.userId).all();
  return {
    account: { email: buyer.email, displayName: buyer.displayName },
    profile: profile ? { name: profile.name, phone: profile.phone, email: profile.email, department: profile.department, org: profile.org } : { name: buyer.displayName, phone: '', email: buyer.email, department: '', org: '' },
    orders: (orders.results || []).map(o => ({ id: o.id, campaignId: o.campaign_id, org: o.org, orderName: o.order_name, totalAmount: o.total_amount, totalQuantity: o.total_quantity, status: o.status, fulfillmentStatus: o.fulfillment_status, paidAt: o.approved_at, createdAt: o.created_at })),
  };
}

async function adminSession(request, env) {
  const token = bearer(request);
  if (!token || token.length > 8192) return { error: '관리자 로그인이 필요합니다.', status: 401 };
  const identityResponse = await fetch(`${CENTRAL_SUPABASE_URL}/auth/v1/user`, { headers: { apikey: CENTRAL_PUBLISHABLE_KEY, authorization: `Bearer ${token}` }, cache: 'no-store' });
  const identity = identityResponse.ok ? await identityResponse.json().catch(() => null) : null;
  if (!identity?.id || !identity?.email || !identity?.email_confirmed_at) return { error: '로그인을 확인할 수 없습니다.', status: 401 };
  const email = String(identity.email).toLowerCase();
  if (operatorEmails(env).has(email)) return { data: { userId: identity.id, email, role: 'operator', canWrite: true, canRefund: true } };
  const staffUrl = new URL(CHURCH_PASTOR_API);
  staffUrl.searchParams.set('table', 'church_staff');
  staffUrl.searchParams.set('user_id', `eq.${identity.id}`);
  staffUrl.searchParams.set('limit', '1');
  const staffResponse = await fetch(staffUrl.toString(), { headers: { authorization: `Bearer ${token}`, accept: 'application/json' }, cache: 'no-store' });
  const rows = staffResponse.ok ? await staffResponse.json().catch(() => []) : [];
  const staff = rows?.[0];
  if (!staff) return { error: '큐티인 신청 관리 권한이 없습니다.', status: 403 };
  const role = clean(staff.role, 60);
  return { data: { userId: identity.id, email, role, canWrite: STAFF_ROLES.has(role), canRefund: role === 'senior_pastor' } };
}

async function campaignSummary(env, id) {
  const campaign = await getCampaign(env, id);
  if (!campaign) return null;
  const products = await listProducts(env, id, true);
  const byProduct = await env.DB.prepare(`SELECT i.product_id, i.product_name, o.org, SUM(i.quantity) AS qty, SUM(i.line_amount) AS amount
    FROM qtin_order_items i JOIN qtin_orders o ON o.id=i.order_id WHERE o.campaign_id=? AND o.status='paid' AND ${NOT_TEST_ORDER} GROUP BY i.product_id, o.org`).bind(id).all();
  const totals = await env.DB.prepare(`SELECT org, status, COUNT(*) AS orders, SUM(total_amount) AS amount, SUM(total_quantity) AS qty FROM qtin_orders o WHERE campaign_id=? AND ${NOT_TEST_ORDER} GROUP BY org, status`).bind(id).all();
  const orders = await env.DB.prepare(`SELECT o.id, o.org, o.applicant_name, o.phone, o.email, o.department, o.memo, o.total_amount, o.total_quantity, o.order_name, o.status, o.payment_method, o.approved_at, o.receipt_url, o.fulfillment_status, o.created_at,
      COALESCE(d.method, 'pickup') AS delivery_method, COALESCE(d.shipping_fee, 0) AS shipping_fee, d.recipient_name, d.recipient_phone, d.postal_code, d.address1, d.address2
    FROM qtin_orders o LEFT JOIN qtin_order_delivery d ON d.order_id=o.id WHERE o.campaign_id=? AND o.status IN ('paid','cancelled','payment_pending') ORDER BY o.created_at DESC LIMIT 1000`).bind(id).all();
  return { campaign: { ...campaign, state: campaignState(campaign) }, products, byProduct: byProduct.results || [], totals: totals.results || [], orders: orders.results || [], approval: await approvalState(env, id), approvalLive: await approvalSnapshot(env, id) };
}

async function exportCsv(env, id) {
  const rows = await env.DB.prepare(`SELECT o.id, o.org, o.applicant_name, o.phone, o.email, o.department, o.status, o.fulfillment_status, o.approved_at, o.payment_method, i.product_name, i.unit_price, i.quantity, i.line_amount, o.memo,
      COALESCE(d.method, 'pickup') AS delivery_method, COALESCE(d.shipping_fee, 0) AS shipping_fee, d.recipient_name, d.recipient_phone, d.postal_code, d.address1, d.address2
    FROM qtin_orders o JOIN qtin_order_items i ON i.order_id=o.id LEFT JOIN qtin_order_delivery d ON d.order_id=o.id WHERE o.campaign_id=? AND o.status IN ('paid','cancelled') AND ${NOT_TEST_ORDER} ORDER BY o.org, o.created_at`).bind(id).all();
  const header = ['신청번호', '기관', '이름', '휴대전화', '이메일', '소속', '결제상태', '수령상태', '결제시각(KST)', '결제수단', '도서', '단가', '수량', '금액', '요청사항', '수령방법', '배송비(신청당)', '받는분', '받는분 연락처', '우편번호', '주소'];
  const lines = [header.map(csvEscape).join(',')];
  for (const r of rows.results || []) {
    lines.push([r.id, ORGS[r.org]?.label || r.org, r.applicant_name, r.phone, r.email, r.department, r.status, r.fulfillment_status, formatKst(r.approved_at), r.payment_method, r.product_name, r.unit_price, r.quantity, r.line_amount, r.memo,
      DELIVERY_METHODS[r.delivery_method] || r.delivery_method, r.shipping_fee, r.recipient_name, r.recipient_phone, r.postal_code, [r.address1, r.address2].filter(Boolean).join(' ')].map(csvEscape).join(','));
  }
  return '\ufeff' + lines.join('\r\n');
}

async function handleAdminApi(request, env, url, now = new Date()) {
  if (isStaging(env)) return json({ error: 'staging_auth_required', dataMode: 'isolated-staging' }, 401, env, request.method);
  const auth = await adminSession(request, env);
  if (auth.error) return json({ error: auth.error }, auth.status, env);
  const me = auth.data;
  const path = url.pathname.slice(`${API}/admin`.length) || '/';
  const write = () => me.canWrite ? null : json({ error: '조회 권한만 있습니다.' }, 403, env);

  if (request.method === 'GET' && path === '/me') return json({ me, payment: paymentReadiness(env) }, 200, env);
  if (request.method === 'GET' && path === '/campaigns') {
    const target = targetIssueFor();
    await ensureCampaign(env, target.year, target.month);
    const rows = await env.DB.prepare('SELECT * FROM qtin_campaigns ORDER BY id DESC LIMIT 36').all();
    // Operators see which binding supplied each Toss key and its shape — never the key itself.
    const keys = me.canWrite ? ekodipay.keyDiagnostics(env) : undefined;
    return json({ campaigns: (rows.results || []).map(raw => { const c = effectiveCampaignWindow(raw); return { ...c, state: campaignState(c) }; }), payment: paymentReadiness(env), keys, me }, 200, env);
  }
  let match = /^\/campaigns\/(\d{4}-\d{2})(\/.*)?$/.exec(path);
  if (match) {
    const id = match[1];
    const sub = match[2] || '';
    const parsed = parseCampaignId(id);
    if (!parsed) return json({ error: '잘못된 신청 월입니다.' }, 400, env);
    if (request.method === 'GET' && sub === '') {
      const summary = await campaignSummary(env, id);
      return summary ? json(summary, 200, env) : json({ error: '신청 월을 찾을 수 없습니다.' }, 404, env);
    }
    if (request.method === 'GET' && sub === '/export.csv') {
      const csv = await exportCsv(env, id);
      await audit(env, id, me.email, 'campaign.export', '');
      return new Response(csv, { headers: securityHeaders({ 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="qtin-${id}.csv"` }) });
    }
    if (request.method === 'POST' && sub === '/create') {
      const denied = write(); if (denied) return denied;
      return json({ campaign: await ensureCampaign(env, parsed.year, parsed.month) }, 201, env);
    }
    if (request.method === 'POST' && sub === '/sync') {
      const denied = write(); if (denied) return denied;
      const campaign = await ensureCampaign(env, parsed.year, parsed.month);
      return json({ sync: await syncCampaign(env, campaign, { actor: me.email }) }, 200, env);
    }
    if (request.method === 'POST' && sub === '/state') {
      const denied = write(); if (denied) return denied;
      const body = await readJson(request);
      const manual = ['', 'force_open', 'force_closed'].includes(body?.manualState) ? body.manualState : null;
      if (manual === null) return json({ error: 'manualState 값이 올바르지 않습니다.' }, 400, env);
      await ensureCampaign(env, parsed.year, parsed.month);
      await env.DB.prepare('UPDATE qtin_campaigns SET manual_state=?, updated_at=? WHERE id=?').bind(manual, new Date().toISOString(), id).run();
      await audit(env, id, me.email, 'campaign.state', manual || 'auto');
      return json({ ok: true }, 200, env);
    }
    if (request.method === 'POST' && sub === '/approve') {
      const denied = write(); if (denied) return denied;
      const campaign = await getCampaign(env, id);
      if (!campaign || campaignState(campaign, now) !== 'closed') return json({ error: '신청이 마감된 뒤에 최종 발주를 승인할 수 있습니다.' }, 409, env);
      const body = await readJson(request);
      const snap = await approvalSnapshot(env, id);
      if (!snap.orders) return json({ error: '결제완료 신청이 없어 발주할 도서가 없습니다.' }, 409, env);
      // 화면을 본 뒤 결제취소 등으로 집계가 바뀌었으면 다시 확인하게 한다.
      if (Number(body?.expectedOrders) !== snap.orders || Number(body?.expectedAmount) !== snap.amount) return json({ error: '집계가 바뀌었습니다. 화면을 새로 고친 뒤 다시 확인해 주세요.', approvalLive: snap }, 409, env);
      const at = new Date().toISOString();
      await env.DB.prepare(`INSERT INTO qtin_order_approvals (campaign_id, status, summary_json, notice_next_at, approved_by, approved_at, created_at, updated_at) VALUES (?, 'approved', ?, ?, ?, ?, ?, ?)
        ON CONFLICT(campaign_id) DO UPDATE SET status='approved', summary_json=excluded.summary_json, approved_by=excluded.approved_by, approved_at=excluded.approved_at, updated_at=excluded.updated_at`)
        .bind(id, JSON.stringify(snap), at, me.email, at, at, at).run();
      await audit(env, id, me.email, 'campaign.order_approve', JSON.stringify({ orders: snap.orders, quantity: snap.quantity, amount: snap.amount }));
      return json({ ok: true, approval: await approvalState(env, id) }, 200, env);
    }
    if (request.method === 'POST' && sub === '/mark-ordered') {
      const denied = write(); if (denied) return denied;
      const approval = await approvalState(env, id);
      if (approval?.status !== 'approved') return json({ error: '최종 발주 승인 후에 발주 완료로 표시할 수 있습니다.' }, 409, env);
      const at = new Date().toISOString();
      const result = await env.DB.prepare(`UPDATE qtin_orders SET fulfillment_status='ordered', updated_at=? WHERE campaign_id=? AND status='paid' AND fulfillment_status='waiting' AND id NOT LIKE '${TEST_ORDER_PREFIX}%'`).bind(at, id).run();
      await audit(env, id, me.email, 'campaign.mark_ordered', String(result?.meta?.changes || 0));
      return json({ ok: true, updated: Number(result?.meta?.changes || 0) }, 200, env);
    }
    if (request.method === 'POST' && sub === '/products') {
      const denied = write(); if (denied) return denied;
      const body = await readJson(request);
      const ref = clean(body?.url || body?.itemId, 300);
      const itemId = (/(\d{6,14})/.exec(ref) || [])[1];
      if (!itemId) return json({ error: 'QTM 상품 주소 또는 상품번호를 입력해 주세요.' }, 400, env);
      await ensureCampaign(env, parsed.year, parsed.month);
      let detail;
      try { const page = await fetchQtm(`${QTM_ORIGIN}/shop/${itemId}`); detail = parseProductDetail(page, itemId); if (detail) detail.intro = parseProductIntro(page); } catch (error) { return json({ error: `QTM 페이지를 읽지 못했습니다: ${error.message}` }, 502, env); }
      if (!detail) return json({ error: '상품명·판매가격을 확인할 수 없는 페이지입니다.' }, 422, env);
      const productId = await upsertProduct(env, id, detail, 'manual');
      await saveIntro(env, detail.qtmItemId, detail.intro);
      await env.DB.prepare("UPDATE qtin_products SET source='manual', active=1 WHERE id=?").bind(productId).run();
      await audit(env, productId, me.email, 'product.add_manual', detail.name);
      return json({ product: detail, issueMatches: titleMatchesIssue(detail.name, parsed.year, parsed.month) }, 201, env);
    }
  }
  match = /^\/products\/([^/]+)$/.exec(path);
  if (match && request.method === 'PATCH') {
    const denied = write(); if (denied) return denied;
    const id = decodeURIComponent(match[1]);
    const body = await readJson(request);
    const product = await env.DB.prepare('SELECT * FROM qtin_products WHERE id=?').bind(id).first();
    if (!product) return json({ error: '도서를 찾을 수 없습니다.' }, 404, env);
    const active = body?.active === undefined ? Number(product.active) : (body.active ? 1 : 0);
    const sortOrder = Number.isFinite(Number(body?.sortOrder)) ? Math.trunc(Number(body.sortOrder)) : Number(product.sort_order);
    await env.DB.prepare('UPDATE qtin_products SET active=?, sort_order=?, updated_at=? WHERE id=?').bind(active, sortOrder, new Date().toISOString(), id).run();
    await audit(env, id, me.email, 'product.update', { active, sortOrder });
    return json({ ok: true }, 200, env);
  }
  match = /^\/orders\/([A-Za-z0-9_-]{6,64})(\/cancel)?$/.exec(path);
  if (match) {
    const id = match[1];
    const order = await env.DB.prepare('SELECT * FROM qtin_orders WHERE id=?').bind(id).first();
    if (!order) return json({ error: '신청을 찾을 수 없습니다.' }, 404, env);
    if (request.method === 'PATCH' && !match[2]) {
      const denied = write(); if (denied) return denied;
      const body = await readJson(request);
      if (!FULFILLMENT.includes(body?.fulfillmentStatus)) return json({ error: '수령 상태 값이 올바르지 않습니다.' }, 400, env);
      if (order.status !== 'paid') return json({ error: '결제 완료된 신청만 수령 상태를 바꿀 수 있습니다.' }, 409, env);
      await env.DB.prepare('UPDATE qtin_orders SET fulfillment_status=?, updated_at=? WHERE id=?').bind(body.fulfillmentStatus, new Date().toISOString(), id).run();
      await audit(env, id, me.email, 'order.fulfillment', body.fulfillmentStatus);
      return json({ ok: true }, 200, env);
    }
    if (request.method === 'POST' && match[2]) {
      if (!me.canRefund) return json({ error: '결제 취소는 운영 책임자만 할 수 있습니다.' }, 403, env);
      if (order.status !== 'paid' || !order.payment_key) return json({ error: '결제 완료된 신청만 취소할 수 있습니다.' }, 409, env);
      const body = await readJson(request);
      const reason = clean(body?.reason, 200);
      if (reason.length < 2) return json({ error: '취소 사유를 입력해 주세요.' }, 400, env);
      if (!paymentReadiness(env, orderProfile(id)).ready) return json({ error: '결제 연결이 준비되지 않아 취소할 수 없습니다.' }, 503, env);
      try {
        await tossRequest(env, `/v1/payments/${encodeURIComponent(order.payment_key)}/cancel`, { method: 'POST', body: { cancelReason: reason }, idempotencyKey: `qtin-cancel-${id}` }, orderProfile(id));
      } catch (error) {
        await audit(env, id, me.email, 'order.cancel_failed', { code: error.code });
        return json({ error: `토스 결제 취소 실패: ${error.message}` }, 502, env);
      }
      await env.DB.prepare("UPDATE qtin_orders SET status='cancelled', updated_at=? WHERE id=?").bind(new Date().toISOString(), id).run();
      await audit(env, id, me.email, 'order.cancelled', reason);
      return json({ ok: true }, 200, env);
    }
  }
  return json({ error: 'not_found' }, 404, env);
}

export function renderAdminPage(scriptNonce = '') {
  const body = `<header class="top"><div class="wrap"><div class="eyebrow">EKODI ADMIN · 큐티인 공동구매</div>
<h1>큐티인 신청 관리</h1><p class="lead">월별 신청·결제 완료 현황, 도서별 발주 수량, 수령 상태를 관리합니다. 결제 완료(paid)만 발주 수량에 포함됩니다.</p>
<div class="status" id="state" aria-live="polite"><span class="dot"></span>로그인 확인 중</div></div></header>
<main class="wrap">
<section class="panel" id="adminLogin" aria-label="큐티인 관리자 로그인">
<h2>Google 계정으로 관리자 로그인</h2>
<p class="note">이 화면에서 EKODI Google 인증을 완료합니다. 신청 정보는 관리자 권한이 확인된 계정에만 표시합니다.</p>
<div id="adminGoogleButton" style="min-height:44px"></div>
<p id="adminAuthMessage" class="note" role="status" aria-live="polite">로그인 상태를 확인하고 있습니다.</p>
<button id="adminGoogleRetry" type="button" class="btn alt">Google 로그인 다시 준비</button>
<p class="note">버튼이 열리지 않으면 <a id="adminAuthFallback" href="https://ekodi.kr/auth/?site=portal">로그인 화면</a>에서 로그인한 뒤 이 페이지를 다시 열어 주세요.</p>
</section>
<div id="adminWorkspace" hidden>
<section class="panel"><div class="fields">
<label class="f">신청 월호<select id="campaign" style="padding:11px;border-radius:10px;border:1px solid var(--line);font:inherit"></select></label>
<div class="f" style="justify-content:flex-end;gap:8px;flex-direction:row;align-items:flex-end;flex-wrap:wrap">
<button class="btn alt" id="sync" type="button">QTM 도서 다시 불러오기</button><button class="btn alt" id="csv" type="button">엑셀(CSV) 내려받기</button></div></div>
<p class="note" id="meta"></p><p class="msg" id="msg" role="alert"></p></section>
<section class="panel" id="glance" aria-labelledby="glanceTitle"><h2 id="glanceTitle">신청·결제 현황 한눈에</h2><div id="glanceBox"><p class="note">불러오는 중…</p></div></section>
<section class="panel" id="approval"><h2>최종 발주 승인</h2><div id="approvalBox"><p class="note">신청이 마감되면 집계를 휴대폰으로 알려 드리고, 여기서 승인하신 뒤에 QTM 단체 발주를 진행합니다.</p></div></section>
<section class="panel"><h2>발주 수량 (결제 완료 기준)</h2><div id="summary"></div></section>
<section class="panel"><h2>도서 목록</h2><div id="products"></div>
<div class="fields" style="margin-top:12px"><label class="f">QTM 상품 주소로 직접 추가<input id="addUrl" placeholder="https://www.qtm.or.kr/shop/..."></label>
<div class="f" style="justify-content:flex-end"><button class="btn alt" id="add" type="button">추가</button></div></div></section>
<section class="panel"><h2>신청 내역</h2><div class="fields"><label class="f">검색<input id="filter" placeholder="이름·전화·신청번호"></label></div><div id="orders"></div></section>
<section class="panel"><h2>신청 기간 수동 조정</h2><p class="note">자동: 매월 15일 00:00 ~ 25일 23:59(KST). 필요할 때만 강제 열기/닫기를 사용하세요.</p>
<div class="pay"><button class="btn alt" data-state="force_open" type="button">강제 열기</button><button class="btn alt" data-state="force_closed" type="button">강제 마감</button><button class="btn alt" data-state="" type="button">자동으로 되돌리기</button></div></section>
</div>
</main>
<footer class="wrap">공개 신청서: <a href="/qtin">ekodi.kr/qtin</a> · <a href="/qtin/church">/qtin/church</a> · <a href="/qtin/mission">/qtin/mission</a></footer>
<script nonce="${scriptNonce}">${clientScript(adminClient)}</script>`;
  return shell('큐티인 신청 관리 · EKODI', body, scriptNonce, `<style>${QTIN_GLANCE_CSS}</style>`);
}

export const QTIN_GLANCE_CSS = `
.g-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:4px 0 12px}
.g-tile{border:1px solid #dfe7e1;border-radius:12px;padding:12px;background:#fff;display:flex;flex-direction:column;gap:2px}
.g-tile span{font-size:13px;color:#5d7066;font-weight:700}.g-tile b{font-size:26px;line-height:1.2;color:#1c3a2e}.g-tile small{font-size:12.5px;color:#5d7066}
.g-tile.ok{background:#eef6f0;border-color:#cfe3d6}.g-tile.warn{background:#fff8e6;border-color:#f0dfb0}
.g-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}.g-k{font-size:13px;font-weight:800;color:#30473c;min-width:7.5em}
.g-chip{display:inline-flex;gap:5px;padding:4px 10px;border-radius:999px;background:#f2f5f2;border:1px solid #e1e8e2;font-size:13px}
.g-recent{margin:4px 0 0;padding-left:18px;font-size:13px;line-height:1.7}
@media(max-width:640px){.g-tiles{grid-template-columns:1fr 1fr}.g-tile b{font-size:22px}}
`;

function adminClient() {
  const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const SESSION_KEY = 'ekodi-qtin-admin-session';
  const IDENTITY_API = SUPABASE_URL + '/functions/v1/identity-api';
  const API = '/qtin/api/admin';
  const ORG = { church: '에코디교회', mission: '에코디선교회', other: '기타' };
  const STATUS = { paid: '결제완료', payment_pending: '결제대기', cancelled: '취소' };
  const FUL = { waiting: '발주대기', ordered: 'QTM 발주', received: '교회 도착', distributed: '전달·배송 완료' };
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = v => `${Math.trunc(Number(v) || 0).toLocaleString('ko-KR')}원`;
  const kst = iso => { const t = Date.parse(iso); if (!Number.isFinite(t)) return ''; const d = new Date(t + 9 * 3600000); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
  let session = null; let me = null; let data = null;
  function stored() {
    try { const v = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); if (v?.accessToken) return v; } catch {}
    // Reuse the existing central EKODI Supabase session on the same origin; server RBAC is always rechecked.
    try {
      const raw = localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token');
      const parsed = raw ? JSON.parse(raw) : null;
      const central = parsed?.currentSession || parsed?.session || parsed;
      return central?.access_token ? normalize(central) : null;
    } catch { return null; }
  }
  function save(v) { sessionStorage.setItem(SESSION_KEY, JSON.stringify(v)); }
  function clear() { sessionStorage.removeItem(SESSION_KEY); }
  function normalize(d, c = {}) { return { accessToken: d.access_token || '', refreshToken: d.refresh_token || c.refreshToken || '', expiresAt: Number(d.expires_at || 0) || Math.floor(Date.now() / 1000) + Number(d.expires_in || 3600) }; }
  async function fetchBounded(url, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try { return await fetch(url, { ...options, signal: controller.signal }); }
    catch (error) { throw new Error(error?.name === 'AbortError' ? '서버 응답이 지연되고 있습니다. 다시 확인해 주세요.' : '서버 연결에 실패했습니다. 네트워크를 확인해 주세요.'); }
    finally { clearTimeout(timeout); }
  }
  async function authRequest(path, body) { const r = await fetchBounded(SUPABASE_URL + path, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error_description || d.msg || d.error || '인증에 실패했습니다.'); return d; }
  async function consumeHandoff() { const p = new URLSearchParams(location.hash.slice(1)); const t = p.get('ekodi_token'); if (!t) return stored(); history.replaceState(null, '', location.pathname + location.search); const d = await authRequest('/auth/v1/verify', { token_hash: t, type: p.get('ekodi_type') || 'email' }); const n = normalize(d); save(n); return n; }
  async function validSession() { let v = stored(); if (!v?.accessToken) return null; if (!v.expiresAt || v.expiresAt > Math.floor(Date.now() / 1000) + 60) { save(v); return v; } if (!v.refreshToken) { clear(); return null; } try { v = normalize(await authRequest('/auth/v1/token?grant_type=refresh_token', { refresh_token: v.refreshToken }), v); save(v); return v; } catch { clear(); return null; } }
  function authHref() { const u = new URL('https://ekodi.kr/auth/'); u.searchParams.set('site', 'space'); u.searchParams.set('return_to', location.origin + location.pathname + location.search); return u.href; }
  async function api(path, options = {}) {
    const r = await fetchBounded(API + path, { ...options, headers: { authorization: 'Bearer ' + session.accessToken, 'content-type': 'application/json', ...(options.headers || {}) }, cache: 'no-store' });
    if (r.status === 401) { clear(); const error = new Error('관리자 로그인 세션을 다시 확인해야 합니다.'); error.status = 401; throw error; }
    if ((r.headers.get('content-type') || '').includes('text/csv')) return r.blob();
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const error = new Error(d.error || '처리에 실패했습니다.'); error.status = r.status; throw error; }
    return d;
  }
  const setMsg = (t, ok = false) => { $('msg').style.color = ok ? 'var(--accent)' : 'var(--danger)'; $('msg').textContent = t || ''; };
  const authMessage = t => { $('adminAuthMessage').textContent = t || ''; };
  let googleBusy = false;
  function showLogin(message = 'Google 계정을 선택하여 관리자 권한을 확인해 주세요.') {
    $('adminLogin').hidden = false;
    $('adminWorkspace').hidden = true;
    $('state').textContent = '관리자 로그인 필요';
    authMessage(message);
  }
  function showFailure(error) {
    const msg = error?.status === 403
      ? '이 계정에는 큐티인 관리자 권한이 없습니다. 권한이 있는 Google 계정으로 로그인해 주세요.'
      : (error?.message || '관리자 인증 및 연결 상태를 확인하지 못했습니다.');
    showLogin(msg);
    $('state').textContent = error?.status === 403 ? '큐티인 관리자 권한 없음' : '관리자 확인 실패';
    setMsg(msg);
  }
  async function identity(path, payload) {
    const response = await fetchBounded(IDENTITY_API + path, {
      method:'POST', headers:{ apikey:SUPABASE_KEY, 'content-type':'application/json' },
      body: JSON.stringify(payload || {}), cache:'no-store'
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Google 본인 인증에 실패했습니다.');
    return data;
  }
  async function waitForGoogle() {
    if (window.google?.accounts?.id) return;
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timeout = setTimeout(() => reject(new Error('Google 로그인 모듈 응답이 지연됩니다. 다시 시도해 주세요.')), 8000);
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true; script.dataset.ekodiGoogleIdentity = 'true';
      script.onload = () => { clearTimeout(timeout); resolve(); };
      script.onerror = () => { clearTimeout(timeout); reject(new Error('Google 로그인 모듈을 불러오지 못했습니다.')); };
      document.head.append(script);
    });
  }
  async function onGoogleCredential(response, challenge) {
    if (googleBusy) return;
    if (!response?.credential) { authMessage('계정 선택을 완료하지 못했습니다. 다시 시도해 주세요.'); return; }
    googleBusy = true;
    authMessage('EKODI Google 인증 및 관리자 권한을 확인하고 있습니다.');
    try {
      const proof = await identity('/google/exchange', { credential:response.credential, nonce:challenge.nonce });
      const verified = await authRequest('/auth/v1/verify', { token_hash:proof.tokenHash, type:proof.type || 'email' });
      if (!verified?.access_token) throw new Error('인증 세션을 만들지 못했습니다.');
      session = normalize(verified);
      save(session);
      await boot();
    } catch (error) {
      showFailure(error);
      authMessage('Google 로그인 실패: ' + (error?.message === 'challenge_expired_or_used' ? '로그인 시간이 만료되었습니다.' : error?.message || '본인 확인 실패'));
    } finally { googleBusy = false; }
  }
  async function prepareGoogle() {
    $('adminGoogleRetry').onclick = () => prepareGoogle().catch(showFailure);
    $('adminAuthFallback').href = authHref();
    $('adminGoogleButton').replaceChildren();
    authMessage('Google 로그인 버튼을 준비하고 있습니다.');
    try {
      const [challenge] = await Promise.all([identity('/challenge'), waitForGoogle()]);
      if (!challenge?.clientId || !challenge?.nonce) throw new Error('Google 로그인 설정을 확인할 수 없습니다.');
      window.google.accounts.id.initialize({
        client_id:challenge.clientId, nonce:challenge.nonce, auto_select:false,
        use_fedcm_for_prompt:true, callback:r => onGoogleCredential(r, challenge)
      });
      const host = $('adminGoogleButton');
      window.google.accounts.id.renderButton(host, {
        type:'standard',theme:'outline',size:'large',text:'continue_with',shape:'rectangular',
        logo_alignment:'left',width:Math.min(360,Math.max(220,host.clientWidth||320))
      });
      authMessage('Google 계정을 선택해 주세요. 권한은 EKODI 서버에서 확인합니다.');
    } catch (error) {
      authMessage(error?.message || 'Google 로그인 준비에 실패했습니다. 다시 시도해 주세요.');
    }
  }
  function keyNote(keys, pay) {
    if (!keys || (pay.ready && pay.mode === 'live')) return '';
    const label = { 'quotes-removed': '따옴표 자동 제거됨', 'whitespace-removed': '공백 자동 제거됨', 'no-prefix': '키 형식 아님', 'uppercase-prefix': '앞부분이 대문자', 'secret-key-in-client-slot': '시크릿 키가 들어 있음', 'client-key-in-secret-slot': '클라이언트 키가 들어 있음', 'unexpected-prefix': '예상과 다른 종류' };
    const one = (name, k) => !k?.present ? `${name}: ${esc(k?.binding || '')} 없음` : `${name}: ${esc(k.binding)} = ${esc(k.prefix)}…(${k.length}자)${k.ok ? ' 형식 정상' : ''}${(k.issues || []).length ? ' · ' + k.issues.map(i => esc(label[i] || i)).join(', ') : ''}`;
    return `<br><small>${one('클라이언트 키', keys.client)} / ${one('시크릿 키', keys.secret)}</small>`;
  }
  function renderSummary() {
    const map = new Map();
    for (const r of data.byProduct) { const e = map.get(r.product_id) || { name: r.product_name, church: 0, mission: 0, other: 0, amount: 0 }; e[r.org] = (e[r.org] || 0) + Number(r.qty); e.amount += Number(r.amount); map.set(r.product_id, e); }
    const rows = [...map.values()];
    const sum = k => rows.reduce((s, r) => s + (r[k] || 0), 0);
    const all = r => (r.church || 0) + (r.mission || 0) + (r.other || 0);
    $('summary').innerHTML = rows.length ? `<table class="r"><thead><tr><th>도서</th><th>교회</th><th>선교회</th><th>기타</th><th>합계</th><th>금액</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.name)}</td><td>${r.church}</td><td>${r.mission}</td><td>${r.other}</td><td><b>${all(r)}</b></td><td>${won(r.amount)}</td></tr>`).join('')}</tbody><tfoot><tr><th>합계</th><th>${sum('church')}</th><th>${sum('mission')}</th><th>${sum('other')}</th><th>${sum('church') + sum('mission') + sum('other')}</th><th>${won(sum('amount'))}</th></tr></tfoot></table>` : '<p class="note">아직 결제 완료된 신청이 없습니다.</p>';
  }
  function renderProducts() {
    $('products').innerHTML = data.products.length ? `<table class="r"><thead><tr><th>도서</th><th>판매가</th><th>출처</th><th>노출</th></tr></thead><tbody>${data.products.map(p => `<tr><td><a href="${esc(p.product_url)}" target="_blank" rel="noopener">${esc(p.name)}</a></td><td>${won(p.sale_price)}</td><td>${p.source === 'manual' ? '직접 추가' : 'QTM 자동'}</td><td><input type="checkbox" data-product="${esc(p.id)}" ${Number(p.active) ? 'checked' : ''} ${me.canWrite ? '' : 'disabled'}></td></tr>`).join('')}</tbody></table>` : '<p class="note">도서가 아직 없습니다. "QTM 도서 다시 불러오기"를 눌러 주세요.</p>';
    document.querySelectorAll('[data-product]').forEach(el => el.addEventListener('change', async () => { try { await api('/products/' + encodeURIComponent(el.dataset.product), { method: 'PATCH', body: JSON.stringify({ active: el.checked }) }); setMsg('도서 노출을 변경했습니다.', true); } catch (e) { setMsg(e.message); el.checked = !el.checked; } }));
  }
  function renderOrders() {
    const q = ($('filter').value || '').trim();
    const list = data.orders.filter(o => !q || [o.id, o.applicant_name, o.phone, o.department].join(' ').includes(q));
    $('orders').innerHTML = list.length ? `<table class="r"><thead><tr><th>신청</th><th>신청자</th><th>도서</th><th>금액</th><th>결제</th><th>수령</th></tr></thead><tbody>${list.map(o => `<tr><td>${esc(ORG[o.org] || o.org)}<br><small>${esc(kst(o.approved_at || o.created_at))}</small></td><td>${esc(o.applicant_name)}<br><small>${esc(o.phone)} ${esc(o.department)}</small></td><td>${esc(o.order_name)} · ${o.total_quantity}권${o.delivery_method === 'parcel' ? `<br><small><b>택배</b> ${esc(o.recipient_name || '')} ${esc(o.recipient_phone || '')} · (${esc(o.postal_code || '')}) ${esc(o.address1 || '')} ${esc(o.address2 || '')}</small>` : ''}${o.memo ? `<br><small>${esc(o.memo)}</small>` : ''}</td><td>${won(o.total_amount)}</td><td>${esc(STATUS[o.status] || o.status)}${o.status === 'paid' && me.canRefund ? `<br><button type="button" class="btn alt" style="padding:4px 8px;font-size:12px" data-cancel="${esc(o.id)}">결제취소</button>` : ''}</td><td>${o.status === 'paid' ? `<select data-ful="${esc(o.id)}" ${me.canWrite ? '' : 'disabled'}>${Object.entries(FUL).map(([k, v]) => `<option value="${k}" ${o.fulfillment_status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>` : '-'}</td></tr>`).join('')}</tbody></table>` : '<p class="note">표시할 신청이 없습니다.</p>';
    document.querySelectorAll('[data-ful]').forEach(el => el.addEventListener('change', async () => { try { await api('/orders/' + el.dataset.ful, { method: 'PATCH', body: JSON.stringify({ fulfillmentStatus: el.value }) }); setMsg('수령 상태를 저장했습니다.', true); } catch (e) { setMsg(e.message); } }));
    document.querySelectorAll('[data-cancel]').forEach(el => el.addEventListener('click', async () => { const reason = prompt('결제를 취소하고 환불합니다. 취소 사유를 입력해 주세요.'); if (!reason) return; try { await api('/orders/' + el.dataset.cancel + '/cancel', { method: 'POST', body: JSON.stringify({ reason }) }); setMsg('결제를 취소했습니다.', true); await load(); } catch (e) { setMsg(e.message); } }));
  }
  async function load() {
    const id = $('campaign').value;
    data = await api('/campaigns/' + id);
    const c = data.campaign;
    const stateLabel = { open: '신청 중', scheduled: '신청 예정', closed: '마감' }[c.state] || c.state;
    let detail = {}; try { detail = JSON.parse(c.last_sync_detail || '{}'); } catch {}
    $('meta').textContent = `${stateLabel} · 기간 ${kst(c.opens_at)} ~ ${kst(c.closes_at)}${c.manual_state ? ` (수동: ${c.manual_state})` : ''} · 최근 QTM 동기화 ${c.last_sync_at ? kst(c.last_sync_at) : '없음'} (${c.last_sync_status || '-'}, 발견 ${detail.found ?? '-'}종)`;
    renderSummary(); renderProducts(); renderOrders(); renderApproval(); renderGlance();
  }
  // 신청·결제 현황 한눈에 (EKODI-QTIN-GLANCE-001, 2026-12-19 소유자 요청): 이 달 신청을 결제 상태·소속·수령·전달 단계별로 요약
  function renderGlance() {
    const box = $('glanceBox'); if (!box) return;
    const all = data.orders || [];
    const by = st => all.filter(o => o.status === st);
    const paid = by('paid'), pending = by('payment_pending'), cancelled = by('cancelled');
    const sum = (list, k) => list.reduce((s, o) => s + (Number(o[k]) || 0), 0);
    const tile = (label, main, sub, tone) => `<div class="g-tile${tone ? ' ' + tone : ''}"><span>${label}</span><b>${main}</b><small>${sub}</small></div>`;
    const count = (list, key, labels) => Object.entries(list.reduce((m, o) => { const k = o[key] || 'pickup'; m[k] = (m[k] || 0) + 1; return m; }, {}))
      .map(([k, n]) => `<span class="g-chip">${esc(labels[k] || k)} <b>${n}</b></span>`).join('') || '<span class="g-chip">없음</span>';
    const ORGL = { church: '에코디교회', mission: '에코디선교회', other: '기타' };
    const DEL = { pickup: '교회 수령', parcel: '택배' };
    const FULL = { waiting: '발주 대기', ordered: 'QTM 발주 완료', received: '교회 도착', distributed: '전달·배송 완료' };
    const recent = all.slice(0, 5).map(o => `<li>${esc(kst(o.approved_at || o.created_at))} · ${esc(o.applicant_name)} · ${esc(o.order_name)} ${o.total_quantity}권 · ${won(o.total_amount)} · <b>${esc({ paid: '결제 완료', payment_pending: '결제 대기', cancelled: '취소' }[o.status] || o.status)}</b></li>`).join('');
    box.innerHTML = `<div class="g-tiles">${tile('결제 완료', `${paid.length}건`, `${sum(paid, 'total_quantity')}권 · ${won(sum(paid, 'total_amount'))}`, 'ok')}`
      + `${tile('결제 대기', `${pending.length}건`, pending.length ? '결제를 끝내지 않은 신청' : '없음', pending.length ? 'warn' : '')}`
      + `${tile('취소', `${cancelled.length}건`, cancelled.length ? won(sum(cancelled, 'total_amount')) : '없음', '')}</div>`
      + `<div class="g-row"><span class="g-k">소속(결제 완료)</span>${count(paid, 'org', ORGL)}</div>`
      + `<div class="g-row"><span class="g-k">수령 방법</span>${count(paid, 'delivery_method', DEL)}</div>`
      + `<div class="g-row"><span class="g-k">전달 단계</span>${count(paid, 'fulfillment_status', FULL)}</div>`
      + (recent ? `<p class="g-k" style="margin-top:10px">최근 신청</p><ul class="g-recent">${recent}</ul>` : '<p class="note">아직 이 달 신청이 없습니다.</p>');
  }
  function renderApproval() {
    const c = data.campaign, a = data.approval, live = data.approvalLive || { orders: 0, quantity: 0, amount: 0, books: [] };
    const totalLine = `결제완료 <b>${live.orders}건</b> · <b>${live.quantity}권</b> · <b>${won(live.amount)}</b>${live.parcel ? ` · 택배 ${live.parcel}건` : ''}`;
    let html = '';
    if (c.state !== 'closed') html = `<p class="note">신청 ${c.state === 'open' ? '진행 중' : '예정'}입니다. 마감(${esc(kst(c.closes_at))}) 직후 휴대폰으로 승인 요청을 보내 드립니다.</p><p>현재 ${totalLine}</p>`;
    else if (a?.status === 'approved') html = `<p><b>승인 완료</b> · ${esc(kst(a.approvedAt))} · ${esc(a.approvedBy)}</p><p>${totalLine}</p><p class="note">QTM에 단체 주문을 넣으신 뒤 아래 버튼으로 결제완료 신청을 'QTM 발주'로 한꺼번에 표시할 수 있습니다.</p><div class="pay"><button class="btn alt" id="markOrdered" type="button">QTM 발주 완료로 표시</button></div>`;
    else if (!live.orders) html = '<p class="note">마감되었습니다. 결제완료 신청이 없어 발주할 도서가 없습니다.</p>';
    else html = `<p><b>승인 대기</b>${a?.notifiedAt ? ` · 휴대폰 알림 ${esc(kst(a.notifiedAt))}` : a?.noticeError ? ` · 알림 재시도 중(${esc(a.noticeError)})` : ''}</p><p>${totalLine}</p>${live.books.length ? `<ul>${live.books.map(b => `<li>${esc(b.name)} <b>${b.qty}권</b></li>`).join('')}</ul>` : ''}<div class="pay"><button class="btn" id="approveOrder" type="button">최종 발주 승인</button></div>`;
    $('approvalBox').innerHTML = html;
    const approve = $('approveOrder');
    if (approve) { approve.disabled = !me.canWrite; approve.onclick = async () => { if (!confirm(`${live.orders}건 · ${live.quantity}권 · ${won(live.amount)}\n이 내용으로 최종 발주를 승인할까요?`)) return; try { await api('/campaigns/' + c.id + '/approve', { method: 'POST', body: JSON.stringify({ expectedOrders: live.orders, expectedAmount: live.amount }) }); setMsg('최종 발주를 승인했습니다.', true); await load(); } catch (e) { setMsg(e.message); await load().catch(() => {}); } }; }
    const mark = $('markOrdered');
    if (mark) { mark.disabled = !me.canWrite; mark.onclick = async () => { if (!confirm('QTM에 주문을 넣으셨나요? 결제완료 신청을 모두 "QTM 발주"로 표시합니다.')) return; try { const r = await api('/campaigns/' + c.id + '/mark-ordered', { method: 'POST' }); setMsg(`${r.updated}건을 QTM 발주로 표시했습니다.`, true); await load(); } catch (e) { setMsg(e.message); } }; }
  }
  async function boot() {
    try {
      session = await consumeHandoff(); session = await validSession();
      if (!session) { showLogin(); await prepareGoogle(); return; }
      const list = await api('/campaigns'); me = list.me;
      $('adminLogin').hidden = true;
      $('adminWorkspace').hidden = false;
      const pay = list.payment;
      $('state').innerHTML = `<span class="dot"></span>${esc(me.email)} · ${me.canWrite ? '관리' : '조회'} 권한 · 결제 ${pay.ready ? (pay.mode === 'live' ? '운영 연결' : '테스트 연결 · <a href="/qtin/church">테스트 신청 열기</a>(실제 청구 없음, 집계 제외)') + (pay.mid ? ' · 상점 ' + esc(pay.merchant || '') + ' ' + esc(pay.mid) : '') : '미연결(' + esc(pay.missing.join(', ')) + ')'}${keyNote(list.keys, pay)}`;
      $('campaign').innerHTML = list.campaigns.map(c => `<option value="${c.id}">${c.target_year}년 ${c.target_month}월호 · ${({ open: '신청 중', scheduled: '예정', closed: '마감' })[c.state] || c.state}</option>`).join('');
      try { const want = new URLSearchParams(location.search).get('campaign'); if (want && [...$('campaign').options].some(o => o.value === want)) $('campaign').value = want; } catch {}
      $('campaign').onchange = () => load().catch(e => setMsg(e.message));
      $('filter').oninput = renderOrders;
      $('sync').onclick = async () => { setMsg('QTM에서 도서를 확인하는 중입니다…', true); try { const r = await api('/campaigns/' + $('campaign').value + '/sync', { method: 'POST' }); setMsg(`동기화 ${r.sync.status}: ${r.sync.found}종 발견`, r.sync.found > 0); await load(); } catch (e) { setMsg(e.message); } };
      $('add').onclick = async () => { try { const r = await api('/campaigns/' + $('campaign').value + '/products', { method: 'POST', body: JSON.stringify({ url: $('addUrl').value }) }); setMsg(`${r.product.name} 추가${r.issueMatches ? '' : ' (월호가 다른 도서입니다)'}`, true); $('addUrl').value = ''; await load(); } catch (e) { setMsg(e.message); } };
      $('csv').onclick = async () => { try { const blob = await api('/campaigns/' + $('campaign').value + '/export.csv'); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `qtin-${$('campaign').value}.csv`; a.click(); } catch (e) { setMsg(e.message); } };
      document.querySelectorAll('[data-state]').forEach(b => b.addEventListener('click', async () => { if (!confirm('신청 기간 상태를 변경할까요?')) return; try { await api('/campaigns/' + $('campaign').value + '/state', { method: 'POST', body: JSON.stringify({ manualState: b.dataset.state }) }); setMsg('신청 기간 상태를 변경했습니다.', true); await load(); } catch (e) { setMsg(e.message); } }));
      if (!me.canWrite) document.querySelectorAll('#sync,#add,[data-state]').forEach(b => { b.disabled = true; });
      await load();
    } catch (e) {
      await prepareGoogle();
      showFailure(e);
    }
  }
  boot();
}

// ---------- router ----------
function cleanPath(pathname) {
  return pathname.replace(/\/+$/, '') || '/';
}

export async function handleRequest(request, env, now = new Date()) {
  const url = new URL(request.url);
  const path = cleanPath(url.pathname);
  const method = request.method;
  // EKODI-PRINT-PAY-001: ekodi.kr/print/pay* (에코디인쇄 카드결제) shares this Worker's live Toss keys and D1.
  if (path === PRINT_PAY_BASE || path.startsWith(`${PRINT_PAY_BASE}/`)) return handlePrintPay(request, env);
  // EKODIPAY-LINK-001: ekodi.kr/ekodipay/link* (에코디페이 결제링크) — 같은 실결제 상점 키·D1 사용, 판매자 에코디비즈 전용.
  // EKODIPAY-SUBSCRIPTIONS-001: 나의 구독(/ekodipay/link/subscribe)·구독 API(/ekodipay/link/api/sub/*)는 결제링크보다 먼저 본다.
  if (path === SUB_PAGE || path.startsWith(`${SUB_PAGE}/`) || path.startsWith(`${LINK_BASE}/api/sub/`)) {
    const handled = await handleSubscriptions(request, env);
    if (handled) return handled;
  }
  if (path === LINK_BASE || path.startsWith(`${LINK_BASE}/`)) return handleEkodiPayLink(request, env);

  if (path === `${API}/health`) {
    const readiness = paymentReadiness(env);
    if (isStaging(env)) return json({ ok: true, service: 'ekodi-qtin-order', dataMode: 'isolated-staging', payment: { ready: false, mode: 'none' } }, 200, env, method);
    const campaign = await currentCampaign(env, now);
    const products = campaign.virtual ? [] : await listProducts(env, campaign.id);
    const state = campaignState(campaign, now);
    const productsReady = products.length > 0;
    return json({
      ok: state !== 'open' || productsReady,
      service: 'ekodi-qtin-order',
      campaign: { id: campaign.id, state, productCount: products.length, lastSyncAt: campaign.last_sync_at || '', lastSyncStatus: campaign.last_sync_status || '' },
      payment: { ready: readiness.ready, mode: readiness.mode, missing: readiness.missing, profile: readiness.profile, mid: readiness.mid },
    }, state === 'open' && !productsReady ? 503 : 200, env, method);
  }
  if (path === `${API}/catalog` && (method === 'GET' || method === 'HEAD')) return json(await catalog(env, now), 200, env, method);
  const introMatch = /^\/qtin\/api\/products\/(\d{6,14})\/intro$/.exec(path);
  if (introMatch && (method === 'GET' || method === 'HEAD')) {
    if (isStaging(env)) return json({ qtmItemId: introMatch[1], name: '샘플 도서', productUrl: QTM_ORIGIN, intro: '스테이징 샘플 책 소개입니다.', dataMode: 'isolated-staging' }, 200, env, method);
    const intro = await productIntro(env, introMatch[1]);
    return intro ? json(intro, 200, env, method) : json({ error: '책 정보를 찾을 수 없습니다.' }, 404, env, method);
  }
  if (path === `${API}/me` && (method === 'GET' || method === 'HEAD')) {
    if (isStaging(env)) return json({ error: 'staging_auth_required', dataMode: 'isolated-staging' }, 401, env, method);
    const buyer = await buyerIdentity(request);
    if (buyer.error) return json({ error: '로그인이 필요합니다.', code: 'login_required' }, 401, env, method);
    return json(await buyerOverview(env, buyer.data), 200, env, method);
  }
  if (path === `${API}/orders` && method === 'POST') {
    const body = await readJson(request);
    if (!body) return json({ error: '요청 형식이 올바르지 않습니다.' }, 400, env);
    const result = await createOrder(env, body, now, request);
    return json(result.data, result.status, env);
  }
  if (path === `${API}/toss/webhook` && method === 'POST') {
    const body = await readJson(request, 50000);
    try {
      const result = await handleWebhook(env, body);
      return json({ result: result.result }, result.status, env);
    } catch (error) {
      console.error('qtin webhook', error);
      return json({ error: 'webhook_verification_failed' }, 500, env);
    }
  }
  if (path === `${API}/admin` || path.startsWith(`${API}/admin/`)) return handleAdminApi(request, env, url, now);
  if (path.startsWith(API)) return json({ error: 'not_found' }, 404, env, method);

  if (method !== 'GET' && method !== 'HEAD') return json({ error: '허용되지 않은 요청입니다.' }, 405, env, method);

  if (path === ADMIN_PATH) {
    const scriptNonce = nonce();
    return html(isStaging(env) ? shell('큐티인 신청 관리 · Staging', '<header class="top"><div class="wrap"><div class="eyebrow">ISOLATED STAGING</div><h1>큐티인 신청 관리</h1><p class="lead">스테이징에서는 관리자 API가 401로 닫혀 있으며 운영 데이터에 접근하지 않습니다.</p></div></header>') : renderAdminPage(scriptNonce), { googleIdentity: true, method, scriptNonce, env });
  }
  if (path === `${BASE}/payment/success`) {
    if (isStaging(env)) return html(simplePage('스테이징', '스테이징에서는 결제가 처리되지 않습니다.'), { status: 403, method, env });
    const orderId = clean(url.searchParams.get('orderId'), 80);
    const token = clean(url.searchParams.get('t'), 100);
    const result = await confirmPayment(env, { paymentKey: clean(url.searchParams.get('paymentKey'), 220), orderId, amount: Number(url.searchParams.get('amount')) }, now);
    const receipt = await orderForReceipt(env, orderId, token);
    if (!receipt) return html(simplePage('결제 결과를 확인할 수 없습니다', result.ok ? '결제는 완료되었습니다. 관리자에게 신청번호를 알려 주세요.' : (result.message || '신청 정보를 찾을 수 없습니다.')), { status: result.ok ? 200 : 404, method, env });
    const viewUrl = `${BASE}/order/${encodeURIComponent(orderId)}?t=${encodeURIComponent(token)}`;
    const page = result.ok
      ? renderReceipt(receipt, { title: '신청이 완료되었습니다', message: '결제가 확인되어 큐티인 신청이 완료되었습니다. 교회 수령은 책이 도착하면 나누어 드리고, 택배는 입력하신 곳으로 보내 드리겠습니다. 감사합니다.' }).replace('</main>', `<p class="wrap note">진행 상황 확인 주소: <a href="${viewUrl}">${escapeHtml(publicBase(env))}/order/…</a></p></main>`)
      : renderReceipt(receipt, { title: '결제가 완료되지 않았습니다', message: result.message || '결제 승인에 실패했습니다.', ok: false });
    return html(page, { status: result.ok ? 200 : (result.status === 202 ? 202 : 409), method, env });
  }
  if (path === `${BASE}/payment/fail`) {
    const message = clean(url.searchParams.get('message'), 200) || '결제가 취소되었거나 실패했습니다.';
    return html(simplePage('결제가 완료되지 않았습니다', `${message} 신청은 완료되지 않았으며 비용은 청구되지 않았습니다. 다시 시도해 주세요.`), { status: 200, method, env });
  }
  const orderMatch = /^\/qtin\/order\/([A-Za-z0-9_-]{6,64})$/.exec(path);
  if (orderMatch) {
    if (isStaging(env)) return html(simplePage('스테이징', '스테이징에는 신청 내역이 없습니다.'), { status: 404, method, env });
    const receipt = await orderForReceipt(env, orderMatch[1], clean(url.searchParams.get('t'), 100));
    if (!receipt) return html(simplePage('신청 내역을 찾을 수 없습니다', '주소가 올바른지 확인해 주세요.'), { status: 404, method, env });
    return html(renderReceipt(receipt, {}), { method, env });
  }
  if (path === BASE || path === `${BASE}/church` || path === `${BASE}/mission`) {
    const org = path.endsWith('/church') ? 'church' : path.endsWith('/mission') ? 'mission' : (ORGS[url.searchParams.get('org')] ? url.searchParams.get('org') : '');
    const scriptNonce = nonce();
    const embed = path === `${BASE}/church` && url.searchParams.get('embed') === 'church-mypage';
    return html(renderOrderPage(await catalog(env, now), { org, scriptNonce, embed }), { method, scriptNonce, env, sameOriginFrame: embed });
  }
  return json({ error: 'not_found' }, 404, env, method);
}

// 상점관리자 > 결제 UI 설정의 variantKey. 'qtin' UI는 큐티인 MID(q_ekodib62hb)로, 기본 UI(DEFAULT)는 다른 MID로 정산된다.
export function widgetVariantKey(env) {
  const v = String(env?.TOSS_WIDGET_VARIANT || '').trim();
  return /^[A-Za-z0-9_-]{1,50}$/.test(v) ? v : 'qtin';
}

const ekodiWorkerEntry={
  async fetch(request, env) {
    try {
      return await handleRequest(request, env);
    } catch (error) {
      console.error('qtin-order-worker', error);
      return json({ error: '큐티인 신청 처리 중 오류가 발생했습니다.' }, 500, env);
    }
  },
  async scheduled(event, env, ctx) {
    const noticesOnly = event?.cron === NOTICE_CRON;
    ctx.waitUntil(runScheduled(env, new Date(event.scheduledTime || Date.now()), { noticesOnly }).then(report => console.log('qtin scheduled', JSON.stringify(report))).catch(error => console.error('qtin scheduled', error)));
  },
};
// FOOTER-TRAFFIC-GUARANTEE: public HTML from this route always carries footer visit stats.
export default withFooterTraffic(ekodiWorkerEntry);
