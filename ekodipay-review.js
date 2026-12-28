// EKODIPAY-REVIEW-CENTER-001 — 토스페이먼츠 구독상품 심사 준비센터 + 구독 이용약관 (2026-12-13, 이슈 #12046 5단계, 지시서 10장).
// • 공개: /ekodipay/link/subscribe/terms — 구독(자동결제) 이용약관. 실제 구현된 동작(갱신 안내·재시도·해지 효력)만 적는다.
// • 운영자: 결제링크 관리 '구독 심사 준비센터' — 제출 항목 체크리스트(준비 상태·메모 기록), 진행 이력, 공식 신청 링크, 승인 후 연동 절차.
// • 계약 체결·금융정보 제출·법적 동의는 Human Gate(최고관리자 본인)로 표시하고, 시스템이 대신 하지 않는다.
// • 사업자 정보는 이미 에코디몰 공개 하단에 게시된 값만 쓴다.
import { linkOperator, linkKit, readSetting, LINK_BASE } from './ekodipay-link.js';

const { ORIGIN, clean, esc, nonce, json, html, page, sameOrigin, body, audit } = linkKit;
export const TERMS_PATH = `${LINK_BASE}/subscribe/terms`;
const SETTING = 'review_center_v1';
export const SELLER = Object.freeze({ name: '에코디비즈(EKODIBIZ)', bizNo: '213-13-01959', mailOrder: '2023-전남무안-0153',
  address: '전남광주통합특별시 무안군 청계면 백련동1길 17-4, 건물 1층', phone: '010-3501-8542', email: 'ekodibiz@gmail.com' });

/** 심사 준비 항목. gate: true 는 최고관리자 본인만 할 수 있는 일(Human Gate). url 은 확인용 주소. */
export const REVIEW_ITEMS = Object.freeze([
  { id: 'biz', group: '사업자', label: '사업자 기본정보(상호·사업자번호·통신판매업 신고번호·주소)', url: '/ekodimall/' },
  { id: 'site', group: '사업자', label: '운영 사이트 주소(ekodi.kr) 및 서비스별 소개 페이지', url: '/ekodipay/' },
  { id: 'products', group: '상품', label: '판매 구독서비스 목록·가격표', url: '/ekodipay/link/subscribe/prices' },
  { id: 'delivery', group: '상품', label: '서비스 제공 방식(온라인 이용권 부여·기간)', url: TERMS_PATH },
  { id: 'autorenew', group: '정책', label: '결제·자동갱신 안내(갱신 7일 전 안내, 결제일)', url: TERMS_PATH },
  { id: 'refund', group: '정책', label: '환불·해지 정책(최고관리자 확정 필요)', url: TERMS_PATH },
  { id: 'terms', group: '정책', label: '이용약관', url: '/terms' },
  { id: 'privacy', group: '정책', label: '개인정보처리방침', url: '/privacy' },
  { id: 'cs', group: '정책', label: '고객센터 정보(연락처·이메일)', url: TERMS_PATH },
  { id: 'apply', group: '신청', label: '토스페이먼츠 구독(자동결제) 신청서 제출', url: 'https://onboarding.tosspayments.com/registration/business-registration-number?from=inbound', gate: true },
  { id: 'docs', group: '신청', label: '심사 서류 제출(사업자등록증·통장사본 등)', gate: true },
  { id: 'supplement', group: '신청', label: '보완 요청 처리', gate: true },
  { id: 'approved', group: '승인 후', label: '승인 확인 → 구독 상점아이디·API 키 등록, approved: true 기록', gate: true },
  { id: 'secret', group: '승인 후', label: '빌링키 보관용 암호(EKODIPAY_BILLING_KEY_SECRET) 등록', gate: true },
  { id: 'notify', group: '승인 후', label: '고객 안내 발송 채널(이메일·문자) 연결 확인' },
  { id: 'firstcharge', group: '승인 후', label: '실결제 소액 1건 확인 후 즉시 환불(운영 검증)', gate: true },
]);
const STATES = Object.freeze({ todo: '준비 전', ready: '준비 완료', submitted: '제출함', fix: '보완 필요', done: '완료' });

async function readState(env) {
  try { const v = JSON.parse(await readSetting(env, SETTING) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

export async function reviewOverview(env, request, deps = {}) {
  const who = await linkOperator(request, env, deps.fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const st = await readState(env);
  const items = REVIEW_ITEMS.map(i => ({ ...i, url: i.url ? (i.url.startsWith('http') ? i.url : ORIGIN + i.url) : '', state: STATES[st[i.id]?.state] ? st[i.id].state : 'todo',
    stateLabel: STATES[st[i.id]?.state] || STATES.todo, note: clean(st[i.id]?.note, 200), updatedAt: clean(st[i.id]?.at, 40), updatedBy: clean(st[i.id]?.by, 120) }));
  const hist = (await env.DB.prepare("SELECT action, detail, actor, created_at FROM ekodipay_link_audit WHERE ref_id='review-center' ORDER BY created_at DESC LIMIT 30").all()).results || [];
  const done = items.filter(i => i.state === 'done' || i.state === 'ready').length;
  return json({ ok: true, items, states: STATES, progress: { done, total: items.length }, history: hist, seller: SELLER,
    links: { onboarding: 'https://onboarding.tosspayments.com/registration/business-registration-number?from=inbound', billingGuide: 'https://docs.tosspayments.com/guides/v2/billing/integration', terms: ORIGIN + TERMS_PATH } });
}

export async function saveReviewItem(env, request, deps = {}) {
  if (!sameOrigin(request)) return json({ error: '허용되지 않은 요청입니다.' }, 403);
  const who = await linkOperator(request, env, deps.fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const b = await body(request);
  const item = REVIEW_ITEMS.find(i => i.id === String(b.id || ''));
  if (!item) return json({ error: '항목을 찾을 수 없습니다.' }, 400);
  if (!Object.hasOwn(STATES, String(b.state || ''))) return json({ error: '상태를 확인해 주세요.' }, 400);
  const st = await readState(env), at = new Date(deps.now || Date.now()).toISOString();
  st[item.id] = { state: b.state, note: clean(b.note, 200), by: who.data.email, at };
  await env.DB.prepare('INSERT INTO ekodipay_link_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_by=excluded.updated_by, updated_at=excluded.updated_at')
    .bind(SETTING, JSON.stringify(st), who.data.email, at).run();
  await audit(env, 'review-center', `operator:${who.data.email}`, 'review.item', { id: item.id, state: b.state });
  // 준비 상태 기록은 결제 판정에 영향이 없다(승인은 설정의 approved 로만).
  return json({ ok: true, id: item.id, state: b.state, affectsPayment: false });
}

/** 공개 구독 이용약관. 구현된 동작과 일치해야 한다(테스트가 문구를 확인). */
export function renderTerms() {
  const n = nonce(), s = SELLER;
  const inner = `<h1>에코디 구독 서비스 이용약관</h1><p class="muted">자동결제(정기결제) 구독에 적용됩니다. 시행 2026-12-13 · 버전 v2026-12</p>
<section class="card"><h2>1. 판매자</h2><p>${esc(s.name)} · 사업자등록번호 ${esc(s.bizNo)} · 통신판매업 신고 ${esc(s.mailOrder)}</p><p>${esc(s.address)}</p><p>고객센터 ${esc(s.phone)} · ${esc(s.email)}</p></section>
<section class="card"><h2>2. 서비스와 제공 방식</h2><p>구독 요금제는 <a href="/ekodipay/link/subscribe/prices">가격표</a>와 <a href="/ekodipay/link/subscribe">나의 구독</a>에 표시된 이름·금액·결제주기(월간·연간)로 판매합니다. 결제가 확인되면 해당 기간 동안 온라인으로 이용 권한이 부여되며, 결제가 확인되기 전에는 유료 기능이 열리지 않습니다.</p></section>
<section class="card"><h2>3. 자동결제 동의와 결제일</h2><p>구독을 시작할 때 자동결제에 동의하고 토스페이먼츠 보안창에서 카드를 등록합니다. 에코디는 카드번호·유효기간·비밀번호를 받거나 저장하지 않습니다. 첫 결제는 카드 등록 직후에, 이후에는 결제주기마다 같은 날짜에 등록한 카드로 결제됩니다.</p>
<p>무료 체험이 있는 요금제는 체험 종료 후 자동으로 유료 결제가 시작된다는 데 별도로 동의한 경우에만 체험 후 결제됩니다. 동의하지 않았다면 체험이 끝나면서 구독도 끝나고 결제되지 않습니다.</p></section>
<section class="card"><h2>4. 갱신 사전 안내</h2><p>다음 결제일 7일 전에 결제 예정 금액과 날짜를 가입하신 이메일과 나의 구독 화면으로 안내합니다. 결제 완료·실패와 해지 접수도 이메일로 알려 드립니다. 안내 후 3일이 지나지 않으면 갱신 결제를 하지 않고 미룹니다.</p></section>
<section class="card"><h2>5. 결제 실패</h2><p>결제가 실패하면 1일, 3일, 5일 뒤 다시 시도합니다. 모두 실패하면 구독이 만료되고 더 이상 결제를 시도하지 않습니다. 이미 결제한 기간까지는 이용할 수 있습니다.</p></section>
<section class="card"><h2>6. 해지</h2><p>나의 구독 화면에서 언제든 해지할 수 있습니다. 유료 이용 중 해지하면 이미 결제한 기간이 끝날 때까지 이용하고, 그 뒤로는 결제되지 않습니다. 무료 체험 중이거나 결제 실패 상태에서 해지하면 바로 끝나며 청구되지 않습니다.</p></section>
<section class="card"><h2>7. 청약철회와 환불</h2><p>전자상거래 등에서의 소비자보호에 관한 법률 등 관계 법령에 따라 청약철회와 환불을 처리합니다. 환불 요청은 고객센터(${esc(s.email)})로 접수하며, 결제를 취소하면 카드사 정책에 따라 영업일 기준 수일 내에 환불됩니다.</p></section>
<section class="card"><h2>8. 기타</h2><p>이 약관에 없는 사항은 <a href="/terms">에코디 이용약관</a>과 <a href="/privacy">개인정보처리방침</a>을 따릅니다.</p></section>`;
  return html(page('구독 이용약관', inner, n), n);
}
