// SITE-HISTORY-MANAGE-001 (2026-12-27 소유자 지시): 교회·선교회 연혁관리 권한.
// 사이트관리 메뉴와 같은 원천으로 판단한다: 최고관리자 → 사이트 권한 원장(D1) → 중앙 사이트 관리자 등록 → (교회만) 교회 담당자.
// 권한은 언제나 요청마다 서버가 다시 확인하고, 확인하지 못하면 열지 않는다.
import { tenantAdminCan, TENANT_ADMIN_CAPABILITIES } from './tenant-admin-policy.js';
import { accessGrantIsActive, parseCapabilityList } from './access-governance.js';

const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const CAPABILITY = TENANT_ADMIN_CAPABILITIES.history;
const CHURCH_WRITE_ROLES = new Set(['senior_pastor', 'pastor', 'staff']);
const lower = (value) => String(value ?? '').trim().toLowerCase();
export const HISTORY_SITES = Object.freeze({
  ekodichurch: Object.freeze({ key: 'ekodichurch', name: '에코디교회', table: 'church_history_entries', audit: 'church.history', tenant: 'ekodi-church',
    subjects: Object.freeze(['ekodichurch', 'ekodi-church', 'church']), churchStaff: true,
    api: '/api/church/admin/history', adminPath: '/ekodichurch/admin/history', publicPath: '/ekodichurch/history', authSite: 'church' }),
  ekodimission: Object.freeze({ key: 'ekodimission', name: '에코디선교회', table: 'mission_history_entries', audit: 'mission.history', tenant: 'ekodimission',
    subjects: Object.freeze(['ekodimission', 'mission']), churchStaff: false,
    api: '/api/mission/admin/history', adminPath: '/ekodimission/admin/history', publicPath: '/mission/history', authSite: 'mission' }),
});

async function read(url, token, init = {}) {
  const response = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(10000),
    headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${token}`, accept: 'application/json', ...(init.headers || {}) } });
  return { status: response.status, data: response.ok ? await response.json().catch(() => null) : null };
}
const denied = (status, error) => ({ error, status });

export async function historySession(request, env, site) {
  const header = String(request.headers.get('authorization') || '');
  const token = lower(header).startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token || token.length > 8192) return denied(401, '로그인이 필요합니다.');
  const identity = await read(`${SUPABASE_URL}/auth/v1/user`, token).catch(() => null);
  if (!identity || identity.status >= 500) return denied(503, '로그인을 확인하지 못했습니다. 잠시 후 다시 열어 주세요.');
  const user = identity.data;
  if (!user?.id || !user?.email || !user?.email_confirmed_at) return denied(401, '로그인을 확인할 수 없습니다. 다시 로그인해 주세요.');
  const who = { userId: String(user.id), email: lower(user.email) };
  const allow = (role, canWrite) => ({ data: { ...who, role, canWrite } });
  let unknown = false;
  const attempt = async (run) => { try { return await run(); } catch { unknown = true; return null; } };

  const platform = await attempt(() => read(`${SUPABASE_URL}/functions/v1/access-api/platform-authority`, token, { headers: { origin: 'https://ekodi.kr' } }));
  if (platform?.data?.platformAdmin === true) return allow('super_admin', true);

  const grant = await attempt(() => env.DB.prepare(`SELECT g.* FROM customer_access_grants g JOIN customer_tenants t ON t.id=g.tenant_id
    WHERE t.slug=? AND t.status='active' AND lower(g.email)=? LIMIT 1`).bind(site.tenant, who.email).first());
  if (accessGrantIsActive(grant)) {
    if (parseCapabilityList(grant.denied_capabilities_json).includes(CAPABILITY)) return denied(403, `${site.name} 연혁을 관리할 권한이 없습니다.`);
    if (tenantAdminCan(lower(grant.role), CAPABILITY)) return allow(lower(grant.role), true);
  }
  const contexts = await attempt(() => read(`${SUPABASE_URL}/rest/v1/rpc/current_site_activity_contexts`, token, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } }));
  const role = (Array.isArray(contexts?.data) ? contexts.data : [])
    .filter((row) => site.subjects.includes(lower(row?.tenant)) || site.subjects.includes(lower(row?.site)))
    .map((row) => lower(row?.authorization_role)).find((value) => value && tenantAdminCan(value, CAPABILITY));
  if (role) return allow(role, true);

  if (site.churchStaff) {
    const url = new URL(`${SUPABASE_URL}/functions/v1/church-pastor-api`);
    url.searchParams.set('table', 'church_staff'); url.searchParams.set('user_id', `eq.${who.userId}`); url.searchParams.set('limit', '1');
    const staff = await attempt(() => read(url.toString(), token));
    const staffRole = lower(staff?.data?.[0]?.role);
    if (staffRole) return allow(staffRole, CHURCH_WRITE_ROLES.has(staffRole));
  }
  return unknown ? denied(503, '권한을 확인하지 못했습니다. 잠시 후 다시 열어 주세요.')
    : denied(403, `${site.name} 연혁을 관리할 권한이 없습니다. 관리자 계정으로 로그인했는지 확인해 주세요.`);
}
