// EKODIPAY-BILLING-ENGINE-001 — 구독 자동결제(빌링) 엔진 (2026-12-13, 이슈 #12046 3단계).
//
// 무엇을 하는가
//  • 카드 등록(authKey → 빌링키 발급), 정기결제 승인, 결제 실패 재시도, 해지, 자동갱신 사전 안내, 일할 환불 계산,
//    결제 결과 불확실 시 재조회, 같은 구독의 동시 결제 방지(리스)를 한 모듈에서 판정한다.
//  • 구독 결제는 'billing' 상점(EKODIPAY-CATEGORY-001)으로만 한다. 무형 일반결제(digital)·실물(q_ekodib62hb) 상점은 쓰지 않는다.
//  • 토스 승인 증빙(approved: true) 전에는 test 키 샌드박스에서만 동작한다(categoryReadiness 가 live 를 막는다).
//
// 토스 API (공식 레퍼런스 docs.tosspayments.com/reference, 2026-12-12 확인)
//  • 빌링키 발급: POST /v1/billing/authorizations/issue  { authKey, customerKey }
//  • 자동결제 승인: POST /v1/billing/{billingKey}         { customerKey, amount, orderId, orderName }
//  • customerKey 22~255자 [A-Za-z0-9-_=.@], 추측 불가능한 무작위 값(UUID 등). 이메일·회원번호 사용 금지.
//  • orderId 6~64자 [A-Za-z0-9-_=]. 승인 응답은 최대 60초 → 타임아웃 60초 이상.
//  • 토스는 결제 일정(스케줄)을 대신 돌려 주지 않는다 → 이 엔진의 planCharge 가 일정을 판정한다.
//  • 빌링키는 발급 후 다시 조회할 수 없다 → 암호화해 보관(평문 저장 금지).
//
// 원칙 (지시서 7·12장)
//  • 명시적 자동결제 동의(동의 시각·약관 버전) 없으면 결제하지 않는다. 무료체험 종료 후 전환도 동의가 있어야 한다.
//  • 해지 효력일 이후에는 결제하지 않는다. 실제 승인(DONE·금액 일치) 확인 전에는 유료 권한을 주지 않는다.
//  • 결과가 불확실(타임아웃·네트워크)하면 같은 주문번호를 재조회한 뒤에만 다음 시도를 한다(이중결제 방지).
import { categoryReadiness, tossRequest, TossError } from './ekodipay-core.js';

export const BILLING_PROFILE = 'billing';
export const BILLING_TIMEOUT_MS = 65_000;
export const RETRY_DELAYS_DAYS = Object.freeze([1, 3, 5]); // 실패 후 1·3·5일 뒤 재시도, 그 뒤 만료
export const RENEWAL_NOTICE_DAYS = 7;
export const LEASE_MS = 120_000;
export const SUB_STATES = Object.freeze({ trialing: '무료 체험', active: '이용 중', past_due: '결제 실패(재시도 중)', canceled: '해지됨', expired: '만료' });
const CUSTOMER_KEY = /^[A-Za-z0-9\-_=.@]{22,255}$/;
const ORDER_ID = /^[A-Za-z0-9\-_=]{6,64}$/;
const DAY = 86_400_000;

const fail = (code, message, status = 400) => Object.assign(new Error(message), { code, status });
const iso = t => new Date(t).toISOString();
const ms = v => { const t = Date.parse(String(v || '')); return Number.isFinite(t) ? t : NaN; };

/** 추측 불가능한 customerKey (UUID 2개, 72자). 회원 ID·이메일과 무관. */
export function newCustomerKey(rand = () => crypto.randomUUID()) {
  const key = `ekc_${rand()}${rand()}`.replace(/[^A-Za-z0-9\-_]/g, '');
  if (!CUSTOMER_KEY.test(key)) throw fail('CUSTOMER_KEY_INVALID', '고객 키를 만들지 못했습니다.', 500);
  return key;
}

/** 구독 결제를 열 수 있는가: billing 상점 판정 그대로. live 는 승인 증빙이 있어야 true. */
export function billingReadiness(env) {
  const r = categoryReadiness(env, 'billing');
  return { ready: r.ready, live: r.live, sandbox: r.sandbox, mode: r.mode, profile: r.profile, approved: r.approved, contract: r.contract, missing: [...r.missing] };
}
function requireReady(env) {
  const r = billingReadiness(env);
  if (!r.ready) throw fail('BILLING_NOT_READY', `구독 자동결제 상점이 준비되지 않았습니다: ${r.missing.join(', ')}`, 503);
  return r;
}

// ---------- 빌링키 암호화 보관 (AES-GCM, 키: EKODIPAY_BILLING_KEY_SECRET) ----------
async function aesKey(env) {
  const secret = String(env?.EKODIPAY_BILLING_KEY_SECRET || '');
  if (secret.length < 32) throw fail('BILLING_KEY_SECRET_MISSING', '빌링키 보관용 암호 설정이 없습니다(32자 이상 필요).', 503);
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function sealBillingKey(env, billingKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env), new TextEncoder().encode(String(billingKey)));
  return `v1.${b64(iv)}.${b64(ct)}`;
}
export async function openBillingKey(env, sealed) {
  const [v, iv, ct] = String(sealed || '').split('.');
  if (v !== 'v1' || !iv || !ct) throw fail('BILLING_KEY_SEALED_INVALID', '보관된 결제수단 정보를 읽을 수 없습니다.', 500);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aesKey(env), unb64(ct));
  return new TextDecoder().decode(pt);
}

// ---------- 카드 등록 ----------
/** 결제창(requestBillingAuth) 성공 후 authKey 로 빌링키를 발급하고, 암호화된 값만 돌려준다. */
export async function issueBillingKey(env, { authKey, customerKey }, { toss = tossRequest } = {}) {
  requireReady(env);
  const a = String(authKey || '');
  if (!a || a.length > 300) throw fail('AUTH_KEY_INVALID', '카드 등록 인증 정보가 올바르지 않습니다.');
  if (!CUSTOMER_KEY.test(String(customerKey || ''))) throw fail('CUSTOMER_KEY_INVALID', '고객 키가 올바르지 않습니다.');
  const out = await toss(env, BILLING_PROFILE, '/v1/billing/authorizations/issue', { method: 'POST', body: { authKey: a, customerKey }, timeoutMs: BILLING_TIMEOUT_MS });
  if (!out?.billingKey || out.customerKey !== customerKey) throw fail('BILLING_KEY_MISMATCH', '카드 등록 결과가 요청과 맞지 않습니다.', 502);
  return { billingKeySealed: await sealBillingKey(env, out.billingKey), customerKey, card: { company: String(out.cardCompany || out.card?.issuerCode || ''), number: String(out.cardNumber || out.card?.number || '').slice(-8) }, authenticatedAt: String(out.authenticatedAt || '') };
}

// ---------- 일정 판정 ----------
/** 이 구독을 지금 결제해도 되는가. 결제하지 않는 이유를 코드로 돌려준다(감사·안내용). */
export function planCharge(sub, now = Date.now()) {
  const t = typeof now === 'number' ? now : ms(now);
  if (!sub) return { due: false, reason: 'no-subscription' };
  if (!sub.consentAt || !sub.consentVersion) return { due: false, reason: 'auto-pay-consent-missing' };
  if (!sub.billingKeySealed || !sub.customerKey) return { due: false, reason: 'payment-method-missing' };
  if (sub.status === 'expired') return { due: false, reason: 'expired' };
  const cancelAt = ms(sub.cancelAt);
  const periodEnd = ms(sub.currentPeriodEnd);
  if (Number.isFinite(cancelAt) && (sub.status === 'canceled' || cancelAt <= Math.max(t, Number.isFinite(periodEnd) ? periodEnd : t))) return { due: false, reason: 'canceled' };
  if (sub.status === 'trialing' && !sub.trialConversionConsentAt) return { due: false, reason: 'trial-conversion-consent-missing' };
  if (!(Number(sub.amount) > 0) || !Number.isInteger(Number(sub.amount))) return { due: false, reason: 'amount-invalid' };
  if (sub.pendingOrderId) return { due: false, reason: 'previous-result-uncertain' };
  const next = ms(sub.status === 'past_due' ? sub.nextRetryAt : sub.nextBillingAt);
  if (!Number.isFinite(next)) return { due: false, reason: 'schedule-missing' };
  if (next > t) return { due: false, reason: 'not-yet' };
  return { due: true, reason: sub.status === 'past_due' ? 'retry' : 'renewal', attempt: Number(sub.failedAttempts || 0) + 1 };
}

/** 결제 주문번호: 같은 구독·같은 기간·같은 시도 = 같은 번호(멱등). 'mbilling' 태그로 원래 상점을 보존한다. */
export function billingOrderId(sub, attempt = 1) {
  const id = `SUB-mbilling-${String(sub.id).replace(/[^A-Za-z0-9]/g, '').slice(0, 16)}-${String(sub.nextBillingAt || '').slice(0, 10).replace(/-/g, '')}-a${attempt}`;
  if (!ORDER_ID.test(id)) throw fail('ORDER_ID_INVALID', '결제 주문번호를 만들지 못했습니다.', 500);
  return id;
}

const addMonths = (t, n) => { const d = new Date(t); const day = d.getUTCDate(); d.setUTCMonth(d.getUTCMonth() + n); if (d.getUTCDate() < day) d.setUTCDate(0); return d.getTime(); };
export function nextPeriod(sub, from) {
  const start = Number.isFinite(from) ? from : ms(sub.nextBillingAt);
  const end = sub.interval === 'year' ? addMonths(start, 12) : addMonths(start, 1);
  return { start, end };
}

// ---------- 결제 실행 ----------
/**
 * 정기결제 1회. 반환 { outcome, patch, attempt } — patch 는 구독 레코드에 반영할 변경분(호출자가 저장).
 * outcome: 'paid' | 'failed' | 'expired' | 'uncertain' | 'skipped'
 * 유료 권한(entitlementUntil)은 'paid'(토스 DONE + 금액 일치)에서만 늘어난다.
 */
export async function chargeSubscription(env, sub, { toss = tossRequest, now = Date.now() } = {}) {
  const plan = planCharge(sub, now);
  if (!plan.due) return { outcome: 'skipped', reason: plan.reason, patch: {} };
  requireReady(env);
  const orderId = billingOrderId(sub, plan.attempt);
  const amount = Number(sub.amount);
  const billingKey = await openBillingKey(env, sub.billingKeySealed);
  try {
    const p = await toss(env, BILLING_PROFILE, `/v1/billing/${encodeURIComponent(billingKey)}`, {
      method: 'POST', idempotencyKey: orderId, timeoutMs: BILLING_TIMEOUT_MS,
      body: { customerKey: sub.customerKey, amount, orderId, orderName: String(sub.orderName || '에코디 구독').slice(0, 100) },
    });
    return settle(sub, p, { orderId, amount, now, attempt: plan.attempt });
  } catch (e) {
    if (e instanceof TossError && (e.code === 'TOSS_TIMEOUT' || e.code === 'TOSS_NETWORK' || e.status >= 500)) {
      // 결과를 모른다: 권한·재시도 일정을 바꾸지 않고, 같은 주문번호를 재조회할 때까지 다음 결제를 막는다.
      return { outcome: 'uncertain', orderId, attempt: plan.attempt, patch: { pendingOrderId: orderId } };
    }
    return failed(sub, { orderId, now, attempt: plan.attempt, code: e?.code || 'BILLING_FAILED' });
  }
}

function settle(sub, p, { orderId, amount, now, attempt }) {
  if (p?.status !== 'DONE' || p.orderId !== orderId || Number(p.totalAmount) !== amount) {
    return failed(sub, { orderId, now, attempt, code: 'PAYMENT_NOT_CONFIRMED' });
  }
  const { start, end } = nextPeriod(sub);
  return { outcome: 'paid', orderId, attempt, paymentKey: String(p.paymentKey || ''), patch: {
    status: 'active', failedAttempts: 0, nextRetryAt: null, pendingOrderId: null,
    currentPeriodStart: iso(start), currentPeriodEnd: iso(end), nextBillingAt: iso(end), entitlementUntil: iso(end),
    lastPaidAt: iso(typeof now === 'number' ? now : ms(now)), lastOrderId: orderId,
  } };
}

function failed(sub, { orderId, now, attempt, code }) {
  const t = typeof now === 'number' ? now : ms(now);
  const delay = RETRY_DELAYS_DAYS[attempt - 1];
  if (delay === undefined) {
    // 재시도 모두 실패 → 만료. 이미 받은 기간(entitlementUntil)까지만 이용, 더 이상 결제 시도 없음.
    return { outcome: 'expired', orderId, attempt, code, patch: { status: 'expired', failedAttempts: attempt, nextRetryAt: null, pendingOrderId: null } };
  }
  return { outcome: 'failed', orderId, attempt, code, patch: { status: 'past_due', failedAttempts: attempt, nextRetryAt: iso(t + delay * DAY), pendingOrderId: null } };
}

/** 불확실 결과 재조회: GET /v1/payments/orders/{orderId}. 결제 완료면 'paid', 없거나 실패면 실패 처리. */
export async function resolveUncertain(env, sub, { toss = tossRequest, now = Date.now() } = {}) {
  const orderId = sub?.pendingOrderId;
  if (!orderId) return { outcome: 'skipped', reason: 'nothing-pending', patch: {} };
  const attempt = Number(/-a(\d+)$/.exec(orderId)?.[1] || 1);
  try {
    const p = await toss(env, BILLING_PROFILE, `/v1/payments/orders/${encodeURIComponent(orderId)}`, { timeoutMs: BILLING_TIMEOUT_MS });
    return settle({ ...sub, pendingOrderId: null }, p, { orderId, amount: Number(sub.amount), now, attempt });
  } catch (e) {
    if (e instanceof TossError && e.status === 404) return failed(sub, { orderId, now, attempt, code: 'ORDER_NOT_FOUND' });
    return { outcome: 'uncertain', orderId, attempt, patch: {} }; // 아직 확인 불가: 그대로 막아 둔다
  }
}

// ---------- 해지·안내·환불 ----------
/** 해지: 기본은 이번 기간 끝에 효력(남은 기간 이용, 다음 결제 없음). immediate=true 면 지금 효력 + 권한 회수. */
export function cancelSubscription(sub, { now = Date.now(), immediate = false } = {}) {
  const t = typeof now === 'number' ? now : ms(now);
  const end = ms(sub.currentPeriodEnd);
  const at = immediate || !Number.isFinite(end) || end <= t ? t : end;
  return { cancelAt: iso(at), status: at <= t ? 'canceled' : sub.status, nextRetryAt: null, ...(at <= t ? { entitlementUntil: iso(t) } : {}) };
}

/** 자동갱신 사전 안내가 필요한가(결제 7일 전 1회). 무료체험은 전환 결제 7일 전. */
export function renewalNoticeDue(sub, now = Date.now(), days = RENEWAL_NOTICE_DAYS) {
  const t = typeof now === 'number' ? now : ms(now);
  const next = ms(sub?.nextBillingAt);
  if (!Number.isFinite(next) || sub.status === 'canceled' || sub.status === 'expired' || ms(sub.cancelAt) <= next) return false;
  if (sub.lastNoticeFor === sub.nextBillingAt) return false;
  return next - t <= days * DAY && next > t;
}

/** 일할 환불액(원 단위 내림): 남은 일수 / 기간 일수 × 결제액. 정책 확정 전 계산값이며 실제 환불은 별도 승인 경로. */
export function proratedRefund({ amount, periodStart, periodEnd, at }) {
  const s = ms(periodStart), e = ms(periodEnd), t = ms(at);
  const a = Number(amount);
  if (![s, e, t].every(Number.isFinite) || e <= s || !(a > 0)) return 0;
  if (t <= s) return Math.trunc(a);
  if (t >= e) return 0;
  const totalDays = Math.round((e - s) / DAY), leftDays = Math.floor((e - t) / DAY);
  return Math.floor(a * leftDays / totalDays);
}

/** 유료 권한: 실제 결제로 늘어난 entitlementUntil 이 지나지 않았을 때만. */
export function hasEntitlement(sub, now = Date.now()) {
  const t = typeof now === 'number' ? now : ms(now);
  return Number.isFinite(ms(sub?.entitlementUntil)) && ms(sub.entitlementUntil) > t;
}

// ---------- 동시 실행 방지 (D1) ----------
export const BILLING_SCHEMA = `
CREATE TABLE IF NOT EXISTS ekodipay_subscriptions (
  id TEXT PRIMARY KEY, site TEXT NOT NULL, plan TEXT NOT NULL, interval TEXT NOT NULL DEFAULT 'month', amount INTEGER NOT NULL,
  order_name TEXT NOT NULL, owner_ref TEXT NOT NULL, customer_key TEXT NOT NULL UNIQUE, billing_key_sealed TEXT,
  card_company TEXT, card_number TEXT, consent_at TEXT, consent_version TEXT, trial_conversion_consent_at TEXT,
  status TEXT NOT NULL DEFAULT 'trialing', current_period_start TEXT, current_period_end TEXT, next_billing_at TEXT,
  next_retry_at TEXT, failed_attempts INTEGER NOT NULL DEFAULT 0, pending_order_id TEXT, cancel_at TEXT, entitlement_until TEXT,
  last_paid_at TEXT, last_order_id TEXT, last_notice_for TEXT, lease_until INTEGER, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ekodipay_billing_attempts (
  order_id TEXT PRIMARY KEY, subscription_id TEXT NOT NULL, attempt INTEGER NOT NULL, amount INTEGER NOT NULL,
  outcome TEXT NOT NULL, code TEXT, payment_key TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ekodipay_subscriptions_due ON ekodipay_subscriptions(status, next_billing_at);`;

/** 리스 획득: 다른 실행(갱신·해지)이 이 구독을 잡고 있으면 false. 조건부 UPDATE 1건으로 원자적. */
export async function acquireLease(db, id, now = Date.now(), leaseMs = LEASE_MS) {
  const r = await db.prepare('UPDATE ekodipay_subscriptions SET lease_until=? WHERE id=? AND (lease_until IS NULL OR lease_until<?)').bind(now + leaseMs, id, now).run();
  return Number(r?.meta?.changes || 0) === 1;
}
export async function releaseLease(db, id) {
  await db.prepare('UPDATE ekodipay_subscriptions SET lease_until=NULL WHERE id=?').bind(id).run();
}
