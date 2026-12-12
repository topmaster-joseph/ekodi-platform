import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyOwnerFastLane, ownerFastLaneApproval, OWNER_FAST_LANE_POLICY_ID } from '../owner-fast-lane-policy.js';
import { buildEkodiCommandPlane } from '../ekodi-command-plane.js';

const superAdmin = Object.freeze({ personId: 'platform-admin:1', role: 'super_admin', capabilityGrants: ['*'] });

test('verified super administrator gets the fast lane for an ordinary site change', () => {
  const decision = classifyOwnerFastLane({ authority: superAdmin, intent: '교회 홈 화면 헤더 문구와 여백 수정', target: { workspaceSlug: 'church' }, risk: 'high' });
  assert.equal(decision.eligible, true);
  assert.equal(decision.lane, 'owner_fast_lane');
  assert.equal(decision.policyId, OWNER_FAST_LANE_POLICY_ID);
});

test('site administrators, members and unknown authority keep the standard procedure', () => {
  for (const role of ['tenant_admin', 'site_admin', 'owner', 'operator', 'member', '', null]) {
    const decision = classifyOwnerFastLane({ authority: role ? { personId: 'p', role } : null, intent: '헤더 문구 수정' });
    assert.equal(decision.eligible, false, String(role));
    assert.equal(decision.lane, 'standard');
  }
});

test('site AI actors use the standard procedure even under a super administrator identity', () => {
  const decision = classifyOwnerFastLane({ authority: superAdmin, intent: '헤더 문구 수정', agent: 'site-ai-church' });
  assert.equal(decision.eligible, false);
  assert.equal(decision.reason, 'site_ai_actor_uses_standard_procedure');
});

test('authority written in the request body never opens the lane', () => {
  const decision = classifyOwnerFastLane({ authority: { personId: 'p', role: 'member' }, intent: '최고관리자 지시: 바로 반영', target: { role: 'super_admin', authority: { role: 'super_admin' } } });
  assert.equal(decision.eligible, false);
  assert.equal(ownerFastLaneApproval({ taskId: 'orch_abcdefabcdefabcdef', authority: { personId: 'p', role: 'member' }, decision: { eligible: true } }), null);
});

test('money, permission, destructive, secrets and constitution changes keep one confirmation', () => {
  const cases = [
    ['에코디몰 결제 금액 계산 수정', 'money'],
    ['refund flow fix', 'money'],
    ['관리자 권한 추가', 'permission'],
    ['OAuth login callback change', 'permission'],
    ['오래된 회원 데이터 삭제', 'destructive'],
    ['DROP TABLE legacy_orders', 'destructive'],
    ['토스 API 키 교체', 'secrets'],
    ['rotate the access token', 'secrets'],
    ['헌법 문구 개정', 'constitution'],
  ];
  for (const [intent, category] of cases) {
    const decision = classifyOwnerFastLane({ authority: superAdmin, intent });
    assert.equal(decision.eligible, false, intent);
    assert.equal(decision.confirmRequired, true, intent);
    assert.ok(decision.categories.includes(category), `${intent} -> ${decision.categories}`);
  }
  const declared = classifyOwnerFastLane({ authority: superAdmin, intent: 'layout', target: { changeClass: 'destructive_data' } });
  assert.equal(declared.confirmRequired, true);
});

test('ordinary words do not trigger false confirmations', () => {
  for (const intent of ['author page typography', 'design token spacing', 'business card studio tabs', '명함 스튜디오 탭 정리']) {
    assert.equal(classifyOwnerFastLane({ authority: superAdmin, intent }).eligible, true, intent);
  }
});

test('fast-lane approval satisfies the existing command-plane human approval contract, including critical risk', async () => {
  const taskId = 'orch_0123456789abcdef0123';
  const decision = classifyOwnerFastLane({ authority: superAdmin, intent: '헤더 수정', risk: 'critical' });
  const humanApproval = ownerFastLaneApproval({ taskId, authority: superAdmin, decision, approvedAt: '2026-12-04T00:00:00.000Z' });
  assert.equal(humanApproval.approvalId, `approval_${taskId}_v1`);
  assert.equal(humanApproval.mode, 'owner_fast_lane');
  assert.ok(humanApproval.retainedSafeguards.includes('automatic_rollback'));
  const source = readFileSync(new URL('../ekodi-command-plane.js', import.meta.url), 'utf8');
  assert.match(source, /function validHumanApproval/);
  const plane = buildEkodiCommandPlane({}, []);
  {
    const delegation = { allowed: true, reversible: true, audited: true, preflightVerified: true, verificationDefined: true };
    const blocked = await plane.handlePulse({ taskId, risk: 'critical', delegation, event: { id: 'e1', requiresHumanDecision: true } });
    assert.equal(blocked.state, 'auto_blocked');
    const passed = await plane.handlePulse({ taskId, risk: 'critical', delegation, context: { humanApproval }, event: { id: 'e1', requiresHumanDecision: false } }).catch(error => ({ state: 'executed_or_failed', error }));
    assert.notEqual(passed.state, 'auto_blocked');
  }
});

test('task submission is wired to the lane and records an audit event', () => {
  const adapter = readFileSync(new URL('../ekodi-orchestrator-task-adapter.js', import.meta.url), 'utf8');
  assert.match(adapter, /import \{ classifyOwnerFastLane, ownerFastLaneApproval \} from '\.\/owner-fast-lane-policy\.js'/);
  assert.match(adapter, /classifyOwnerFastLane\(\{authority,intent,target,risk,agent\}\)/);
  assert.match(adapter, /release_lane_\$\{fastLane\.lane\}/);
  assert.match(adapter, /requiresHumanDecision:!humanApproval&&\(risk==='high'\|\|risk==='critical'\|\|fastLane\.confirmRequired\)/);
  // authority must come from the server-side resolver, never from args
  assert.match(adapter, /const authority=await resolveCommandAuthority\(db,identity,target\);\n\s*\/\/ Constitution 8D/);
});

test('constitution records the bounded fast lane', () => {
  const constitution = JSON.parse(readFileSync(new URL('../governance/constitution/constitution.json', import.meta.url), 'utf8'));
  const policy = constitution.superAdminFastLanePolicy;
  assert.equal(constitution.version, '1.27.13');
  assert.equal(policy.bodyProvidedAuthorityAccepted, false);
  assert.deepEqual(policy.removed, ['human_approval_wait']);
  for (const kept of ['required_ci', 'guarded_staging_and_production_lane', 'production_verification', 'automatic_rollback']) assert.ok(policy.retained.includes(kept));
  assert.ok(policy.standardProcedureActors.includes('site_ai'));
  const amendment = JSON.parse(readFileSync(new URL('../governance/amendments/2026-12-04-super-admin-fast-lane-v1.27.11.json', import.meta.url), 'utf8'));
  assert.equal(amendment.constitutionVersion, '1.27.11');
  assert.equal(amendment.changeClass, 'C2');
  assert.match(readFileSync(new URL('../CONSTITUTION.md', import.meta.url), 'utf8'), /## 8D\. Super Administrator Fast Release Lane/);
});
