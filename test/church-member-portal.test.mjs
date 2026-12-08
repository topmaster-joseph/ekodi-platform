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
