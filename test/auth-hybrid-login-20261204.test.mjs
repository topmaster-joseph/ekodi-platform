// AUTH-HYBRID-002 (2026-12-04): hybrid login — unified authentication, per-site authority,
// two exceptions and three account-protection recommendations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const identity = read('supabase/functions/identity-api/index.ts');
const profile = read('supabase/functions/profile-api/index.ts');
const myApp = read('my/app.js');
const myHtml = read('my/index.html');
const center = read('docs/AUTH-CENTER.md');

test('login records a per-person coarse device key and never blocks login', () => {
  assert.match(identity, /async function loginDeviceNotice\(/);
  assert.match(identity, /ekodi-login-device:v1:\$\{personId\}/);
  assert.match(identity, /newDevice:tracked&&!known/);
  assert.match(identity, /return null;\s*\n\s*\}\s*\n\}/, 'device detection failure must fall back to null');
  assert.match(identity, /"identity\.new_device"/);
  assert.match(identity, /newDevice:device\?\.newDevice===true/);
  assert.doesNotMatch(identity.slice(identity.indexOf('function loginDeviceProfile'), identity.indexOf('async function loginDeviceNotice')), /x-forwarded-for|cf-connecting-ip/i, 'no IP in device profile');
});

test('profile-api exposes only coarse device labels, not the device key', () => {
  assert.match(profile, /devices:await loginDevicesForPerson\(personId\)/);
  assert.match(profile, /\.map\(\(\{flagged,\.\.\.entry\}\)/);
  const body = profile.slice(profile.indexOf('async function loginDevicesForPerson'));
  assert.doesNotMatch(body.slice(body.indexOf('byKey.get(key)||{'), body.indexOf('entry.logins+=1')), /deviceKey/);
  assert.match(body, /return \[\];/);
});

test('My EKODI shows recent login devices with a new-device notice', () => {
  assert.match(myHtml, /id="loginDeviceList"/);
  assert.match(myApp, /function renderLoginDevices\(/);
  assert.match(myApp, /새 기기에서 로그인했습니다/);
});

test('auth center records the hybrid principle, exceptions and recommendations', () => {
  assert.match(center, /## 11\. 하이브리드 로그인 원칙/);
  assert.match(center, /### 11\.1 예외/);
  assert.match(center, /### 11\.2 통합 계정 보호 권고/);
});

test('My EKODI cache-busts the assets that carry the login-device view', () => {
  // 2026-12-04: the device list markup shipped but phones kept the cached app.js, so the
  // section stayed on its placeholder for a logged-in owner. Asset versions must move with it.
  assert.match(myHtml, /\/my\/app\.js\?v=20261204-login-devices-v1/);
  assert.match(myHtml, /\/my\/styles\.css\?v=20261204-login-devices-v1/);
});
