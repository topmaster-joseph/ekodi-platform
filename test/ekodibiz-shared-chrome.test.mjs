import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ekodiBizHomepageServiceHtml, ekodiBizHomepageAdminHtml } from '../ekodibiz-homepage-service-page.js';
import { ekodiBizRefundPolicyHtml, EKODIBIZ_MENU, EKODIBIZ_CHROME_CSS } from '../ekodibiz-refund-policy-page.js';

const part = (html, tag) => (new RegExp(`<${tag}\\b[^>]*data-site-shell[\\s\\S]*?</${tag}>`).exec(html) || [''])[0].replaceAll(' aria-current="page"', '');
const pages = () => ({ homepage: ekodiBizHomepageServiceHtml(), admin: ekodiBizHomepageAdminHtml(), refund: ekodiBizRefundPolicyHtml() });

test('EKODIBIZ-CHROME-001: every EKODIBIZ sub page renders the same header, footer and chrome CSS', () => {
  const p = pages();
  for (const tag of ['header', 'footer']) {
    assert.ok(part(p.homepage, tag).length > 200, tag);
    for (const id of ['admin', 'refund']) assert.equal(part(p[id], tag), part(p.homepage, tag), `${id} ${tag}`);
  }
  for (const [id, html] of Object.entries(p)) {
    assert.ok(html.includes(EKODIBIZ_CHROME_CSS), id);
    assert.doesNotMatch(html.replace(EKODIBIZ_CHROME_CSS, ''), /[\s}](?:\.topbar|\.footer|header|footer)(?:\s[^{]*)?\{/, `${id} must not restyle the shared chrome`);
  }
  assert.match(p.homepage, /href="\/homepage" aria-current="page"/);
  assert.match(p.refund, /href="\/ekodibiz\/refund" aria-current="page"/);
});

test('EKODIBIZ home shows the same menu labels in the same order, translated in all six locales', async () => {
  const [home, js] = await Promise.all(['ekodibiz/index.html', 'ekodibiz/site.js'].map((f) => readFile(new URL(`../${f}`, import.meta.url), 'utf8')));
  const labels = [...part(home, 'header').split('<nav')[1].matchAll(/<a\b[^>]*>([^<]+)<\/a>/g)].map((m) => m[1]);
  assert.deepEqual(labels, EKODIBIZ_MENU.map((m) => m.label));
  assert.equal((js.match(/navHomepage:'/g) || []).length, 6);
});

test('EKODI-MOBILE-COMPACT-001: homepage tabs are never hidden behind a horizontal scroll', () => {
  const html = ekodiBizHomepageServiceHtml();
  assert.match(html, /\[role=tablist\]\{display:flex;flex-wrap:wrap/);
  const pageTabs = /\.page-tabs\{[^}]*\}/.exec(html)[0];
  assert.match(pageTabs, /grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.doesNotMatch(pageTabs, /overflow-x/);
  assert.equal((html.split('id="pageTabs"')[1].split('</div>')[0].match(/role="tab"/g) || []).length, 5);
});

test('tab jumps keep the panel title below the fixed header even when the shared shell adds its own html rule', () => {
  assert.match(EKODIBIZ_CHROME_CSS, /html:root\{scroll-padding-top:calc\(var\(--biz-header-h\) \+ 12px\)\}/);
});
