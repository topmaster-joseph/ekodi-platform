// 에코디 언약 기준 — 네 기둥을 측정 가능한 세부 기준으로 옮긴 층.
//
// 2026-11-29 방침: 에코디가 잘 되고 있느냐를 판단하는 대원칙은
// 에클레시아·코이노니아·디아스포라·희년 네 기둥이며, 이를 근거로 사이트별·분야별
// 측정 가능한 세부 기준을 설정한다.
//
// ai-governance-runtime.js 에는 이미 총괄AI(Chief)와 전문 AI 16종, 상향 보고 규칙,
// 비협상 원칙, 네 등급 판정(evaluateMissionAction)이 있다. 그 판정 함수는 건드리지
// 않는다. 빠져 있던 것은 **결과를 재는 자**였다: policyPriority 의
// 'community_and_jubilee_impact' 는 말이었고 숫자가 아니었다.
//
// 설계의 요점은 점수 하나로 묶지 않는 것이다. 단일 점수로 만들면 AI 들이 열심히
// 올리면서 정작 지켜야 할 것을 깎아 먹는다. 두 층으로 나눈다.
//
//   바닥(floor)  — 깨지면 안 되는 약속. 건드리는 조치는 사람의 결정으로 올라간다.
//   방향(direction) — 계속 올려야 할 것. 바닥이 온전한 동안만 자율로 움직인다.
//
// 그래서 "거래액을 올리려고 정산을 미루는" 선택이 구조적으로 불가능해진다.
// 상인에게 돈을 늦게 주면서 거래를 늘리는 것은 희년의 반대다.

export const COVENANT_VERSION = '1.0.0';

export const EKODI_COVENANT_PILLARS = Object.freeze({
  ekklesia: Object.freeze({
    key: 'ekklesia',
    ko: '에클레시아',
    question: '모임이 실제로 열리고 말씀이 공급되는가',
    // 사람 수가 아니라 결번으로 본다. 모임의 신실함은 규모가 아니라 끊기지 않음이다.
    reads: 'continuity',
  }),
  koinonia: Object.freeze({
    key: 'koinonia',
    ko: '코이노니아',
    question: '함께 나누는 일이 실제로 일어나는가',
    reads: 'participation',
  }),
  diaspora: Object.freeze({
    key: 'diaspora',
    ko: '디아스포라',
    question: '흩어진 이들이 자기 말로 닿는가',
    reads: 'reach',
  }),
  jubilee: Object.freeze({
    key: 'jubilee',
    ko: '희년',
    question: '묶인 것이 풀리는가',
    reads: 'release',
  }),
});

export const COVENANT_LAYERS = Object.freeze({ floor: 'floor', direction: 'direction' });

// 세부 기준. 각 항목은 실제 D1 자료로 계산된다(source 에 적은 테이블).
// comparator: 'max' = 이 값을 넘으면 위반, 'min' = 이 값에 못 미치면 위반,
//             'true' = 참이어야 한다.
export const COVENANT_CRITERIA = Object.freeze({
  // ── 에클레시아 ──────────────────────────────────────────────────────────
  devotion_gap_days: Object.freeze({
    pillar: 'ekklesia', layer: 'floor', ko: '매일묵상 결번일',
    comparator: 'max', threshold: 0, unit: '일',
    source: 'devotion lane (bible/devotion)',
    why: '묵상이 하루라도 비면 그날 찾아온 사람은 빈 화면을 본다.',
  }),
  worship_pack_ready: Object.freeze({
    pillar: 'ekklesia', layer: 'floor', ko: '주보·예배PPT 토요일 이전 준비',
    comparator: 'true', threshold: true,
    source: 'church_history_entries',
    why: '주일 아침에 준비하면 모임이 준비를 기다리게 된다.',
  }),
  ministry_report_months: Object.freeze({
    pillar: 'ekklesia', layer: 'direction', ko: '월 사역보고 제출 개월수',
    comparator: 'min', threshold: 1, unit: '개월',
    source: 'church_ministry_reports',
    why: '기록이 없으면 돌아볼 것도 없다.',
  }),

  // ── 코이노니아 ──────────────────────────────────────────────────────────
  inquiry_response_days: Object.freeze({
    pillar: 'koinonia', layer: 'floor', ko: '문의 응답 지연',
    comparator: 'max', threshold: 3, unit: '일',
    source: '양식 담당자 응답 경로',
    why: '물어본 사람을 기다리게 하는 것은 나눔이 아니다.',
  }),
  group_order_participants: Object.freeze({
    pillar: 'koinonia', layer: 'direction', ko: '공동구매 참여 인원',
    comparator: 'min', threshold: 1, unit: '명',
    source: 'qtin_orders',
    why: '함께 사는 일은 코이노니아가 눈에 보이는 형태다.',
  }),
  partner_news_published: Object.freeze({
    pillar: 'koinonia', layer: 'direction', ko: '협력 단체 소식 공개 건수',
    comparator: 'min', threshold: 1, unit: '건',
    source: 'church_partner_news',
    why: '함께 걷는 이들의 소식이 비어 있으면 함께 걷는다는 말도 빈다.',
  }),
  partner_org_count: Object.freeze({
    pillar: 'koinonia', layer: 'direction', ko: '소식이 실린 단체 수',
    comparator: 'min', threshold: 1, unit: '곳',
    source: 'church_partner_news',
    why: '한 곳의 소식만 반복되면 협력이 아니라 홍보다.',
  }),

  // ── 디아스포라 ──────────────────────────────────────────────────────────
  core_pages_untranslated: Object.freeze({
    pillar: 'diaspora', layer: 'floor', ko: '핵심 페이지 미번역 수',
    comparator: 'max', threshold: 0, unit: '곳',
    source: 'language_site_state',
    why: '핵심 안내를 읽을 수 없으면 그 사람에게는 사이트가 없는 것과 같다.',
  }),
  published_locales: Object.freeze({
    pillar: 'diaspora', layer: 'direction', ko: '공개된 언어 수',
    comparator: 'min', threshold: 1, unit: '개',
    source: 'language_publication_state',
    why: '자기 말로 닿는 범위가 디아스포라 사역의 폭이다.',
  }),
  locale_backlog: Object.freeze({
    pillar: 'diaspora', layer: 'direction', ko: '언어별 미공개 적체',
    comparator: 'max', threshold: 20, unit: '건',
    source: 'language_catalogs',
    why: '번역해 두고 공개하지 않으면 닿지 않은 것이다.',
  }),

  // ── 희년 ────────────────────────────────────────────────────────────────
  settlement_delay_days: Object.freeze({
    pillar: 'jubilee', layer: 'floor', ko: '가맹점 정산 지연',
    comparator: 'max', threshold: 0, unit: '일',
    source: 'local_commerce_settlement_items',
    why: '상인에게 돈을 늦게 주면서 거래를 늘리는 것은 희년의 반대다.',
  }),
  merchant_count: Object.freeze({
    pillar: 'jubilee', layer: 'direction', ko: '참여 가맹점 수',
    comparator: 'min', threshold: 1, unit: '곳',
    source: 'local_commerce_merchants',
    why: '참여하는 상점이 늘어야 지역에 돈이 돈다.',
  }),
  local_transaction_amount: Object.freeze({
    pillar: 'jubilee', layer: 'direction', ko: '지역 내 거래액',
    comparator: 'min', threshold: 0, unit: '원',
    source: 'local_commerce_transactions.amount_minor',
    why: '지역에서 번 것이 지역에 머무는 정도.',
  }),
  cooperative_completion: Object.freeze({
    pillar: 'jubilee', layer: 'direction', ko: '협동조합 신청→완료 전환',
    comparator: 'min', threshold: 0, unit: '%',
    source: 'cooperative_applications',
    why: '신청만 쌓이고 완료되지 않으면 문이 열린 것이 아니다.',
  }),
});

// 사이트별 으뜸·버금 기둥과 적용 기준. 으뜸 기둥은 그 사이트가 무엇으로
// 평가받는지를 정한다.
export const COVENANT_SITES = Object.freeze({
  church: Object.freeze({
    ko: '에코디교회', lead: 'ekklesia', support: ['koinonia'],
    criteria: ['devotion_gap_days', 'worship_pack_ready', 'ministry_report_months',
      'inquiry_response_days', 'partner_news_published', 'partner_org_count', 'group_order_participants'],
  }),
  mission: Object.freeze({
    ko: '에코디선교회', lead: 'diaspora', support: ['koinonia'],
    criteria: ['core_pages_untranslated', 'published_locales', 'locale_backlog',
      'inquiry_response_days', 'group_order_participants'],
  }),
  'local-commerce': Object.freeze({
    ko: '청계면 지역상권', lead: 'jubilee', support: ['koinonia'],
    criteria: ['settlement_delay_days', 'merchant_count', 'local_transaction_amount', 'inquiry_response_days'],
  }),
  jubilee: Object.freeze({
    ko: '희년세상협동조합', lead: 'jubilee', support: ['koinonia'],
    criteria: ['settlement_delay_days', 'cooperative_completion', 'inquiry_response_days'],
  }),
  open: Object.freeze({
    ko: '열린유통협동조합', lead: 'jubilee', support: ['koinonia'],
    criteria: ['settlement_delay_days', 'cooperative_completion', 'inquiry_response_days'],
  }),
  // 비즈·몰은 번 것이 아니라 번 것을 어떻게 흘려보내는가로 잰다(2026-11-29 승인).
  biz: Object.freeze({
    ko: '에코디비즈', lead: 'jubilee', support: [],
    criteria: ['settlement_delay_days', 'inquiry_response_days'],
  }),
  mall: Object.freeze({
    ko: '에코디몰', lead: 'jubilee', support: [],
    criteria: ['settlement_delay_days', 'inquiry_response_days'],
  }),
  seonammedi: Object.freeze({
    ko: '서남권국립의대 소통센터', lead: 'koinonia', support: ['diaspora'],
    criteria: ['inquiry_response_days', 'published_locales'],
  }),
  books: Object.freeze({
    ko: '에코디출판', lead: 'ekklesia', support: ['diaspora'],
    criteria: ['ministry_report_months', 'published_locales', 'inquiry_response_days'],
  }),
});

const UNMEASURED = 'unmeasured';

// Number() 에 맡기면 []·''·true 가 모두 0 또는 1 이 된다. 그러면 "결번 0일" 처럼
// 바닥이 조용히 통과한다. 실제로 첫 시험에서 그 구멍이 잡혔다. 그래서 숫자이거나
// 숫자로만 이루어진 문자열만 값으로 인정하고, 나머지는 재지 못한 것으로 둔다.
function numericValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return /^-?\d+(?:\.\d+)?$/.test(text) ? Number(text) : null;
}

// 바닥이 하나도 없는 사이트를 '온전하다' 고 말하면, 지킬 것이 없는 사이트가
// 자율 확장 자격을 얻는다. 지금 설정에는 그런 사이트가 없지만(등록부 시험이
// 금지한다), 앞으로 추가될 때를 위해 따로 떼어 시험 가능하게 둔다.
export function floorsOkFor(entries = []) {
  const floors = (Array.isArray(entries) ? entries : []).filter(e => e?.layer === COVENANT_LAYERS.floor);
  return floors.length > 0 && floors.every(e => e.status === 'ok');
}

function criterionStatus(criterion, value) {
  // 재지 못한 것을 통과로 보면 안 된다. 바닥을 재지 못하면 바닥이 온전한지 모르는
  // 것이고, 모르는 상태에서 자율 실행을 허용하면 그것이 사고가 된다.
  if (value === undefined || value === null) return UNMEASURED;
  // 참·거짓 기준은 정확히 true 만 통과한다. 'true' 같은 문자열도 받지 않는다.
  if (criterion.comparator === 'true') return value === true ? 'ok' : value === false ? 'breached' : UNMEASURED;
  const numeric = numericValue(value);
  if (numeric === null) return UNMEASURED;
  if (criterion.comparator === 'max') return numeric <= criterion.threshold ? 'ok' : 'breached';
  if (criterion.comparator === 'min') return numeric >= criterion.threshold ? 'ok' : 'breached';
  return UNMEASURED;
}

/**
 * 측정값을 받아 사이트별·기둥별 상태와 깨진 바닥 목록을 돌려준다.
 * 순수 함수다 — 자료 접근이 없으므로 그대로 시험할 수 있다.
 *
 * @param {Record<string, Record<string, unknown>>} measurements  site → criterionId → value
 */
export function evaluateCovenantScorecard(measurements = {}) {
  const sites = {};
  const breachedFloors = [];
  const unmeasuredFloors = [];

  for (const [siteKey, site] of Object.entries(COVENANT_SITES)) {
    const siteMeasurements = (measurements && measurements[siteKey]) || {};
    const entries = [];
    for (const criterionId of site.criteria) {
      const criterion = COVENANT_CRITERIA[criterionId];
      // 등록되지 않은 기준은 조용히 넘기지 않는다. 설정이 어긋난 것을 숨기면
      // 재고 있다고 착각하게 된다.
      if (!criterion) {
        unmeasuredFloors.push({ site: siteKey, criterion: criterionId, reason: 'unknown_criterion' });
        continue;
      }
      const status = criterionStatus(criterion, siteMeasurements[criterionId]);
      const entry = Object.freeze({
        criterion: criterionId, ko: criterion.ko, pillar: criterion.pillar,
        layer: criterion.layer, status,
        value: siteMeasurements[criterionId] ?? null,
        threshold: criterion.threshold, comparator: criterion.comparator,
        unit: criterion.unit || null, why: criterion.why,
      });
      entries.push(entry);
      if (criterion.layer === COVENANT_LAYERS.floor) {
        if (status === 'breached') breachedFloors.push({ site: siteKey, criterion: criterionId, ko: criterion.ko, value: siteMeasurements[criterionId] ?? null, threshold: criterion.threshold });
        if (status === UNMEASURED) unmeasuredFloors.push({ site: siteKey, criterion: criterionId, reason: UNMEASURED });
      }
    }
    const floors = entries.filter(e => e.layer === COVENANT_LAYERS.floor);
    sites[siteKey] = Object.freeze({
      site: siteKey, ko: site.ko, lead: site.lead, support: site.support,
      entries,
      floorsOk: floorsOkFor(entries),
      floorsUnmeasured: floors.filter(e => e.status === UNMEASURED).map(e => e.criterion),
    });
  }

  return Object.freeze({
    covenantVersion: COVENANT_VERSION,
    sites,
    breachedFloors,
    unmeasuredFloors,
    // 바닥이 하나라도 깨졌거나 재지 못했으면 생태계 전체가 '자율 확장'에
    // 들어갈 상태가 아니다.
    autonomousExpansionAllowed: breachedFloors.length === 0 && unmeasuredFloors.length === 0,
  });
}

/**
 * 조치가 언약 바닥에 닿는지 판단해, ai-governance-runtime 의 판정에 넘길 입력을
 * 만든다. 기존 판정 함수를 고치지 않고 그 입력을 공급한다.
 *
 * 돌려주는 highImpact=true 는 evaluateMissionAction 에서 human_gate 가 된다.
 */
export function covenantActionConstraint({ action = {}, scorecard = null } = {}) {
  const site = String(action.site || '').trim();
  const touches = Array.isArray(action.touchesCriteria) ? action.touchesCriteria.map(String) : [];

  // 조치가 바닥을 **더 나쁘게** 만든다고 선언했으면, 지금 바닥이 온전해도 사람의
  // 결정이다. 이것이 "거래액을 올리려고 정산을 미루는" 선택을 막는 지점이다.
  const worsensFloor = touches.filter(id => COVENANT_CRITERIA[id]?.layer === COVENANT_LAYERS.floor
    && action.worsens === true);
  if (worsensFloor.length) {
    return Object.freeze({ highImpact: true, reason: 'covenant_floor_would_worsen', criteria: worsensFloor, site: site || null });
  }

  // 등록되지 않은 사이트의 조치는 닫는 쪽으로 간다.
  if (site && !COVENANT_SITES[site]) {
    return Object.freeze({ highImpact: true, reason: 'covenant_unknown_site', criteria: [], site });
  }

  // 성적표의 '모양' 을 먼저 본다. 빈 객체나 반쯤 만든 객체를 '바닥 전부 정상' 으로
  // 읽으면, 재지도 않고 자율을 열어주게 된다. 없는 배열을 빈 배열로 갈음하지 않고,
  // evaluateCovenantScorecard 가 실제로 돌려주는 모양만 성적표로 인정한다.
  const wellFormed = !!scorecard && typeof scorecard === 'object' && !Array.isArray(scorecard)
    && !!scorecard.sites && typeof scorecard.sites === 'object' && !Array.isArray(scorecard.sites)
    && Object.keys(scorecard.sites).length > 0
    && Array.isArray(scorecard.breachedFloors) && Array.isArray(scorecard.unmeasuredFloors);
  if (!wellFormed) {
    return Object.freeze({ highImpact: true, reason: 'covenant_scorecard_missing', criteria: [], site: site || null });
  }

  if (site) {
    // 사이트별 판정은 그 사이트의 자기 판정(floorsOk)을 따른다. 바닥 목록이
    // 비었다는 사실에서 '괜찮다' 를 역산하지 않는다 — 재지 않은 것과 괜찮은 것은
    // 같지 않다.
    const row = scorecard.sites[site];
    if (!row || typeof row !== 'object') {
      return Object.freeze({ highImpact: true, reason: 'covenant_scorecard_missing', criteria: [], site });
    }
    if (row.floorsOk !== true) {
      const unmeasured = Array.isArray(row.floorsUnmeasured) ? row.floorsUnmeasured : [];
      const breached = scorecard.breachedFloors.filter(f => f?.site === site).map(f => f.criterion);
      return Object.freeze({
        highImpact: true,
        reason: breached.length ? 'covenant_floor_breached' : 'covenant_floor_unmeasured',
        criteria: breached.length ? breached : unmeasured,
        site,
      });
    }
    return Object.freeze({ highImpact: false, reason: 'covenant_floors_ok', criteria: [], site });
  }

  const breachedAll = scorecard.breachedFloors.map(f => f?.criterion).filter(Boolean);
  const unmeasuredAll = scorecard.unmeasuredFloors.map(f => f?.criterion).filter(Boolean);
  if (breachedAll.length || unmeasuredAll.length) {
    return Object.freeze({
      highImpact: true,
      reason: breachedAll.length ? 'covenant_floor_breached' : 'covenant_floor_unmeasured',
      criteria: breachedAll.length ? breachedAll : unmeasuredAll,
      site: null,
    });
  }

  return Object.freeze({ highImpact: false, reason: 'covenant_floors_ok', criteria: [], site: null });
}

/**
 * 전문 AI 들이 함께 볼 한 장. 각 AI 는 자기 기둥의 방향 지표를 올리되, 다른
 * AI 가 지키는 바닥을 깎아서는 올릴 수 없다 — 그 교환이 금지된 것이 협업의 전제다.
 */
export function covenantCollaborationBrief(scorecard) {
  if (!scorecard?.sites) return Object.freeze({ covenantVersion: COVENANT_VERSION, ready: false, reason: 'scorecard_missing' });
  const directions = [];
  const floors = [];
  for (const site of Object.values(scorecard.sites)) {
    for (const entry of site.entries) {
      const row = { site: site.site, ko: site.ko, pillar: entry.pillar, criterion: entry.criterion, status: entry.status };
      if (entry.layer === COVENANT_LAYERS.floor) floors.push(row); else directions.push(row);
    }
  }
  return Object.freeze({
    covenantVersion: COVENANT_VERSION,
    ready: true,
    // 바닥이 먼저다. 방향은 바닥 뒤에 온다.
    priority: Object.freeze(['covenant_floors', 'lead_pillar_directions', 'support_pillar_directions']),
    floors: Object.freeze(floors),
    directions: Object.freeze(directions),
    autonomousExpansionAllowed: scorecard.autonomousExpansionAllowed === true,
    tradeOffRule: '방향 지표를 올리기 위해 다른 사이트의 바닥을 깎는 교환은 허용되지 않는다.',
  });
}
