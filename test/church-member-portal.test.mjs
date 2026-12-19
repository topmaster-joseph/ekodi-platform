import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHURCH_MY_SECTIONS, churchMySections, churchMembershipRole, churchLoginUrl, churchSwitchTarget, PLATFORM_ONLY_ROLES,
} from '../church-member-portal.js';

const m = (role, extra = {}) => ({ active: true, workspaceId: 'ws-church-a', role, ...extra });
const ids = (r) => r.sections.map((s) => s.id);
const PERSONAL = ['profile', 'activity', 'faith', 'community', 'applications'];

test('twelve sections from the brief, five personal', () => {
  assert.equal(CHURCH_MY_SECTIONS.length, 12);
  assert.deepEqual(CHURCH_MY_SECTIONS.filter((s) => s.group === 'personal').map((s) => s.id), PERSONAL);
});

test('default deny: no verified active membership shows nothing', () => {
  assert.deepEqual(churchMySections({}), []);
  assert.deepEqual(churchMySections({ membership: m('member', { active: false }) }), []);
  assert.deepEqual(churchMySections({ membership: { active: true, role: 'senior_pastor' } }), [], 'workspace_id required');
});

test('ordinary member and unknown roles see only personal sections and no sensitive shortcuts', () => {
  for (const role of ['member', 'viewer-x', '', 'church_deacon_unknown']) {
    const r = churchMySections({ membership: m(role) });
    assert.deepEqual(ids(r), PERSONAL, role);
    assert.equal(r.shortcuts.length, 0, role);
    assert.equal(r.hasOperating, false, role);
  }
});

test('platform authority never becomes church authority', () => {
  for (const role of PLATFORM_ONLY_ROLES) {
    assert.equal(churchMembershipRole(role), 'member');
    const r = churchMySections({ membership: m(role) });
    assert.deepEqual(ids(r), PERSONAL, role);
    assert.equal(r.shortcuts.length, 0, role);
  }
});

test('church roles map onto the existing capability registry with audited sensitive shortcuts', () => {
  const pastorLead = churchMySections({ membership: m('senior_pastor') });
  assert.equal(pastorLead.sections.length, 12);
  assert.deepEqual(pastorLead.shortcuts.map((s) => s.id), ['registry', 'giving', 'care']);
  assert.ok(pastorLead.shortcuts.every((s) => s.audit === true));

  const pastor = churchMySections({ membership: m('pastor') });
  assert.ok(ids(pastor).includes('content') && !ids(pastor).includes('subscription') && !ids(pastor).includes('design'));
  assert.deepEqual(pastor.shortcuts.map((s) => s.id), ['registry', 'care'], 'pastor: no giving');

  const treasurer = churchMySections({ membership: m('church_treasurer') });
  assert.deepEqual(treasurer.shortcuts.map((s) => s.id), ['giving'], 'treasurer: giving only');
  assert.ok(!ids(treasurer).includes('design'));

  const care = churchMySections({ membership: m('care_staff') });
  assert.ok(!care.shortcuts.some((s) => s.id === 'giving'));
});

test('login returns to the exact church page, never elsewhere', () => {
  const back = (href) => decodeURIComponent(churchLoginUrl(href, 'mokpo-hope').split('return_to=')[1]);
  assert.equal(back('https://ekodi.kr/mokpo-hope/worship?tab=sermon#x'), 'https://ekodi.kr/mokpo-hope/worship?tab=sermon');
  assert.equal(back('https://ekodi.kr/mokpo-hope'), 'https://ekodi.kr/mokpo-hope');
  for (const bad of ['https://evil.example/mokpo-hope', 'http://ekodi.kr/mokpo-hope', 'https://ekodi.kr/other-church/', 'https://ekodi.kr/my/', 'https://ekodi.kr/mokpo-hopex', 'https://u:p@ekodi.kr/mokpo-hope', 'javascript:alert(1)', '']) {
    assert.equal(back(bad), 'https://ekodi.kr/mokpo-hope/my', bad);
  }
  assert.throws(() => churchLoginUrl('https://ekodi.kr/x', '../admin'));
});

test('multi-church switching is explicit and only to an active membership', () => {
  const list = [{ slug: 'church-a', workspaceId: 'ws-a', active: true }, { slug: 'church-b', workspaceId: 'ws-b', active: false }];
  const t = churchSwitchTarget(list, 'church-a');
  assert.equal(t.workspaceId, 'ws-a');
  assert.equal(t.href, 'https://ekodi.kr/church-a/my');
  assert.equal(t.reloadPermissions, true);
  assert.equal(t.clearEditState, true);
  assert.equal(churchSwitchTarget(list, 'church-b'), null, 'inactive');
  assert.equal(churchSwitchTarget(list, 'church-c'), null, 'not a member');
  assert.equal(churchSwitchTarget(null, 'church-a'), null);
});

import { churchPlatformDelegation } from '../church-member-portal.js';
import { tenantAdminCan, TENANT_ADMIN_CAPABILITIES as C, tenantAdminNavigationProfile } from '../tenant-admin-policy.js';
import { SITE_ASSIGNABLE_ROLES } from '../tenant-access-authority.js';
import { readFileSync as readSrc } from 'node:fs';

const MINISTRY = ['church_media', 'church_education', 'church_mission'];

test('ministry-area roles never reach 교적·헌금·상담·재정·사이트·권한 and are assignable by a church', () => {
  for (const role of MINISTRY) {
    for (const closed of [C.people, C.care, C.offerings, C.finance, C.financeManage, C.receipts, C.attendance, C.site, C.access, C.memberRoster]) {
      assert.equal(tenantAdminCan(role, closed), false, `${role} must not have ${closed}`);
    }
    assert.equal(tenantAdminCan(role, C.calendar), true, role);
    assert.equal(tenantAdminNavigationProfile(role), 'local-operator');
    assert.ok(SITE_ASSIGNABLE_ROLES.includes(role), role);
    const r = churchMySections({ membership: m(role) });
    assert.equal(r.shortcuts.length, 0, `${role}: no sensitive shortcuts`);
    assert.ok(!r.sections.some((s) => ['design', 'features', 'subscription'].includes(s.id)), role);
  }
  assert.equal(tenantAdminCan('church_media', C.worship), true);
  assert.equal(tenantAdminCan('church_education', C.ministry), true);
  assert.equal(tenantAdminCan('church_mission', C.ministry), true);
});

test('church-pastor-api and the DB constraint admit ministry roles for events only', () => {
  const api = readSrc(new URL('../supabase/functions/church-pastor-api/index.ts', import.meta.url), 'utf8');
  assert.match(api, /const MINISTRY_ROLES=\['church_media','church_education','church_mission'\];/);
  const uses = api.split('\n').filter((l) => l.includes('...MINISTRY_ROLES'));
  assert.equal(uses.length, 2);
  assert.ok(uses.every((l) => l.trim().startsWith('church_events:')), 'events only');
  const sql = readSrc(new URL('../supabase/migrations/20261208150000_church_ministry_area_roles.sql', import.meta.url), 'utf8');
  for (const role of [...MINISTRY, 'site_ai_auditor', 'senior_pastor', 'church_treasurer']) assert.ok(sql.includes(`'${role}'`), role);
});

test('platform super administrator works in a church only by explicit, expiring, audited delegation', () => {
  const now = Date.parse('2026-12-08T00:00:00Z');
  const good = { workspaceId: 'ws-church-a', grantedByRole: 'senior_pastor', reason: '디자인 개편 지원', auditRef: 'aud-1', expiresAt: '2027-01-07T00:00:00Z', scopes: ['design', 'content', 'registry', 'giving'] };
  const ok = churchPlatformDelegation({ platformRole: 'super_admin', delegation: good, workspaceId: 'ws-church-a', now });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.sections.filter((s) => s.delegated).map((s) => s.id), ['design', 'content']);
  assert.equal(ok.shortcuts.length, 0, 'sensitive data is never delegable');
  const deny = (patch, extra = {}) => churchPlatformDelegation({ platformRole: 'super_admin', delegation: { ...good, ...patch }, workspaceId: 'ws-church-a', now, ...extra }).code;
  assert.equal(churchPlatformDelegation({ platformRole: 'super_admin', workspaceId: 'ws-church-a', now }).code, 'DELEGATION_REQUIRED');
  assert.equal(deny({ workspaceId: 'ws-other' }), 'DELEGATION_WORKSPACE_MISMATCH');
  assert.equal(deny({ grantedByRole: 'church_media' }), 'DELEGATION_GRANTOR_INVALID');
  assert.equal(deny({ reason: ' ' }), 'DELEGATION_REASON_REQUIRED');
  assert.equal(deny({ auditRef: '' }), 'DELEGATION_AUDIT_REQUIRED');
  assert.equal(deny({ expiresAt: '2026-12-01T00:00:00Z' }), 'DELEGATION_EXPIRED');
  assert.equal(deny({ expiresAt: '2027-06-01T00:00:00Z' }), 'DELEGATION_TOO_LONG');
  assert.equal(deny({ scopes: ['registry', 'giving', 'care'] }), 'DELEGATION_SCOPE_EMPTY');
  assert.equal(churchPlatformDelegation({ platformRole: 'pastor', delegation: good, workspaceId: 'ws-church-a', now }).code, 'NOT_PLATFORM_ROLE');
});

test('ministry roles migration is promoted by the church schema lane with a pinned blob and postflight proof', () => {
  const wf = readSrc(new URL('../.github/workflows/deploy-church-member-registry-schema.yml', import.meta.url), 'utf8');
  const sh = readSrc(new URL('../scripts/deploy-church-member-registry-schema.sh', import.meta.url), 'utf8');
  const post = readSrc(new URL('../scripts/sql/church-member-registry-postflight.sql', import.meta.url), 'utf8');
  const conv = readSrc(new URL('../scripts/converge-orchestrated-pr-merge.mjs', import.meta.url), 'utf8');
  assert.ok(wf.includes("- 'supabase/migrations/20261208150000_church_ministry_area_roles.sql'"));
  assert.match(wf, /git hash-object supabase\/migrations\/20261208150000_church_ministry_area_roles\.sql\)" = '[0-9a-f]{40}'/);
  assert.match(sh, /20261207010000_church_site_ai_auditor_role\.sql supabase\/migrations\/20261208150000_church_ministry_area_roles\.sql( supabase\/migrations\/[0-9a-z_]+\.sql)*\)/);
  assert.match(post, /'ministry_roles'/);
  assert.ok(conv.includes("file==='supabase/migrations/20261208150000_church_ministry_area_roles.sql'"));
});
