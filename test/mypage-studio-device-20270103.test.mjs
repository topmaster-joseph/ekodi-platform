// MYPAGE-STUDIO-DEVICE-001: 마이페이지 안 방송 준비실(진행화면)에서 카메라·마이크·화면공유가 막히지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPlatformSecurityHeaders } from '../platform-security-policy.js';
import { realtimeTenantList } from '../realtime-tenant-registry.js';
const BLOCKED = 'camera=(), microphone=(), geolocation=(), usb=()';
const policy = (path, type = 'text/html; charset=utf-8') => applyPlatformSecurityHeaders(
  new Response('x', { headers: { 'content-type': type, 'permissions-policy': BLOCKED } }), new Request('https://ekodi.kr' + path)).headers.get('permissions-policy');
const OPEN = /^camera=\(self\), microphone=\(self\), display-capture=\(self\), geolocation=\(\), usb=\(\)/;

test('방송 준비실이 있는 모든 사이트의 마이페이지는 같은 출처에 카메라·마이크·화면공유를 허용한다', () => {
  for (const t of realtimeTenantList()) for (const path of [`${t.home}my/`, `${t.home}my`, `${t.home}?view=my&tab=site`]) assert.match(policy(path), OPEN, path);
  assert.match(policy('/mission/my/?tab=site&admin=saturday-presenter'), OPEN);
  assert.match(policy('/ekodimission/my/?tab=site'), OPEN);
});
test('그 밖의 화면은 계속 막는다', () => {
  for (const path of ['/mission/', '/mission/history', '/cgma/', '/mnubiz/my/', '/my/', '/admin/my/', '/auth/my/', '/mission/admin/my']) assert.equal(policy(path), BLOCKED, path);
  assert.equal(policy('/mission/my/', 'application/json'), BLOCKED, '문서가 아닌 응답');
  assert.doesNotMatch(policy('/mission/my/'), /\*|https?:/, '다른 출처로는 넓히지 않는다');
});
