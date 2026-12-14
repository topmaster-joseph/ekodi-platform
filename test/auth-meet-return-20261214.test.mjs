import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const client = readFileSync(new URL('../auth-site/client-auth.js', import.meta.url), 'utf8');
const body = client.slice(client.indexOf('function safeReturn(raw){'), client.indexOf('const RETURN_TO='));
const safeReturn = config => runInNewContext(`${body}\nsafeReturn`, { URL, config, DIRECT_LOGIN: false });

test('EKODI multi-login returns to the video meeting page that asked for it', () => {
  const church = safeReturn({ kind: 'church', returnTo: 'https://ekodi.kr/ekodichurch/', origins: ['https://ekodi.kr'] });
  const mission = safeReturn({ kind: 'mission', returnTo: 'https://ekodi.kr/ekodimission/', origins: ['https://ekodi.kr'] });
  const biz = safeReturn({ kind: 'biz', returnTo: 'https://ekodi.kr/ekodibiz/' });
  assert.equal(church('https://ekodi.kr/meet/church/?room=room_abc'), 'https://ekodi.kr/meet/church/?room=room_abc');
  assert.equal(church('https://ekodi.kr/meet/church/'), 'https://ekodi.kr/meet/church/');
  assert.equal(mission('https://ekodi.kr/meet/mission/'), 'https://ekodi.kr/meet/mission/');
  assert.equal(biz('https://ekodi.kr/meet/biz/'), 'https://ekodi.kr/meet/biz/');
  const portal = safeReturn({ kind: 'portal', returnTo: 'https://ekodi.kr/' });
  assert.equal(portal('https://ekodi.kr/meet/'), 'https://ekodi.kr/meet/', 'the /meet/ hub');
  // Only the exact meeting mount on the EKODI origin; nothing else widens.
  for (const bad of ['https://evil.example/meet/church/', 'http://ekodi.kr/meet/church/', 'https://ekodi.kr/meet/church/x/y', 'https://ekodi.kr/meet/../admin/', 'https://ekodi.kr/admin/']) assert.equal(church(bad), 'https://ekodi.kr/ekodichurch/', bad);
});
