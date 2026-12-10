// MALL-DIGITAL-GOODS-001 — 무형(디지털)상품 결제 게이트웨이 입력 고정.
// 에코디의 모든 토스 결제는 에코디몰 Worker(키 보관처)를 거친다. 무형상품은 'digital' 상점 프로필로만 결제하며,
// 그 프로필이 등록되지 않았거나 실물 전용 상점아이디를 가리키면 결제를 열지 않는다(fail closed).
import { merchantProfiles, readiness } from '../../../ekodipay-core.js';
import { PHYSICAL_ONLY_MIDS } from '../../../homepage-billing.js';

export const DIGITAL_PROFILE = 'digital';

const fail = (code, message, status = 503) => Object.assign(new Error(message), { code, status });

export function digitalMerchant(env) {
  const profile = merchantProfiles(env)[DIGITAL_PROFILE] || null;
  if (!profile) return { ok: false, code: 'DIGITAL_MERCHANT_NOT_REGISTERED' };
  if (PHYSICAL_ONLY_MIDS.includes(profile.mid)) return { ok: false, code: 'PHYSICAL_MID_NOT_ALLOWED' };
  return { ok: true, profile };
}

/** 게이트웨이 호출 입력을 'digital' 프로필로 고정한다. 조건이 맞지 않으면 예외. */
export function digitalGatewayInput(env, input = {}) {
  const merchant = digitalMerchant(env);
  if (!merchant.ok) throw fail(merchant.code, merchant.code === 'PHYSICAL_MID_NOT_ALLOWED'
    ? '무형상품은 실물 전용 상점으로 결제할 수 없습니다.'
    : '무형상품 결제 상점이 아직 등록되지 않았습니다.');
  return { ...input, profileId: DIGITAL_PROFILE };
}

/** 공개 상태(키 값·MID 비노출): 무형상품 결제를 열 수 있는지. */
export function digitalReadiness(env) {
  const merchant = digitalMerchant(env);
  if (!merchant.ok) return { ready: false, profile: DIGITAL_PROFILE, mode: 'none', missing: [merchant.code] };
  const r = readiness(env, { profileId: DIGITAL_PROFILE });
  return { ready: r.ready, profile: DIGITAL_PROFILE, mode: r.mode, missing: r.missing };
}
