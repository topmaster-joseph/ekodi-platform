// 사이트별 구독권 제안·중앙 검토 (EKODI-SUBSCRIPTION-PROPOSAL-001, 헌법 3A-2 시범: 홈페이지 구독)
//
// 제안은 각 서비스의 실제 요금 정본 코드에서 만들어진다. 이 모듈은 가격을 새로 정하지 않고,
// 확인할 수 없는 항목은 null(화면에서 '확인필요')로 둔다.
// 중앙 검토는 헌법이 요구한 제안 항목과 요금 정본의 일관성을 자동으로 점검한다.
// 최고관리자 승인은 여기서 기록하지 않는다. 보호된 변경 통제(owner 승인 라벨·보호 병합)로만 이루어진다.
import constitution from './governance/constitution/constitution.json' with { type:'json' };
import { HOMEPAGE_PRICING, HOMEPAGE_MAINTENANCE } from './ekodibiz-homepage-service-page.js';
import { PRICEBOOK_PLANS } from './ekodipay-pricebook.js';

const policy = constitution.universalAffordableServicePolicy || {};
export const REQUIRED_FIELDS = Object.freeze([...(policy.proposalRequiredFields || [])]);
const won = n => Number(n).toLocaleString('ko-KR') + '원';

/** 홈페이지 구독 제안: HOMEPAGE_PRICING(요금 정본)과 HOMEPAGE_MAINTENANCE 에서만 만든다. */
export function homepageSubscriptionProposal() {
  const plans = Object.values(HOMEPAGE_PRICING.plans).map(p => ({
    id: p.id, name: p.name, monthly: p.monthly, setup: p.setup, scope: p.scope,
    monthlyEdits: HOMEPAGE_MAINTENANCE.monthlyEdits[p.id] ?? null,
  }));
  return Object.freeze({
    id: 'SUB-PROPOSAL-HOMEPAGE-001',
    service_id: 'homepage',
    serviceName: '에코디 홈페이지 구독',
    url: 'https://ekodi.kr/homepage/',
    proposer: 'site_ai:homepage',
    source: ['ekodibiz-homepage-service-page.js#HOMEPAGE_PRICING', 'ekodibiz-homepage-service-page.js#HOMEPAGE_MAINTENANCE'],
    status: 'central_review',
    free_core_capabilities: ['누구나 공개 홈페이지 열람(비로그인)', '에코디ID 회원: 견적·상담 신청'],
    paid_advanced_capabilities: plans.map(p => `${p.name}: ${p.scope}`),
    actual_cost_and_usage: null,
    affordable_monthly_price_proposal: plans.map(p => ({ plan: p.id, monthly: p.monthly, setup: p.setup, label: `${p.name} 월 ${won(p.monthly)}` })),
    fair_use_limits_and_rationale: plans.map(p => `${p.id}: 월 ${p.monthlyEdits ?? '확인필요'}회 수정`).concat(HOMEPAGE_MAINTENANCE.rules || []),
    user_impact: '기존 요금 정본을 그대로 등록하는 시범 제안이며 가격·기능 변경 없음',
    consent_and_cancellation: '마이페이지 「구독 해지 신청」(homepage_owner_cancel_request): 확인 체크·재확인 후 즉시 공개 중단, 자료 보존. 자동결제 중단은 담당자 확인 후 처리(결제 자동 중단 미구현).',
    tests_and_rollback: '요금 정본 변경 없음(읽기 전용 등록). 되돌리기: 이 제안 모듈 제거',
    selected_subscription_kinds_and_periods: {
      kinds: ['light', 'standard', 'pro', 'feature_addon', 'organization', 'public_interest_support'],
      periods: Object.keys(HOMEPAGE_PRICING.contract).filter(k => k !== '12'),
      addons: HOMEPAGE_PRICING.addons, discounts: HOMEPAGE_PRICING.discounts,
    },
    plans,
  });
}

/** 중앙 검토: 필수 항목, 허용 유형, 요금 정본 중복·불일치를 자동 점검한다. 판단은 사실만 적는다. */
export function centralReview(proposal) {
  const findings = [];
  const add = (severity, code, message) => findings.push({ severity, code, message });
  for (const f of REQUIRED_FIELDS) {
    const v = proposal[f];
    if (v == null || (Array.isArray(v) && !v.length)) add('needs_data', 'missing_' + f, `헌법 필수 제안 항목 '${f}'의 근거 자료가 없습니다(확인필요).`);
  }
  const allowed = new Set(policy.subscriptionPortfolio?.allowedKinds || []);
  for (const k of proposal.selected_subscription_kinds_and_periods?.kinds || []) {
    if (!allowed.has(k)) add('blocking', 'kind_not_allowed', `허용되지 않은 구독 유형: ${k}`);
  }
  if (proposal.service_id === 'homepage') {
    const book = PRICEBOOK_PLANS.filter(p => p.site === 'homepage' && p.interval === 'month' && p.active);
    for (const b of book) {
      const same = (proposal.plans || []).find(p => p.monthly === b.amount);
      const edits = String(b.features?.join(' ') || '').match(/월\s*(\d+)회/);
      if (!same) add('blocking', 'pricebook_price_mismatch', `결제 요금표(ekodipay-pricebook ${b.id} ${won(b.amount)})가 요금 정본에 없는 가격입니다.`);
      else if (edits && Number(edits[1]) !== same.monthlyEdits) add('blocking', 'pricebook_terms_mismatch', `같은 ${won(b.amount)}인데 수정 횟수가 다릅니다: 요금 정본 ${same.id} 월 ${same.monthlyEdits}회, 결제 요금표 ${b.id} 월 ${edits[1]}회.`);
    }
    if (book.length) add('advisory', 'duplicate_price_source', '홈페이지 요금이 요금 정본(HOMEPAGE_PRICING)과 결제 요금표(PRICEBOOK_PLANS) 두 곳에 있습니다. 한 곳을 정본으로 통일해야 중복·불일치를 막을 수 있습니다.');
  }
  const blocking = findings.filter(f => f.severity === 'blocking').length;
  const needsData = findings.filter(f => f.severity === 'needs_data').length;
  return Object.freeze({
    reviewer: 'ekodi_ai_orchestrator', proposalId: proposal.id,
    verdict: blocking ? 'changes_required' : needsData ? 'needs_data' : 'ready_for_owner_approval',
    blocking, needsData, findings,
  });
}

/** 관리자 화면용: 제안과 검토 결과. 최고관리자 승인 상태는 보호 승인 기록이 생길 때까지 'pending'. */
export function subscriptionGovernanceSnapshot() {
  const proposals = [homepageSubscriptionProposal()];
  return proposals.map(p => ({ proposal: p, review: centralReview(p), ownerApproval: 'pending' }));
}
