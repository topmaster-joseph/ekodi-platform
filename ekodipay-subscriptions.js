// EKODIPAY-SUBSCRIPTIONS-001 — 에코디페이 구독 서비스 (2026-12-13, 이슈 #12046 4단계).
// 주소: https://ekodi.kr/ekodipay/link/subscribe (나의 구독·구독 시작), API: /ekodipay/link/api/sub/*
//
// 흐름: 요금제 선택 → 자동결제 동의(약관 버전·시각 기록, 체험 후 전환 동의 별도) → 토스 카드 등록창(requestBillingAuth)
//      → 성공 주소에서 빌링키 발급(암호화 보관) → 체험이면 체험 시작 / 아니면 첫 결제 즉시 → 결제 확인 후에만 이용 권한
//      → 매일 12:00 KST 스케줄: 갱신 7일 전 안내 기록, 안내 3일 경과 후 갱신 결제, 실패 1·3·5일 재시도, 불확실 재조회, 해지 효력 처리
//
// 안전 원칙: billing 상점(EKODIPAY-CATEGORY-001)만. 승인 증빙 전에는 test 키 샌드박스에서만 열린다(운영은 지금 닫힘).
// 가격은 최고관리자가 등록한 요금제만(가상 가격 금지). 사이트 간 정보 차단: 회원은 자기 구독만, 운영자만 전체.
import * as billing from './ekodipay-billing.js';
import { ekodiMember, linkOperator, linkKit, LINK_BASE } from './ekodipay-link.js';
import { merchantKeys } from './ekodipay-core.js';
import { renderTerms, reviewOverview, saveReviewItem, TERMS_PATH } from './ekodipay-review.js';
import { activeEntitlements } from './ai-control-subscription-entitlement.js';
import { catalogOverview } from './ekodipay-catalog.js';
import { PRICEBOOK_PLANS, PRICEBOOK_ONE_TIME, PRICEBOOK_VERSION } from './ekodipay-pricebook.js';

const { ORIGIN, clean, esc, nonce, json, html, page, sameOrigin, body, audit } = linkKit;
export const SUB_PAGE = `${LINK_BASE}/subscribe`;
const API = `${LINK_BASE}/api/sub`;
export const TERMS_VERSION = 'v2026-12';
const DAY = 86_400_000;
const NOTICE_MIN_AGE_MS = 3 * DAY;
export const MAX_INCOMPLETE_PER_DAY = 5;
export const SUB_SITES = Object.freeze({
  homepage: '에코디 홈페이지 제작', church: '교회 홈페이지 서비스', ai: '에코디AI', office: '에코디오피스', marketing: '에코디마케팅AI',
  edu: '에코디교육', biz: '에코디비즈', studio: '맞춤형 디자인·기능 스튜디오', other: '기타',
});
const iso = t => new Date(t).toISOString();
const ID = /^[a-z0-9][a-z0-9-]{2,40}$/;

// ---------- 행 ↔ 엔진 객체 ----------
const COLS = { id: 'id', site: 'site', plan: 'plan', interval: 'interval', amount: 'amount', orderName: 'order_name', ownerRef: 'owner_ref', ownerEmail: 'owner_email',
  customerKey: 'customer_key', billingKeySealed: 'billing_key_sealed', cardCompany: 'card_company', cardNumber: 'card_number', consentAt: 'consent_at',
  consentVersion: 'consent_version', trialConversionConsentAt: 'trial_conversion_consent_at', status: 'status', currentPeriodStart: 'current_period_start',
  currentPeriodEnd: 'current_period_end', nextBillingAt: 'next_billing_at', nextRetryAt: 'next_retry_at', failedAttempts: 'failed_attempts',
  pendingOrderId: 'pending_order_id', cancelAt: 'cancel_at', entitlementUntil: 'entitlement_until', lastPaidAt: 'last_paid_at', lastOrderId: 'last_order_id',
  lastNoticeFor: 'last_notice_for', createdAt: 'created_at', updatedAt: 'updated_at' };
export const toSub = row => row ? Object.fromEntries(Object.entries(COLS).map(([k, c]) => [k, row[c] ?? null])) : null;
async function patchSub(db, id, patch, now) {
  const keys = Object.keys(patch).filter(k => COLS[k] && k !== 'id');
  if (!keys.length) return;
  await db.prepare(`UPDATE ekodipay_subscriptions SET ${keys.map(k => `${COLS[k]}=?`).join(', ')}, updated_at=? WHERE id=?`)
    .bind(...keys.map(k => patch[k]), iso(now), id).run();
}
/** 회원에게 보여 줄 구독(빌링키·고객키 비노출). */
function publicSub(s, now) {
  return { id: s.id, site: s.site, siteName: SUB_SITES[s.site] || s.site, plan: s.plan, name: s.orderName, amount: s.amount, interval: s.interval,
    status: s.status, statusLabel: billing.SUB_STATES[s.status] || s.status, card: s.cardNumber ? `${s.cardCompany || '카드'} ${s.cardNumber}` : '',
    currentPeriodEnd: s.currentPeriodEnd, nextBillingAt: s.cancelAt ? null : s.nextBillingAt, cancelAt: s.cancelAt, entitled: billing.hasEntitlement(s, now),
    entitlementUntil: s.entitlementUntil, consentAt: s.consentAt, failedAttempts: s.failedAttempts };
}

// ---------- 고객 안내 (EKODIPAY-CUSTOMER-NOTICE-001) ----------
/** 연결 Gmail로 고객에게 안내. 성공하면 'email', 아니면 'in-app'(나의 구독 화면 기록만). 실패해도 흐름은 막지 않는다. */
export async function notifyCustomer(env, s, kind, { date, amount } = {}) {
  if (!s?.ownerEmail || typeof env?.OPERATOR_NOTIFY?.customerNotice !== 'function') return { channel: 'in-app', code: 'NO_CHANNEL' };
  try {
    const r = await env.OPERATOR_NOTIFY.customerNotice({ source: 'ekodipay', kind, to: s.ownerEmail, planName: s.orderName, amount: Number(amount ?? s.amount),
      date: date || s.nextBillingAt || new Date().toISOString(), link: `${ORIGIN}${SUB_PAGE}` });
    return r?.ok ? { channel: 'email' } : { channel: 'in-app', code: String(r?.code || 'SEND_FAILED') };
  } catch { return { channel: 'in-app', code: 'SEND_FAILED' }; }
}

// ---------- 요금제 ----------
export async function listPlans(env, { includeInactive = false } = {}) {
  // EKODIPAY-PRICEBOOK-001: 기본 가격표 + 구독관리에서 저장한 값(같은 코드면 DB 우선, 판매중지도 DB 우선).
  const r = await env.DB.prepare('SELECT * FROM ekodipay_plans ORDER BY site, amount').all();
  const db = (r.results || []).map(p => ({ id: p.id, site: p.site, siteName: SUB_SITES[p.site] || p.site, name: p.name, amount: p.amount, interval: p.interval,
    trialDays: p.trial_days, active: p.active === 1, termsVersion: p.terms_version, source: 'admin' }));
  const ids = new Set(db.map(p => p.id));
  const book = PRICEBOOK_PLANS.filter(p => !ids.has(p.id)).map(p => ({ id: p.id, site: p.site, siteName: SUB_SITES[p.site] || p.site, name: p.name, amount: p.amount,
    interval: p.interval, trialDays: p.trialDays, active: p.active, termsVersion: TERMS_VERSION, source: 'pricebook', features: p.features }));
  return [...db, ...book].filter(p => includeInactive || p.active).sort((a, b) => a.site.localeCompare(b.site) || a.amount - b.amount);
}
async function savePlan(env, request, deps) {
  if (!sameOrigin(request)) return json({ error: '허용되지 않은 요청입니다.' }, 403);
  const who = await linkOperator(request, env, deps.fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const b = await body(request);
  const id = String(b.id || '').toLowerCase(), site = String(b.site || ''), name = clean(b.name, 60);
  const amount = Number(b.amount), trialDays = Number(b.trialDays || 0), interval = b.interval === 'year' ? 'year' : 'month';
  if (!ID.test(id)) return json({ error: '요금제 코드는 영문 소문자·숫자·하이픈 3~41자입니다.' }, 400);
  if (!Object.hasOwn(SUB_SITES, site)) return json({ error: '서비스를 선택해 주세요.' }, 400);
  if (!name) return json({ error: '요금제 이름을 입력해 주세요.' }, 400);
  if (!Number.isInteger(amount) || amount < 100 || amount > 10_000_000) return json({ error: '금액은 100원~1,000만원 정수입니다.' }, 400);
  if (!Number.isInteger(trialDays) || trialDays < 0 || trialDays > 60 || (trialDays > 0 && trialDays < 8)) return json({ error: '무료 체험은 0일 또는 8~60일입니다(갱신 7일 전 안내를 지키기 위해).' }, 400);
  const now = iso(deps.now || Date.now()), active = b.active === false ? 0 : 1;
  await env.DB.prepare(`INSERT INTO ekodipay_plans(id,site,name,amount,interval,trial_days,active,terms_version,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET site=excluded.site,name=excluded.name,amount=excluded.amount,interval=excluded.interval,trial_days=excluded.trial_days,active=excluded.active,updated_at=excluded.updated_at`)
    .bind(id, site, name, amount, interval, trialDays, active, TERMS_VERSION, who.data.email, now, now).run();
  await audit(env, `plan:${id}`, `operator:${who.data.email}`, 'plan.saved', { site, amount, interval, trialDays, active });
  return json({ ok: true, id });
}

// ---------- 구독 시작 · 카드 등록 ----------
async function startSubscription(env, request, deps) {
  if (!sameOrigin(request)) return json({ error: '허용되지 않은 요청입니다.' }, 403);
  const who = await ekodiMember(request, deps.fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const ready = billing.billingReadiness(env);
  if (!ready.ready) return json({ error: '구독 결제는 준비 중입니다(토스페이먼츠 구독 상점 심사 후 열립니다).', ready: false }, 503);
  const b = await body(request);
  const plan = (await listPlans(env)).find(p => p.id === String(b.planId || ''));
  if (!plan) return json({ error: '요금제를 찾을 수 없습니다.' }, 404);
  if (b.consent !== true || b.consentVersion !== TERMS_VERSION) return json({ error: '자동결제 약관에 동의해 주세요.' }, 400);
  if (plan.trialDays > 0 && b.trialConsent !== true) return json({ error: '무료 체험이 끝나면 자동결제된다는 안내에 동의해 주세요.' }, 400);
  // 이상결제 감지(EKODIPAY-ANOMALY-001): 하루에 카드 등록 미완료 시도가 많으면 카드 대입 시도로 보고 막는다.
  const tries = await env.DB.prepare("SELECT count(*) AS n FROM ekodipay_subscriptions WHERE owner_ref=? AND status='incomplete' AND created_at>?").bind(who.data.id, iso((deps.now || Date.now()) - DAY)).first();
  if (Number(tries?.n || 0) >= MAX_INCOMPLETE_PER_DAY) {
    await audit(env, `member:${who.data.id}`, 'system', 'anomaly.start_rate_limited', { tries: Number(tries.n) });
    return json({ error: '오늘은 구독 시작 시도가 너무 많습니다. 내일 다시 시도하거나 고객센터에 문의해 주세요.' }, 429);
  }
  const dup = await env.DB.prepare("SELECT id FROM ekodipay_subscriptions WHERE owner_ref=? AND plan=? AND status IN ('trialing','active','past_due')").bind(who.data.id, plan.id).first();
  if (dup) return json({ error: '이미 이용 중인 요금제입니다.' }, 409);
  const now = deps.now || Date.now(), id = `sub_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`, customerKey = billing.newCustomerKey();
  await env.DB.prepare(`INSERT INTO ekodipay_subscriptions(id,site,plan,interval,amount,order_name,owner_ref,owner_email,customer_key,consent_at,consent_version,trial_conversion_consent_at,status,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?, 'incomplete', ?, ?)`).bind(id, plan.site, plan.id, plan.interval, plan.amount, `${plan.siteName} ${plan.name}`.slice(0, 100),
    who.data.id, who.data.email, customerKey, iso(now), TERMS_VERSION, plan.trialDays > 0 ? iso(now) : null, iso(now), iso(now)).run();
  await audit(env, id, `member:${who.data.id}`, 'subscription.started', { plan: plan.id, consentVersion: TERMS_VERSION, sandbox: ready.sandbox });
  const { clientKey } = merchantKeys(env, billing.BILLING_PROFILE);
  return json({ ok: true, id, customerKey, clientKey, sandbox: ready.sandbox,
    successUrl: `${ORIGIN}${SUB_PAGE}/card-success?sid=${id}`, failUrl: `${ORIGIN}${SUB_PAGE}/card-fail?sid=${id}` });
}

/** 토스 카드 등록 성공 주소. 고객키(72자 무작위)가 구독과 맞아야 한다 → 빌링키 발급 → 체험 시작 또는 첫 결제. */
export async function cardSuccess(env, url, deps = {}) {
  const now = deps.now || Date.now();
  const sid = String(url.searchParams.get('sid') || ''), customerKey = String(url.searchParams.get('customerKey') || ''), authKey = String(url.searchParams.get('authKey') || '');
  const back = (code) => Response.redirect(`${ORIGIN}${SUB_PAGE}?result=${code}`, 303);
  const s = toSub(await env.DB.prepare('SELECT * FROM ekodipay_subscriptions WHERE id=?').bind(sid).first());
  if (!s || s.customerKey !== customerKey || s.status !== 'incomplete') return back('invalid');
  if (!(await billing.acquireLease(env.DB, s.id, now))) return back('busy');
  try {
    const issued = await billing.issueBillingKey(env, { authKey, customerKey }, deps);
    const plan = (await listPlans(env, { includeInactive: true })).find(p => p.id === s.plan);
    const trialDays = Number(plan?.trialDays || 0);
    const base = { billingKeySealed: issued.billingKeySealed, cardCompany: issued.card.company, cardNumber: issued.card.number };
    if (trialDays > 0) {
      const end = iso(now + trialDays * DAY);
      await patchSub(env.DB, s.id, { ...base, status: 'trialing', currentPeriodStart: iso(now), currentPeriodEnd: end, nextBillingAt: end, entitlementUntil: end }, now);
      await audit(env, s.id, 'system', 'subscription.trial', { trialDays });
      return back('trial');
    }
    const first = { ...s, ...base, status: 'active', nextBillingAt: iso(now) };
    await patchSub(env.DB, s.id, { ...base, status: 'active', nextBillingAt: iso(now) }, now);
    const r = await chargeAndRecord(env, first, now, deps);
    return back(r.outcome === 'paid' ? 'paid' : r.outcome === 'uncertain' ? 'checking' : 'failed');
  } catch (e) {
    await audit(env, s.id, 'system', 'subscription.card_failed', { code: e?.code || 'ERROR' });
    return back('card-failed');
  } finally { await billing.releaseLease(env.DB, s.id); }
}

async function recordReceipt(env, s, r, now) {
  if (r?.outcome !== 'paid' || !r.receiptUrl) return;
  await env.DB.prepare('INSERT INTO ekodipay_billing_receipts(order_id,subscription_id,receipt_url,method,approved_at,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(order_id) DO NOTHING')
    .bind(r.orderId, s.id, r.receiptUrl, r.method || null, r.approvedAt || null, iso(now)).run();
}

async function chargeAndRecord(env, s, now, deps) {
  const r = await billing.chargeSubscription(env, s, { ...deps, now });
  if (r.outcome === 'skipped') return r;
  if (r.orderId && r.outcome !== 'uncertain') {
    await env.DB.prepare('INSERT INTO ekodipay_billing_attempts(order_id,subscription_id,attempt,amount,outcome,code,payment_key,created_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(order_id) DO UPDATE SET outcome=excluded.outcome, code=excluded.code, payment_key=excluded.payment_key')
      .bind(r.orderId, s.id, r.attempt, s.amount, r.outcome, r.code || null, r.paymentKey || null, iso(now)).run();
  }
  await patchSub(env.DB, s.id, r.patch, now);
  await recordReceipt(env, s, r, now);
  await audit(env, s.id, 'system', `billing.${r.outcome}`, { orderId: r.orderId, attempt: r.attempt, code: r.code || '' });
  const kind = r.outcome === 'paid' ? 'paid' : (r.outcome === 'failed' || r.outcome === 'expired') ? 'payment-failed' : '';
  if (kind) await notifyCustomer(env, s, kind, { date: iso(now) });
  return r;
}

// ---------- 회원: 나의 구독 · 해지 ----------
async function mySubscriptions(env, request, deps) {
  const who = await ekodiMember(request, deps.fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const now = deps.now || Date.now();
  const rows = (await env.DB.prepare("SELECT * FROM ekodipay_subscriptions WHERE owner_ref=? AND status<>'incomplete' ORDER BY created_at DESC LIMIT 50").bind(who.data.id).all()).results || [];
  const subs = rows.map(toSub);
  const ids = subs.map(s => s.id);
  const attempts = ids.length ? ((await env.DB.prepare(`SELECT a.order_id,a.subscription_id,a.amount,a.outcome,a.created_at,r.receipt_url FROM ekodipay_billing_attempts a LEFT JOIN ekodipay_billing_receipts r ON r.order_id=a.order_id WHERE a.subscription_id IN (${ids.map(() => '?').join(',')}) ORDER BY a.created_at DESC LIMIT 100`).bind(...ids).all()).results || []) : [];
  const notices = ids.length ? ((await env.DB.prepare(`SELECT subscription_id,kind,for_date,created_at FROM ekodipay_billing_notices WHERE subscription_id IN (${ids.map(() => '?').join(',')}) ORDER BY created_at DESC LIMIT 50`).bind(...ids).all()).results || []) : [];
  return json({ ok: true, subscriptions: subs.map(s => publicSub(s, now)), payments: attempts, notices });
}
async function cancelMine(env, request, id, deps) {
  if (!sameOrigin(request)) return json({ error: '허용되지 않은 요청입니다.' }, 403);
  const who = await ekodiMember(request, deps.fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const now = deps.now || Date.now();
  const s = toSub(await env.DB.prepare('SELECT * FROM ekodipay_subscriptions WHERE id=? AND owner_ref=?').bind(id, who.data.id).first());
  if (!s) return json({ error: '구독을 찾을 수 없습니다.' }, 404);
  if (s.cancelAt || ['canceled', 'expired'].includes(s.status)) return json({ ok: true, already: true, cancelAt: s.cancelAt });
  if (!(await billing.acquireLease(env.DB, s.id, now))) return json({ error: '결제 처리 중입니다. 잠시 후 다시 시도해 주세요.' }, 409);
  try {
    // 체험 중 해지는 즉시(결제 없음). 유료 기간은 기간 말 효력(남은 기간 이용, 다음 결제 없음).
    const patch = billing.cancelSubscription(s, { now, immediate: s.status === 'trialing' || s.status === 'past_due' });
    await patchSub(env.DB, s.id, patch, now);
    await audit(env, s.id, `member:${who.data.id}`, 'subscription.canceled', { cancelAt: patch.cancelAt });
    await notifyCustomer(env, s, 'canceled', { date: patch.cancelAt, amount: 0 });
    return json({ ok: true, cancelAt: patch.cancelAt });
  } finally { await billing.releaseLease(env.DB, s.id); }
}

// ---------- 사이트별 이용 권한 확인 (EKODIPAY-ENTITLEMENT-001) ----------
/** 각 사이트가 로그인 회원의 구독 권한을 확인한다: GET /ekodipay/link/api/sub/entitlement?site=ai
 *  권한은 실제 결제(또는 무료 체험)로 늘어난 entitlement_until 이 지나지 않은 구독만. 자기 구독만 본다. */
export async function memberEntitlement(env, ownerRef, site, now = Date.now()) {
  // 에코디AI 등 다른 Worker와 같은 판정(ai-control-subscription-entitlement.js)을 쓴다.
  const active = await activeEntitlements(env.DB, ownerRef, site, now);
  return { site, entitled: active.length > 0, until: active[0]?.until || null, plans: active.map(s => ({ plan: s.plan, name: s.name, status: s.status, until: s.until, trial: s.trial })) };
}
async function entitlement(env, request, url, deps) {
  const who = await ekodiMember(request, deps.fetcher);
  if (!who.data) return json({ error: who.error, entitled: false }, who.status);
  const site = String(url.searchParams.get('site') || '');
  if (!Object.hasOwn(SUB_SITES, site)) return json({ error: '서비스를 확인해 주세요.', entitled: false }, 400);
  return json({ ok: true, ...(await memberEntitlement(env, who.data.id, site, deps.now || Date.now())) });
}

// ---------- 회계 연동 장부 (EKODIPAY-LEDGER-001) ----------
// 재무 화면 CSV 가져오기와 같은 열(결제링크 월별 CSV와 동일): 거래일시, 구분, 금액, 적요, 거래처, 분류, 거래번호, 결제수단.
// 실제 결제 완료 건만. 토스 수수료 차감 후 통장 입금(정산)은 별도로 들어오므로 이중 집계하지 않게 분류를 구분한다.
const csvCell = v => { const t = String(v ?? ''); return /^[=+\-@]/.test(t) ? `"'${t.replace(/"/g, '""')}"` : /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const kst = isoText => { const t = Date.parse(isoText || ''); return Number.isFinite(t) ? new Date(t + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : ''; };
export async function ledgerCsv(env, request, url, deps) {
  const who = await linkOperator(request, env, deps.fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const month = String(url.searchParams.get('month') || '');
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return json({ error: '월(YYYY-MM)을 확인해 주세요.' }, 400);
  // KST 월 경계 → UTC 범위
  const start = new Date(Date.parse(`${month}-01T00:00:00+09:00`)).toISOString();
  const [y, m] = month.split('-').map(Number);
  const end = new Date(Date.parse(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01T00:00:00+09:00`)).toISOString();
  const rows = (await env.DB.prepare(`SELECT a.order_id,a.amount,a.created_at,s.order_name,s.site,r.method,r.approved_at FROM ekodipay_billing_attempts a
    JOIN ekodipay_subscriptions s ON s.id=a.subscription_id LEFT JOIN ekodipay_billing_receipts r ON r.order_id=a.order_id
    WHERE a.outcome='paid' AND a.created_at>=? AND a.created_at<? ORDER BY a.created_at`).bind(start, end).all()).results || [];
  const out = [['거래일시', '구분', '금액', '적요', '거래처', '분류', '거래번호', '결제수단'],
    ...rows.map(r => [kst(r.approved_at || r.created_at), '입금', r.amount, `정기구독 · ${r.order_name}`, '토스페이먼츠(고객 자동결제)', `구독:${SUB_SITES[r.site] || r.site}`, r.order_id, r.method || '카드'])];
  await audit(env, 'ledger', `operator:${who.data.email}`, 'ledger.exported', { month, rows: rows.length });
  return new Response('\uFEFF' + out.map(r => r.map(csvCell).join(',')).join('\n'), { headers: {
    'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="ekodipay-subscriptions-${month}.csv"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}

// ---------- 토스 거래내역 대조 (EKODIPAY-RECONCILE-001) ----------
/** 최근 3일 결제 완료 건을 토스 주문 조회로 대조. 다르면 'mismatch' 로 기록하고 운영자 알림 건수에 더한다. */
export async function reconcileRecent(env, now = Date.now(), deps = {}) {
  const out = { checked: 0, matched: 0, mismatch: 0, errors: 0 };
  const rows = (await env.DB.prepare(`SELECT a.order_id,a.subscription_id,a.amount FROM ekodipay_billing_attempts a LEFT JOIN ekodipay_billing_reconcile c ON c.order_id=a.order_id
    WHERE a.outcome='paid' AND a.created_at>? AND c.order_id IS NULL ORDER BY a.created_at LIMIT 30`).bind(iso(now - 3 * DAY)).all()).results || [];
  const toss = deps.toss || (await import('./ekodipay-core.js')).tossRequest;
  for (const r of rows) {
    out.checked++;
    let p = null;
    try { p = await toss(env, billing.BILLING_PROFILE, `/v1/payments/orders/${encodeURIComponent(r.order_id)}`, { timeoutMs: billing.BILLING_TIMEOUT_MS }); }
    catch { out.errors++; continue; } // 조회 실패는 다음 주기에 다시
    const ok = p?.status === 'DONE' && Number(p.totalAmount) === Number(r.amount) && p.orderId === r.order_id;
    out[ok ? 'matched' : 'mismatch']++;
    await env.DB.prepare('INSERT INTO ekodipay_billing_reconcile(order_id,subscription_id,result,toss_status,toss_amount,checked_at) VALUES(?,?,?,?,?,?) ON CONFLICT(order_id) DO NOTHING')
      .bind(r.order_id, r.subscription_id, ok ? 'matched' : 'mismatch', String(p?.status || ''), Number.isFinite(Number(p?.totalAmount)) ? Number(p.totalAmount) : null, iso(now)).run();
    if (!ok) await audit(env, r.subscription_id, 'system', 'reconcile.mismatch', { orderId: r.order_id, tossStatus: String(p?.status || '') });
  }
  return out;
}

// ---------- 운영자: 구독 현황 ----------
async function adminOverview(env, request, deps) {
  const who = await linkOperator(request, env, deps.fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const now = deps.now || Date.now();
  const rows = ((await env.DB.prepare("SELECT * FROM ekodipay_subscriptions WHERE status<>'incomplete' ORDER BY created_at DESC LIMIT 200").all()).results || []).map(toSub);
  const count = st => rows.filter(s => s.status === st).length;
  // 실제 데이터만: 이용 중(active, 해지 예정 제외) 구독의 월 환산 금액 합.
  const mrr = rows.filter(s => s.status === 'active' && !s.cancelAt).reduce((n, s) => n + (s.interval === 'year' ? Math.round(s.amount / 12) : s.amount), 0);
  const rc = (await env.DB.prepare("SELECT result, count(*) AS n FROM ekodipay_billing_reconcile GROUP BY result").all()).results || [];
  const reconcile = Object.fromEntries(rc.map(r => [r.result, Number(r.n)]));
  return json({ ok: true, readiness: billing.billingReadiness(env), plans: await listPlans(env, { includeInactive: true }), reconcile,
    metrics: { active: count('active'), trialing: count('trialing'), pastDue: count('past_due'), canceled: count('canceled'), expired: count('expired'), mrr, arr: mrr * 12 },
    subscriptions: rows.map(s => ({ ...publicSub(s, now), ownerEmail: s.ownerEmail })) });
}

// ---------- 스케줄: 안내·갱신·재시도·재조회·해지 효력 ----------
export async function runBillingCycle(env, now = Date.now(), deps = {}) {
  const report = { ready: false, notices: 0, paid: 0, failed: 0, expired: 0, uncertain: 0, deferred: 0, closed: 0 };
  if (!env?.DB) return report;
  const ready = billing.billingReadiness(env);
  report.ready = ready.ready; report.mode = ready.mode;
  const db = env.DB, at = iso(now);
  // 1) 해지 효력일·체험 종료(전환 동의 없음) 처리 — 결제 없이 상태만 정리(상점 준비와 무관).
  const ending = ((await db.prepare("SELECT * FROM ekodipay_subscriptions WHERE status IN ('trialing','active','past_due') AND ((cancel_at IS NOT NULL AND cancel_at<=?) OR (status='trialing' AND trial_conversion_consent_at IS NULL AND next_billing_at<=?)) LIMIT 100").bind(at, at).all()).results || []).map(toSub);
  for (const s of ending) {
    await patchSub(db, s.id, { status: s.cancelAt ? 'canceled' : 'expired', nextRetryAt: null }, now);
    await audit(env, s.id, 'system', 'subscription.closed', { reason: s.cancelAt ? 'cancel-effective' : 'trial-ended-without-consent' });
    report.closed++;
  }
  if (!ready.ready) return report; // 상점이 닫혀 있으면 결제·안내 단계는 하지 않는다.
  // 2) 갱신 7일 전 안내 기록(체험 종료 포함).
  const upcoming = ((await db.prepare("SELECT * FROM ekodipay_subscriptions WHERE status IN ('trialing','active') AND cancel_at IS NULL AND next_billing_at>? AND next_billing_at<=? LIMIT 200").bind(at, iso(now + billing.RENEWAL_NOTICE_DAYS * DAY)).all()).results || []).map(toSub);
  for (const s of upcoming) {
    if (!billing.renewalNoticeDue(s, now)) continue;
    const kind = s.status === 'trialing' ? 'trial-end' : 'renewal';
    const sent = await notifyCustomer(env, s, kind, { date: s.nextBillingAt });
    // 이미 메일로 안내된 기록은 덮어쓰지 않는다. 화면 기록만 있던 것은 메일 성공 시 메일 기록으로 바꾼다(그 시각부터 3일 유예).
    await db.prepare("INSERT INTO ekodipay_billing_notices(subscription_id,kind,for_date,channel,created_at) VALUES(?,?,?,?,?) ON CONFLICT(subscription_id,kind,for_date) DO UPDATE SET channel=excluded.channel, created_at=excluded.created_at WHERE ekodipay_billing_notices.channel<>'email' AND excluded.channel='email'")
      .bind(s.id, kind, s.nextBillingAt, sent.channel, at).run();
    // 실결제(live)에서는 메일 안내가 실제로 나가야 안내 완료로 본다. 화면 기록만이면 다음 주기에 다시 보낸다.
    if (!ready.live || sent.channel === 'email') await patchSub(db, s.id, { lastNoticeFor: s.nextBillingAt }, now);
    report.notices++; if (sent.channel === 'email') report.emailed = (report.emailed || 0) + 1;
  }
  // 3) 결제 대상: 갱신일 도래·재시도일 도래·불확실 결과.
  const due = ((await db.prepare("SELECT * FROM ekodipay_subscriptions WHERE status IN ('trialing','active','past_due') AND (pending_order_id IS NOT NULL OR (status='past_due' AND next_retry_at<=?) OR (status<>'past_due' AND next_billing_at<=?)) LIMIT 50").bind(at, at).all()).results || []).map(toSub);
  for (const s of due) {
    if (!(await billing.acquireLease(db, s.id, now))) continue;
    try {
      if (s.pendingOrderId) {
        const r = await billing.resolveUncertain(env, s, { ...deps, now });
        await patchSub(db, s.id, r.patch, now);
        if (r.orderId && r.outcome !== 'uncertain') await db.prepare('INSERT INTO ekodipay_billing_attempts(order_id,subscription_id,attempt,amount,outcome,code,payment_key,created_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(order_id) DO UPDATE SET outcome=excluded.outcome')
          .bind(r.orderId, s.id, r.attempt, s.amount, r.outcome, r.code || null, r.paymentKey || null, at).run();
        await recordReceipt(env, s, r, now);
        report[r.outcome === 'paid' ? 'paid' : r.outcome === 'uncertain' ? 'uncertain' : r.outcome === 'expired' ? 'expired' : 'failed']++;
        if (r.outcome === 'uncertain' && Date.parse(s.updatedAt || at) < now - DAY) report.stuck = (report.stuck || 0) + 1;
        continue;
      }
      // 갱신(첫 결제가 아닌 경우)은 안내 기록이 3일 이상 지나야 결제한다. 재시도는 같은 기간이라 이미 안내됨.
      if (s.status !== 'past_due') {
        const n = await db.prepare('SELECT created_at, channel FROM ekodipay_billing_notices WHERE subscription_id=? AND for_date=?').bind(s.id, s.nextBillingAt).first();
        if (!n || Date.parse(n.created_at) > now - NOTICE_MIN_AGE_MS || (ready.live && n.channel !== 'email')) { report.deferred++; continue; }
      }
      const r = await chargeAndRecord(env, s, now, deps);
      if (r.outcome !== 'skipped') report[r.outcome === 'paid' ? 'paid' : r.outcome]++;
    } finally { await billing.releaseLease(db, s.id); }
  }
  try { report.reconcile = await reconcileRecent(env, now, deps); if (report.reconcile.mismatch) report.mismatch = report.reconcile.mismatch; }
  catch { report.reconcile = { error: 'RECONCILE_UNAVAILABLE' }; }
  await alertOperator(env, report);
  return report;
}

/** 운영자 알림(EKODIPAY-ANOMALY-001): 실패·만료·불확실·장기 미확인이 있으면 휴대폰 알림. 개인정보 없이 건수만. */
export async function alertOperator(env, report) {
  const lines = [];
  if (report.failed) lines.push(`결제 실패 ${report.failed}건(1·3·5일 재시도 예정)`);
  if (report.expired) lines.push(`재시도 모두 실패로 만료 ${report.expired}건`);
  if (report.uncertain) lines.push(`결과 미확인 ${report.uncertain}건(같은 주문번호 재조회 대기)`);
  if (report.mismatch) lines.push(`토스 거래내역과 다른 결제 ${report.mismatch}건 — 구독관리에서 확인 필요`);
  if (report.stuck) lines.push(`하루 넘게 결과 미확인 ${report.stuck}건 — 토스 상점관리자에서 확인 필요`);
  if (report.ready && report.mode === 'live' && report.deferred) lines.push(`안내 메일 미발송으로 갱신 보류 ${report.deferred}건 — 메일 연결 확인 필요`);
  if (!lines.length || typeof env?.OPERATOR_NOTIFY?.notify !== 'function') return { sent: false };
  try { const r = await env.OPERATOR_NOTIFY.notify({ source: 'ekodipay', subject: '구독 결제 확인 필요', lines, link: `${ORIGIN}${LINK_BASE}/admin` }); return { sent: Boolean(r?.ok) }; }
  catch { return { sent: false }; }
}

// ---------- 화면 ----------
export function renderSubscribePage(url) {
  const n = nonce();
  const result = { paid: '결제가 완료되어 이용이 시작되었습니다.', trial: '무료 체험이 시작되었습니다. 체험 종료 7일 전에 안내드립니다.', checking: '결제 결과를 확인하고 있습니다. 잠시 후 새로고침해 주세요.',
    failed: '카드는 등록됐지만 결제가 실패했습니다. 카드 상태를 확인해 주세요.', 'card-failed': '카드 등록을 완료하지 못했습니다.', invalid: '요청을 확인할 수 없습니다.', busy: '처리 중입니다. 잠시 후 다시 시도해 주세요.', canceled: '카드 등록을 취소했습니다.' }[url?.searchParams?.get('result') || ''] || '';
  const inner = `<h1>나의 구독</h1><p class="muted">에코디 서비스의 정기구독을 한곳에서 확인하고 관리합니다. 카드번호는 에코디가 받지 않고 토스페이먼츠 보안창에서만 입력합니다.</p>
${result ? `<p class="card msg" role="status">${esc(result)}</p>` : ''}
<section id="gate" class="card" hidden><p>구독을 보려면 에코디 로그인이 필요합니다.</p><a class="button" href="/auth/?site=pay&amp;return_to=https%3A%2F%2Fekodi.kr%2Fekodipay%2Flink%2Fsubscribe">에코디 로그인</a></section>
<section id="mine" class="card"><h2>이용 중인 구독</h2><div id="subs" class="links"><p class="muted">불러오는 중…</p></div></section>
<section class="card"><h2>구독 시작</h2><p id="readyMsg" class="muted">확인 중…</p><div id="plans" class="links"></div>
<label class="check"><input type="checkbox" id="consent"> 선택한 요금제 금액이 매 결제주기마다 등록한 카드로 자동결제되는 것에 동의합니다(<a href="/ekodipay/link/subscribe/terms" target="_blank" rel="noopener">구독 이용약관</a> ${TERMS_VERSION}). 언제든 해지할 수 있고, 해지하면 다음 결제부터 청구되지 않습니다.</label>
<label class="check" id="trialWrap" hidden><input type="checkbox" id="trialConsent"> 무료 체험이 끝나면 자동으로 유료 결제가 시작되는 것에 동의합니다. 체험 종료 7일 전에 안내드리며, 그 전에 해지하면 청구되지 않습니다.</label></section>
<section class="card"><h2>결제내역</h2><div id="pays" class="links"><p class="muted">-</p></div></section>
<p class="muted"><a href="/ekodipay/link/subscribe/prices">전체 서비스 가격표 보기</a></p>
<section class="card"><h2>취소·환불 안내</h2><p class="muted">해지하면 이미 결제한 기간이 끝날 때까지 이용하고, 그 뒤로는 결제되지 않습니다. 무료 체험 중 해지는 바로 끝나며 청구되지 않습니다. 환불 문의: 에코디비즈 고객센터(joseph@ekodibiz.kr).</p></section>
<p id="msg" class="msg" role="status"></p>`;
  return html(page('나의 구독', inner, n, `(${subscribeClient.toString()})();`, '<script src="https://js.tosspayments.com/v2/standard"></script>'), n);
}

function subscribeClient() {
  const $ = id => document.getElementById(id);
  const won = v => Number(v || 0).toLocaleString('ko-KR') + '원';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const msg = t => { $('msg').textContent = t; };
  function token() {
    for (const [store, key] of [[localStorage, 'sb-renzehysxirjilvdxacv-auth-token'], [sessionStorage, 'ekodipay.link.session.v1']]) {
      try { const raw = JSON.parse(store.getItem(key) || 'null'); const s = raw?.currentSession || raw?.session || raw;
        if (s?.access_token && Number(s.expires_at || 0) * 1000 > Date.now() + 30000) return s.access_token; } catch { /* 다음 저장소 */ }
    }
    return '';
  }
  const api = (path, opt = {}) => fetch('/ekodipay/link/api/sub' + path, { ...opt, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token() } });
  const fmt = d => d ? String(d).slice(0, 10) : '-';
  async function loadMine() {
    if (!token()) { $('gate').hidden = false; $('mine').hidden = true; return; }
    const r = await api('/mine'); const d = await r.json().catch(() => ({}));
    if (!r.ok) { $('subs').replaceChildren(el('p', 'muted', d.error || '불러오지 못했습니다.')); return; }
    $('subs').replaceChildren(...(d.subscriptions.length ? d.subscriptions.map(s => {
      const c = el('div', 'link');
      c.append(el('b', '', s.name), el('div', '', `${won(s.amount)} / ${s.interval === 'year' ? '년' : '월'} · ${s.statusLabel}`),
        el('small', 'muted', s.cancelAt ? `해지 예정일 ${fmt(s.cancelAt)} (그때까지 이용)` : `다음 결제 ${fmt(s.nextBillingAt)} · 이용 기간 ${fmt(s.entitlementUntil)}까지`));
      if (s.card) c.append(el('small', 'muted', '결제수단 ' + s.card));
      if (!s.cancelAt && !['canceled', 'expired'].includes(s.status)) {
        const b = el('button', 'mini', '해지하기'); b.type = 'button';
        b.onclick = async () => { if (!confirm('해지하시겠습니까? 다음 결제부터 청구되지 않습니다.')) return;
          const rr = await api('/' + encodeURIComponent(s.id) + '/cancel', { method: 'POST', body: '{}' }); const o = await rr.json().catch(() => ({}));
          msg(rr.ok ? `해지되었습니다(효력일 ${fmt(o.cancelAt)}).` : o.error || '해지하지 못했습니다.'); loadMine(); };
        c.append(b);
      }
      return c;
    }) : [el('p', 'muted', '이용 중인 구독이 없습니다.')]));
    $('pays').replaceChildren(...(d.payments.length ? d.payments.map(p => {
      const row = el('div', 'link', `${fmt(p.created_at)} · ${won(p.amount)} · ${({ paid: '결제 완료', failed: '결제 실패', expired: '결제 실패(만료)' })[p.outcome] || p.outcome} `);
      if (p.receipt_url && /^https:\/\/([a-z0-9-]+\.)*tosspayments\.com\//.test(p.receipt_url)) { const a = el('a', '', '영수증'); a.href = p.receipt_url; a.target = '_blank'; a.rel = 'noopener'; row.append(a); }
      return row;
    }) : [el('p', 'muted', '결제내역이 없습니다.')]));
  }
  async function loadPlans() {
    const r = await fetch('/ekodipay/link/api/sub/plans'); const d = await r.json().catch(() => ({}));
    $('readyMsg').textContent = d.ready ? (d.sandbox ? '테스트 결제 환경입니다(실제 청구 없음).' : '') : '구독 결제는 준비 중입니다(토스페이먼츠 구독 상점 심사 후 열립니다).';
    $('plans').replaceChildren(...((d.plans || []).length ? d.plans.map(p => {
      const c = el('div', 'link'); c.append(el('b', '', `${p.siteName} · ${p.name}`), el('div', '', `${won(p.amount)} / ${p.interval === 'year' ? '년' : '월'}${p.trialDays ? ` · 무료 체험 ${p.trialDays}일` : ''}`));
      const b = el('button', '', '구독 시작'); b.type = 'button'; b.disabled = !d.ready;
      b.onclick = () => start(p); c.append(b); return c;
    }) : [el('p', 'muted', '등록된 구독 요금제가 아직 없습니다.')]));
    $('plans').dataset.trial = '';
    $('trialWrap').hidden = !(d.plans || []).some(p => p.trialDays > 0);
  }
  async function start(p) {
    if (!token()) { $('gate').hidden = false; msg('먼저 로그인해 주세요.'); return; }
    if (!$('consent').checked) { msg('자동결제 동의에 체크해 주세요.'); return; }
    if (p.trialDays && !$('trialConsent').checked) { msg('무료 체험 후 자동결제 안내에 동의해 주세요.'); return; }
    const r = await api('/start', { method: 'POST', body: JSON.stringify({ planId: p.id, consent: true, consentVersion: p.termsVersion, trialConsent: !!p.trialDays && $('trialConsent').checked }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { msg(d.error || '구독을 시작하지 못했습니다.'); return; }
    if (typeof window.TossPayments !== 'function') { msg('결제 모듈을 불러오지 못했습니다.'); return; }
    try { await window.TossPayments(d.clientKey).payment({ customerKey: d.customerKey }).requestBillingAuth({ method: 'CARD', successUrl: d.successUrl, failUrl: d.failUrl }); }
    catch (e) { msg(e?.code === 'USER_CANCEL' ? '카드 등록을 취소했습니다.' : '카드 등록창을 열지 못했습니다.'); }
  }
  loadPlans(); loadMine();
}

// ---------- 공개 가격표 (EKODIPAY-PRICEBOOK-001) ----------
export const PRICES_PATH = `${SUB_PAGE}/prices`;
const CAT = { physical: '유형', digital: '무형', billing: '구독' };
export async function renderPrices(env) {
  const n = nonce();
  const plans = await listPlans(env, { includeInactive: true }).catch(() => PRICEBOOK_PLANS.map(p => ({ ...p, siteName: SUB_SITES[p.site] || p.site })));
  const won = v => `${Number(v).toLocaleString('ko-KR')}원`;
  const rowsPlans = plans.map(p => `<tr><td>${esc(p.siteName)}</td><td>구독</td><td>${esc(p.name)}</td><td>${won(p.amount)} / ${p.interval === 'year' ? '년' : '월'}</td><td>${p.active ? '판매' : '준비 중'}</td></tr>`).join('');
  const rowsOne = PRICEBOOK_ONE_TIME.map(p => `<tr><td>${esc(SUB_SITES[p.site] || ({ mall: '에코디몰', print: '에코디인쇄', books: '에코디서점' })[p.site] || p.site)}</td><td>${CAT[p.category]}</td><td><a href="${esc(p.url)}">${esc(p.name)}</a></td><td>${p.price == null ? esc(p.unit) : `${won(p.price)} / ${esc(p.unit)}`}</td><td>${p.active ? '판매' : '준비 중'}</td></tr>`).join('');
  const inner = `<h1>에코디 서비스 가격표</h1><p class="muted">모든 가격은 부가세 포함입니다. 판매자 에코디비즈(EKODIBIZ). 기준 ${PRICEBOOK_VERSION}. 구독은 <a href="${TERMS_PATH}">구독 이용약관</a>을 따르며 언제든 해지할 수 있습니다.</p>
<section class="card"><h2>구독(정기결제)</h2><div class="tablewrap"><table><thead><tr><th>서비스</th><th>유형</th><th>요금제</th><th>가격</th><th>상태</th></tr></thead><tbody>${rowsPlans}</tbody></table></div></section>
<section class="card"><h2>1회 결제 상품</h2><div class="tablewrap"><table><thead><tr><th>서비스</th><th>유형</th><th>상품</th><th>가격</th><th>상태</th></tr></thead><tbody>${rowsOne}</tbody></table></div></section>
<p class="muted">'준비 중'은 가격만 미리 안내하는 서비스로, 아직 결제할 수 없습니다. 결제는 토스페이먼츠 보안창에서만 진행됩니다. 문의 ekodibiz@gmail.com</p>`;
  return html(page('에코디 서비스 가격표', inner, n), n);
}

// ---------- 라우터 ----------
export async function handleSubscriptions(request, env, deps = {}) {
  const url = new URL(request.url), path = url.pathname.replace(/\/+$/, '') || '/', method = request.method;
  if (path === SUB_PAGE && method === 'GET') return renderSubscribePage(url);
  if (path === TERMS_PATH && method === 'GET') return renderTerms();
  if (path === PRICES_PATH && method === 'GET') return renderPrices(env);
  if (path === `${API}/review` && method === 'GET') return reviewOverview(env, request, deps);
  if (path === `${API}/review` && method === 'POST') return saveReviewItem(env, request, deps);
  if (path === `${SUB_PAGE}/card-success` && method === 'GET') return cardSuccess(env, url, deps);
  if (path === `${SUB_PAGE}/card-fail` && method === 'GET') return Response.redirect(`${ORIGIN}${SUB_PAGE}?result=canceled`, 303);
  if (path === `${API}/plans` && method === 'GET') { const r = billing.billingReadiness(env); return json({ ready: r.ready, sandbox: r.sandbox, termsVersion: TERMS_VERSION, plans: await listPlans(env) }); }
  if (path === `${API}/start` && method === 'POST') return startSubscription(env, request, deps);
  if (path === `${API}/mine` && method === 'GET') return mySubscriptions(env, request, deps);
  if (path === `${API}/entitlement` && method === 'GET') return entitlement(env, request, url, deps);
  const cancel = new RegExp(`^${API}/(sub_[a-z0-9]{20})/cancel$`).exec(path);
  if (cancel && method === 'POST') return cancelMine(env, request, cancel[1], deps);
  if (path === `${API}/admin` && method === 'GET') return adminOverview(env, request, deps);
  if (path === `${API}/admin/plans` && method === 'POST') return savePlan(env, request, deps);
  if (path === `${API}/admin/ledger.csv` && method === 'GET') return ledgerCsv(env, request, url, deps);
  if (path === `${API}/admin/catalog` && method === 'GET') return catalogOverview(env, request, deps);
  return null;
}
