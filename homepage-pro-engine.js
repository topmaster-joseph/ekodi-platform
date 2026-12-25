// 구독 홈페이지 전문 기능 공통 엔진(HOMEPAGE-PRO-SUITES-001, 2026-12-25 소유자 지시)
// 「구독 홈페이지의 산업이나 주제 분야별 맞춤형 전문 기능을 제공하는 고급서비스로」 — 유형마다 전문 기능 묶음(suite)을 두고,
// 요금제(S1~S4)는 쓸 수 있는 기능과 용량·성능 상한만 다르게 한다. 화면 표와 서버 한도 판단이 같은 값을 쓴다.
// 상태: auto = 구독 즉시, setup = 개설 후 담당자가 에코디 기능에 연결, planned = 준비 중(제공 전 청구하지 않음).

export const PRO_PLANS = Object.freeze(['S1', 'S2', 'S3', 'S4']);

// row(area, id, label, status, values{S1..S4: 표시값|null}, limits{S1..S4: 숫자}|null, unit)
export const proRow = (area, id, label, status, values, limits = null, unit = '') =>
  Object.freeze({ area, id, label, status, unit, values: Object.freeze(values), limits: limits ? Object.freeze(limits) : null });

// addons: [{ id: 행 id, label, monthly, step }] — 요금제에 있는 기능에만 용량을 더한다.
export function defineProSuite({ id, name, tagline, areas, matrix, addons = [], summary }) {
  return Object.freeze({ id, name, tagline, areas: Object.freeze(areas.map(Object.freeze)), matrix: Object.freeze(matrix), addons: Object.freeze(addons.map(Object.freeze)), summary: Object.freeze(summary) });
}

const normPlan = (plan) => (PRO_PLANS.includes(String(plan || '').toUpperCase()) ? String(plan).toUpperCase() : 'S1');

export function proEntitlements(suite, plan, addons = {}) {
  const p = normPlan(plan);
  const features = {};
  const limits = {};
  for (const r of suite.matrix) {
    features[r.id] = r.values[p] != null && r.status !== 'planned';
    if (r.limits) limits[r.id] = r.limits[p] ?? 0;
  }
  for (const a of suite.addons) {
    const n = Math.max(0, Math.floor(Number(addons?.[a.id]) || 0));
    if (n && features[a.id] && a.step) limits[a.id] += n * a.step;
  }
  return Object.freeze({ suite: suite.id, plan: p, features: Object.freeze(features), limits: Object.freeze(limits) });
}

export function proAllows(suite, plan, featureId, { used = 0, amount = 1, addons = {} } = {}) {
  const e = proEntitlements(suite, plan, addons);
  const r = suite.matrix.find((x) => x.id === featureId);
  if (!r) return { ok: false, reason: 'unknown-feature' };
  const need = Number(used) + Number(amount);
  const upgrade = PRO_PLANS.find((x) => r.values[x] != null && (!r.limits || (r.limits[x] ?? 0) >= need)) || null;
  if (r.status === 'planned') return { ok: false, reason: 'planned', upgrade: null };
  if (!e.features[featureId]) return { ok: false, reason: 'not-in-plan', upgrade };
  if (r.limits) {
    const limit = e.limits[featureId];
    if (need > limit) return { ok: false, reason: 'limit', limit, used: Number(used), upgrade: upgrade && upgrade !== e.plan ? upgrade : null };
    return { ok: true, limit, remaining: limit === Infinity ? Infinity : limit - need };
  }
  return { ok: true };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function proMatrixHtml(suite, { planNames = {}, labelNames = {}, statusLabels = {}, dataAttr = 'data-homepage-pro-suite' } = {}) {
  const label = (p) => labelNames[p] || planNames[p] || p;
  const head = PRO_PLANS.map((p) => `<th scope="col">${esc(planNames[p] || p)}</th>`).join('');
  const body = suite.areas.map((a) => {
    const rows = suite.matrix.filter((r) => r.area === a.id).map((r) => {
      const st = statusLabels[r.status] ? ` <span class="st st-${r.status}">${esc(statusLabels[r.status])}</span>` : '';
      const cells = PRO_PLANS.map((p) => `<td data-label="${esc(label(p))}">${r.values[p] == null ? '<span class="cm-no" aria-label="없음">—</span>' : esc(r.values[p])}</td>`).join('');
      return `<tr data-cm-row="${r.id}"><th scope="row">${esc(r.label)}${st}</th>${cells}</tr>`;
    }).join('');
    return `<tbody data-cm-area="${a.id}"><tr class="cm-area"><th colspan="5" scope="colgroup"><b>${esc(a.name)}</b> <span>${esc(a.summary)}</span></th></tr>${rows}</tbody>`;
  }).join('');
  return `<div class="table-wrap"><table class="cm-matrix" ${dataAttr}="${esc(suite.id)}"><thead><tr><th scope="col">전문 기능</th>${head}</tr></thead>${body}</table></div>`;
}

export const PRO_MATRIX_CSS = '.cm-matrix th[scope=row]{text-align:left;font-weight:600}.cm-matrix td{text-align:center}.cm-matrix .cm-area th{background:color-mix(in srgb,var(--accent,#1f6b4f) 12%,transparent);text-align:left}.cm-matrix .cm-area span{font-weight:400;color:var(--muted,#6b625a);font-size:.9em}.cm-no{color:var(--muted,#8a8178);opacity:.7}.cm-addons{display:flex;flex-wrap:wrap;gap:8px;padding:0;list-style:none}.cm-addons li{border:1px solid var(--line,#e6ddd2);border-radius:999px;padding:4px 12px;font-size:.92em}.pro-suite{border:1px solid var(--line,#e6ddd2);border-radius:14px;margin:10px 0;background:var(--card,#fff)}.pro-suite>summary{cursor:pointer;padding:14px 16px;font-weight:700;list-style:none;display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}.pro-suite>summary::-webkit-details-marker{display:none}.pro-suite>summary::after{content:"＋";margin-left:auto;color:var(--accent,#1f6b4f)}.pro-suite[open]>summary::after{content:"－"}.pro-suite>summary small{font-weight:400;color:var(--muted,#6b625a)}.pro-suite-body{padding:0 12px 12px}@media(max-width:640px){.cm-matrix thead{display:none}.cm-matrix tr{display:block;border-bottom:1px solid var(--line,#e6ddd2);padding:6px 0}.cm-matrix th[scope=row]{display:block}.cm-matrix td{display:inline-block;width:48%;text-align:left;font-size:.92em}.cm-matrix td::before{content:attr(data-label) " ";color:var(--muted,#6b625a);font-size:.85em}.cm-matrix td:has(.cm-no){display:none}}';
