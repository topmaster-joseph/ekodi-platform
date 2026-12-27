import test from 'node:test';
import assert from 'node:assert/strict';
import { homepageSubscriptionProposal, centralReview, subscriptionGovernanceSnapshot, REQUIRED_FIELDS } from '../governance-subscription-proposals.js';
import { HOMEPAGE_PRICING } from '../ekodibiz-homepage-service-page.js';
import constitution from '../governance/constitution/constitution.json' with { type: 'json' };

test('homepage proposal is derived from the pricing source of truth, never invented', () => {
  const p = homepageSubscriptionProposal();
  assert.deepEqual(p.plans.map(x => [x.id, x.monthly, x.setup]), Object.values(HOMEPAGE_PRICING.plans).map(x => [x.id, x.monthly, x.setup]));
  assert.equal(p.actual_cost_and_usage, null, 'cost data must stay unknown until measured');
  for (const f of REQUIRED_FIELDS) assert.ok(Object.hasOwn(p, f), 'proposal lacks field ' + f);
  assert.deepEqual(REQUIRED_FIELDS, constitution.universalAffordableServicePolicy.proposalRequiredFields);
});

test('central review flags missing evidence and real pricebook inconsistencies', () => {
  const r = centralReview(homepageSubscriptionProposal());
  assert.ok(r.findings.some(f => f.code === 'missing_actual_cost_and_usage' && f.severity === 'needs_data'));
  assert.ok(r.findings.some(f => f.code === 'duplicate_price_source'));
  assert.notEqual(r.verdict, 'ready_for_owner_approval');
});

test('central review rejects subscription kinds the constitution does not allow', () => {
  const p = { ...homepageSubscriptionProposal(), service_id: 'x', selected_subscription_kinds_and_periods: { kinds: ['lifetime_unlimited'] } };
  const r = centralReview(p);
  assert.ok(r.findings.some(f => f.code === 'kind_not_allowed'));
  assert.equal(r.verdict, 'changes_required');
});

test('owner approval is never recorded by the proposal module', () => {
  for (const x of subscriptionGovernanceSnapshot()) assert.equal(x.ownerApproval, 'pending');
});

test('homepage pricebook and pricing source of truth promise the same terms (owner decision 2026-12-28: 안 A)', () => {
  const r = centralReview(homepageSubscriptionProposal());
  assert.deepEqual(r.findings.filter(f => f.severity === 'blocking'), []);
});
