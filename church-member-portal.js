// EKODI-CHURCHES-002 (2026-12-08, issue #11544 phase 2 foundation): per-church My page projection.
// Pure, side-effect-free policy layer for ekodi.kr/{church}/my. It reuses the existing tenant role and
// capability registry (tenant-admin-policy.js) instead of inventing a second permission system.
//
// Invariants enforced here (AGENTS.md §4, issue #11544 comment 7501084468):
// - Default deny: an unknown or missing church membership role sees only personal sections.
// - Platform authority never leaks into a church: platform-only roles (super_admin, platform_admin) are
//   NOT church roles. Inside a church the person acts only through that church's membership role.
// - Sensitive church data (교적·헌금·상담·심방·미성년자) is marked so every surface that opens it must
//   write an audit record; the server-side API remains the authority (this module only shapes menus).
// - Login returns to the exact church page the person started from; never to the central My EKODI.
// - A person in several churches switches explicitly; no implicit carry-over of role or cache.
import { TENANT_ADMIN_CAPABILITIES as CAP, tenantAdminCan, normalizeTenantAdminRole } from './tenant-admin-policy.js';
import { isWorkspaceSlug, normalizeWorkspaceSlug } from './workspace-route-policy.js';

export const CHURCH_PORTAL_VERSION = '2026-12-08.p2';
export const PLATFORM_ONLY_ROLES = Object.freeze(new Set(['super_admin', 'platform_admin']));

// Sensitive data classes that always require an audit record when opened.
export const CHURCH_SENSITIVE_CLASSES = Object.freeze({
  registry: '교적',
  giving: '헌금·재정',
  care: '상담·심방',
  minors: '미성년자 정보',
});

// The 12 My page sections from the brief. `capability: null` = every signed-in member of this church.
// Operating sections hand off to the church's existing tenant admin (/{slug}/admin); they never
// duplicate it (ADMIN-AUDIENCE-001: menus inside /{slug}/admin stay governed by the policy file).
export const CHURCH_MY_SECTIONS = Object.freeze([
  ['profile', '내 정보', 'My profile', null, null, 'personal'],
  ['activity', '내 활동', 'My activity', null, null, 'personal'],
  ['faith', '신앙생활', 'Faith life', null, null, 'personal'],
  ['community', '교회 소통', 'Church community', null, null, 'personal'],
  ['applications', '행사 및 교육 신청', 'Events & classes', null, null, 'personal'],
  ['operations', '교회 운영', 'Church operations', CAP.dashboard, null, 'operating'],
  ['design', '디자인 관리', 'Design', CAP.site, null, 'operating'],
  ['features', '기능 관리', 'Features', CAP.site, null, 'operating'],
  ['content', '콘텐츠 관리', 'Content', CAP.worship, null, 'operating'],
  ['studios', '전문 스튜디오', 'Studios', CAP.ministry, null, 'operating'],
  ['ai', 'AI 도우미', 'AI assistant', CAP.ai, null, 'operating'],
  ['subscription', '구독 및 이용현황', 'Subscription & usage', CAP.access, null, 'operating'],
].map(([id, ko, en, capability, sensitive, group]) => Object.freeze({ id, ko, en, capability, sensitive, group })));

// Operating shortcuts that open sensitive data. Each names the existing capability and its data class.
export const CHURCH_SENSITIVE_SHORTCUTS = Object.freeze([
  Object.freeze({ id: 'registry', ko: '교적', capability: CAP.people, sensitive: 'registry' }),
  Object.freeze({ id: 'giving', ko: '헌금·재정', capability: CAP.offerings, sensitive: 'giving' }),
  Object.freeze({ id: 'care', ko: '상담·심방', capability: CAP.care, sensitive: 'care' }),
]);

export function churchMembershipRole(role) {
  const key = normalizeTenantAdminRole(role);
  if (!key || PLATFORM_ONLY_ROLES.has(key)) return 'member';
  return key;
}

function allowed(role, capability) {
  if (!capability) return true;
  return tenantAdminCan(role, capability);
}

// Returns the sections this person may see on one church's My page.
// `membership` must come from the server-verified membership of THIS church's workspace_id.
export function churchMySections({ membership = null } = {}) {
  if (!membership || membership.active !== true || !membership.workspaceId) return [];
  const role = churchMembershipRole(membership.role);
  const sections = CHURCH_MY_SECTIONS.filter((s) => allowed(role, s.capability)).map((s) => ({ ...s }));
  const shortcuts = CHURCH_SENSITIVE_SHORTCUTS.filter((s) => allowed(role, s.capability))
    .map((s) => ({ ...s, audit: true }));
  return Object.freeze({ role, workspaceId: membership.workspaceId, sections, shortcuts, hasOperating: sections.some((s) => s.group === 'operating') });
}

// EKODI-CHURCHES-003 (owner decision 2026-12-08): how the platform super administrator works inside a
// subscribing church. Platform authority is never church authority. The super administrator acts in a
// church only through (a) a real membership role of that church, or (b) an explicit delegation the church
// granted: named scopes, a reason, an expiry and an audit reference. Delegation can never reach
// 교적·헌금·상담·심방·미성년자 — those require a real church role. 에코디교회 keeps its existing
// arrangement because the platform owner is that congregation's actual senior pastor.
export const PLATFORM_DELEGABLE_SECTIONS = Object.freeze(['operations', 'design', 'features', 'content', 'studios', 'ai', 'subscription']);
const DELEGATION_GRANTORS = new Set(['senior_pastor', 'owner', 'tenant_admin']);

export function churchPlatformDelegation({ platformRole = '', delegation = null, workspaceId = '', now = Date.now() } = {}) {
  const deny = (code) => Object.freeze({ ok: false, code, sections: [], shortcuts: [] });
  if (!PLATFORM_ONLY_ROLES.has(normalizeTenantAdminRole(platformRole))) return deny('NOT_PLATFORM_ROLE');
  if (!delegation || typeof delegation !== 'object') return deny('DELEGATION_REQUIRED');
  if (!workspaceId || delegation.workspaceId !== workspaceId) return deny('DELEGATION_WORKSPACE_MISMATCH');
  if (!DELEGATION_GRANTORS.has(normalizeTenantAdminRole(delegation.grantedByRole))) return deny('DELEGATION_GRANTOR_INVALID');
  if (!String(delegation.reason || '').trim()) return deny('DELEGATION_REASON_REQUIRED');
  if (!String(delegation.auditRef || '').trim()) return deny('DELEGATION_AUDIT_REQUIRED');
  const expires = Date.parse(delegation.expiresAt || '');
  if (!Number.isFinite(expires) || expires <= now) return deny('DELEGATION_EXPIRED');
  if (expires - now > 90 * 24 * 60 * 60 * 1000) return deny('DELEGATION_TOO_LONG');
  const scopes = new Set((Array.isArray(delegation.scopes) ? delegation.scopes : []).filter((s) => PLATFORM_DELEGABLE_SECTIONS.includes(s)));
  if (!scopes.size) return deny('DELEGATION_SCOPE_EMPTY');
  const sections = CHURCH_MY_SECTIONS.filter((s) => s.group === 'personal' || scopes.has(s.id)).map((s) => ({ ...s, delegated: s.group !== 'personal' }));
  return Object.freeze({ ok: true, role: 'platform_delegate', workspaceId, sections, shortcuts: [], auditRef: delegation.auditRef, expiresAt: new Date(expires).toISOString() });
}

// Builds the sign-in link that returns to the exact church page. Anything that is not an ekodi.kr
// page of the same church falls back to that church's My page (no open redirect, no central My EKODI).
export function churchLoginUrl(currentHref, slug) {
  const church = normalizeWorkspaceSlug(slug);
  if (!isWorkspaceSlug(church)) throw new Error('invalid_church_slug');
  const fallback = `https://ekodi.kr/${church}/my`;
  let back = fallback;
  try {
    const u = new URL(String(currentHref || ''));
    const inChurch = u.pathname === `/${church}` || u.pathname.startsWith(`/${church}/`);
    if (u.protocol === 'https:' && u.hostname === 'ekodi.kr' && !u.username && !u.password && inChurch) {
      u.hash = '';
      back = u.href;
    }
  } catch { /* fall back */ }
  return `https://ekodi.kr/auth/?return_to=${encodeURIComponent(back)}`;
}

// Explicit church switching for people who belong to several churches. Only active memberships of the
// chosen church count; the caller must reload permissions and drop cached edit state after switching.
export function churchSwitchTarget(memberships = [], targetSlug = '') {
  const slug = normalizeWorkspaceSlug(targetSlug);
  const match = (Array.isArray(memberships) ? memberships : []).find((m) => m && m.active === true && normalizeWorkspaceSlug(m.slug) === slug && m.workspaceId);
  if (!match) return null;
  return Object.freeze({ slug, workspaceId: match.workspaceId, href: `https://ekodi.kr/${slug}/my`, reloadPermissions: true, clearEditState: true });
}
