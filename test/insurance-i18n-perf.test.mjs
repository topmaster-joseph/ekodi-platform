import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');

test('one language click translates the page once, not twice (INS-I18N-PERF-001)', async () => {
  const src = await read('sites/ekodi-insurance/public/i18n.js');
  assert.match(src, /if \(!changed && appliedOnce\) \{ syncToggle\(\); return; \}/);
  // The toggle sync only writes when a value really changes (no idle mutation churn).
  assert.match(src, /if \(button\.getAttribute\('aria-pressed'\) !== pressed\)/);
  assert.doesNotMatch(src, /button\.setAttribute\('aria-pressed', String\(button\.dataset\.locale === active\)\);/);
});

test('shared header and personal-AI labels switch to English on insurance pages', async () => {
  const ctx = { window: {} };
  vm.runInNewContext(await read('sites/ekodi-insurance/public/i18n-catalog.js'), ctx);
  const en = ctx.window.EKODI_INSURANCE_I18N.catalogs.en;
  for (const [ko, eng] of [['로그인', 'Log in'], ['로그아웃', 'Log out'], ['전체관리', 'Platform admin'], ['사이트관리', 'Site admin'], ['AI 자동', 'AI auto'], ['내 AI 선택', 'Choose my AI'], ['닫기', 'Close']]) assert.equal(en.text[ko], eng, ko);
  const sources = en.patterns.map(([source]) => source);
  for (const source of ['AI · (.+)', '(.+) · 마이페이지', '(.+) · 내 계정']) assert.ok(sources.includes(source), source);
  // Every literal the shared header renders into the insurance topbar has an English entry.
  const auth = await read('shell/unified-user-auth.js');
  for (const label of ['로그인', '로그아웃', '사이트관리', '전체관리']) { assert.ok(auth.includes(`'${label}'`), label); assert.ok(en.text[label], label); }
});
