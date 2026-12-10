import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (p) => readFile(new URL(`../sites/ekodi-insurance/public/${p}`, import.meta.url), 'utf8');

test('support page: tabs carry the navigation, the body does not repeat them (INS-TABS-SIMPLE-001)', async () => {
  const js = await read('support.js');
  const home = js.slice(js.indexOf('function panelSupport'), js.indexOf('function panelSelf'));
  assert.doesNotMatch(home, /직접 신청하기|상담 요청|class: 'boundary'|is-emergency/);
  assert.match(home, /contactButtons\('support'\)/);
  assert.match(js, /contactButtons\('agent'\)/);
  // Page title once (first tab); emergency tab has no second floating call strip.
  assert.match(js, /const home = state\.tab === 'support';/);
  assert.match(js, /state\.tab === 'emergency' \? null :/);
  assert.doesNotMatch(js, /class: 'panel-title'/);
});

test('advisor page: one tab at a time, no copy of the support centre', async () => {
  const html = await read('advisor.html');
  const nav = html.match(/<nav class="ins-nav"[\s\S]*?<\/nav>/)[0];
  assert.equal((nav.match(/href="\/support/g) || []).length, 1, 'one link to the support centre');
  for (const id of ['about', 'principles', 'process', 'verify', 'consult']) assert.match(html, new RegExp(`data-advisor-panel="${id}"`), id);
  assert.doesNotMatch(html, /lotte-support-cards|필요할 때 상담/);
  assert.match(html, /롯데손해보험 고객 중요 안내/, 'the required notice stays');
  assert.match(await read('advisor.js'), /INS-TABS-SIMPLE-001/);
});

test('mobile header never shows a clipped brand next to logged-in controls', async () => {
  const css = await read('support.css');
  assert.match(css, /INS-HEADER-ROWS-001/);
  assert.match(css, /\.advisor-topbar:has\(\.ins-header-actions \.ekodi-pai-chip\)>\.ins-header-actions[^{]*\{order:2;flex:1 1 100%/);
  assert.doesNotMatch(css, /advisor-brand strong\{display:none\}/);
  assert.match(css, /body\.support-page\{padding-bottom:calc\(88px/);
  for (const page of ['support.html', 'advisor.html']) assert.match(await read(page), /class="advisor-brand" aria-label="EKODI Insurance Care"/, page);
});

test('phone tabs wrap so every menu is visible without sideways scrolling (INS-TABS-WRAP-001)', async () => {
  const css = await read('support.css');
  const block = css.slice(css.indexOf('INS-TABS-WRAP-001'));
  assert.match(block, /nav\.ins-nav\{display:grid!important;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(block, /white-space:normal!important/);
  assert.match(block, /\.primary-tabs,\.sub-tabs\{flex-wrap:wrap!important;overflow:visible!important/);
});
