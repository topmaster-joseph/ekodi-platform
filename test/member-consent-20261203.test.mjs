// MEMBER-CONSENT-001 (owner request 2026-12-03): after any login method, one EKODI ID agrees to
// the terms once per version and may optionally enter profile details, like the BBQ first-login screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildConsentPayload, CONSENT_VERSION, REQUIRED_ITEMS, MARKETING_CHANNELS, ERROR_TEXT } from '../auth-site/member-consent.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const allRequired = { terms: true, privacy: true, age14: true };
const now = new Date('2026-12-03T00:00:00Z');

test('required items: terms, privacy and age 14+; every one must be agreed', () => {
  assert.deepEqual(REQUIRED_ITEMS.map(i => i.key), ['terms', 'privacy', 'age14']);
  for (const key of Object.keys(allRequired)) {
    const r = buildConsentPayload({ required: { ...allRequired, [key]: false } }, now);
    assert.equal(r.ok, false); assert.equal(r.error, `required_${key}`); assert.ok(ERROR_TEXT[r.error]);
  }
});

test('profile and marketing are optional: required-only consent succeeds with an empty profile', () => {
  const r = buildConsentPayload({ required: allRequired }, now);
  assert.equal(r.ok, true);
  assert.equal(r.payload.version, CONSENT_VERSION);
  assert.deepEqual(r.payload.profile, {});
  assert.deepEqual(r.payload.marketing, { push: false, sms: false, email: false });
  assert.deepEqual(MARKETING_CHANNELS.map(c => c.key), ['push', 'sms', 'email']);
});

test('selected fields are normalised; invalid phone, future or under-14 birth dates are refused', () => {
  const ok = buildConsentPayload({ required: allRequired, marketing: { sms: true }, profile: { name: ' 홍길동 ', phone: '010-1234-5678', birth: '1977-10-19', region: '전남광주통합특별시 무안군', } }, now);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.payload.profile, { name: '홍길동', phone: '01012345678', birth: '1977-10-19', region: '전남광주통합특별시 무안군' });
  assert.deepEqual(ok.payload.marketing, { push: false, sms: true, email: false });
  assert.equal(buildConsentPayload({ required: allRequired, profile: { phone: '02-123' } }, now).error, 'invalid_phone');
  assert.equal(buildConsentPayload({ required: allRequired, profile: { birth: '2027-01-01' } }, now).error, 'invalid_birth');
  assert.equal(buildConsentPayload({ required: allRequired, profile: { birth: '2026-02-31' } }, now).error, 'invalid_birth');
  assert.equal(buildConsentPayload({ required: allRequired, profile: { birth: '2015-01-01' } }, now).error, 'age_under_14');
  assert.equal(buildConsentPayload({ required: allRequired, profile: { name: '<b>x</b>' } }, now).payload.profile.name, 'bx/b');
});

test('the gate runs before every user-site handoff and is served as a no-store auth asset', () => {
  const client = read('auth-site/client-auth.js');
  assert.match(client, /import \{ ensureMemberConsent \} from '\.\/member-consent\.js\?v=/);
  const handoff = client.slice(client.indexOf('async function handoffExistingSession'));
  assert.ok(handoff.indexOf('ensureMemberConsent(') < handoff.indexOf("identity('/session/handoff'"), 'consent precedes the handoff');
  const central = read('auth-site/auth.js');
  const render = central.slice(central.indexOf('async function renderAccess'));
  assert.ok(render.indexOf('ensureMemberConsent(') < render.indexOf('loadWorkspaces()'));
  assert.match(read('canonical-surface-router.js'), /AUTH_CRITICAL_ASSETS=new Set\(\[[^\]]*'\/member-consent\.js'/);
  assert.match(read('scripts/build.mjs'), /'member-consent\.js'/);
  assert.match(read('_headers'), /\/member-consent\.js\n  Cache-Control: no-store/);
  // The administrator console keeps its own login and is not gated.
  assert.doesNotMatch(read('auth-site/admin-auth.js'), /member-consent/);
});

test('a consent API outage never blocks login', () => {
  const src = read('auth-site/member-consent.js');
  assert.match(src, /catch \(error\) \{ console\.warn\('member consent check'[^}]*return 'unavailable'; \}/);
});

test('identity-api stores consent per EKODI person with the same version and validation', () => {
  const api = read('supabase/functions/identity-api/index.ts');
  assert.ok(api.includes(`const CONSENT_VERSION="${CONSENT_VERSION}"`), 'client and server versions match');
  assert.match(api, /path==="\/consent"\)return await getConsent/);
  assert.match(api, /path==="\/consent"\)return await saveConsent/);
  assert.match(api, /action:"member\.consent"/);
  assert.match(api, /required_\$\{key\}/);
  assert.match(api, /age_under_14/);
  // Consent endpoints sit behind the authenticated-user check.
  assert.ok(api.indexOf('const user=await currentUser(req);') < api.indexOf('path==="/consent"'));
});

test('My EKODI offers a way back to the consent screen to change choices', () => {
  const my = read('my/index.html');
  assert.match(my, /id="memberConsentManage" href="https:\/\/ekodi\.kr\/auth\/\?site=my&consent=1&return_to=https%3A%2F%2Fekodi\.kr%2Fmy%2F%23account"/);
  // ?consent=1 forces the gate open even for a member who already agreed.
  assert.match(read('auth-site/client-auth.js'), /ensureMemberConsent\(s,\{force:params\.get\('consent'\)==='1'\}\)/);
});
