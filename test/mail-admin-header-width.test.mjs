import test from 'node:test';
import assert from 'node:assert/strict';
import { mailAdminPage } from '../mail-admin-page.js';

test('mail admin header and main share a roomier centered width on desktop', async()=>{
  const response=mailAdminPage();
  const html=await response.text();
  assert.match(html,/\.ma\{--mail-admin-column-width:1040px;/);
  assert.match(html,/\.ma \.top\{[^}]*width:100%;max-width:var\(--mail-admin-column-width\);margin-inline:auto;/);
  assert.match(html,/\.ma \.wrap\{[^}]*width:100%;max-width:var\(--mail-admin-column-width\);margin-inline:auto;/);
  // EKODI-MAIL-HUB-UI-001 (2026-12-23): 메일함·주소록·휴대폰 알림·메일 관리 공통 머리글로 바뀜. 같은 폭을 공유한다.
  assert.match(html,/<nav class="mhub"[^>]*data-mhub-active="admin"[\s\S]*?<main class="wrap" data-mhub-content>/);
  assert.match(html,/\.mhub\{--mhub-width:var\(--mail-admin-column-width\)\}/);
  assert.match(html,/<button type="button" class="switch" id="switchAccount"/);
  assert.match(html,/class="mhub-brand"[^>]*>EKODI 업무함<\/a>/);
  assert.equal(response.headers.get('cache-control'),'no-store');
});

test('header stays compact at 320px and preserves three primary workflows', async()=>{
  const html=await mailAdminPage().text();
  assert.match(html,/@media\(max-width:380px\)\{\.ma \.top\{gap:6px\}/);
  assert.match(html,/\.ma \.top span\{display:none\}/);
  assert.match(html,/\.ma \.top a,\.ma \.top \.switch,\.ma \.mhub \.switch\{padding:7px 8px;font-size:12px\}/);
  assert.match(html,/\.ma \.top\{[^}]*flex-wrap:wrap/);
  for (const tab of ['accounts','docs','setup'])assert.match(html,new RegExp('data-tab="'+tab+'"'));
});
