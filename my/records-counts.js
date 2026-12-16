// MY-RECORDS-002 (2026-12-11): 「내 기록 한눈에」 카드에 실제 숫자를 붙인다.
// - 맞춤 홈이 이미 확인한 로그인(window.EKODI_MY_AUTH)을 그대로 쓴다. 두 번째 로그인 클라이언트를 만들지 않는다.
// - 모든 조회는 본인 행만: owner_id=본인 / 결재는 본인이 결정할 대기 건 / 포인트는 본인 지갑.
//   (인쇄 운영자는 RLS상 전체 요청을 볼 수 있으므로 owner_id 조건을 반드시 붙인다.)
// - 숫자를 못 가져오면 숫자만 생략한다. 카드와 링크는 그대로 둔다.
const cfg = (typeof window !== 'undefined' && window.EKODI_MY_CONFIG) || {};
const base = String(cfg.supabaseUrl || '').replace(/\/$/, '');
const key = String(cfg.supabasePublishableKey || '');
const enabled = Boolean(cfg.dataEnabled && base && key);
const POINT_SITE_LIMIT = 12;
let revision = 0;

function auth() {
  const a = window.EKODI_MY_AUTH;
  if (a?.isSignedIn?.() !== true) return null;
  const token = String(a.getAccessToken?.() || ''), userId = String(a.getUserId?.() || '');
  return token && /^[0-9a-f-]{36}$/i.test(userId) ? { token, userId } : null;
}
const headers = (a, extra = {}) => ({ apikey:key, authorization:`Bearer ${a.token}`, ...extra });

export function countFromContentRange(value = '') {
  const match = /\/(\d+)$/.exec(String(value || '').trim());
  return match ? Number(match[1]) : null;
}

async function restCount(a, query) {
  const res = await fetch(`${base}/rest/v1/${query}`, { headers:headers(a, { prefer:'count=exact', range:'0-0' }), cache:'no-store' });
  if (!res.ok && res.status !== 206) return null;
  return countFromContentRange(res.headers.get('content-range'));
}

async function approvalsCount(a) {
  const res = await fetch(`${base}/rest/v1/rpc/my_approval_person_id`, { method:'POST', headers:headers(a, { 'content-type':'application/json' }), body:'{}', cache:'no-store' });
  if (!res.ok) return null;
  const personId = String(await res.json().catch(() => '') || '');
  if (!/^[0-9a-f-]{36}$/i.test(personId)) return null;
  return restCount(a, `approval_requests?select=id&status=eq.pending&assignee_person_id=eq.${personId}`);
}

async function pointsTotal(a) {
  if (cfg.pointsEnabled !== true) return null;
  const api = `${base}/functions/v1/points-api`;
  const get = async path => { const r = await fetch(api + path, { headers:headers(a), cache:'no-store' }); return r.ok ? r.json() : null; };
  const list = await get('/sites');
  const sites = Array.isArray(list?.sites) ? list.sites.slice(0, POINT_SITE_LIMIT) : [];
  if (!sites.length) return null;
  const rows = await Promise.all(sites.map(site => get(`/me?site=${encodeURIComponent(site.id)}&limit=1`).catch(() => null)));
  const balances = rows.filter(Boolean).map(row => Number(row.balance)).filter(Number.isFinite);
  return balances.length ? balances.reduce((sum, n) => sum + n, 0) : null;
}

export function recordsLabel(kind, value) {
  if (!Number.isFinite(value) || value < 0) return '';
  const n = value.toLocaleString('ko-KR');
  return kind === 'points' ? `${n}점` : kind === 'approvals' ? (value ? `${n}건 대기` : '대기 없음') : `${n}건`;
}

function paint(kind, value) {
  const link = document.querySelector(`[data-records-key="${kind}"]`);
  if (!link) return;
  link.querySelector('.member-records-count')?.remove();
  const label = recordsLabel(kind, value);
  if (!label) return;
  const badge = document.createElement('em');
  badge.className = 'member-records-count';
  if (kind === 'approvals' && value > 0) badge.dataset.attention = 'true';
  badge.textContent = label;
  link.querySelector('strong')?.after(badge);
}

async function refresh() {
  const current = ++revision;
  const a = enabled ? auth() : null;
  if (!a || !document.querySelector('[data-ekodi-my-records]')) return;
  const jobs = {
    points:() => pointsTotal(a),
    designs:() => restCount(a, `print_design_library?select=id&owner_id=eq.${a.userId}`),
    prints:() => restCount(a, `print_requests?select=id&owner_id=eq.${a.userId}`),
    approvals:() => approvalsCount(a),
  };
  await Promise.all(Object.entries(jobs).map(async ([kind, job]) => {
    let value = null;
    try { value = await job(); } catch { value = null; }
    if (current === revision) paint(kind, value);
  }));
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('ekodi:my-session', () => { void refresh(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { void refresh(); }, { once:true });
  else void refresh();
}
