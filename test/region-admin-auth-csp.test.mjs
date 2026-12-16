import test from 'node:test';
import assert from 'node:assert/strict';
import { localRegionForestAdminPage, localRegionForestPublicPage } from '../local-region-forest-page.js';
import { REGION_ADMIN_CSP } from '../local-region-page.js';
import { readFileSync } from 'node:fs';
// Owner report 2026-12-09: after login the forest admin showed "인증 확인 실패" because the
// shell's default connect-src 'self' blocked the Supabase handoff exchange.
const region={brand:'청계잇다',name:'청계',siteSubject:'local-cheonggye',id:'local:cheonggye'};
test('regional admin pages allow the Supabase auth exchange the admin auth script performs', () => {
  const auth=readFileSync('local-region-admin-auth.js','utf8');
  const origin=auth.match(/SUPABASE_URL='(https:\/\/[^']+)'/)[1];
  const connect=REGION_ADMIN_CSP.split(';').map(s=>s.trim()).find(s=>s.startsWith('connect-src '));
  assert.ok(connect.split(/\s+/).includes(origin));
  assert.ok(connect.split(/\s+/).includes("'self'"));
  assert.match(REGION_ADMIN_CSP,/frame-ancestors 'none'/);
  assert.doesNotMatch(REGION_ADMIN_CSP,/unsafe-eval|script-src[^;]*unsafe-inline/);
  assert.equal(localRegionForestAdminPage(region).headers.get('content-security-policy'),REGION_ADMIN_CSP);
});
test('public forest page keeps the shell default policy', () => {
  assert.equal(localRegionForestPublicPage(region,[]).headers.get('content-security-policy'),null);
});
