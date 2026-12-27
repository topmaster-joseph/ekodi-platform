import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = f => readFile(new URL(`../${f}`, import.meta.url), 'utf8');

test('EKODI-DESIGN-TAB-PHOTO-001 is the recorded design principle and is applied to the church/mission accounting pages', async () => {
  const [doc, agents, css] = await Promise.all([read('docs/user-ui-module-principles.md'), read('AGENTS.md'), read('giving-ledger-view.css')]);
  for (const text of [doc, agents]) assert.match(text, /EKODI-DESIGN-TAB-PHOTO-001/);
  assert.match(doc, /탭으로 한눈에, 클릭 시 내용 표시/);
  assert.match(doc, /실사 이미지 수준의 고급 디자인/);
  assert.match(doc, /줄간격·여백 최소화/);
  assert.match(css, /EKODI-DESIGN-TAB-PHOTO-001/);
  const { publicAccountingNoticePage } = await import('../public-accounting-notice-page.js');
  for (const key of ['ekodichurch', 'ekodimission']) {
    const html = await publicAccountingNoticePage(`/${key}/accounting`).text();
    assert.match(html, /class="giving-hero"><img src="\/[^"]+\.(webp|jpg)"/);
    assert.match(html, /role="tablist"[^>]*aria-label="원장 보기"/);
    for (const tab of ['총괄표', '수입·지출 내역', '후원내역']) assert.ok(html.includes(`>${tab}</button>`), `${key} tab ${tab}`);
  }
});
