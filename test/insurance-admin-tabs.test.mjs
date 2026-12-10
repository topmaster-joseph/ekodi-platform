import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('insurance admin console groups the cards into 대메뉴 → 소메뉴 tabs (INS-ADMIN-TABS-001)', async () => {
  const script = await read('sites/ekodi-insurance/public/admin-console.js');
  const css = await read('sites/ekodi-insurance/public/admin-console.css');
  for (const label of ['상담관리', '보험업무', '설계사 사이트', '제휴·상품', '고객지원']) assert.ok(script.includes(`label: '${label}'`), label);
  // Every card the modules render has a home tab.
  for (const selector of ['.insurance-practice-card', '.insurance-advisor-profile-card', '.insurance-network-card', '#insuranceSupportAdmin', '.wonder-work-hub']) assert.ok(script.includes(selector), selector);
  // Customer-support sub tabs drive the module's own tabs, consultation sub tabs drive its filter.
  for (const id of ['links', 'share', 'notices', 'i18n', 'checks']) assert.ok(script.includes(`['${id}',`), id);
  assert.match(script, /data-ins-support-tab=/);
  assert.match(script, /insuranceAdminFilter/);
  // Deep links survive the module's own location.hash rewrite.
  assert.match(script, /const initialHash = location\.hash/);
  assert.match(script, /#t=\$\{view\.main\}\.\$\{view\.sub\[view\.main\]\}/);
  // Accessible tabs and hidden panels.
  assert.match(script, /'role', 'tab'/);
  assert.match(css, /\.ins-tabbed \.ins-tab-off\{display:none!important\}/);
  assert.match(css, /\.ins-tabbed \.ins-support-admin-tabs/);
});
