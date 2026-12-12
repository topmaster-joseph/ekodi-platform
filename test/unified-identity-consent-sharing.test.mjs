import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const constitution = JSON.parse(readFileSync(new URL('../governance/constitution/constitution.json', import.meta.url), 'utf8'));
const markdown = readFileSync(new URL('../CONSTITUTION.md', import.meta.url), 'utf8');

test('3A-3: unified authentication shares the EKODI ID only', () => {
  const policy = constitution.unifiedIdentityConsentSharingPolicy;
  assert.equal(policy.id, 'UNIFIED-ID-CONSENT-SHARING-001');
  assert.equal(policy.status, 'mandatory');
  assert.deepEqual(policy.rules.unifiedAuthSharesOnly, ['ekodi_person_id', 'authentication_fact_and_method', 'session_security_state']);
  for (const rule of ['additionalInformationRequiresPerSitePerItemConsent', 'withoutConsentSiteScopedDataAndPermissionsOnly', 'crossSiteVisibilityWithoutConsentForbidden', 'differentOperatorsAreThirdParties', 'refusalNeverBlocksLoginOrFreeAccess', 'administratorsCannotBypassSharingChoice']) {
    assert.equal(policy.rules[rule], true, rule);
  }
});

test('3A-3: PIPA §17② notice items and the markdown section are recorded', () => {
  assert.deepEqual(constitution.unifiedIdentityConsentSharingPolicy.thirdPartyConsentNotice, ['recipient', 'purpose', 'items', 'retention_period', 'right_to_refuse_and_consequence']);
  assert.match(markdown, /## 3A-3\. Unified Authentication = EKODI ID Only/);
  assert.match(markdown, /에코디통합인증은 ID만 해당/);
  assert.equal(constitution.version, '1.27.13');
});
