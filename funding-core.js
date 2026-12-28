import { BANKS, BUSINESS_TYPES, SELLER_PAYABLE, SELLER_STATUS_LABEL, PAYOUT_STATUS_LABEL, sellerRequest, computeSettlement } from './funding-payout.js';
// EKODI-FUNDING-001 — 에코디 펀딩 (ekodi.kr/funding) 1단계
//
// 운영 주체: 에코디비즈(EKODIBIZ, 통신판매업 신고 2023-전남무안-0153).
// 1단계 범위 (운영자 결정 2026-11-21):
//  • 누구나 둘러보고 후원할 수 있다(비회원 결제 유지).
//  • 에코디 회원은 기획 스튜디오(/funding/studio)에서 펀딩을 계획·작성·심사 요청할 수 있다.
//  • 공개 모금(결제)은 에코디 소속 조직(에코디비즈·에코디출판)이 받는 펀딩만 연다.
//    다른 개설자(회원·단체)의 펀딩은 '직접후원'으로 공개한다 — 후원금은 개설자가 자기 결제 페이지에서 직접 받는다
//    (EKODI-FUNDING-004, 운영자 결정 2026-11-21: 정산대행(B)·증권형/대출형(C) 제외). 외부 사이트는 /funding/embed/:slug 카드로 붙인다.
//    funding-payout.js(EKODI-FUNDING-008, 지급대행)는 회원 펀딩이 에코디 결제를 받지 않으므로 지급할 금액이 생기지 않으며,
//    화면 진입점(정산 계좌 탭·정산 탭)은 숨겼다. 코드와 테이블은 운영자 최종 결정 전까지 꺼진 채로 보존한다.
//  • 공개 모금 누적 1천만원 이상은 시스템이 차단한다(기부금품법 모집등록 기준선, 모든 유형에 적용).
//  • 결제는 에코디 공통결제(EkodiPayGateway)만 쓴다. 이 모듈은 토스 키를 보지 않는다.
//  • 증권형·대출형은 제공하지 않는다(금융위 등록 업종, 운영자 결정 2026-11-21: C 제외).
//  • 결제는 FUNDING_PAYMENTS_ENABLED·FUNDING_MID_APPROVED 가 모두 켜지고 게이트웨이가 준비될 때만 열린다(fail closed).

export const PUBLIC_PATH = '/funding';
export const STUDIO_PATH = '/funding/studio';
export const ADMIN_PATH = '/funding/admin';
export const GUIDE_PATH = '/funding/guide';
export const API = '/api/funding';
export const EMBED_PATH = '/funding/embed';
export const PUBLIC_CAP_KRW = 10_000_000; // 공개 모금은 이 금액 '미만'까지만 받는다.
export const GOAL_MIN = 100_000;
export const GOAL_MAX = PUBLIC_CAP_KRW - 10_000;
export const REWARD_MIN = 1_000;
export const REWARD_MAX = 1_000_000;
export const MAX_DAYS = 90;
export const PENDING_MS = 30 * 60 * 1000;
export const KINDS = Object.freeze({ reward: '후원형(리워드)', donation: '기부형' });
export const FUTURE_KINDS = Object.freeze({ equity: '증권형', loan: '대출형' });
export const PHASE1_ORGS = Object.freeze({ ekodibiz: '에코디비즈', publishing: '에코디출판' });
// EKODI-FUNDING-004 — 에코디는 자기 조직(PHASE1_ORGS) 펀딩만 직접 결제받는다(A).
// 회원·외부 단체 펀딩은 '직접후원' 방식: 후원금은 개설자가 자기 결제·계좌로 직접 받고, 에코디는 소개·진행 표시만 한다.
// 정산대행(B)과 증권형·대출형(C)은 제공하지 않는다.
export const isDirect = c => !Object.hasOwn(PHASE1_ORGS, c?.ownerOrg);
const HTTPS_URL = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?::\d{2,5})?(?:[/?#][^\s<>"']*)?$/i;
export const STATUS = Object.freeze({
  draft: '작성 중', review: '심사 중', rejected: '보완 요청', waiting_payout: '직접후원 전환 필요',
  live: '모금 중', closed: '종료',
});
export const VISIBLE = Object.freeze(['live', 'waiting_payout', 'closed']);
export const DELIVERY = Object.freeze({ none: '리워드 없음', physical: '실물 배송', digital: '디지털' });
export const BUSINESS = Object.freeze({
  name: '에코디비즈(EKODIBIZ)', owner: '정찬균', bizNo: '213-13-01959', mailOrder: '2023-전남무안-0153',
  address: '전남광주통합특별시 무안군 청계면 백련동1길 17-4 1층', email: 'ekodibiz@gmail.com', phone: '010-3501-8542',
});
export const DEFAULT_REFUND_POLICY = [
  '모금 기간 안에는 언제든 후원을 취소할 수 있으며 전액 환불됩니다.',
  '모금이 끝났을 때 목표 금액에 못 미치면 모든 결제를 취소합니다.',
  '리워드에 하자가 있거나 안내한 일정보다 배송이 늦어지면 받은 날부터 14일 안에 반환을 신청할 수 있습니다.',
  '이미 시중에 판매 중인 상품은 펀딩이 아니라 에코디몰 판매로 안내합니다.',
].join('\n');

const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const ORDER = /^FND-[A-Za-z0-9-]{6,58}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function clean(value, max = 4000) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function isEmail(value) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '')) && String(value).length <= 254; }
export function won(n) { return `${Math.trunc(Number(n) || 0).toLocaleString('ko-KR')}원`; }
function int(value) { const n = Number(value); return Number.isFinite(n) ? Math.trunc(n) : NaN; }
function randomId(bytes = 8) { const a = new Uint8Array(bytes); crypto.getRandomValues(a); return Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); }
export function newId(prefix) { return `${prefix}_${randomId(8)}`; }
export function newOrderId(now = new Date()) {
  const stamp = now.toISOString().replace(/\D/g, '').slice(0, 14);
  return `FND-${stamp}-${randomId(5)}`;
}
function daysBetween(a, b) { return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000); }
export function today(now = new Date()) { return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10); } // KST

export function normalizeReward(raw = {}, index = 0) {
  const delivery = Object.hasOwn(DELIVERY, raw.delivery) ? raw.delivery : 'none';
  const limit = raw.limit === '' || raw.limit == null ? 0 : int(raw.limit);
  return {
    id: SLUG.test(String(raw.id || '')) ? String(raw.id) : `r${index + 1}`,
    title: clean(raw.title, 80), description: clean(raw.description, 400),
    amount: int(raw.amount), limit: Number.isFinite(limit) && limit > 0 ? limit : 0,
    delivery, estimatedDelivery: clean(raw.estimatedDelivery, 80),
  };
}

/** Normalizes a studio/admin payload onto an existing campaign. Never touches money counters or status. */
export function normalizeCampaign(body = {}, existing = {}) {
  const pick = (key, max) => (body[key] === undefined ? existing[key] ?? '' : clean(body[key], max));
  const rewards = Array.isArray(body.rewards) ? body.rewards.slice(0, 10).map(normalizeReward) : (existing.rewards || []);
  const seen = new Set();
  rewards.forEach((r, i) => { if (seen.has(r.id)) r.id = `r${i + 1}x`; seen.add(r.id); });
  return {
    ...existing,
    slug: body.slug === undefined ? existing.slug || '' : clean(body.slug, 40).toLowerCase(),
    title: pick('title', 80), summary: pick('summary', 200), story: pick('story', 12000),
    kind: body.kind === undefined ? existing.kind || 'reward' : clean(body.kind, 20),
    organizerName: pick('organizerName', 60), contactEmail: pick('contactEmail', 254).toLowerCase(),
    goalAmount: body.goalAmount === undefined ? existing.goalAmount ?? 0 : int(body.goalAmount),
    startsOn: pick('startsOn', 10), endsOn: pick('endsOn', 10),
    refundPolicy: body.refundPolicy === undefined ? existing.refundPolicy || DEFAULT_REFUND_POLICY : clean(body.refundPolicy, 2000),
    directPledgeUrl: pick('directPledgeUrl', 500),
    rewards,
  };
}

/** Returns a list of Korean, user-facing problems. Empty list = valid for the requested stage. */
export function validateCampaign(c, { forSubmit = false, digitalApproved = false } = {}) {
  const errors = [];
  if (Object.hasOwn(FUTURE_KINDS, c.kind)) errors.push(`${FUTURE_KINDS[c.kind]} 펀딩은 금융위원회 등록 업종이라 에코디 펀딩에서는 제공하지 않습니다.`);
  else if (!Object.hasOwn(KINDS, c.kind)) errors.push('펀딩 종류를 선택해 주세요.');
  if (!SLUG.test(c.slug || '')) errors.push('주소 이름은 영문 소문자·숫자·하이픈 3~40자로 정해 주세요.');
  if ((c.title || '').length < 2) errors.push('펀딩 제목을 2자 이상 입력해 주세요.');
  if (!Number.isInteger(c.goalAmount) || c.goalAmount < GOAL_MIN) errors.push(`목표 금액은 ${won(GOAL_MIN)} 이상이어야 합니다.`);
  if (Number.isInteger(c.goalAmount) && c.goalAmount > GOAL_MAX) errors.push(`공개 모금은 ${won(PUBLIC_CAP_KRW)} 미만만 열 수 있습니다(기부금품법 모집등록 기준). 목표를 ${won(GOAL_MAX)} 이하로 정해 주세요.`);
  if (c.contactEmail && !isEmail(c.contactEmail)) errors.push('문의 이메일 형식이 올바르지 않습니다.');
  if (c.directPledgeUrl && !HTTPS_URL.test(c.directPledgeUrl)) errors.push('직접후원 주소는 https:// 로 시작하는 개설자 결제·후원 안내 페이지 주소여야 합니다.');
  c.rewards.forEach((r, i) => {
    const label = `${i + 1}번 ${c.kind === 'donation' ? '후원 금액' : '리워드'}`;
    if (!r.title) errors.push(`${label}의 이름을 입력해 주세요.`);
    if (!Number.isInteger(r.amount) || r.amount < REWARD_MIN || r.amount > REWARD_MAX) errors.push(`${label} 금액은 ${won(REWARD_MIN)}~${won(REWARD_MAX)} 사이여야 합니다.`);
    if (c.kind === 'donation' && r.delivery !== 'none') errors.push(`기부형 펀딩에는 대가(리워드)를 둘 수 없습니다. ${label}을 '리워드 없음'으로 바꿔 주세요.`);
  });
  if (forSubmit) {
    if ((c.summary || '').length < 10) errors.push('한 줄 소개를 10자 이상 입력해 주세요.');
    if ((c.story || '').length < 50) errors.push('펀딩 이야기(소개)를 50자 이상 입력해 주세요.');
    if (!c.organizerName) errors.push('개설자(단체) 이름을 입력해 주세요.');
    if (!isEmail(c.contactEmail)) errors.push('후원자가 연락할 문의 이메일을 입력해 주세요.');
    if (!c.rewards.length) errors.push('후원 선택지(리워드 또는 후원 금액)를 1개 이상 만들어 주세요.');
    if (!DATE.test(c.startsOn || '') || !DATE.test(c.endsOn || '')) errors.push('모금 시작일과 종료일을 정해 주세요.');
    else {
      const days = daysBetween(c.startsOn, c.endsOn);
      if (days < 1) errors.push('종료일은 시작일보다 뒤여야 합니다.');
      if (days > MAX_DAYS) errors.push(`모금 기간은 최대 ${MAX_DAYS}일입니다.`);
    }
    if (!(c.refundPolicy || '').trim()) errors.push('반환·환불 정책을 입력해 주세요.');
    const placeholder = [c.title, c.summary, c.story, ...c.rewards.flatMap(r => [r.title, r.description, r.estimatedDelivery])].some(t => String(t || '').includes('[확인필요]'));
    if (placeholder) errors.push("'[확인필요]'로 표시된 자리(도서명·출간 일정 등)를 실제 내용으로 바꿔 주세요.");
    if (c.ownerOrg && isDirect(c) && !c.directPledgeUrl) errors.push('회원 펀딩은 후원금을 개설자가 직접 받습니다. 개설자의 결제·후원 안내 페이지 주소(https://)를 입력해 주세요.');
    if (!digitalApproved && !(c.ownerOrg && isDirect(c)) && c.rewards.some(r => r.delivery === 'digital')) errors.push('디지털(무형) 리워드는 무형 상품용 결제 상점이 승인된 뒤에 열 수 있습니다. 지금은 실물 리워드나 리워드 없는 후원으로 구성해 주세요.');
  }
  return errors;
}

export function isOpen(c, now = new Date()) {
  const d = today(now);
  return c.status === 'live' && c.startsOn <= d && d <= c.endsOn;
}
export function progress(c) {
  const pct = c.goalAmount > 0 ? Math.floor((c.raisedAmount / c.goalAmount) * 100) : 0;
  return { pct, capLeft: Math.max(0, PUBLIC_CAP_KRW - 1 - c.raisedAmount) };
}
export function publicView(c, now = new Date()) {
  const direct = isDirect(c);
  const raised = direct ? Number(c.reportedAmount || 0) : c.raisedAmount;
  const backers = direct ? Number(c.reportedBackers || 0) : c.backerCount;
  return {
    slug: c.slug, title: c.title, summary: c.summary, story: c.story, kind: c.kind, kindLabel: KINDS[c.kind] || '',
    organizerName: c.organizerName, contactEmail: c.contactEmail, ownerOrgLabel: PHASE1_ORGS[c.ownerOrg] || '개설자',
    goalAmount: c.goalAmount, raisedAmount: raised, backerCount: backers, startsOn: c.startsOn, endsOn: c.endsOn,
    refundPolicy: c.refundPolicy, rewards: c.rewards, open: isOpen(c, now), status: c.status, statusLabel: STATUS[c.status], ...progress({ ...c, raisedAmount: raised }),
    mode: direct ? 'direct' : 'ekodi', directPledgeUrl: direct ? c.directPledgeUrl || '' : '', reportedAt: direct ? c.reportedAt || '' : '',
  };
}

/* ------------------------------------------------------------------ HTML --- */

const CSS = `:root{--ink:#1b2420;--muted:#5f6b64;--line:#e0e6e2;--bg:#f6f7f5;--brand:#1f6a4b;--accent:#b5652a;--red:#a43636;--w:min(1080px,calc(100% - 28px))}
*{box-sizing:border-box}body{margin:0;font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;color:var(--ink);background:var(--bg);line-height:1.65}
a{color:var(--brand)}header.top{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid var(--line)}
.wrap{width:var(--w);margin:0 auto}.bar{display:flex;align-items:center;gap:18px;min-height:58px}.bar .brand{font-weight:800;color:var(--ink);text-decoration:none;font-size:18px}
.bar nav{display:flex;gap:14px;margin-left:auto;flex-wrap:wrap}.bar nav a{text-decoration:none;color:var(--muted);font-weight:600}
main{width:var(--w);margin:24px auto 48px}h1{font-size:28px;line-height:1.3;margin:0 0 8px}h2{font-size:20px;margin:28px 0 10px}
.lead{color:var(--muted);margin:0 0 22px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px}.card h3{margin:6px 0;font-size:18px}
.tag{display:inline-block;font-size:12px;font-weight:700;padding:2px 8px;border-radius:99px;background:#e7f1ec;color:var(--brand)}
.tag.warn{background:#fbefe4;color:var(--accent)}.meter{height:8px;border-radius:99px;background:#eceeed;overflow:hidden;margin:10px 0 6px}
.meter i{display:block;height:100%;background:var(--brand)}.row{display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between}
.muted{color:var(--muted);font-size:14px}.notice{border-left:4px solid var(--accent);background:#fff;padding:12px 14px;border-radius:8px;margin:14px 0}
.notice.ok{border-color:var(--brand)}.notice.err{border-color:var(--red)}button,.btn{display:inline-block;border:0;border-radius:10px;background:var(--brand);color:#fff;font-weight:700;padding:10px 16px;cursor:pointer;text-decoration:none;font-size:15px}
button.ghost,.btn.ghost{background:#fff;color:var(--brand);border:1px solid var(--brand)}button:disabled{opacity:.5;cursor:not-allowed}
label{display:block;font-weight:600;margin:12px 0 4px}input,select,textarea{width:100%;padding:9px 10px;border:1px solid #cfd8d3;border-radius:8px;font:inherit;background:#fff}
textarea{min-height:110px}.cols{display:grid;grid-template-columns:2fr 1fr;gap:20px}@media(max-width:820px){.cols{grid-template-columns:1fr}}
.reward{border:1px solid var(--line);border-radius:12px;padding:14px;margin:10px 0;background:#fff}.reward.sel{border-color:var(--brand);box-shadow:0 0 0 2px #cfe5da}
.story{white-space:pre-wrap}table{width:100%;border-collapse:collapse;background:#fff}th,td{border-bottom:1px solid var(--line);padding:8px;text-align:left;font-size:14px;vertical-align:top}
footer.biz{border-top:1px solid var(--line);background:#fff;padding:22px 0;font-size:13px;color:var(--muted)}footer.biz p{margin:4px 0}
.tabs{display:flex;gap:8px;margin:14px 0;overflow-x:auto;padding-bottom:4px}.tabs button,th,.nowrap{white-space:nowrap}
.problems{margin:8px 0 0;padding-left:20px}
.studio .notice{margin:10px 0}.mine-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:12px 0}.chips{display:flex;gap:8px;flex-wrap:wrap}
.chip{border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:99px;padding:6px 12px;font-weight:600;font-size:14px}.chip.on{border-color:var(--brand);box-shadow:0 0 0 2px #cfe5da}.chip small{color:var(--muted);font-weight:500;margin-left:6px}.chip small.err{color:var(--red)}
.ptabs{margin:12px 0 4px;border-bottom:1px solid var(--line);padding-bottom:8px}.ptabs .dot{display:inline-block;min-width:18px;padding:0 5px;border-radius:99px;background:var(--red);color:#fff;font-size:12px;line-height:18px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:0 16px}.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:0 16px}.span2{grid-column:1/-1}
@media(max-width:640px){.grid2,.grid3{grid-template-columns:1fr}}
.rw-head,.rw{display:grid;grid-template-columns:3fr 1.2fr 1.3fr .8fr auto;gap:8px;align-items:start}.rw-head{font-size:13px;color:var(--muted);font-weight:700;padding:4px 0}
.rw{border-bottom:1px solid var(--line);padding:8px 0}.rw input,.rw select{padding:7px 8px}.rw .sub{display:grid;gap:6px}.rw .del{background:#fff;color:var(--red);border:1px solid #e6c9c9;padding:7px 10px}
@media(max-width:640px){.rw-head{display:none}.rw{grid-template-columns:1fr 1fr}.rw .sub{grid-column:1/-1}}
.actionbar{position:sticky;bottom:0;z-index:3;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:#fff;border-top:1px solid var(--line);margin:16px -18px -18px;padding:12px 18px;border-radius:0 0 14px 14px}
.ab-msg{flex:1;min-width:220px;font-size:14px}.ab-msg.err{color:var(--red)}.ab-msg.ok{color:var(--brand)}.ab-msg .problems{margin:4px 0 0;font-size:13px}.ab-btns{display:flex;gap:8px}.next{font-weight:700}.next.err{color:var(--red)}.next.ok{color:var(--brand)}
@media(max-width:640px){table.list,table.list tbody,table.list tr,table.list td{display:block;width:100%}table.list tr:first-child{display:none}table.list tr{border-bottom:1px solid var(--line);padding:8px 0}table.list td{border:0;padding:3px 8px}}.tabs button{background:#fff;color:var(--ink);border:1px solid var(--line)}.tabs .count{display:inline-block;min-width:22px;margin-left:4px;padding:0 6px;border-radius:99px;background:#e7f1ec;color:var(--brand);font-size:13px;line-height:20px}.tabs button.on .count{background:#fff}.tabs button.empty .count{background:#eceeed;color:var(--muted)}.tabs button.on{background:var(--brand);color:#fff}
.hide{display:none!important}`;

function shell(title, body, { noindex = false, description = '', scripts = '', canonical = PUBLIC_PATH } = {}) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>${noindex ? '<meta name="robots" content="noindex,nofollow">' : `<meta name="description" content="${escapeHtml(description || '누구나 후원하고, 에코디 회원은 직접 펀딩을 기획·운영하는 에코디 펀딩')}"><link rel="canonical" href="https://ekodi.kr${escapeHtml(canonical)}">`}
<style>${CSS}</style></head><body>
<header class="top"><div class="wrap bar"><a class="brand" href="${PUBLIC_PATH}">에코디 펀딩</a><nav><a href="${PUBLIC_PATH}">펀딩 둘러보기</a><a href="${GUIDE_PATH}">펀딩 안내</a><a href="${STUDIO_PATH}">펀딩 만들기</a></nav></div></header>
${body}
<footer class="biz"><div class="wrap">
<p><b>에코디 펀딩</b> 운영: ${BUSINESS.name} · 대표 ${BUSINESS.owner} · 사업자등록번호 ${BUSINESS.bizNo} · 통신판매업 신고 ${BUSINESS.mailOrder}</p>
<p>${BUSINESS.address} · 문의 ${BUSINESS.email}</p>
<p>에코디비즈는 펀딩 개설자와 후원자를 연결하는 중개자이며, 펀딩의 이행 책임은 각 개설자에게 있습니다. 다만 중개 과정에서 에코디비즈의 고의나 과실로 생긴 손해는 에코디비즈가 책임집니다.</p>
<p>공개 모금은 펀딩마다 ${won(PUBLIC_CAP_KRW)} 미만으로만 운영합니다. 회원 펀딩의 후원금은 개설자가 직접 받으며 에코디는 결제·정산을 대행하지 않습니다. 증권형·대출형은 제공하지 않습니다.</p>
</div></footer>${scripts}</body></html>`;
}

function meter(v) { return `<div class="meter"><i style="width:${Math.min(100, Math.max(0, v.pct))}%"></i></div>`; }

export function renderHome(campaigns = [], now = new Date()) {
  const views = campaigns.map(c => publicView(c, now));
  const cards = views.map(v => `<article class="card"><span class="tag">${escapeHtml(v.kindLabel)}</span> <span class="tag ${v.open ? '' : 'warn'}">${v.open ? '모금 중' : escapeHtml(v.statusLabel === '모금 중' ? '모금 기간 아님' : v.statusLabel)}</span>
<h3><a href="${PUBLIC_PATH}/c/${escapeHtml(v.slug)}">${escapeHtml(v.title)}</a></h3><p class="muted">${escapeHtml(v.summary)}</p>${meter(v)}
<div class="row muted"><span><b>${v.pct}%</b> · ${won(v.raisedAmount)}</span><span>~ ${escapeHtml(v.endsOn)}</span></div><p class="muted">${escapeHtml(v.organizerName)}</p></article>`).join('');
  return shell('에코디 펀딩 · 누구나 후원하고 함께 만드는 펀딩', `<main>
<h1>에코디 펀딩</h1><p class="lead">누구나 둘러보고 후원할 수 있습니다. 에코디 회원은 직접 펀딩을 기획하고 운영할 수 있습니다.</p>
<div class="row"><a class="btn" href="${STUDIO_PATH}">내 펀딩 만들기</a><a class="btn ghost" href="${GUIDE_PATH}">펀딩 종류와 규칙 보기</a></div>
<h2>진행 중인 펀딩</h2>${cards ? `<div class="grid">${cards}</div>` : '<div class="card">곧 첫 펀딩이 열립니다. 조금만 기다려 주세요.</div>'}
</main>`);
}

export function renderGuide() {
  return shell('펀딩 안내 · 에코디 펀딩', `<main><h1>펀딩 종류와 규칙</h1><p class="lead">에코디 펀딩은 법이 허락하는 범위 안에서, 개설자와 후원자 모두를 지키는 방식으로 운영합니다.</p>
<table><tr><th>종류</th><th>에코디에서</th><th>안내</th></tr>
<tr><td>후원형(리워드)</td><td>지금 이용 가능</td><td>후원한 금액에 맞는 리워드(책·상품·행사 등)를 받습니다. 이미 시중에 팔리는 상품은 펀딩이 아니라 에코디몰에서 판매합니다.</td></tr>
<tr><td>기부형</td><td>지금 이용 가능</td><td>대가 없이 돕는 모금입니다. 불특정 다수에게 1천만원 이상을 모으려면 기부금품법에 따른 모집등록이 필요하므로, 에코디는 공개 모금을 1천만원 미만으로 제한합니다.</td></tr>
<tr><td>증권형</td><td>제공하지 않음</td><td>금융위원회에 등록한 온라인소액투자중개업자만 모집할 수 있는 업종이라 에코디 펀딩에서는 다루지 않습니다.</td></tr>
<tr><td>대출형</td><td>제공하지 않음</td><td>온라인투자연계금융업자로 등록한 회사만 중개할 수 있는 업종이라 에코디 펀딩에서는 다루지 않습니다.</td></tr></table>
<h2>후원금은 누가 받나요?</h2><table><tr><th>개설 주체</th><th>후원 방식</th></tr>
<tr><td>에코디 조직(에코디비즈·에코디출판)</td><td>에코디 펀딩 화면에서 바로 결제합니다. 후원금은 에코디비즈가 받고 환불도 책임집니다.</td></tr>
<tr><td>에코디 회원·단체</td><td><b>직접후원</b> — 후원 버튼을 누르면 개설자의 결제·후원 안내 페이지로 이동합니다. 후원금은 개설자가 직접 받고, 영수증·환불·리워드 이행도 개설자가 책임집니다. 에코디는 결제와 정산을 대행하지 않으며, 진행률은 개설자가 보고한 금액 기준입니다.</td></tr></table>
<h2>다른 홈페이지에 붙이기</h2><p>모금 중인 펀딩은 진행 카드를 교회·단체·가게 홈페이지에 한 줄로 붙일 수 있습니다. 펀딩 만들기 화면에서 삽입 코드를 복사하세요.</p>
<h2>펀딩을 열려면</h2><ol><li>로그인해 <a href="${STUDIO_PATH}">펀딩 만들기</a>에서 계획서를 작성합니다.</li><li>심사를 요청하면 에코디비즈가 내용과 반환 정책을 확인합니다.</li><li>승인되면 시작일부터 공개됩니다. 회원 펀딩은 직접후원 방식이므로 개설자의 결제·후원 안내 페이지 주소가 꼭 필요합니다.</li></ol>
<h2>후원자 보호</h2><p class="story">${escapeHtml(DEFAULT_REFUND_POLICY)}</p></main>`, { description: '에코디 펀딩의 종류(후원형·기부형)와 직접후원 방식, 개설 절차, 후원자 보호 규칙', canonical: GUIDE_PATH });
}

export function renderCampaign(c, { now = new Date(), payment = { ready: false } } = {}) {
  const v = publicView(c, now);
  const rewards = v.rewards.map(r => `<div class="reward" data-reward="${escapeHtml(r.id)}"><div class="row"><b>${escapeHtml(r.title)}</b><b>${won(r.amount)}</b></div>
<p class="muted">${escapeHtml(r.description)}</p><p class="muted">${escapeHtml(DELIVERY[r.delivery])}${r.estimatedDelivery ? ` · ${escapeHtml(r.estimatedDelivery)}` : ''}${r.limit ? ` · ${r.limit}개 한정` : ''}</p>
${v.open ? (v.mode === 'direct' ? `<a class="btn" href="${escapeHtml(v.directPledgeUrl)}" target="_blank" rel="noopener nofollow">개설자 페이지에서 후원</a>` : `<button type="button" data-pick="${escapeHtml(r.id)}">이것으로 후원</button>`) : ''}</div>`).join('');
  const directNote = v.mode === 'direct' ? `<div class="notice">이 펀딩의 후원금은 개설자(${escapeHtml(v.organizerName)})가 직접 받습니다. 에코디는 결제·정산에 관여하지 않으며, 영수증·환불·리워드 이행은 개설자가 책임집니다. 모금액은 개설자 보고 기준${v.reportedAt ? `(${escapeHtml(v.reportedAt.slice(0, 10))} 갱신)` : ''}입니다.</div>` : '';
  const closedNote = !v.open ? `<div class="notice">${v.status === 'waiting_payout' ? '개설자의 직접후원 주소가 확인되면 공개됩니다.' : v.status === 'live' ? `모금 기간(${escapeHtml(v.startsOn)} ~ ${escapeHtml(v.endsOn)})이 아닙니다.` : `지금은 ${escapeHtml(v.statusLabel)} 상태입니다.`}</div>` : '';
  const payNote = v.open && !payment.ready && v.mode !== 'direct' ? '<div class="notice">결제 연결을 마무리하고 있습니다. 아래에 이메일을 남기시면 결제가 열릴 때 알려 드립니다.</div>' : '';
  const form = `<form id="pledge" class="card hide"><h3>후원 정보</h3><p class="muted" id="pickLabel"></p>
<label for="pName">이름</label><input id="pName" maxlength="60" required autocomplete="name">
<label for="pEmail">이메일</label><input id="pEmail" type="email" maxlength="254" required autocomplete="email">
<label for="pPhone">휴대폰 (리워드 배송 안내용)</label><input id="pPhone" maxlength="20" autocomplete="tel">
<label><input type="checkbox" id="pAgree" required style="width:auto"> 반환·환불 정책과 개인정보 수집(이름·이메일·휴대폰, 펀딩 종료 후 리워드 이행 완료까지 보관)에 동의합니다.</label>
<button id="pGo" type="submit">결제하기</button><p id="pMsg" class="muted"></p></form>`;
  const interest = `<form id="interest" class="card"><h3>소식 받기</h3><p class="muted">이 펀딩의 결제 시작·마감 소식을 이메일로 받습니다.</p>
<input id="iEmail" type="email" maxlength="254" placeholder="이메일" required><label><input type="checkbox" id="iAgree" required style="width:auto"> 이 펀딩 소식을 받기 위한 이메일 수집에 동의합니다(펀딩 종료 시 삭제).</label><button type="submit">알림 신청</button><p id="iMsg" class="muted"></p></form>`;
  const client = `${inline(campaignClient, JSON.stringify({ slug: v.slug, api: API, pay: Boolean(payment.ready) }))}${payment.ready ? '<script src="https://js.tosspayments.com/v2/standard"></script>' : ''}`;
  return shell(`${v.title} · 에코디 펀딩`, `<main><span class="tag">${escapeHtml(v.kindLabel)}</span>
<h1>${escapeHtml(v.title)}</h1><p class="lead">${escapeHtml(v.summary)}</p>
<div class="cols"><section><div class="card story">${escapeHtml(v.story)}</div><h2>반환·환불 정책</h2><div class="card story">${escapeHtml(v.refundPolicy)}</div>
<p class="muted">개설: ${escapeHtml(v.organizerName)} (${escapeHtml(v.ownerOrgLabel)}) · 문의 <a href="mailto:${escapeHtml(v.contactEmail)}">${escapeHtml(v.contactEmail)}</a></p></section>
<aside><div class="card"><b style="font-size:24px">${won(v.raisedAmount)}</b><p class="muted">목표 ${won(v.goalAmount)} · ${v.pct}% · 후원자 ${v.backerCount}명</p>${meter(v)}
<p class="muted">모금 기간 ${escapeHtml(v.startsOn)} ~ ${escapeHtml(v.endsOn)}</p></div>${directNote}${closedNote}${payNote}
<h2>${v.kind === 'donation' ? '후원 금액' : '리워드'} 선택</h2>${rewards}${v.mode === 'direct' ? '' : v.open && payment.ready ? form : v.status === 'closed' ? '' : interest}</aside></div></main>`, { description: v.summary, scripts: v.mode === 'direct' ? '' : client, canonical: `${PUBLIC_PATH}/c/${v.slug}` });
}

/** 외부 홈페이지용 진행 카드(iframe). 결제·개인정보 입력 없음 — 클릭하면 에코디 펀딩 상세로 이동한다. */
export function renderEmbed(c, now = new Date()) {
  const v = publicView(c, now);
  const href = `https://ekodi.kr${PUBLIC_PATH}/c/${escapeHtml(v.slug)}`;
  const state = v.open ? '모금 중' : v.status === 'closed' ? '종료' : v.status === 'live' ? `${escapeHtml(v.startsOn)} 시작` : escapeHtml(v.statusLabel);
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${escapeHtml(v.title)} · 에코디 펀딩</title><style>body{margin:0;font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;color:#1b2420;background:transparent}
a.card{display:block;text-decoration:none;color:inherit;background:#fff;border:1px solid #e0e6e2;border-radius:14px;padding:14px 16px}.top{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:#5f6b64}
b.t{display:block;font-size:16px;margin:6px 0 2px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.meter{height:8px;border-radius:99px;background:#eceeed;overflow:hidden;margin:10px 0 6px}
.meter i{display:block;height:100%;background:#1f6a4b}.row{display:flex;justify-content:space-between;font-size:13px;color:#5f6b64}.go{margin-top:10px;display:inline-block;background:#1f6a4b;color:#fff;border-radius:9px;padding:7px 12px;font-weight:700;font-size:14px}</style></head>
<body><a class="card" href="${href}" target="_blank" rel="noopener"><div class="top"><span>에코디 펀딩 · ${escapeHtml(v.kindLabel)}</span><span>${state}</span></div>
<b class="t">${escapeHtml(v.title)}</b><div class="row"><span>${escapeHtml(v.organizerName)}</span><span>~ ${escapeHtml(v.endsOn)}</span></div>${meter(v)}
<div class="row"><span><b>${v.pct}%</b> · ${won(v.raisedAmount)}${v.mode === 'direct' ? ' (개설자 보고)' : ''}</span><span>목표 ${won(v.goalAmount)}</span></div>
<span class="go">${v.open ? '자세히 보고 후원하기' : '펀딩 보기'}</span></a></body></html>`;
}

export function embedCode(slug) {
  return `<iframe src="https://ekodi.kr${EMBED_PATH}/${slug}" title="에코디 펀딩" width="100%" height="190" style="border:0;max-width:480px" loading="lazy"></iframe>`;
}

export function renderResult(ok, message, slug = '') {
  return shell(ok ? '후원 완료 · 에코디 펀딩' : '결제 안내 · 에코디 펀딩', `<main><h1>${ok ? '후원해 주셔서 고맙습니다' : '결제가 완료되지 않았습니다'}</h1>
<div class="notice ${ok ? 'ok' : 'err'}" id="resultMsg">${escapeHtml(message)}</div><p><a class="btn ghost" href="${PUBLIC_PATH}${slug ? `/c/${escapeHtml(slug)}` : ''}">펀딩으로 돌아가기</a></p></main>`, { noindex: true });
}

export function renderSuccessShell(slug) {
  return shell('후원 확인 중 · 에코디 펀딩', `<main><h1>후원을 확인하고 있습니다</h1><div class="notice" id="resultMsg">잠시만 기다려 주세요…</div>
<p><a class="btn ghost" href="${PUBLIC_PATH}/c/${escapeHtml(slug)}">펀딩으로 돌아가기</a></p></main>`, { noindex: true, scripts: `${inline(successClient, JSON.stringify({ api: API }))}` });
}

/* ------------------------------------------------------------ Client code --- */

// Wrangler bundles with esbuild keep-names, which injects __name(...) calls into these functions.
// They are shipped to the browser via toString(), so every inline script carries the same helper.
export const NAME_PRELUDE = 'const __name=(t,v)=>Object.defineProperty(t,"name",{value:v,configurable:true});';
function inline(fn, arg) { return `<script>{${NAME_PRELUDE}(${fn.toString()})(${arg})}</script>`; }

function campaignClient(cfg) {
  const $ = id => document.getElementById(id);
  let picked = '';
  async function post(path, body) {
    const r = await fetch(cfg.api + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || '처리하지 못했습니다.');
    return d;
  }
  document.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {
    picked = b.dataset.pick;
    document.querySelectorAll('.reward').forEach(n => n.classList.toggle('sel', n.dataset.reward === picked));
    const form = $('pledge') || $('interest'); form.classList.remove('hide');
    if ($('pickLabel')) $('pickLabel').textContent = '선택: ' + b.closest('.reward').querySelector('b').textContent;
    form.scrollIntoView({ behavior: 'smooth' });
  });
  if ($('interest')) $('interest').onsubmit = async e => {
    e.preventDefault();
    try { const d = await post(`/public/campaigns/${cfg.slug}/interest`, { email: $('iEmail').value, agree: $('iAgree').checked }); $('iMsg').textContent = d.message; }
    catch (x) { $('iMsg').textContent = x.message; }
  };
  if ($('pledge')) $('pledge').onsubmit = async e => {
    e.preventDefault(); $('pGo').disabled = true; $('pMsg').textContent = '결제를 준비하고 있습니다…';
    try {
      const o = await post(`/public/campaigns/${cfg.slug}/pledge`, { rewardId: picked, name: $('pName').value, email: $('pEmail').value, phone: $('pPhone').value, agree: $('pAgree').checked });
      const toss = window.TossPayments(o.clientKey);
      await toss.payment({ customerKey: 'ANONYMOUS' }).requestPayment({ method: 'CARD', amount: { currency: 'KRW', value: o.amount }, orderId: o.orderId, orderName: o.orderName, customerName: o.customerName, customerEmail: o.customerEmail, successUrl: o.successUrl, failUrl: o.failUrl });
    } catch (x) { $('pMsg').textContent = x.message || '결제를 시작하지 못했습니다.'; $('pGo').disabled = false; }
  };
}

function successClient(cfg) {
  const q = new URLSearchParams(location.search);
  const out = document.getElementById('resultMsg');
  fetch(cfg.api + '/public/confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ paymentKey: q.get('paymentKey'), orderId: q.get('orderId'), amount: Number(q.get('amount')) }) })
    .then(r => r.json().then(d => ({ ok: r.ok, d }))).then(({ ok, d }) => {
      out.textContent = ok ? `${d.message} (후원번호 ${d.orderId})` : (d.error || '결제를 확인하지 못했습니다.');
      out.className = 'notice ' + (ok ? 'ok' : 'err');
      history.replaceState(null, '', location.pathname);
    }).catch(() => { out.textContent = '결제 확인 중 연결이 끊겼습니다. 결제 내역이 있으면 문의 메일로 알려 주세요.'; });
}

function authClientHelpers() {
  const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const SESSION_KEY = 'ekodi-funding-session';
  function stored() { try { const v = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); return v?.accessToken ? v : null; } catch { return null; } }
  const CENTRAL_KEY = 'sb-renzehysxirjilvdxacv-auth-token';
  // The central EKODI login (ekodi.kr/auth) keeps its Supabase session on this same origin. Access tokens live
  // about an hour; like every other EKODI page we renew it with the stored refresh token instead of asking the
  // person to log in again ("이미 로그인되어 있으면 다시 로그인하지 않는다").
  async function central() {
    let v = null;
    try { v = JSON.parse(localStorage.getItem(CENTRAL_KEY) || 'null'); } catch { v = null; }
    if (v?.access_token && (!v.expires_at || v.expires_at > Date.now() / 1000 + 60)) return { accessToken: v.access_token };
    if (v?.refresh_token) {
      try {
        const r = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token: v.refresh_token }) });
        const d = await r.json().catch(() => ({}));
        if (r.ok && d.access_token) {
          const next = { ...v, ...d, expires_at: d.expires_at || Math.floor(Date.now() / 1000) + Number(d.expires_in || 3600) };
          try { localStorage.setItem(CENTRAL_KEY, JSON.stringify(next)); } catch {}
          return { accessToken: d.access_token };
        }
      } catch {}
    }
    try { const t = sessionStorage.getItem('ekodi-auth-token'); if (t) return { accessToken: t }; } catch {}
    return null;
  }
  async function session() {
    const params = new URLSearchParams(location.hash.slice(1)); const hash = params.get('ekodi_token');
    if (!hash) return (await central()) || stored();
    const r = await fetch(SUPABASE_URL + '/auth/v1/verify', { method: 'POST', headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ token_hash: hash, type: params.get('ekodi_type') || 'email' }) });
    const d = await r.json().catch(() => ({})); if (!r.ok || !d.access_token) throw new Error('로그인 연결에 실패했습니다.');
    const v = { accessToken: d.access_token }; sessionStorage.setItem(SESSION_KEY, JSON.stringify(v)); history.replaceState(null, '', location.pathname + location.search); return v;
  }
  function login() { const u = new URL('https://ekodi.kr/auth/'); u.searchParams.set('site', 'funding'); u.searchParams.set('return_to', location.origin + location.pathname); location.href = u.href; }
  function forget() { sessionStorage.removeItem(SESSION_KEY); }
  return { session, login, forget };
}

function studioClient(cfg) {
  const auth = (cfg.helpers)();
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wonf = n => (Math.trunc(Number(n) || 0)).toLocaleString('ko-KR') + '원';
  let token = ''; let me = null; let list = []; let editing = null;
  async function api(path, options = {}) {
    const r = await fetch(cfg.api + path, { ...options, cache: 'no-store', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' } });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) {
      auth.forget();
      const again = !options.retried && await auth.session();
      if (again?.accessToken && again.accessToken !== token) { token = again.accessToken; return api(path, { ...options, retried: true }); }
      auth.login(); throw new Error('로그인이 필요합니다.');
    }
    if (!r.ok) throw Object.assign(new Error(d.error || '처리하지 못했습니다.'), { data: d });
    return d;
  }
  function say(t, type = '', items = []) {
    const editorOpen = $('editor') && !$('editor').classList.contains('hide');
    $('state').classList.toggle('hide', editorOpen);
    for (const id of editorOpen ? ['stateBottom'] : ['state']) {
      const box = $(id); if (!box) continue;
      box.className = (id === 'stateBottom' ? 'ab-msg ' : 'notice ') + type; box.textContent = t;
      if (items.length) { const ul = document.createElement('ul'); ul.className = 'problems'; items.forEach(i => { const li = document.createElement('li'); li.textContent = i; ul.appendChild(li); }); box.appendChild(ul); }
    }
  }
  function nextStep(c) {
    if (c.status === 'draft' || c.status === 'rejected') return c.problems?.length ? ['err', `보완 필요 ${c.problems.length}건`] : ['ok', '심사 요청을 눌러 주세요'];
    return ({ review: ['', '운영자 심사 대기'], waiting_payout: ['err', '직접후원 주소 확인 필요'], live: ['ok', '모금 중'], closed: ['', '종료'] })[c.status] || ['', ''];
  }
  function rewardRow(r = {}) {
    const div = document.createElement('div'); div.className = 'rw reward-row';
    const opts = Object.entries(cfg.delivery).map(([k, v]) => `<option value="${k}"${r.delivery === k ? ' selected' : ''}>${k === 'digital' && !cfg.digital ? v + ' (승인 후)' : v}</option>`).join('');
    div.innerHTML = `<div class="sub"><input data-k="title" maxlength="80" placeholder="이름 (예: 종이책 1권)" value="${esc(r.title)}"><input data-k="description" maxlength="400" placeholder="설명" value="${esc(r.description)}"></div>
<div class="sub"><input data-k="amount" type="number" min="1000" step="1000" placeholder="금액" value="${esc(r.amount)}"><input data-k="estimatedDelivery" maxlength="80" placeholder="전달 시기" value="${esc(r.estimatedDelivery)}"></div>
<select data-k="delivery">${opts}</select><input data-k="limit" type="number" min="0" title="0=무제한" placeholder="0=무제한" value="${esc(r.limit || 0)}">
<input type="hidden" data-k="id" value="${esc(r.id)}"><button type="button" class="del" data-del title="삭제">✕</button>`;
    div.querySelector('[data-del]').onclick = () => div.remove();
    $('rewards').appendChild(div);
  }
  const PANE_RULES = [['rewards', /리워드|후원 금액|선택지|디지털|기부형/], ['refund', /반환/], ['goal', /목표 금액|모금 기간|시작일|종료일|1,000만원|10,000,000/], ['story', /이야기|\[확인필요\]/], ['share', /직접후원|https:/], ['basic', /./]];
  const paneOf = msg => PANE_RULES.find(([, re]) => re.test(msg))[0];
  function showPane(k) {
    document.querySelectorAll('[data-pane]').forEach(b => b.classList.toggle('on', b.dataset.pane === k));
    document.querySelectorAll('.pane').forEach(p => p.classList.toggle('hide', p.dataset.for !== k));
  }
  function markPanes(problems = []) {
    const counts = {}; problems.forEach(m => { const k = paneOf(m); counts[k] = (counts[k] || 0) + 1; });
    document.querySelectorAll('[data-pane]').forEach(b => { const d = b.querySelector('.dot'); const n = counts[b.dataset.pane] || 0; d.textContent = n; d.classList.toggle('hide', !n); });
    return counts;
  }
  function fill(c = {}, keepPane = false) {
    editing = c.id || null;
    for (const k of ['slug', 'title', 'summary', 'story', 'organizerName', 'contactEmail', 'goalAmount', 'startsOn', 'endsOn', 'refundPolicy', 'directPledgeUrl']) $('f_' + k).value = c[k] ?? '';
    $('f_kind').value = c.kind || 'reward';
    if (me?.isOperator) $('f_ownerOrg').value = c.ownerOrg || 'publishing';
    $('directBox').classList.toggle('hide', Boolean(me?.isOperator && cfg.orgs[$('f_ownerOrg').value]));
    if (!c.refundPolicy) $('f_refundPolicy').value = cfg.refund;
    $('rewards').innerHTML = ''; (c.rewards?.length ? c.rewards : [{}]).forEach(rewardRow);
    const locked = c.status && !['draft', 'rejected', 'waiting_payout'].includes(c.status);
    document.querySelectorAll('#form input,#form select,#form textarea,#form button:not([data-pane]):not(#btnWithdraw)').forEach(n => n.disabled = Boolean(locked));
    $('formTitle').textContent = editing ? `편집: ${c.title || ''} (${cfg.status[c.status] || ''})` : '새 펀딩 계획서';
    $('reviewNote').textContent = c.reviewNote ? '심사 의견: ' + c.reviewNote : '';
    $('btnSubmit').classList.toggle('hide', !editing || locked); $('btnWithdraw').classList.toggle('hide', c.status !== 'review');
    $('btnSave').classList.toggle('hide', Boolean(locked));
    $('btnWithdraw').disabled = false; $('editor').classList.remove('hide');
    const shown = c.status === 'live' || c.status === 'closed';
    $('liveBox').classList.toggle('hide', !shown);
    if (shown) {
      $('embedCode').value = `<iframe src="${location.origin}/funding/embed/${c.slug}" title="에코디 펀딩" width="100%" height="190" style="border:0;max-width:480px" loading="lazy"></iframe>`;
      const direct = !cfg.orgs[c.ownerOrg];
      $('reportBox').classList.toggle('hide', !direct || c.status !== 'live');
      $('r_amount').value = c.reportedAmount || 0; $('r_backers').value = c.reportedBackers || 0;
      $('reportBox').querySelectorAll('input,button').forEach(n => n.disabled = false); $('btnCopy').disabled = false;
    }
    const counts = markPanes(locked ? [] : (c.problems || []));
    if (!keepPane) showPane(Object.keys(counts)[0] && !locked ? paneOf((c.problems || [])[0]) : 'basic');
    const [type, text] = nextStep(c);
    const lockedNote = { review: '운영자 심사 중이라 수정할 수 없습니다. 고치려면 아래 \'심사 요청 취소\'를 누르세요.', live: '모금 중인 펀딩은 후원자 보호를 위해 내용을 바꿀 수 없습니다.' + (me?.isOperator ? '' : ' 바꿀 내용이 있으면 운영자에게 알려 주세요.'), waiting_payout: '직접후원 주소(공유 탭)를 입력하고 다시 심사를 요청해 주세요.', closed: '종료된 펀딩입니다.' }[c.status];
    if (editing) say(locked ? `${cfg.status[c.status] || ''} — ${lockedNote || text}` : c.problems?.length ? '심사 요청 전에 아래를 고쳐 주세요.' : `상태: ${cfg.status[c.status] || ''} — ${text}`, locked ? type : c.problems?.length ? 'err' : type, locked ? [] : (c.problems || []));
  }
  function collect() {
    const body = {}; for (const k of ['slug', 'title', 'summary', 'story', 'organizerName', 'contactEmail', 'goalAmount', 'startsOn', 'endsOn', 'refundPolicy', 'kind', 'directPledgeUrl']) body[k] = $('f_' + k).value;
    body.goalAmount = Number(body.goalAmount);
    body.rewards = [...document.querySelectorAll('#rewards .reward-row')].map(n => Object.fromEntries([...n.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.type === 'number' ? Number(i.value) : i.value])));
    if (me?.isOperator) body.ownerOrg = $('f_ownerOrg').value;
    return body;
  }
  function render() {
    $('mine').innerHTML = list.length ? list.map(c => { const [t, n] = nextStep(c); return `<button type="button" class="chip${c.id === editing ? ' on' : ''}" data-open="${esc(c.id)}">${esc(c.title)}<small>${esc(cfg.status[c.status])}</small>${n && n !== cfg.status[c.status] ? `<small class="${t}">${esc(n)}</small>` : ''}</button>`; }).join('') : '<span class="muted">아직 만든 펀딩이 없습니다.</span>';
    document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { fill(list.find(c => c.id === b.dataset.open)); render(); });
  }
  async function load() { list = (await api('/studio/campaigns')).campaigns || []; render(); }
  async function save(e) {
    e?.preventDefault?.();
    try {
      const body = collect();
      const d = editing ? await api('/studio/campaigns/' + editing, { method: 'PUT', body: JSON.stringify(body) }) : await api('/studio/campaigns', { method: 'POST', body: JSON.stringify(body) });
      await load(); fill({ ...d.campaign, problems: d.warnings || [] }, true); render();
      if (d.warnings?.length) say('저장했습니다. 다만 심사를 요청하려면 아래를 고쳐 주세요.', 'err', d.warnings);
      else say("저장했습니다. 이제 아래 '심사 요청' 버튼을 눌러 주세요.", 'ok');
      return true;
    } catch (x) { const errs = x.data?.errors || []; markPanes(errs); if (errs.length) showPane(paneOf(errs[0])); say(x.message, 'err', errs); return false; }
  }
  async function act(path, confirmText) {
    if (confirmText && !confirm(confirmText)) return;
    try {
      if (path === 'submit' && !(await save())) return;
      const d = await api(`/studio/campaigns/${editing}/${path}`, { method: 'POST', body: '{}' }); await load(); fill(d.campaign, true); render(); say(d.message, 'ok');
    } catch (x) { say(x.message, 'err', x.data?.errors || []); }
  }
  (async () => {
    try {
      const s = await auth.session(); if (!s?.accessToken) { $('loginBox').classList.remove('hide'); say('펀딩을 만들려면 로그인해 주세요.'); return; }
      token = s.accessToken; me = await api('/studio/me');
      $('who').textContent = me.email + (me.isOperator ? ' · 운영자' : ' · 에코디 회원');
      $('ownerBox').classList.toggle('hide', !me.isOperator); $('directBox').classList.toggle('hide', Boolean(me.isOperator));
      $('f_ownerOrg').innerHTML = Object.entries(me.orgs).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
      $('btnNew').onclick = () => { fill({}); render(); }; $('btnAddReward').onclick = () => rewardRow({}); $('form').onsubmit = save;
      document.querySelectorAll('[data-pane]').forEach(b => b.onclick = () => showPane(b.dataset.pane));
      $('btnSubmit').onclick = () => act('submit', '저장하고 심사를 요청할까요? 심사 중에는 수정할 수 없습니다.');
      $('btnWithdraw').onclick = () => act('withdraw');
      $('btnCopy').onclick = async () => { try { await navigator.clipboard.writeText($('embedCode').value); say('삽입 코드를 복사했습니다. 홈페이지 HTML에 붙여 넣으세요.', 'ok'); } catch { $('embedCode').select(); } };
      $('btnReport').onclick = async () => {
        try { const d = await api(`/studio/campaigns/${editing}/report`, { method: 'POST', body: JSON.stringify({ amount: Number($('r_amount').value), backers: Number($('r_backers').value) }) }); await load(); fill(list.find(c => c.id === editing) || d.campaign); say(d.message, 'ok'); }
        catch (x) { say(x.message, 'err', x.data?.errors || []); }
      };
      const syncDirect = () => $('directBox').classList.toggle('hide', Boolean(me.isOperator && cfg.orgs[$('f_ownerOrg').value]));
      $('f_ownerOrg').onchange = syncDirect; $('btnNew').addEventListener('click', syncDirect);
      $('app').classList.remove('hide'); await load();
      if (list.length) { fill(list[0]); render(); } else say('새 펀딩을 눌러 계획서를 작성해 보세요.', 'ok');
    } catch (x) { say(x.message, 'err'); }
  })();
  $('loginBtn').onclick = () => auth.login();
}

function adminClient(cfg) {
  const auth = (cfg.helpers)();
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wonf = n => (Math.trunc(Number(n) || 0)).toLocaleString('ko-KR') + '원';
  let token = ''; let list = []; let filter = 'review';
  async function api(path, options = {}) {
    const r = await fetch(cfg.api + path, { ...options, cache: 'no-store', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' } });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) {
      auth.forget();
      const again = !options.retried && await auth.session();
      if (again?.accessToken && again.accessToken !== token) { token = again.accessToken; return api(path, { ...options, retried: true }); }
      auth.login(); throw new Error('로그인이 필요합니다.');
    }
    if (!r.ok) throw Object.assign(new Error(d.error || '처리하지 못했습니다.'), { data: d });
    return d;
  }
  function say(t, type = '') { $('state').textContent = t; $('state').className = 'notice ' + type; }
  let settle = []; let payoutState = { enabled: false, reason: '', feeBp: null };
  const countOf = f => (f === 'settle' ? settle.filter(x => x.actionable).length : f === 'all' ? list.length : list.filter(c => c.status === f || (f === 'review' && c.status === 'draft' && cfg.orgs[c.ownerOrg])).length);
  function render() {
    document.querySelectorAll('[data-f]').forEach(b => {
      b.classList.toggle('on', b.dataset.f === filter);
      const n = countOf(b.dataset.f); b.querySelector('.count').textContent = n; b.classList.toggle('empty', n === 0);
      b.setAttribute('aria-label', `${b.dataset.label} ${n}건`);
    });
    if (filter === 'settle') { renderSettle(); return; }
    const rows = list.filter(c => filter === 'all' || c.status === filter || (filter === 'review' && c.status === 'draft' && cfg.orgs[c.ownerOrg]));
    $('list').innerHTML = rows.length ? rows.map(c => `<div class="card" style="margin:10px 0"><div class="row"><b>${esc(c.title)}</b><span class="tag">${esc(cfg.status[c.status])}</span></div>
<p class="muted">${esc(cfg.kinds[c.kind] || c.kind)} · ${esc(cfg.orgs[c.ownerOrg] || '회원 개설(직접후원)')} · ${esc(c.organizerName)} · ${esc(c.organizerEmail)}${cfg.orgs[c.ownerOrg] ? '' : `<br>직접후원 주소: ${c.directPledgeUrl ? `<a href="${esc(c.directPledgeUrl)}" target="_blank" rel="noopener nofollow">${esc(c.directPledgeUrl)}</a>` : '없음'} · 보고 모금액 ${wonf(c.reportedAmount)}`}<br>목표 ${wonf(c.goalAmount)} · 모금 ${wonf(c.raisedAmount)} (${c.backerCount}명) · ${esc(c.startsOn)} ~ ${esc(c.endsOn)} · <a href="/funding/c/${esc(c.slug)}" target="_blank" rel="noopener">미리보기</a></p>
${['draft', 'rejected', 'review'].includes(c.status) && c.problems?.length ? `<div class="notice err">승인 전에 고칠 점 (<a href="/funding/studio">펀딩 만들기</a>에서 수정)<ul class="problems">${c.problems.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>` : ''}${c.status === 'draft' && !cfg.orgs[c.ownerOrg] ? '<div class="notice">작성 중 — 개설자가 심사 요청을 하면 승인할 수 있습니다.</div>' : ''}
<details><summary>리워드 ${c.rewards.length}개 · 소개 보기</summary><p class="story">${esc(c.summary)}\n\n${esc(c.story)}</p><ul>${c.rewards.map(r => `<li>${esc(r.title)} · ${wonf(r.amount)} · ${esc(cfg.delivery[r.delivery])}${r.limit ? ` · ${r.limit}개` : ''}</li>`).join('')}</ul></details>
<input placeholder="심사 의견(보완 요청 시 필수)" data-note="${esc(c.id)}" maxlength="500" style="margin:8px 0">
<div class="row" style="justify-content:flex-start">${c.status === 'review' || (c.status === 'draft' && cfg.orgs[c.ownerOrg]) ? `<button data-act="approve" data-id="${esc(c.id)}"${c.problems?.length ? ' disabled title="확인필요 항목을 먼저 고쳐 주세요"' : ''}>승인</button>` : ''}${c.status === 'review' ? `<button class="ghost" data-act="reject" data-id="${esc(c.id)}">보완 요청</button>` : ''}
${['live', 'waiting_payout'].includes(c.status) ? `<button class="ghost" data-act="close" data-id="${esc(c.id)}">모금 종료</button>` : ''}<button class="ghost" data-pledges="${esc(c.id)}">후원 내역</button>${c.interestCount ? `<button class="ghost" data-interest="${esc(c.id)}" data-slug="${esc(c.slug)}">알림 신청 명단 ${c.interestCount}명 내려받기</button>` : `<span class="muted">알림 신청 0명</span>`}</div><div data-out="${esc(c.id)}"></div></div>`).join('') : '<p class="muted">해당하는 펀딩이 없습니다.</p>';
    document.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
      const id = b.dataset.id; const note = document.querySelector(`[data-note="${id}"]`).value;
      const labels = { approve: '승인하면 시작일부터 공개됩니다. 승인할까요?', reject: '보완을 요청할까요?', close: '모금을 지금 종료할까요? 알림 신청 이메일도 함께 삭제되며 되돌릴 수 없습니다.' };
      if (!confirm(labels[b.dataset.act])) return;
      try { const d = await api(`/admin/campaigns/${id}/${b.dataset.act}`, { method: 'POST', body: JSON.stringify({ note }) }); say(d.message, 'ok'); await load(); }
      catch (x) { say(x.message + (x.data?.errors ? ' — ' + x.data.errors.join(' / ') : ''), 'err'); }
    });
    document.querySelectorAll('[data-interest]').forEach(b => b.onclick = async () => {
      const r = await fetch(`${cfg.api}/admin/campaigns/${b.dataset.interest}/interest.csv`, { headers: { authorization: 'Bearer ' + token }, cache: 'no-store' });
      if (!r.ok) { say('명단을 내려받지 못했습니다.', 'err'); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = `funding-${b.dataset.slug}-interest.csv`; a.click(); URL.revokeObjectURL(a.href);
      say('알림 신청 명단을 내려받았습니다. 결제가 열리면 이 명단에 안내 메일을 보내 주세요. 모금을 종료하면 명단은 자동 삭제됩니다.', 'ok');
    });
    document.querySelectorAll('[data-pledges]').forEach(b => b.onclick = async () => {
      const d = await api(`/admin/campaigns/${b.dataset.pledges}/pledges`);
      document.querySelector(`[data-out="${b.dataset.pledges}"]`).innerHTML = d.pledges.length ? `<table><tr><th>후원번호</th><th>후원자</th><th>리워드</th><th>금액</th><th>상태</th><th>일시</th></tr>${d.pledges.map(p => `<tr><td>${esc(p.id)}</td><td>${esc(p.backerName)}<br>${esc(p.backerEmail)} ${esc(p.backerPhone)}</td><td>${esc(p.rewardTitle)}</td><td>${wonf(p.amount)}</td><td>${esc(p.status)}</td><td>${esc(p.createdAt)}</td></tr>`).join('')}</table>` : '<p class="muted">후원 내역이 없습니다.</p>';
    });
  }
  function renderSettle() {
    const fee = payoutState.feeBp == null ? '수수료율 미정(확인필요)' : `수수료 ${(payoutState.feeBp / 100).toFixed(2)}%`;
    const head = `<div class="notice ${payoutState.enabled ? 'ok' : ''}">정산지급대행: ${payoutState.enabled ? '열림' : '닫힘 — ' + esc(payoutState.reason)} · ${fee}. 모금이 끝나고 목표를 달성한 회원 펀딩만, 운영자가 승인해야 지급됩니다.</div>`;
    $('list').innerHTML = head + (settle.length ? settle.map(x => `<div class="card" style="margin:10px 0"><div class="row"><b>${esc(x.title)}</b><span class="tag ${x.actionable ? 'warn' : ''}">${esc(x.stateLabel)}</span></div>
<p class="muted">${esc(x.organizerName)} · 모금 ${wonf(x.gross)} / 목표 ${wonf(x.goalAmount)} · ${x.fee == null ? '수수료 미정' : `수수료 ${wonf(x.fee)} · 지급액 <b>${wonf(x.net)}</b>`}<br>정산 계좌: ${esc(x.sellerLabel)}${x.payoutStatusLabel ? ` · 지급 상태: ${esc(x.payoutStatusLabel)}` : ''}${x.error ? ` · 오류: ${esc(x.error)}` : ''}</p>
<div class="row" style="justify-content:flex-start">${x.canSettle ? `<button data-settle="${esc(x.campaignId)}" data-net="${x.net}">정산 지급 승인 (${wonf(x.net)})</button>` : ''}${x.payoutId ? `<button class="ghost" data-refresh="${esc(x.campaignId)}">지급 상태 새로고침</button>` : ''}</div></div>`).join('') : '<p class="muted">종료된 펀딩이 없습니다.</p>');
    document.querySelectorAll('[data-settle]').forEach(b => b.onclick = async () => {
      if (!confirm(`개설자에게 ${Number(b.dataset.net).toLocaleString('ko-KR')}원을 지급합니다. 토스 정산지급대행으로 바로 송금되며 되돌리기 어렵습니다. 승인할까요?`)) return;
      try { const d = await api(`/admin/campaigns/${b.dataset.settle}/settle`, { method: 'POST', body: JSON.stringify({ confirm: true }) }); say(d.message, 'ok'); await load(); }
      catch (x) { say(x.message, 'err'); await load(); }
    });
    document.querySelectorAll('[data-refresh]').forEach(b => b.onclick = async () => {
      try { const d = await api(`/admin/settlements/${b.dataset.refresh}/refresh`, { method: 'POST', body: '{}' }); say(d.message, 'ok'); await load(); } catch (x) { say(x.message, 'err'); }
    });
  }
  let first = true;
  async function load() {
    const [d, st] = await Promise.all([api('/admin/campaigns'), api('/admin/settlements').catch(() => ({ items: [], payout: payoutState }))]);
    list = d.campaigns || []; settle = st.items || []; payoutState = st.payout || payoutState;
    // First visit: open the first tab that has something in it, so an empty '심사 대기' never hides live work.
    if (first) { first = false; if (!countOf(filter)) filter = ['review', 'live', 'waiting_payout', 'rejected', 'closed'].find(f => countOf(f)) || 'all'; } $('payState').textContent = d.payment.ready ? `결제 열림 (${d.payment.mode})` : `결제 닫힘 — ${d.payment.reason}`; render(); }
  (async () => {
    try {
      const s = await auth.session(); if (!s?.accessToken) { auth.login(); return; }
      token = s.accessToken; const me = await api('/admin/me'); $('who').textContent = me.email + (me.role === 'manager' ? ' · 사이트관리자' : ' · 운영자');
      document.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; render(); });
      $('app').classList.remove('hide'); await load(); const wait = countOf('review'); say(wait ? `심사 대기 ${wait}건이 있습니다.` : `심사 대기 없음 · 전체 펀딩 ${list.length}건`, wait ? '' : 'ok');
    } catch (x) { say(x.message, 'err'); }
  })();
}

export function renderStudio({ digitalApproved = false } = {}) {
  const cfg = { api: API, delivery: DELIVERY, status: STATUS, refund: DEFAULT_REFUND_POLICY, digital: Boolean(digitalApproved), banks: BANKS, btypes: BUSINESS_TYPES, orgs: PHASE1_ORGS };
  const kindOptions = Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  const panes = [['basic', '기본 정보'], ['story', '소개'], ['goal', '목표·기간'], ['rewards', '후원 선택지'], ['refund', '반환 정책'], ['share', '직접후원·공유']];
  return shell('펀딩 만들기 · 에코디 펀딩', `<main class="studio"><div class="row"><h1 style="margin:0">펀딩 만들기</h1><span id="who" class="muted"></span></div>
<div id="state" class="notice">로그인 상태를 확인하고 있습니다…</div><div id="loginBox" class="hide"><button id="loginBtn">로그인</button></div>
<div id="app" class="hide"><div class="mine-bar"><b>내 펀딩</b><div id="mine" class="chips"></div><button id="btnNew" class="ghost">+ 새 펀딩</button></div>
<div id="editor" class="card hide"><div class="row"><h2 id="formTitle" style="margin:0">새 펀딩 계획서</h2><span id="reviewNote" class="muted"></span></div>
<form id="form"><div class="tabs ptabs">${panes.map(([k, v], i) => `<button type="button" data-pane="${k}"${i ? '' : ' class="on"'}>${v} <span class="dot hide"></span></button>`).join('')}</div>
<section class="pane" data-for="basic"><div class="grid2">
<div><label for="f_title">펀딩 제목</label><input id="f_title" maxlength="80" required></div>
<div><label for="f_kind">펀딩 종류</label><select id="f_kind">${kindOptions}</select></div>
<div class="span2"><label for="f_summary">한 줄 소개</label><input id="f_summary" maxlength="200"></div>
<div><label for="f_slug">주소 이름 (ekodi.kr/funding/c/…)</label><input id="f_slug" maxlength="40" placeholder="예: new-book-2027"></div>
<div id="ownerBox" class="hide"><label for="f_ownerOrg">모금 주체(운영자 전용)</label><select id="f_ownerOrg"></select></div>
<div><label for="f_organizerName">개설자(단체) 이름</label><input id="f_organizerName" maxlength="60"></div>
<div><label for="f_contactEmail">문의 이메일</label><input id="f_contactEmail" type="email" maxlength="254"></div></div></section>
<section class="pane hide" data-for="story"><label for="f_story">펀딩 이야기 — 왜, 무엇을, 어떻게, 후원금은 어디에</label><textarea id="f_story" maxlength="12000" style="min-height:300px"></textarea></section>
<section class="pane hide" data-for="goal"><div class="grid3">
<div><label for="f_goalAmount">목표 금액(원)</label><input id="f_goalAmount" type="number" min="${GOAL_MIN}" max="${GOAL_MAX}" step="10000"><p class="muted">${won(GOAL_MIN)} ~ ${won(GOAL_MAX)}</p></div>
<div><label for="f_startsOn">시작일</label><input id="f_startsOn" type="date"></div>
<div><label for="f_endsOn">종료일</label><input id="f_endsOn" type="date"><p class="muted">최대 ${MAX_DAYS}일</p></div></div>
<p class="muted">공개 모금은 펀딩마다 ${won(PUBLIC_CAP_KRW)} 미만입니다.</p></section>
<section class="pane hide" data-for="rewards"><div class="rw-head"><span>이름 · 설명</span><span>금액(원)</span><span>전달 방식</span><span>수량</span><span></span></div><div id="rewards"></div>
<button type="button" class="ghost" id="btnAddReward">+ 선택지 추가</button></section>
<section class="pane hide" data-for="share"><div id="directBox"><label for="f_directPledgeUrl">직접후원 주소 (개설자 결제·후원 안내 페이지)</label><input id="f_directPledgeUrl" type="url" maxlength="500" placeholder="https://">
<p class="muted">회원 펀딩의 후원금은 개설자가 이 주소에서 직접 받습니다. 에코디는 결제·정산을 대행하지 않습니다.</p></div>
<div id="liveBox" class="hide"><h3>다른 홈페이지에 붙이기</h3><p class="muted">아래 코드를 교회·단체·가게 홈페이지 HTML에 붙이면 진행 카드가 보입니다.</p>
<textarea id="embedCode" readonly style="min-height:70px"></textarea><button type="button" class="ghost" id="btnCopy">삽입 코드 복사</button>
<div id="reportBox" class="hide"><h3>모금 현황 보고 (직접후원)</h3><p class="muted">개설자가 직접 받은 후원 합계를 입력하면 진행률에 반영됩니다. ${won(PUBLIC_CAP_KRW)} 이상은 기부금품법 모집등록 대상이라 입력할 수 없습니다.</p>
<div class="grid2"><div><label for="r_amount">받은 후원 합계(원)</label><input id="r_amount" type="number" min="0" step="1000"></div><div><label for="r_backers">후원자 수</label><input id="r_backers" type="number" min="0"></div></div>
<button type="button" id="btnReport">현황 보고</button></div></div></section>
<section class="pane hide" data-for="refund"><label for="f_refundPolicy">반환·환불 정책</label><textarea id="f_refundPolicy" maxlength="2000" style="min-height:200px"></textarea></section>
<div class="actionbar"><div id="stateBottom" class="ab-msg"></div><div class="ab-btns"><button type="submit" class="ghost" id="btnSave">저장</button><button type="button" id="btnSubmit" class="hide">저장하고 심사 요청</button><button type="button" id="btnWithdraw" class="ghost hide">심사 요청 취소</button></div></div></form>
</div></div></main>`,
  { noindex: true, scripts: `${inline(studioClient, `{...${JSON.stringify(cfg)},helpers:${authClientHelpers.toString()}}`)}` });
}

export function renderAdmin() {
  const cfg = { api: API, delivery: DELIVERY, status: STATUS, kinds: KINDS, orgs: PHASE1_ORGS };
  const tabs = [['review', '심사 대기'], ['live', '모금 중'], ['rejected', '보완 요청'], ['closed', '종료'], ['all', '전체']];
  return shell('펀딩 심사·운영 · 에코디 펀딩', `<main><h1>펀딩 심사·운영</h1><p class="lead"><span id="who"></span> · <b id="payState"></b></p>
<div id="state" class="notice">로그인 상태를 확인하고 있습니다…</div><div id="app" class="hide"><div class="tabs">${tabs.map(([k, v]) => `<button data-f="${k}" data-label="${v}">${v} <span class="count">0</span></button>`).join('')}</div><div id="list"></div></div></main>`,
  { noindex: true, scripts: `${inline(adminClient, `{...${JSON.stringify(cfg)},helpers:${authClientHelpers.toString()}}`)}` });
}

/* ------------------------------------------------------------------- App --- */

const SECURITY = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY',
};
function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SECURITY, ...extra } });
}
function html(body, status = 200, method = 'GET', extra = {}, cache = 'no-store') {
  return new Response(method === 'HEAD' ? null : body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cache, ...SECURITY, ...extra } });
}
async function readJson(request) {
  const text = await request.text();
  if (text.length > 64_000) return null;
  try { return JSON.parse(text || '{}'); } catch { return null; }
}
const same = (a, b) => a.replace(/\/+$/, '') === b;

/**
 * pay: { state(): Promise<{ready, mode, clientKey, profile, reason}>, confirm({paymentKey, orderId, amount}): Promise<toss payment> }
 * authenticate(request): Promise<{data:{userId,email,isOperator}}|{response}>
 */
const CLOSED_PAYOUT = Object.freeze({ enabled: false, feeBp: null, reason: '정산지급대행 계약 전(스위치 꺼짐)' });
export function refSellerIdFor(userId) { return `ekd${String(userId || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 17)}`; }

export function createApp({ store, authenticate, pay, payout = CLOSED_PAYOUT, notify = null, extraHeaders = {}, digitalApproved = false, origin = 'https://ekodi.kr', clock = () => new Date() }) {
  const J = (d, s = 200) => json(d, s, extraHeaders);
  const H = (b, s = 200, m = 'GET', cache = 'no-store') => html(b, s, m, extraHeaders, cache);
  const paymentState = async () => {
    try { return await pay.state(); } catch { return { ready: false, mode: 'none', clientKey: '', reason: '결제 게이트웨이에 연결하지 못했습니다.' }; }
  };
  async function audit(actor, action, target, detail = {}) {
    try { await store.audit({ actor: clean(actor, 254) || 'public', action, target: clean(target, 120), detail: JSON.stringify(detail).slice(0, 2000), createdAt: clock().toISOString() }); } catch { /* audit must not break the flow */ }
  }
  // EKODI-OPERATOR-NOTIFY-001: PII-free phone notice with a deep link; never blocks or fails the user flow.
  let pendingNotices = [];
  function tell(subject, lines, link = `${origin}${ADMIN_PATH}`) {
    if (typeof notify !== 'function') return;
    pendingNotices.push(Promise.resolve().then(() => notify({ source: 'funding', subject: clean(subject, 120), lines: lines.map(l => clean(l, 300)).filter(Boolean), link })).catch(() => null));
  }
  async function session(request) {
    const r = await authenticate(request);
    return r?.data ? { data: r.data } : { response: r?.response || J({ error: '로그인이 필요합니다.' }, 401) };
  }
  async function slugTaken(slug, exceptId) {
    const other = await store.getCampaignBySlug(slug);
    return Boolean(other && other.id !== exceptId);
  }
  function ownView(c) { return { ...c, statusLabel: STATUS[c.status] }; }

  async function studioApi(request, url, parts) {
    const s = await session(request); if (s.response) return s.response; const me = s.data;
    const method = request.method;
    const orgs = me.isOperator ? { ...PHASE1_ORGS, member: '회원 개설' } : { member: '회원 개설' };
    if (parts[0] === 'me' && method === 'GET') return J({ email: me.email, isOperator: Boolean(me.isOperator), orgs });
    if (parts[0] === 'payout') return studioPayout(request, me, parts.slice(1));
    if (parts[0] !== 'campaigns') return J({ error: 'not_found' }, 404);
    // Org campaigns (에코디비즈·에코디출판) are operated by platform operators; members see only their own.
    const mine = c => Boolean(c && (c.organizerUserId === me.userId || (c.organizerEmail && c.organizerEmail === me.email) || (me.isOperator && Object.hasOwn(PHASE1_ORGS, c.ownerOrg))));
    if (parts.length === 1 && method === 'GET') return J({ campaigns: (await store.listCampaigns({})).filter(mine).map(c => ({ ...ownView(c), problems: validateCampaign(c, { forSubmit: true, digitalApproved }) })) });
    if (parts.length === 1 && method === 'POST') {
      const body = await readJson(request); if (!body) return J({ error: '요청 형식이 올바르지 않습니다.' }, 400);
      const c = normalizeCampaign(body, {});
      const errors = validateCampaign(c, { digitalApproved });
      if (errors.length) return J({ error: '입력 내용을 확인해 주세요.', errors }, 422);
      if (await slugTaken(c.slug)) return J({ error: '이미 쓰고 있는 주소 이름입니다.', errors: ['다른 주소 이름을 정해 주세요.'] }, 409);
      const now = clock().toISOString();
      const ownerOrg = me.isOperator && Object.hasOwn(PHASE1_ORGS, body.ownerOrg) ? body.ownerOrg : 'member';
      const campaign = { ...c, id: newId('fund'), ownerOrg, organizerUserId: me.userId, organizerEmail: me.email, status: 'draft', reviewNote: '', raisedAmount: 0, backerCount: 0, createdAt: now, updatedAt: now };
      await store.createCampaign(campaign); await audit(me.email, 'funding.create', campaign.id, { ownerOrg });
      return J({ campaign: ownView(campaign), warnings: validateCampaign(campaign, { forSubmit: true, digitalApproved }) }, 201);
    }
    const c = await store.getCampaign(parts[1]);
    if (!mine(c)) return J({ error: '펀딩을 찾을 수 없습니다.' }, 404);
    if (parts.length === 2 && method === 'PUT') {
      if (!['draft', 'rejected'].includes(c.status)) return J({ error: '심사 중이거나 공개된 펀딩은 수정할 수 없습니다. 먼저 심사 요청을 취소하거나 운영자에게 문의해 주세요.' }, 409);
      const body = await readJson(request); if (!body) return J({ error: '요청 형식이 올바르지 않습니다.' }, 400);
      const next = normalizeCampaign(body, c);
      if (me.isOperator && Object.hasOwn({ ...PHASE1_ORGS, member: 1 }, body.ownerOrg)) next.ownerOrg = body.ownerOrg;
      const errors = validateCampaign(next, { digitalApproved });
      if (errors.length) return J({ error: '입력 내용을 확인해 주세요.', errors }, 422);
      if (await slugTaken(next.slug, c.id)) return J({ error: '이미 쓰고 있는 주소 이름입니다.' }, 409);
      next.updatedAt = clock().toISOString();
      await store.updateCampaign(c.id, next); await audit(me.email, 'funding.update', c.id);
      return J({ campaign: ownView(next), warnings: validateCampaign(next, { forSubmit: true, digitalApproved }) });
    }
    if (parts.length === 3 && method === 'POST' && parts[2] === 'submit') {
      if (!['draft', 'rejected'].includes(c.status)) return J({ error: '지금은 심사를 요청할 수 없는 상태입니다.' }, 409);
      const errors = validateCampaign(c, { forSubmit: true, digitalApproved });
      if (errors.length) return J({ error: '심사 요청 전에 보완할 점이 있습니다.', errors }, 422);
      const next = { ...c, status: 'review', updatedAt: clock().toISOString() };
      await store.updateCampaign(c.id, { status: 'review', updatedAt: next.updatedAt }); await audit(me.email, 'funding.submit', c.id);
      tell('펀딩 심사 요청', [`펀딩: ${c.title}`, `개설: ${c.organizerName || '회원'} (${PHASE1_ORGS[c.ownerOrg] || '회원 개설'})`, `목표 ${won(c.goalAmount)} · ${c.startsOn} ~ ${c.endsOn}`]);
      return J({ campaign: ownView(next), message: '심사를 요청했습니다. 에코디비즈가 확인한 뒤 결과를 알려 드립니다.' });
    }
    if (parts.length === 3 && method === 'POST' && parts[2] === 'report') {
      if (!isDirect(c)) return J({ error: '에코디 조직 펀딩의 모금액은 결제 내역으로 자동 집계됩니다.' }, 409);
      if (c.status !== 'live') return J({ error: '모금 중인 펀딩만 현황을 보고할 수 있습니다.' }, 409);
      const body = await readJson(request) || {};
      const amount = int(body.amount); const backers = int(body.backers);
      if (!Number.isInteger(amount) || amount < 0 || !Number.isInteger(backers) || backers < 0 || backers > 1_000_000) return J({ error: '후원 합계와 후원자 수를 0 이상의 숫자로 입력해 주세요.' }, 422);
      if (amount >= PUBLIC_CAP_KRW) {
        await audit(me.email, 'funding.report_cap_blocked', c.id, { amount });
        tell('직접후원 펀딩 한도 도달 보고', [`펀딩: ${c.title}`, `보고 금액이 공개 모금 한도(${won(PUBLIC_CAP_KRW)})에 닿았습니다.`]);
        return J({ error: `공개 모금 한도(${won(PUBLIC_CAP_KRW)} 미만)에 도달했습니다. 더 모금하려면 기부금품법 모집등록 여부를 확인하고 모금을 멈춰 주세요.`, code: 'PUBLIC_CAP' }, 422);
      }
      const reportedAt = clock().toISOString();
      await store.updateCampaign(c.id, { reportedAmount: amount, reportedBackers: backers, reportedAt, updatedAt: reportedAt });
      await audit(me.email, 'funding.report', c.id, { amount, backers });
      return J({ campaign: ownView({ ...c, reportedAmount: amount, reportedBackers: backers, reportedAt }), message: '모금 현황을 반영했습니다.' });
    }
    if (parts.length === 3 && method === 'POST' && parts[2] === 'withdraw') {
      if (c.status !== 'review') return J({ error: '심사 중인 펀딩만 요청을 취소할 수 있습니다.' }, 409);
      await store.updateCampaign(c.id, { status: 'draft', updatedAt: clock().toISOString() }); await audit(me.email, 'funding.withdraw', c.id);
      return J({ campaign: ownView({ ...c, status: 'draft' }), message: '심사 요청을 취소했습니다. 다시 수정할 수 있습니다.' });
    }
    return J({ error: 'not_found' }, 404);
  }

  function profileView(p) {
    return p && { displayName: p.displayName, businessType: p.businessType, bankCode: p.bankCode, accountMasked: p.accountMasked, holderName: p.holderName, sellerStatus: p.sellerStatus, sellerStatusLabel: SELLER_STATUS_LABEL[p.sellerStatus] || p.sellerStatus, updatedAt: p.updatedAt };
  }
  // EKODI-FUNDING-008: organiser payout account. Closed until the payout contract; the account number never touches storage.
  async function studioPayout(request, me, rest) {
    const method = request.method;
    const profile = await store.getPayoutProfile(me.userId);
    if (!rest.length && method === 'GET') return J({ enabled: Boolean(payout.enabled), reason: payout.enabled ? '' : payout.reason, profile: profileView(profile) });
    if (!payout.enabled) return J({ error: '정산 계좌 등록은 토스페이먼츠 정산지급대행 계약 후 열립니다.', code: 'PAYOUT_NOT_READY' }, 503);
    if (rest[0] === 'refresh' && method === 'POST') {
      if (!profile?.sellerId) return J({ error: '등록된 정산 계좌가 없습니다.' }, 404);
      const seller = await payout.getSeller(profile.sellerId);
      await store.savePayoutProfile({ ...profile, sellerStatus: clean(seller?.status, 40) || profile.sellerStatus, updatedAt: clock().toISOString() });
      return J({ message: `토스 확인 상태: ${SELLER_STATUS_LABEL[seller?.status] || seller?.status || '확인필요'}` });
    }
    if (rest.length || method !== 'POST') return J({ error: 'not_found' }, 404);
    if (profile?.sellerId) return J({ error: '이미 정산 계좌가 등록되어 있습니다. 변경은 운영자에게 요청해 주세요.' }, 409);
    const form = await readJson(request); if (!form) return J({ error: '요청 형식이 올바르지 않습니다.' }, 400);
    const refSellerId = profile?.refSellerId || refSellerIdFor(me.userId);
    const { errors, body, summary } = sellerRequest(form, { refSellerId, userEmail: me.email });
    if (errors.length) return J({ error: '입력 내용을 확인해 주세요.', errors }, 422);
    let seller;
    try { seller = await payout.registerSeller(body); }
    catch (error) { await audit(me.email, 'funding.payout_seller_failed', refSellerId, { code: error?.code || '' }); return J({ error: clean(error?.message, 200) || '정산 계좌를 등록하지 못했습니다.' }, Number(error?.status) >= 400 && Number(error?.status) < 500 ? 400 : 502); }
    const now = clock().toISOString();
    await store.savePayoutProfile({ userId: me.userId, email: me.email, refSellerId, sellerId: clean(seller?.id, 40), sellerStatus: clean(seller?.status, 40) || 'APPROVAL_REQUIRED', ...summary, updatedAt: now });
    await audit(me.email, 'funding.payout_seller_registered', refSellerId, { businessType: summary.businessType, bankCode: summary.bankCode });
    return J({ message: '정산 계좌를 등록했습니다. 토스페이먼츠의 본인 확인 안내를 완료하면 지급을 받을 수 있습니다.', profile: profileView({ ...summary, sellerStatus: seller?.status || 'APPROVAL_REQUIRED' }) }, 201);
  }

  async function settlementRows() {
    const closed = (await store.listCampaigns({ statuses: ['closed'] }));
    return Promise.all(closed.map(async c => {
      const calc = computeSettlement(c, payout.feeBp);
      const record = await store.getSettlement(c.id);
      const org = Object.hasOwn(PHASE1_ORGS, c.ownerOrg);
      const profile = org ? null : await store.getPayoutProfile(c.organizerUserId);
      const sellerOk = Boolean(profile?.sellerId && SELLER_PAYABLE.includes(profile.sellerStatus));
      const canSettle = !org && !record && calc.goalMet && calc.net != null && calc.net > 0 && sellerOk && payout.enabled;
      const stateLabel = org ? '에코디 소속 — 지급대행 불필요' : record ? (PAYOUT_STATUS_LABEL[record.payoutStatus] || { requesting: '지급 요청 중', requested: '지급 요청됨', completed: '지급 완료', failed: '지급 실패', canceled: '취소됨' }[record.status])
        : !calc.goalMet ? '목표 미달 — 전액 결제 취소 필요' : !profile?.sellerId ? '정산 계좌 미등록' : !sellerOk ? `개설자 본인 확인 대기 (${SELLER_STATUS_LABEL[profile.sellerStatus] || profile.sellerStatus})` : calc.net == null ? '수수료율 미정' : !payout.enabled ? '지급대행 닫힘' : '지급 승인 대기';
      return { campaignId: c.id, title: c.title, organizerName: c.organizerName, goalAmount: c.goalAmount, gross: calc.gross, fee: record?.fee ?? calc.fee, net: record?.net ?? calc.net, goalMet: calc.goalMet,
        sellerLabel: org ? '에코디 소속 조직' : profile ? `${profile.displayName} · ${profile.accountMasked} · ${SELLER_STATUS_LABEL[profile.sellerStatus] || profile.sellerStatus}` : '미등록',
        stateLabel, canSettle, actionable: !org && (!record || ['requesting', 'requested', 'failed'].includes(record.status)),
        payoutId: record?.payoutId || '', payoutStatusLabel: record?.payoutStatus ? PAYOUT_STATUS_LABEL[record.payoutStatus] || record.payoutStatus : '', error: record?.error || '' };
    }));
  }

  async function adminApi(request, url, parts) {
    const s = await session(request); if (s.response) return s.response; const me = s.data;
    if (!me.isOperator && !me.isManager) return J({ error: '에코디 펀딩 운영자 권한이 필요합니다.' }, 403);
    const method = request.method;
    // FUNDING-SITE-MANAGER-001: 사이트관리자는 정산·지급을 보거나 할 수 없고, 자기 펀딩은 승인할 수 없다.
    if (!me.isOperator && (parts[0] === 'settlements' || parts[2] === 'settle')) return J({ error: '정산·지급은 최고관리자만 할 수 있습니다.', code: 'OPERATOR_REQUIRED' }, 403);
    if (parts[0] === 'me' && method === 'GET') return J({ email: me.email, role: me.isOperator ? 'operator' : 'manager' });
    if (parts[0] === 'settlements' && parts.length === 1 && method === 'GET') return J({ items: await settlementRows(), payout: { enabled: Boolean(payout.enabled), reason: payout.enabled ? '' : payout.reason, feeBp: payout.feeBp ?? null } });
    if (parts[0] === 'settlements' && parts[2] === 'refresh' && method === 'POST') {
      const record = await store.getSettlement(parts[1]);
      if (!record?.payoutId) return J({ error: '지급 요청 기록이 없습니다.' }, 404);
      if (!payout.enabled) return J({ error: `지급대행이 닫혀 있습니다: ${payout.reason}` }, 503);
      const p = await payout.getPayout(record.payoutId);
      const st = clean(p?.status, 20);
      const status = st === 'COMPLETED' ? 'completed' : ['FAILED', 'REJECTED'].includes(st) ? 'failed' : ['CANCELED', 'DELETED'].includes(st) ? 'canceled' : 'requested';
      await store.updateSettlement(record.campaignId, { payoutStatus: st, status, error: clean(p?.error?.message, 200) || null, updatedAt: clock().toISOString() });
      await audit(me.email, 'funding.settlement_refresh', record.campaignId, { payoutStatus: st });
      return J({ message: `지급 상태: ${PAYOUT_STATUS_LABEL[st] || st || '확인필요'}` });
    }
    if (parts[0] !== 'campaigns') return J({ error: 'not_found' }, 404);
    if (parts.length === 1 && method === 'GET') {
      const p = await paymentState();
      const campaigns = await Promise.all((await store.listCampaigns({})).map(async c => ({ ...ownView(c), problems: validateCampaign(c, { forSubmit: true, digitalApproved }), interestCount: await store.countInterest(c.id) })));
      return J({ campaigns, payment: { ready: Boolean(p.ready), mode: p.mode || 'none', reason: p.reason || (p.ready ? '' : '결제 미개통') } });
    }
    const c = await store.getCampaign(parts[1]);
    if (!c) return J({ error: '펀딩을 찾을 수 없습니다.' }, 404);
    if (parts[2] === 'pledges' && method === 'GET') return J({ pledges: await store.listPledges(c.id) });
    if (parts[2] === 'settle' && method === 'POST') {
      const body = await readJson(request) || {};
      if (body.confirm !== true) return J({ error: '지급 승인을 확인해 주세요.' }, 422);
      if (!payout.enabled) return J({ error: `지급대행이 닫혀 있습니다: ${payout.reason}`, code: 'PAYOUT_CLOSED' }, 503);
      if (c.status !== 'closed') return J({ error: '모금이 끝난 펀딩만 정산할 수 있습니다.' }, 409);
      if (Object.hasOwn(PHASE1_ORGS, c.ownerOrg)) return J({ error: '에코디 소속 조직 펀딩은 지급대행이 필요 없습니다.' }, 409);
      const calc = computeSettlement(c, payout.feeBp);
      if (!calc.goalMet) return J({ error: '목표에 못 미친 펀딩은 지급하지 않습니다. 반환 정책에 따라 전액 결제를 취소해 주세요.' }, 409);
      if (calc.net == null) return J({ error: '플랫폼 수수료율이 정해지지 않아 지급할 수 없습니다(확인필요).' }, 409);
      const profile = await store.getPayoutProfile(c.organizerUserId);
      if (!profile?.sellerId || !SELLER_PAYABLE.includes(profile.sellerStatus)) return J({ error: '개설자의 정산 계좌 등록과 토스 본인 확인이 끝나야 지급할 수 있습니다.' }, 409);
      const now = clock().toISOString();
      const refPayoutId = `FNDP-${c.id}`.slice(0, 50);
      // One settlement per campaign: the insert is the lock, so double clicks or retries can never pay twice.
      if (!(await store.createSettlement({ campaignId: c.id, refPayoutId, sellerId: profile.sellerId, gross: calc.gross, feeBp: calc.feeBp, fee: calc.fee, net: calc.net, status: 'requesting', approvedBy: me.email, createdAt: now, updatedAt: now }))) {
        return J({ error: '이미 정산을 요청한 펀딩입니다.' }, 409);
      }
      await audit(me.email, 'funding.settlement_approved', c.id, { gross: calc.gross, fee: calc.fee, net: calc.net });
      try {
        const res = await payout.requestPayout({ refPayoutId, destination: profile.sellerId, scheduleType: 'EXPRESS', amount: String(calc.net), transactionDescription: '에코디펀딩정산' });
        await store.updateSettlement(c.id, { status: 'requested', payoutId: clean(res?.id, 60), payoutStatus: clean(res?.status, 20) || 'REQUESTED', updatedAt: clock().toISOString() }, 'requesting');
        tell('펀딩 정산 지급 요청', [`펀딩: ${c.title}`, `지급액 ${won(calc.net)} (수수료 ${won(calc.fee)})`]);
        return J({ message: `${won(calc.net)} 지급을 요청했습니다. 영업일 08~15시 사이에 개설자 계좌로 입금됩니다.` });
      } catch (error) {
        await store.updateSettlement(c.id, { status: 'failed', error: clean(error?.message, 200) || 'payout_failed', updatedAt: clock().toISOString() }, 'requesting');
        await audit(me.email, 'funding.settlement_failed', c.id, { code: error?.code || '' });
        return J({ error: `지급 요청이 실패했습니다: ${clean(error?.message, 200)}. 토스 상점관리자에서 확인해 주세요(중복 지급 방지를 위해 자동 재시도하지 않습니다).` }, 502);
      }
    }
    if (parts[2] === 'interest.csv' && method === 'GET') {
      const rows = await store.listInterest(c.id);
      await audit(me.email, 'funding.interest_export', c.id, { count: rows.length });
      const csv = '\uFEFF이메일,동의일시\r\n' + rows.map(r => `${String(r.email).replace(/[",\r\n]/g, '')},${r.consentAt}`).join('\r\n') + '\r\n';
      return new Response(csv, { status: 200, headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="funding-${c.slug}-interest.csv"`, 'cache-control': 'no-store', ...SECURITY, ...extraHeaders } });
    }
    if (method !== 'POST') return J({ error: 'not_found' }, 404);
    const body = await readJson(request) || {};
    const note = clean(body.note, 500);
    const now = clock().toISOString();
    if (parts[2] === 'approve') {
      if (!me.isOperator && c.organizerUserId === me.userId) return J({ error: '자기가 만든 펀딩은 최고관리자가 승인합니다.', code: 'OPERATOR_REQUIRED' }, 403);
      // Org campaigns (에코디비즈·에코디출판) are run by the operators themselves, so an operator may approve their draft directly.
      if (!(c.status === 'review' || c.status === 'waiting_payout' || (c.status === 'draft' && Object.hasOwn(PHASE1_ORGS, c.ownerOrg)))) return J({ error: '심사 중인 펀딩만 승인할 수 있습니다. 회원 펀딩은 개설자가 먼저 심사를 요청해야 합니다.' }, 409);
      const errors = validateCampaign(c, { forSubmit: true, digitalApproved });
      if (errors.length) return J({ error: '승인 전에 보완이 필요합니다.', errors }, 422);
      const status = 'live';
      const direct = isDirect(c);
      await store.updateCampaign(c.id, { status, reviewNote: note, approvedBy: me.email, approvedAt: now, updatedAt: now });
      await audit(me.email, 'funding.approve', c.id, { status, mode: direct ? 'direct' : 'ekodi' });
      return J({ status, mode: direct ? 'direct' : 'ekodi', message: direct ? `승인했습니다. ${c.startsOn}부터 직접후원 방식으로 공개됩니다(후원금은 개설자가 직접 받음).` : `승인했습니다. ${c.startsOn}부터 공개 모금이 열립니다(결제가 준비된 경우).` });
    }
    if (parts[2] === 'reject') {
      if (c.status !== 'review') return J({ error: '심사 중인 펀딩만 보완을 요청할 수 있습니다.' }, 409);
      if (!note) return J({ error: '보완 요청 의견을 입력해 주세요.' }, 422);
      await store.updateCampaign(c.id, { status: 'rejected', reviewNote: note, updatedAt: now });
      await audit(me.email, 'funding.reject', c.id);
      return J({ status: 'rejected', message: '보완을 요청했습니다.' });
    }
    if (parts[2] === 'close') {
      if (!['live', 'waiting_payout'].includes(c.status)) return J({ error: '모금 중이거나 대기 중인 펀딩만 종료할 수 있습니다.' }, 409);
      await store.updateCampaign(c.id, { status: 'closed', reviewNote: note || c.reviewNote, updatedAt: now });
      // 알림 신청 때 '펀딩 종료 시 삭제'로 동의받았으므로 종료와 함께 지운다.
      const removed = await store.deleteInterest(c.id);
      await audit(me.email, 'funding.close', c.id, { interestDeleted: removed });
      return J({ status: 'closed', interestDeleted: removed, message: `모금을 종료했습니다. 알림 신청 이메일 ${removed}건을 약속대로 삭제했습니다. 목표 미달이면 반환 정책에 따라 결제 취소를 진행해 주세요.` });
    }
    return J({ error: 'not_found' }, 404);
  }

  async function publicApi(request, url, parts) {
    const method = request.method;
    if (parts[0] === 'campaigns' && parts.length === 1 && method === 'GET') {
      return J({ campaigns: (await store.listCampaigns({ statuses: [...VISIBLE] })).map(c => publicView(c, clock())) });
    }
    if (parts[0] === 'campaigns' && parts.length === 2 && method === 'GET') {
      const c = await store.getCampaignBySlug(parts[1]);
      if (!c || !VISIBLE.includes(c.status)) return J({ error: '펀딩을 찾을 수 없습니다.' }, 404);
      return J({ campaign: publicView(c, clock()) });
    }
    if (parts[0] === 'campaigns' && parts[2] === 'interest' && method === 'POST') {
      const c = await store.getCampaignBySlug(parts[1]);
      if (!c || isDirect(c) || !['live', 'waiting_payout'].includes(c.status)) return J({ error: '펀딩을 찾을 수 없습니다.' }, 404);
      const body = await readJson(request) || {};
      const email = clean(body.email, 254).toLowerCase();
      if (!isEmail(email)) return J({ error: '이메일을 확인해 주세요.' }, 422);
      if (body.agree !== true) return J({ error: '이메일 수집에 동의해 주세요.' }, 422);
      await store.addInterest({ id: newId('fint'), campaignId: c.id, email, consentAt: clock().toISOString() });
      return J({ ok: true, message: '알림 신청이 접수되었습니다. 결제가 열리면 알려 드릴게요.' });
    }
    if (parts[0] === 'campaigns' && parts[2] === 'pledge' && method === 'POST') {
      const now = clock();
      const c = await store.getCampaignBySlug(parts[1]);
      if (c && isDirect(c)) return J({ error: '이 펀딩은 직접후원 방식입니다. 개설자 페이지에서 후원해 주세요.', code: 'DIRECT_ONLY', directPledgeUrl: c.status === 'live' ? c.directPledgeUrl || '' : '' }, 409);
      if (!c || !isOpen(c, now)) return J({ error: '지금은 후원할 수 없는 펀딩입니다.' }, 409);
      const p = await paymentState();
      if (!p.ready || !p.clientKey) return J({ error: '결제 연결을 마무리하고 있습니다. 알림 신청을 남겨 주시면 결제가 열릴 때 알려 드립니다.', code: 'PAYMENTS_CLOSED' }, 503);
      const body = await readJson(request) || {};
      const reward = c.rewards.find(r => r.id === body.rewardId);
      if (!reward) return J({ error: '후원 선택지를 골라 주세요.' }, 422);
      const name = clean(body.name, 60); const email = clean(body.email, 254).toLowerCase(); const phone = clean(body.phone, 20).replace(/[^0-9+-]/g, '');
      if (!name || !isEmail(email)) return J({ error: '이름과 이메일을 확인해 주세요.' }, 422);
      if (reward.delivery === 'physical' && phone.replace(/\D/g, '').length < 9) return J({ error: '실물 리워드는 배송 안내를 위해 휴대폰 번호가 필요합니다.' }, 422);
      if (body.agree !== true) return J({ error: '반환·환불 정책과 개인정보 수집에 동의해 주세요.' }, 422);
      if (reward.limit) {
        const used = await store.countRewardCommitted(c.id, reward.id, now.toISOString());
        if (used >= reward.limit) return J({ error: '이 리워드는 모두 소진되었습니다.' }, 409);
      }
      const pending = await store.pendingTotal(c.id, now.toISOString());
      if (c.raisedAmount + pending + reward.amount >= PUBLIC_CAP_KRW) {
        await audit('public', 'funding.cap_blocked', c.id, { amount: reward.amount });
        return J({ error: `이 펀딩은 공개 모금 한도(${won(PUBLIC_CAP_KRW)} 미만)에 도달해 더 이상 후원을 받을 수 없습니다.`, code: 'PUBLIC_CAP' }, 409);
      }
      const orderId = clean(pay.tagOrderId ? pay.tagOrderId(newOrderId(now), p.profile) : newOrderId(now), 64);
      const pledge = { id: orderId, campaignId: c.id, rewardId: reward.id, rewardTitle: reward.title, amount: reward.amount, backerName: name, backerEmail: email, backerPhone: phone, status: 'payment_pending', expiresAt: new Date(now.getTime() + PENDING_MS).toISOString(), createdAt: now.toISOString(), updatedAt: now.toISOString() };
      await store.createPledge(pledge); await audit(email, 'funding.pledge_created', c.id, { orderId, amount: reward.amount });
      const base = `${origin}${PUBLIC_PATH}/c/${c.slug}`;
      return J({ orderId, amount: reward.amount, orderName: `${c.title} · ${reward.title}`.slice(0, 100), customerName: name, customerEmail: email, clientKey: p.clientKey, successUrl: `${base}/success`, failUrl: `${base}/fail` }, 201);
    }
    if (parts[0] === 'confirm' && method === 'POST') {
      const body = await readJson(request) || {};
      const orderId = clean(body.orderId, 64); const paymentKey = clean(body.paymentKey, 220); const amount = int(body.amount);
      if (!ORDER.test(orderId) || !paymentKey) return J({ error: '결제 정보가 올바르지 않습니다.' }, 400);
      const pledge = await store.getPledge(orderId);
      if (!pledge) return J({ error: '후원 내역을 찾을 수 없습니다.' }, 404);
      if (pledge.status === 'paid') return pledge.paymentKey === paymentKey ? J({ ok: true, orderId, idempotent: true, message: '이미 후원이 완료되었습니다.' }) : J({ error: '이미 다른 결제로 완료된 후원입니다.' }, 409);
      if (pledge.status !== 'payment_pending') return J({ error: '처리할 수 없는 후원 상태입니다. 문의해 주세요.' }, 409);
      if (amount !== pledge.amount) { await audit('payment-provider:toss', 'funding.amount_mismatch', orderId, { amount }); return J({ error: '결제 금액이 후원 금액과 다릅니다.' }, 409); }
      const now = clock();
      if (pledge.expiresAt < now.toISOString()) { await store.updatePledge(orderId, { status: 'expired', updatedAt: now.toISOString() }, 'payment_pending'); return J({ error: '후원 준비 시간이 지났습니다. 다시 시도해 주세요.' }, 409); }
      const campaign = await store.getCampaign(pledge.campaignId);
      if (!campaign || !isOpen(campaign, now)) return J({ error: '모금이 종료되어 결제를 진행하지 않았습니다(청구되지 않았습니다).' }, 409);
      // Reserve under the public cap atomically BEFORE charging; nothing is charged when this fails.
      if (!(await store.reserveRaise(campaign.id, pledge.amount, PUBLIC_CAP_KRW))) {
        await store.updatePledge(orderId, { status: 'cap_blocked', updatedAt: now.toISOString() }, 'payment_pending');
        await audit('system', 'funding.cap_blocked_at_confirm', campaign.id, { orderId });
        return J({ error: `공개 모금 한도(${won(PUBLIC_CAP_KRW)} 미만)에 도달해 결제를 진행하지 않았습니다(청구되지 않았습니다).`, code: 'PUBLIC_CAP' }, 409);
      }
      let payment;
      try { payment = await pay.confirm({ paymentKey, orderId, amount: pledge.amount }); }
      catch (error) {
        await store.releaseRaise(campaign.id, pledge.amount);
        await store.updatePledge(orderId, { status: 'payment_failed', updatedAt: now.toISOString() }, 'payment_pending');
        await audit('payment-provider:toss', 'funding.confirm_failed', orderId, { code: error?.code || '', status: error?.status || 0 });
        return J({ error: clean(error?.message, 200) || '결제를 승인하지 못했습니다.' }, Number(error?.status) >= 400 && Number(error?.status) < 500 ? 400 : 502);
      }
      if (payment?.orderId !== orderId || int(payment?.totalAmount) !== pledge.amount || payment?.status !== 'DONE') {
        await store.releaseRaise(campaign.id, pledge.amount);
        await store.updatePledge(orderId, { status: 'needs_review', paymentKey, updatedAt: now.toISOString() }, 'payment_pending');
        await audit('payment-provider:toss', 'funding.payment_mismatch', orderId, { status: payment?.status, totalAmount: payment?.totalAmount });
        return J({ error: '결제 확인 내용이 맞지 않아 운영자가 확인합니다. 문의 메일로 연락드리겠습니다.' }, 409);
      }
      const changed = await store.updatePledge(orderId, { status: 'paid', paymentKey, method: clean(payment.method, 40), approvedAt: clean(payment.approvedAt, 40) || now.toISOString(), receiptUrl: clean(payment.receipt?.url, 500), updatedAt: now.toISOString() }, 'payment_pending');
      if (!changed) { await store.releaseRaise(campaign.id, pledge.amount); return J({ error: '이미 처리된 후원입니다.' }, 409); }
      await store.incrementBackers(campaign.id);
      await audit(pledge.backerEmail, 'funding.paid', campaign.id, { orderId, amount: pledge.amount });
      const after = await store.getCampaign(campaign.id);
      tell('펀딩 후원 완료', [`펀딩: ${campaign.title}`, `후원 ${won(pledge.amount)} · 누적 ${won(after?.raisedAmount ?? 0)} (${after?.backerCount ?? 0}명)`]);
      return J({ ok: true, orderId, message: '후원이 완료되었습니다. 영수증과 안내는 이메일로 확인해 주세요.' });
    }
    return J({ error: 'not_found' }, 404);
  }

  async function route(request) {
    const url = new URL(request.url);
    const method = request.method;
    const path = url.pathname.replace(/\/+$/, '') || '/';
    if (path === API || path.startsWith(`${API}/`)) {
      const parts = path.slice(API.length + 1).split('/').filter(Boolean).map(decodeURIComponent);
      const area = parts.shift();
      if (method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET,POST,PUT,OPTIONS', 'access-control-allow-headers': 'authorization,content-type', ...extraHeaders } });
      if (area === 'studio') return studioApi(request, url, parts);
      if (area === 'admin') return adminApi(request, url, parts);
      if (area === 'public') {
        const res = await publicApi(request, url, parts);
        if (method !== 'GET') return res;
        // 읽기 전용 공개 조회는 어느 사이트에서나 불러갈 수 있다(쿠키·인증 없음).
        const headers = new Headers(res.headers); headers.set('access-control-allow-origin', '*');
        return new Response(res.body, { status: res.status, headers });
      }
      if (area === 'health' && method === 'GET') return J({ ok: true, service: 'funding', cap: PUBLIC_CAP_KRW });
      return J({ error: 'not_found' }, 404);
    }
    if (!['GET', 'HEAD'].includes(method)) return J({ error: '허용되지 않은 요청입니다.' }, 405);
    if (path === PUBLIC_PATH) return H(renderHome(await store.listCampaigns({ statuses: ['live', 'waiting_payout'] }), clock()), 200, method, 'public, max-age=60');
    if (path === GUIDE_PATH) return H(renderGuide(), 200, method, 'public, max-age=300');
    if (path === `${PUBLIC_PATH}/sitemap.xml`) {
      const live = await store.listCampaigns({ statuses: ['live', 'waiting_payout'] });
      const urls = [PUBLIC_PATH, GUIDE_PATH, ...live.map(c => `${PUBLIC_PATH}/c/${c.slug}`)].map(p => `  <url><loc>${escapeHtml(origin + p)}</loc><changefreq>daily</changefreq></url>`).join('\n');
      return new Response(method === 'HEAD' ? null : `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, { status: 200, headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600', ...SECURITY, ...extraHeaders } });
    }
    if (path === STUDIO_PATH) return H(renderStudio({ digitalApproved }), 200, method);
    if (path === ADMIN_PATH) return H(renderAdmin(), 200, method);
    const e = /^\/funding\/embed\/([a-z0-9-]{3,40})$/.exec(path);
    if (e) {
      const c = await store.getCampaignBySlug(e[1]);
      const ok = c && VISIBLE.includes(c.status);
      const body = ok ? renderEmbed(c, clock()) : '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><p style="font:14px system-ui;color:#5f6b64">펀딩을 찾을 수 없습니다.</p>';
      const headers = { 'content-type': 'text/html; charset=utf-8', 'cache-control': ok ? 'public, max-age=60' : 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors *; base-uri 'none'; form-action 'none'", 'x-ekodi-footer-traffic': 'embed-card', 'x-robots-tag': 'noindex', ...extraHeaders };
      return new Response(method === 'HEAD' ? null : body, { status: ok ? 200 : 404, headers });
    }
    const m = /^\/funding\/c\/([a-z0-9-]{3,40})(?:\/(success|fail))?$/.exec(path);
    if (m) {
      const c = await store.getCampaignBySlug(m[1]);
      if (!c || !VISIBLE.includes(c.status)) return H(renderResult(false, '펀딩을 찾을 수 없습니다.'), 404, method);
      if (m[2] === 'success') return H(renderSuccessShell(c.slug), 200, method);
      if (m[2] === 'fail') {
        const orderId = clean(url.searchParams.get('orderId'), 64);
        if (ORDER.test(orderId)) await store.updatePledge(orderId, { status: 'payment_failed', updatedAt: clock().toISOString() }, 'payment_pending');
        return H(renderResult(false, clean(url.searchParams.get('message'), 200) || '결제가 취소되었거나 실패했습니다. 청구되지 않았습니다.', c.slug), 200, method);
      }
      return H(renderCampaign(c, { now: clock(), payment: await paymentState() }), 200, method);
    }
    return H(renderResult(false, '페이지를 찾을 수 없습니다.'), 404, method);
  }

  return async function handle(request, ctx) {
    pendingNotices = [];
    const response = await route(request);
    if (pendingNotices.length) {
      const all = Promise.allSettled(pendingNotices);
      if (ctx?.waitUntil) ctx.waitUntil(all); else await all;
    }
    const path = new URL(request.url).pathname.replace(/\/+$/, '');
    if (path === ADMIN_PATH && response.headers.get('content-type')?.startsWith('text/html')) {
      // The platform super admin (ekodi.kr/admin) embeds registered site admins same-origin only.
      const headers = new Headers(response.headers);
      headers.set('x-frame-options', 'SAMEORIGIN');
      headers.set('content-security-policy', "frame-ancestors 'self'");
      return new Response(response.body, { status: response.status, headers });
    }
    return response;
  };
}
