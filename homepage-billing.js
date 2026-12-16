// 홈페이지 구독 완전 자동화 준비 (2026-12-09 최고관리자 지시).
// 흐름: 신청 → 주소 개설(자동) → 카드 결제·자동결제 등록 → 결제 확인 → 자동 공개 → 매월 자동결제.
// EKODIPAY-CATEGORY-001 (2026-12-13, 이슈 #12046 P0): 구독은 무형 일반결제(digital)와 분리된 '구독 빌링' 상점으로만 받는다.
// - 상점 등록: EKODIPAY_MERCHANTS 에 {"billing":{"label":"에코디 구독","mid":"<빌링 MID>","owner":"EKODIBIZ","product":"billing","contract":"preparing"}}
// - 키 등록: TOSS_CLIENT_KEY__BILLING / TOSS_SECRET_KEY__BILLING, PAYMENTS_ENABLED=true
// - 토스 빌링 계약 승인을 확인한 뒤에만 "approved": true 로 바꾼다(Human Gate). 그 전에는 test 키 샌드박스만 가능.
// - 실물 전용 상점아이디(q_ekodib62hb)·무형 일반결제 상점(digital)으로는 절대 받지 않는다.
// - 옛 안내('digital' 프로필에 product 'billing')로 등록된 설정은 신규 결제에 쓰지 않는다(과거 주문 조회·환불만 원래 프로필로).
import { categoryReadiness, tagOrderId, PHYSICAL_ONLY_MIDS as CORE_PHYSICAL_ONLY_MIDS } from './ekodipay-core.js';

export const HOMEPAGE_BILLING_PROFILE = 'billing';
export const PHYSICAL_ONLY_MIDS = CORE_PHYSICAL_ONLY_MIDS;

export function homepageBillingReadiness(env) {
  const r = categoryReadiness(env, 'billing');
  return Object.freeze({ ready: r.ready, missing: r.missing, mode: r.mode, mid: r.mid, live: r.live, sandbox: r.sandbox, approved: r.approved, contract: r.contract });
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
    { step: '카드 결제·자동결제 등록', auto: billing.ready, live: billing.live, waitingFor: billing.ready ? null : billing.missing },
    { step: '결제 확인 후 자동 공개', auto: billing.ready },
    { step: '매월 자동결제', auto: billing.ready },
  ].map(Object.freeze));
}
