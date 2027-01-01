// MALL-SUBSCRIPTION-BILLING-SERVER-001 — 에코디몰 홈페이지 구독 정기결제(토스 자동결제·빌링) 서버.
//
// 운영 원칙(2026-12-23·12-31 운영자 결정)
// - 판매자: 에코디비즈 직접판매(홈페이지 구독 S1~S4). 가격은 정본 HOMEPAGE_PRICING에서만 읽는다(연납 = 월 × 10).
// - 결제 흐름: 카드 등록(빌링 인증) → 빌링키 발급 → 첫 결제 → 매 주기 같은 날 자동결제.
// - 결제 실패: 3일 간격으로 최대 3회 다시 시도, 그래도 실패하면 일시정지(삭제하지 않음).
// - 연납 갱신: 10일 전에 알림(알림 기록 생성). 요금 변경은 30일 전에 안내.
// - 해지: 언제든 가능, 다음 자동결제 중지. 환불은 남은 기간을 날짜로 계산(월납·연납 모두).
//   환불액 = 결제금액 × 남은 일수 ÷ 이용기간 전체 일수 − 이미 진행된 추가 작업 비용(원 미만 절사).
//
// 안전장치
// - 정기결제 상점 계약 전에는 테스트 시크릿 키(test_sk_)일 때만 동작한다.
//   라이브 키는 SUBSCRIPTION_LIVE_ENABLED=true 가 따로 켜져야만 쓴다(운영자 승인 사항).
// - 빌링키·휴대폰 번호는 AES-GCM으로 암호화해 저장하고, 관리 토큰은 해시만 저장한다.
// - 실제 환불 실행은 하지 않는다(REFUND 자동 실행 OFF 원칙). 해지 시 환불 예정액을 계산해 기록·안내만 한다.
import { HOMEPAGE_PRICING } from '../../../ekodibiz-homepage-service-page.js';

export const TOSS_API = 'https://api.tosspayments.com';
export const RETRY_INTERVAL_DAYS = 3;
export const MAX_RETRIES = 3;
export const RENEWAL_NOTICE_DAYS = 10;
const DAY = 86400000;
const KST_OFFSET = 9 * 3600000;
const truthy = v => ['1', 'true', 'yes', 'on'].includes(String(v ?? '').trim().toLowerCase());
const clean = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const nowIso = () => new Date().toISOString();
const fail = (code, message, status = 400) => Object.assign(new Error(message), { code, status });

// ── 상품·가격 ─────────────────────────────────────────────
export function subscriptionPlans() {
  return Object.fromEntries(Object.values(HOMEPAGE_PRICING.plans).map(p => [p.id, {
    id: p.id, name: `에코디 홈페이지 구독 ${String(p.name).startsWith(p.id) ? p.name : `${p.id} ${p.name}`}`, monthly: p.monthly, annual: p.monthly * 10,
  }]));
}
export function priceFor(planId, contract) {
  const plan = subscriptionPlans()[String(planId || '').toUpperCase()];
  if (!plan) throw fail('UNKNOWN_PLAN', '알 수 없는 구독 상품입니다.');
  if (!['monthly', 'annual'].includes(contract)) throw fail('UNKNOWN_CONTRACT', '결제 주기를 확인해 주세요.');
  return { plan, amount: contract === 'annual' ? plan.annual : plan.monthly };
}

// ── 결제 모드(테스트/라이브) ───────────────────────────────
export function billingMode(env) {
  const secret = clean(env?.TOSS_BILLING_SECRET_KEY, 200);
  if (/^test_sk_[A-Za-z0-9]+$/.test(secret)) return { mode: 'test', secret };
  if (/^live_sk_[A-Za-z0-9]+$/.test(secret) && truthy(env?.SUBSCRIPTION_LIVE_ENABLED)) return { mode: 'live', secret };
  return { mode: 'off', secret: '' };
}
export function subscriptionReadiness(env) {
  const m = billingMode(env);
  const missing = [];
  if (m.mode === 'off') missing.push(clean(env?.TOSS_BILLING_SECRET_KEY).startsWith('live_sk_') ? 'SUBSCRIPTION_LIVE_NOT_APPROVED' : 'TOSS_BILLING_SECRET_KEY');
  if (!clean(env?.SUBSCRIPTION_VAULT_KEY)) missing.push('SUBSCRIPTION_VAULT_KEY');
  return { ready: missing.length === 0, mode: m.mode, missing, retry: { intervalDays: RETRY_INTERVAL_DAYS, max: MAX_RETRIES }, renewalNoticeDays: RENEWAL_NOTICE_DAYS };
}

// ── 날짜 계산(한국 날짜 기준) ──────────────────────────────
const kstParts = iso => { const d = new Date(new Date(iso).getTime() + KST_OFFSET); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() }; };
const kstMidnightIso = (y, m, d) => new Date(Date.UTC(y, m, d) - KST_OFFSET).toISOString();
const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
/** 다음 결제일: 매월(또는 12개월 뒤) 같은 날. 그날이 없는 달은 말일. anchorDay 는 첫 결제일의 날짜. */
export function nextPeriodEnd(startIso, contract, anchorDay) {
  const { y, m } = kstParts(startIso);
  const add = contract === 'annual' ? 12 : 1;
  const ny = y + Math.floor((m + add) / 12), nm = (m + add) % 12;
  return kstMidnightIso(ny, nm, Math.min(anchorDay, daysInMonth(ny, nm)));
}
export function periodStartFor(nowIsoValue) { const { y, m, d } = kstParts(nowIsoValue); return kstMidnightIso(y, m, d); }

/** 남은 기간 날짜 계산 환불(원 미만 절사). started=false(홈페이지 공개 전)면 전액. */
export function refundQuote({ amount, periodStart, periodEnd, cancelAt, extraCost = 0, started = true }) {
  const paid = Math.max(0, Math.trunc(Number(amount) || 0));
  if (!started) return { refund: paid, totalDays: null, usedDays: 0, remainingDays: null, extraCost: 0, rule: 'before-start-full' };
  const total = Math.max(1, Math.round((Date.parse(periodEnd) - Date.parse(periodStart)) / DAY));
  const used = Math.min(total, Math.max(0, Math.ceil((Date.parse(cancelAt) - Date.parse(periodStart)) / DAY)));
  const remaining = total - used;
  const extra = Math.max(0, Math.trunc(Number(extraCost) || 0));
  const refund = Math.max(0, Math.floor(paid * remaining / total) - extra);
  return { refund, totalDays: total, usedDays: used, remainingDays: remaining, extraCost: extra, rule: 'remaining-days' };
}

// ── 암호화·토큰 ───────────────────────────────────────────
const enc = new TextEncoder();
const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function vaultKey(env) {
  const material = clean(env?.SUBSCRIPTION_VAULT_KEY, 400);
  if (!material) throw fail('VAULT_NOT_READY', '정기결제 보관 키가 준비되지 않았습니다.', 503);
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(`ekodi-subscription-aes-v1:${material}`));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function seal(env, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await vaultKey(env), enc.encode(String(value))));
  return `v1.${b64u(iv)}.${b64u(cipher)}`;
}
export async function unseal(env, sealed) {
  const [v, iv, data] = String(sealed || '').split('.');
  if (v !== 'v1' || !iv || !data) throw fail('VAULT_FORMAT', '보관 값 형식 오류', 500);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv) }, await vaultKey(env), unb64u(data)));
}
export async function sha256Hex(value) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(value))));
  return [...d].map(b => b.toString(16).padStart(2, '0')).join('');
}
const randomToken = () => b64u(crypto.getRandomValues(new Uint8Array(24)));
const newId = prefix => `${prefix}_${Date.now().toString(36)}${b64u(crypto.getRandomValues(new Uint8Array(6)))}`;

// ── 토스 빌링 API ─────────────────────────────────────────
async function toss(env, path, body, fetchImpl = fetch) {
  const { secret, mode } = billingMode(env);
  if (mode === 'off') throw fail('BILLING_DISABLED', '정기결제가 아직 열리지 않았습니다.', 503);
  const res = await fetchImpl(`${TOSS_API}${path}`, {
    method: 'POST',
    headers: { authorization: `Basic ${btoa(`${secret}:`)}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw fail(clean(data.code, 80) || `TOSS_${res.status}`, clean(data.message, 300) || '토스 결제 요청이 실패했습니다.', 402);
  return data;
}
const cardSummary = data => clean([data?.cardCompany || data?.card?.issuerCode, data?.card?.number || data?.cardNumber].filter(Boolean).join(' '), 60);

async function event(env, subscriptionId, kind, detail = {}) {
  await env.DB.prepare('INSERT INTO subscription_events (subscription_id,kind,detail_json,created_at) VALUES (?,?,?,?)')
    .bind(subscriptionId, kind, JSON.stringify(detail), nowIso()).run();
}

async function chargeOnce(env, sub, { attempt, periodStart, periodEnd, billingKey }, fetchImpl) {
  const orderId = `sub-${sub.id}-${periodStart.slice(0, 10).replace(/-/g, '')}-${attempt}`.slice(0, 64);
  const at = nowIso();
  const chargeId = newId('chg');
  const inserted = await env.DB.prepare(`INSERT OR IGNORE INTO subscription_charges (id,subscription_id,order_id,attempt,amount,period_start,period_end,status,requested_at)
    VALUES (?,?,?,?,?,?,?, 'pending', ?)`).bind(chargeId, sub.id, orderId, attempt, sub.amount, periodStart, periodEnd, at).run();
  if (!inserted?.meta?.changes) return { duplicate: true, orderId };
  try {
    const plan = subscriptionPlans()[sub.plan_id];
    const pay = await toss(env, `/v1/billing/${encodeURIComponent(billingKey)}`, {
      customerKey: sub.customer_key, amount: sub.amount, orderId,
      orderName: `${plan?.name || '에코디 홈페이지 구독'} (${sub.contract === 'annual' ? '연납' : '월납'})`,
      customerEmail: sub.buyer_email, customerName: sub.buyer_name || undefined,
    }, fetchImpl);
    const ok = pay?.status === 'DONE' && Number(pay?.totalAmount) === Number(sub.amount);
    await env.DB.prepare(`UPDATE subscription_charges SET status=?, payment_key=?, approved_at=?, error_code=? WHERE id=?`)
      .bind(ok ? 'paid' : 'failed', clean(pay?.paymentKey, 200) || null, ok ? (pay?.approvedAt || nowIso()) : null, ok ? null : 'AMOUNT_OR_STATUS_MISMATCH', chargeId).run();
    return { ok, orderId, paymentKey: pay?.paymentKey };
  } catch (e) {
    await env.DB.prepare('UPDATE subscription_charges SET status=?, error_code=?, error_message=? WHERE id=?')
      .bind('failed', clean(e.code, 80), clean(e.message, 300), chargeId).run();
    return { ok: false, orderId, error: e };
  }
}

// ── 1) 카드 등록 완료 → 빌링키 발급 → 첫 결제 ──────────────
export async function confirmSubscription(env, body, { fetchImpl = fetch, now = nowIso() } = {}) {
  const ready = subscriptionReadiness(env);
  if (!ready.ready) throw fail('BILLING_NOT_READY', '정기결제가 아직 준비되지 않았습니다.', 503);
  const authKey = clean(body?.authKey, 300), customerKey = clean(body?.customerKey, 60);
  if (!authKey || !/^ekodi-sub-[A-Za-z0-9-]{8,48}$/.test(customerKey)) throw fail('INVALID_AUTH', '카드 등록 정보를 확인할 수 없습니다.');
  const contract = clean(body?.contract, 10);
  const { plan, amount } = priceFor(body?.plan, contract);
  const buyer = body?.buyer || {};
  const email = clean(buyer.email, 120).toLowerCase(), name = clean(buyer.name, 40), phone = clean(buyer.phone, 20).replace(/[^0-9]/g, '');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name || phone.length < 10) throw fail('INVALID_BUYER', '주문자 정보를 확인해 주세요.');
  if (body?.agreeBilling !== true || body?.agreeRefund !== true) throw fail('CONSENT_REQUIRED', '자동결제·환불 규정 동의가 필요합니다.');

  const existing = await env.DB.prepare('SELECT id,status,amount,next_charge_at,mode FROM subscriptions WHERE customer_key=?').bind(customerKey).first();
  if (existing) return { duplicate: true, subscriptionId: existing.id, status: existing.status, amount: existing.amount, nextChargeAt: existing.next_charge_at, mode: existing.mode };

  const issued = await toss(env, '/v1/billing/authorizations/issue', { authKey, customerKey }, fetchImpl);
  const billingKey = clean(issued?.billingKey, 200);
  if (!billingKey) throw fail('NO_BILLING_KEY', '카드 등록 결과를 받지 못했습니다.', 402);

  const id = newId('sub');
  const token = randomToken();
  const start = periodStartFor(now);
  const anchorDay = kstParts(now).d;
  const end = nextPeriodEnd(start, contract, anchorDay);
  const mode = billingMode(env).mode;
  await env.DB.prepare(`INSERT INTO subscriptions (id,plan_id,contract,amount,status,mode,customer_key,billing_key_enc,card_summary,buyer_name,buyer_email,buyer_phone_enc,
      manage_token_hash,billing_anchor_day,current_period_start,current_period_end,next_charge_at,retry_count,created_at,updated_at)
      VALUES (?,?,?,?, 'pending', ?,?,?,?,?,?,?,?,?,?,?,NULL,0,?,?)`)
    .bind(id, plan.id, contract, amount, mode, customerKey, await seal(env, billingKey), cardSummary(issued), name, email, await seal(env, phone),
      await sha256Hex(token), anchorDay, start, end, now, now).run();
  await event(env, id, 'billing_key_issued', { mode, card: cardSummary(issued) });

  const sub = { id, plan_id: plan.id, contract, amount, customer_key: customerKey, buyer_email: email, buyer_name: name };
  const first = await chargeOnce(env, sub, { attempt: 0, periodStart: start, periodEnd: end, billingKey }, fetchImpl);
  if (!first.ok) {
    await env.DB.prepare(`UPDATE subscriptions SET status='canceled', canceled_at=?, cancel_reason='first_payment_failed', updated_at=? WHERE id=?`).bind(now, now, id).run();
    await event(env, id, 'first_payment_failed', { code: first.error?.code || 'FAILED' });
    throw fail(first.error?.code || 'FIRST_PAYMENT_FAILED', first.error?.message || '첫 결제가 완료되지 않았습니다. 청구된 금액은 없습니다.', 402);
  }
  await env.DB.prepare(`UPDATE subscriptions SET status='active', next_charge_at=?, updated_at=? WHERE id=?`).bind(end, now, id).run();
  await event(env, id, 'first_payment_paid', { amount, orderId: first.orderId });
  return { subscriptionId: id, manageToken: token, status: 'active', plan: plan.name, contract, amount, periodStart: start, nextChargeAt: end, mode };
}

// ── 2) 관리(조회·해지) ────────────────────────────────────
async function byToken(env, token) {
  const t = clean(token, 80);
  if (t.length < 20) throw fail('INVALID_TOKEN', '관리 링크가 올바르지 않습니다.', 404);
  const sub = await env.DB.prepare('SELECT * FROM subscriptions WHERE manage_token_hash=?').bind(await sha256Hex(t)).first();
  if (!sub) throw fail('NOT_FOUND', '구독을 찾을 수 없습니다.', 404);
  return sub;
}
const publicView = (sub, quote) => ({
  subscriptionId: sub.id, plan: subscriptionPlans()[sub.plan_id]?.name || sub.plan_id, contract: sub.contract, amount: sub.amount,
  status: sub.status, mode: sub.mode, card: sub.card_summary || '', periodStart: sub.current_period_start, periodEnd: sub.current_period_end,
  nextChargeAt: sub.next_charge_at, retryCount: sub.retry_count, canceledAt: sub.canceled_at, refundQuote: quote || null,
});
export async function viewSubscription(env, token, { now = nowIso() } = {}) {
  const sub = await byToken(env, token);
  let quote = sub.status === 'active' || sub.status === 'past_due'
    ? refundQuote({ amount: sub.amount, periodStart: sub.current_period_start, periodEnd: sub.current_period_end, cancelAt: now, started: true }) : null;
  let refundLocked = false;
  if (sub.status === 'canceled') {
    // MALL-SUB-MANAGE-002: 해지 후에도 해지 시점에 확정한 환불 예정액을 그대로 보여 준다(다시 계산하지 않음).
    const row = await env.DB.prepare("SELECT detail_json FROM subscription_events WHERE subscription_id=? AND kind='canceled' ORDER BY id DESC LIMIT 1").bind(sub.id).first().catch(() => null);
    try { quote = JSON.parse(row?.detail_json || '{}').refundQuote || null; } catch { quote = null; }
    refundLocked = Boolean(quote);
  }
  return { ...publicView(sub, quote), refundLocked };
}
export async function cancelSubscription(env, body, { now = nowIso() } = {}) {
  const sub = await byToken(env, body?.token);
  if (sub.status === 'canceled') return { ...publicView(sub, null), alreadyCanceled: true };
  const quote = refundQuote({ amount: sub.amount, periodStart: sub.current_period_start, periodEnd: sub.current_period_end, cancelAt: now, started: true });
  await env.DB.prepare(`UPDATE subscriptions SET status='canceled', next_charge_at=NULL, next_retry_at=NULL, canceled_at=?, cancel_reason=?, updated_at=? WHERE id=?`)
    .bind(now, clean(body?.reason, 200) || 'customer_request', now, sub.id).run();
  await event(env, sub.id, 'canceled', { refundQuote: quote, refundExecution: 'manual_review' });
  return { ...publicView({ ...sub, status: 'canceled', next_charge_at: null, canceled_at: now }, quote), refundExecution: 'manual_review' };
}

// ── 3) 예약 실행: 정기결제·재시도·갱신 알림 ─────────────────
export async function runSubscriptionBilling(env, { now = nowIso(), fetchImpl = fetch, limit = 25 } = {}) {
  const summary = { charged: 0, failed: 0, suspended: 0, notices: 0, skipped: null };
  if (!env?.DB) return { ...summary, skipped: 'NO_DB' };
  if (!subscriptionReadiness(env).ready) return { ...summary, skipped: 'NOT_READY' };
  const due = (await env.DB.prepare(`SELECT * FROM subscriptions WHERE mode=? AND (
      (status='active' AND next_charge_at IS NOT NULL AND next_charge_at<=?) OR (status='past_due' AND next_retry_at IS NOT NULL AND next_retry_at<=?))
      ORDER BY COALESCE(next_retry_at,next_charge_at) LIMIT ?`).bind(billingMode(env).mode, now, now, limit).all()).results || [];
  for (const sub of due) {
    const periodStart = sub.status === 'past_due' ? sub.current_period_end : sub.next_charge_at;
    const periodEnd = nextPeriodEnd(periodStart, sub.contract, sub.billing_anchor_day);
    // 시도 번호: 정기결제 1회차 = 1, 재시도 n회차 = n + 1 (주문번호 중복 방지).
    const attempt = sub.status === 'past_due' ? Number(sub.retry_count) + 2 : 1;
    const res = await chargeOnce(env, sub, { attempt, periodStart, periodEnd, billingKey: await unseal(env, sub.billing_key_enc) }, fetchImpl);
    if (res.duplicate) continue;
    if (res.ok) {
      summary.charged++;
      await env.DB.prepare(`UPDATE subscriptions SET status='active', current_period_start=?, current_period_end=?, next_charge_at=?, retry_count=0, next_retry_at=NULL, updated_at=? WHERE id=?`)
        .bind(periodStart, periodEnd, periodEnd, now, sub.id).run();
      await event(env, sub.id, 'renewal_paid', { orderId: res.orderId, amount: sub.amount });
      continue;
    }
    summary.failed++;
    const retries = sub.status === 'past_due' ? Number(sub.retry_count) + 1 : 0;
    if (retries >= MAX_RETRIES) {
      summary.suspended++;
      await env.DB.prepare(`UPDATE subscriptions SET status='suspended', next_retry_at=NULL, next_charge_at=NULL, retry_count=?, updated_at=? WHERE id=?`).bind(retries, now, sub.id).run();
      await event(env, sub.id, 'suspended_after_retries', { retries, code: res.error?.code });
    } else {
      const nextRetry = new Date(Date.parse(now) + RETRY_INTERVAL_DAYS * DAY).toISOString();
      await env.DB.prepare(`UPDATE subscriptions SET status='past_due', current_period_end=?, retry_count=?, next_retry_at=?, updated_at=? WHERE id=?`)
        .bind(periodStart, retries, nextRetry, now, sub.id).run();
      await event(env, sub.id, 'payment_failed_retry_scheduled', { retry: retries + 1, of: MAX_RETRIES, nextRetry, code: res.error?.code });
    }
  }
  // 연납 갱신 10일 전 알림(한 번만). 고객 발송 채널 연결 전까지는 알림 기록을 남겨 운영자가 확인한다.
  const noticeBefore = new Date(Date.parse(now) + RENEWAL_NOTICE_DAYS * DAY).toISOString();
  const notices = (await env.DB.prepare(`SELECT id,next_charge_at,amount,buyer_email FROM subscriptions WHERE status='active' AND contract='annual'
      AND next_charge_at IS NOT NULL AND next_charge_at<=? AND (renewal_notice_sent_for IS NULL OR renewal_notice_sent_for<>next_charge_at) LIMIT ?`).bind(noticeBefore, limit).all()).results || [];
  for (const n of notices) {
    await env.DB.prepare('UPDATE subscriptions SET renewal_notice_sent_for=?, updated_at=? WHERE id=?').bind(n.next_charge_at, now, n.id).run();
    await event(env, n.id, 'renewal_notice_due', { nextChargeAt: n.next_charge_at, amount: n.amount, channel: 'operator_queue' });
    summary.notices++;
  }
  return summary;
}

// ── HTTP 라우팅 ───────────────────────────────────────────
export async function handleSubscriptionRequest(request, env, { fetchImpl = fetch } = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api(?=\/subscriptions)/, '');
  if (!path.startsWith('/subscriptions')) return null;
  try {
    if (path === '/subscriptions/readiness' && request.method === 'GET') return { status: 200, body: subscriptionReadiness(env) };
    if (path === '/subscriptions/plans' && request.method === 'GET') return { status: 200, body: { plans: subscriptionPlans() } };
    if (!env?.DB) throw fail('NO_DB', '저장소가 준비되지 않았습니다.', 503);
    if (path === '/subscriptions/confirm' && request.method === 'POST') return { status: 200, body: await confirmSubscription(env, await request.json().catch(() => ({})), { fetchImpl }) };
    if (path === '/subscriptions/manage' && request.method === 'GET') return { status: 200, body: await viewSubscription(env, url.searchParams.get('token')) };
    if (path === '/subscriptions/cancel' && request.method === 'POST') return { status: 200, body: await cancelSubscription(env, await request.json().catch(() => ({}))) };
    return { status: 405, body: { error: 'Method not allowed' } };
  } catch (e) {
    return { status: e.status || 500, body: { error: e.message || '처리하지 못했습니다.', code: e.code || 'ERROR' } };
  }
}
