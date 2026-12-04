import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('portal login returns to Guro pages instead of the EKODI home', () => {
  const auth=readFileSync('auth-site/auth.js','utf8');
  assert.match(auth,/site==='portal'&&\(target\.pathname==='\/guro'\|\|target\.pathname\.startsWith\('\/guro\/'\)\)/);
  const client=readFileSync('auth-site/client-auth.js','utf8');
  assert.match(client,/config\.kind==='portal'&&target\.origin==='https:\/\/ekodi\.kr'\s*&&\(\[[^\]]+\]\.includes\(target\.pathname\)\|\|target\.pathname==='\/guro'\|\|target\.pathname\.startsWith\('\/guro\/'\)\)/);
  const page=readFileSync('guro-petition-admin-page.js','utf8');
  assert.match(page,/u\.searchParams\.set\('site','portal'\)/);
});
