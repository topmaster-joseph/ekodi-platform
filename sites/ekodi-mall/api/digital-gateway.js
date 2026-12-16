// MALL-DIGITAL-GOODS-001 — 무형(디지털)상품 결제 게이트웨이 입력 고정.
// 에코디의 모든 토스 결제는 에코디몰 Worker(키 보관처)를 거친다. 무형상품은 'digital' 상점 프로필로만 결제하며,
// 그 프로필이 등록되지 않았거나 실물 전용 상점아이디를 가리키면 결제를 열지 않는다(fail closed).
// EKODIPAY-CATEGORY-001 (2026-12-13): 무형 일반결제(product 'general')만 허용 — 구독 빌링 계약 상점은 거부.
// live 신규 결제(결제창·승인)는 토스 승인 증빙(approved: true)이 있어야 열린다. 결제 조회는 과거 주문용으로 항상 원래 프로필.
import { categoryReadiness } from '../../../ekodipay-core.js';

export const DIGITAL_PROFILE = 'digital';

const fail = (code, message, status = 503) => Object.assign(new Error(message), { code, status });
const CODES = Object.freeze({
  'digital-merchant-not-registered': 'DIGITAL_MERCHANT_NOT_REGISTERED',
  'physical-goods-mid-not-allowed': 'PHYSICAL_MID_NOT_ALLOWED',
  'general-payment-contract-missing': 'DIGITAL_GENERAL_CONTRACT_REQUIRED',
  'merchant-owner-not-ekodibiz': 'MERCHANT_OWNER_NOT_EKODIBIZ',
  'merchant-category-mismatch': 'MERCHANT_CATEGORY_MISMATCH',
  'duplicate-mid-across-categories': 'DUPLICATE_MID_ACROSS_CATEGORIES',
  'merchant-key-reused-across-categories': 'MERCHANT_KEY_REUSED',
});
const MESSAGES = Object.freeze({
  PHYSICAL_MID_NOT_ALLOWED: '무형상품은 실물 전용 상점으로 결제할 수 없습니다.',
  DIGITAL_MERCHANT_NOT_REGISTERED: '무형상품 결제 상점이 아직 등록되지 않았습니다.',
  DIGITAL_GENERAL_CONTRACT_REQUIRED: '무형상품은 무형 일반결제 상점으로만 결제합니다(구독 빌링 상점 사용 불가).',
  PG_APPROVAL_NOT_VERIFIED: '무형상품 상점의 토스페이먼츠 승인이 확인되지 않아 실결제를 열지 않습니다.',
});

const PRIORITY = ['DIGITAL_MERCHANT_NOT_REGISTERED', 'PHYSICAL_MID_NOT_ALLOWED', 'DIGITAL_GENERAL_CONTRACT_REQUIRED', 'MERCHANT_CATEGORY_MISMATCH', 'DUPLICATE_MID_ACROSS_CATEGORIES', 'MERCHANT_KEY_REUSED', 'MERCHANT_OWNER_NOT_EKODIBIZ'];

export function digitalMerchant(env) {
  const r = categoryReadiness(env, 'digital');
  const code = Object.keys(CODES).filter(m => r.missing.includes(m)).map(m => CODES[m]).sort((a, b) => PRIORITY.indexOf(a) - PRIORITY.indexOf(b))[0];
  return code ? { ok: false, code } : { ok: true, profile: r.profile, readiness: r };
}

/** 게이트웨이 호출 입력을 'digital' 프로필로 고정한다. 조건이 맞지 않으면 예외.
 *  operation 'new'(readiness·clientKey·confirm): live 키인데 승인 증빙이 없으면 거부. 'existing'(getPayment): 프로필 고정만. */
export function digitalGatewayInput(env, input = {}, { operation = 'new' } = {}) {
  if (operation === 'existing') {
    const r = categoryReadiness(env, 'digital', { operation: 'existing' });
    if (!r.profile) throw fail('DIGITAL_MERCHANT_NOT_REGISTERED', MESSAGES.DIGITAL_MERCHANT_NOT_REGISTERED);
    return { ...input, profileId: DIGITAL_PROFILE };
  }
  const merchant = digitalMerchant(env);
  if (!merchant.ok) throw fail(merchant.code, MESSAGES[merchant.code] || '무형상품 결제 상점 설정을 확인해 주세요.');
  if (merchant.readiness.missing.includes('pg-approval-not-verified')) throw fail('PG_APPROVAL_NOT_VERIFIED', MESSAGES.PG_APPROVAL_NOT_VERIFIED);
  return { ...input, profileId: DIGITAL_PROFILE };
}

/** 공개 상태(키 값·MID 비노출): 무형상품 실결제를 공개로 열 수 있는지.
 *  ready = 승인 확인된 live 상점일 때만 true. test 키는 sandbox: true 로만 알린다(공개 구매 버튼은 열지 않음). */
export function digitalReadiness(env) {
  const merchant = digitalMerchant(env);
  if (!merchant.ok) return { ready: false, profile: DIGITAL_PROFILE, mode: 'none', missing: [merchant.code] };
  const r = merchant.readiness;
  return { ready: r.live, sandbox: r.sandbox, profile: DIGITAL_PROFILE, mode: r.mode, missing: [...r.missing] };
}
