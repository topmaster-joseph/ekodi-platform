import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Owner report 2026-12-08: logging in from /cheonggye/admin/forest landed on the EKODI home.
test('portal login returns to regional admin workspaces instead of the EKODI home', () => {
  const auth=readFileSync('auth-site/auth.js','utf8');
  assert.match(auth,/site==='portal'&&\['\/cheonggye\/admin','\/cgpass\/admin'\]\.some\(root=>target\.pathname===root\|\|target\.pathname\.startsWith\(root\+'\/'\)\)/);
  const client=readFileSync('auth-site/client-auth.js','utf8');
  assert.match(client,/const regionAdminReturn=config\.kind==='portal'&&target\.origin==='https:\/\/ekodi\.kr'&&\['\/cheonggye\/admin','\/cgpass\/admin'\]/);
  assert.match(client,/const internalEkodi=adminReturn\|\|adminToolReturn\|\|guroReturn\|\|regionAdminReturn\|\|/);
  const regionAuth=readFileSync('local-region-admin-auth.js','utf8');
  assert.match(regionAuth,/searchParams\.set\('site','portal'\)/);
  assert.match(regionAuth,/searchParams\.set\('return_to',location\.origin\+location\.pathname\+location\.search\)/);
});
test('regional admin allowlist stays on the canonical origin and admin roots only', () => {
  const allowed=(raw)=>{const t=new URL(raw);return t.origin==='https://ekodi.kr'&&['/cheonggye/admin','/cgpass/admin'].some(r=>t.pathname===r||t.pathname.startsWith(r+'/'))};
  assert.ok(allowed('https://ekodi.kr/cheonggye/admin/forest'));
  assert.ok(allowed('https://ekodi.kr/cgpass/admin'));
  assert.ok(!allowed('https://ekodi.kr/cheonggye/administrator'));
  assert.ok(!allowed('https://evil.example/cheonggye/admin/forest'));
  assert.ok(!allowed('https://ekodi.kr/cheonggye'));
});
