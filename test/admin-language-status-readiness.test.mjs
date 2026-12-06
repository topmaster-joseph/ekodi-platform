import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const runtime=fs.readFileSync('admin-language-status.js','utf8');
const e2e=fs.readFileSync('scripts/admin-authenticated-e2e-menu-worker.mjs','utf8');

test('language status exposes a semantic ready marker after successful render',()=>{
  assert.match(runtime,/dataset\.languageStatusReady='false'/);
  assert.match(runtime,/dataset\.languageStatusReady='true'/);
  assert.match(e2e,/data-language-status-ready/);
  assert.match(e2e,/semantic readiness contract failed/);
  assert.doesNotMatch(e2e,/사용자 화면에는 준비 완료 언어만 표시됩니다/);
});

test('per-site language management is handed off to each site admin (owner directive 2026-12-05)',()=>{
  assert.match(runtime,/SITE_ADMIN_LANGUAGE_URLS/);
  for(const url of ['https://cgma.or.kr/admin/#languageManager','https://ekodi.kr/ekodibiz/admin/languages','https://ekodi.kr/mission/admin/languages','https://ekodi.kr/ekodimall/admin/languages'])assert.ok(runtime.includes(url),url);
  assert.match(runtime,/data-language-site-admin/);
  assert.match(runtime,/siteAdmin\?`<span class="language-site-admin-only"/,'sites with a site admin get no super-admin toggle');
  assert.match(runtime,/data-language-action/,'platform own site and sites without a site admin keep the central toggle');
});
