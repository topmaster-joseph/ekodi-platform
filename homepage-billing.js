// 홈페이지 구독 완전 자동화 준비 (2026-12-09 최고관리자 지시).
// 흐름: 신청 → 주소 개설(자동) → 카드 결제·자동결제 등록 → 결제 확인 → 자동 공개 → 매월 자동결제.
// 결제는 무형(디지털) 전용 상점아이디가 승인돼 설정으로 등록될 때만 켜진다.
// - 상점 등록: EKODIPAY_MERCHANTS 에 {"digital":{"label":"에코디 디지털","mid":"<승인 MID>","owner":"EKODIBIZ","product":"billing"}}
// - 키 등록: TOSS_CLIENT_KEY__DIGITAL / TOSS_SECRET_KEY__DIGITAL, PAYMENTS_ENABLED=true
// - 실물 전용 상점아이디(q_ekodib62hb)로는 절대 받지 않는다(2026-12-08 결정).
import { merchantProfiles, readiness, tagOrderId } from './ekodipay-core.js';

export const HOMEPAGE_BILLING_PROFILE = 'digital';
export const PHYSICAL_ONLY_MIDS = Object.freeze(['q_ekodib62hb']);

export function homepageBillingReadiness(env) {
  const profiles = merchantProfiles(env);
  const profile = profiles[HOMEPAGE_BILLING_PROFILE] || null;
  const base = readiness(env, { profileId: HOMEPAGE_BILLING_PROFILE, profiles });
  const missing = [...base.missing];
  if (!profile) missing.push('digital-merchant-not-registered');
  if (profile && PHYSICAL_ONLY_MIDS.includes(profile.mid)) missing.push('physical-goods-mid-not-allowed');
  if (profile && profile.product !== 'billing') missing.push('billing-contract-missing');
  const ready = missing.length === 0;
  return Object.freeze({ ready, missing: Object.freeze([...new Set(missing)]), mode: base.mode, mid: profile?.mid || '', live: ready && base.mode === 'live' });
}

const SLUG = /^hp-[a-z0-9]{8}$/;

/** 첫 결제 주문(금액은 견적 정본 estimateHomepageSubscription 결과만 사용). */
export function homepageOrderPlan({ slug, plan, contract }, estimate, now = Date.now()) {
  if (!SLUG.test(String(slug || ''))) throw new Error('invalid_homepage_slug');
  const amount = Number(estimate?.firstPayment);
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('invalid_amount');
  const stamp = new Date(now).toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  return Object.freeze({
    orderId: tagOrderId(`HP-${slug}-${stamp}`, HOMEPAGE_BILLING_PROFILE),
    amount,
    orderName: `에코디 홈페이지 구독 ${String(plan || estimate?.plan || 'S1')}${contract === 'annual' ? ' 연납' : ''}`.slice(0, 100),
  });
}

/** 결제 승인 결과가 주문과 정확히 맞을 때만 공개를 허용한다(금액·주문번호·상태). */
export function verifyHomepagePayment(order, payment) {
  const reasons = [];
  if (!order || !payment) reasons.push('missing');
  else {
    if (payment.orderId !== order.orderId) reasons.push('order-mismatch');
    if (Number(payment.totalAmount) !== Number(order.amount)) reasons.push('amount-mismatch');
    if (payment.status !== 'DONE') reasons.push('not-done');
  }
  return Object.freeze({ ok: reasons.length === 0, reasons: Object.freeze(reasons) });
}

/** 자동화 단계별 현황(관리 화면·보고용). */
export function homepageAutomationStatus(env) {
  const billing = homepageBillingReadiness(env);
  const photos = String(env?.HOMEPAGE_AI_PHOTOS || '').toLowerCase() === 'on' && Boolean(env?.AI?.run);
  return Object.freeze([
    { step: '신청 접수', auto: true },
    { step: '홈페이지 주소 개설', auto: true },
    { step: '맞춤 실사 연출 사진', auto: photos },
    { step: '카드 결제·자동결제 등록', auto: billing.ready, waitingFor: billing.ready ? null : billing.missing },
    { step: '결제 확인 후 자동 공개', auto: billing.ready },
    { step: '매월 자동결제', auto: billing.ready },
  ].map(Object.freeze));
}
