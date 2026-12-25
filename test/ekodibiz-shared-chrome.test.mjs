import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ekodiBizHomepageServiceHtml, ekodiBizHomepageAdminHtml } from '../ekodibiz-homepage-service-page.js';
import { ekodiBizRefundPolicyHtml, EKODIBIZ_MENU, EKODIBIZ_CHROME_CSS } from '../ekodibiz-refund-policy-page.js';
import { syncedChrome } from '../scripts/sync-ekodibiz-chrome.mjs';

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

test('EKODIBIZ-CHROME-001: home and AI agency screens carry the exact canonical header, footer and CSS', async () => {
  for (const x of syncedChrome()) assert.equal(x.source, x.next, `${x.file}: run node scripts/sync-ekodibiz-chrome.mjs`);
  const home = await readFile(new URL('../ekodibiz/index.html', import.meta.url), 'utf8');
  const words = (html) => html.replace(/<[^>]+>/g, '|').replace(/[|\s]+/g, '|');
  const p = pages();
  for (const tag of ['header', 'footer']) assert.equal(words(part(home, tag)), words(part(p.homepage, tag)), tag);
});

test('every EKODIBIZ screen is light, uses committed local photos and says they are AI images', async () => {
  const home = await readFile(new URL('../ekodibiz/index.html', import.meta.url), 'utf8');
  const css = await readFile(new URL('../ekodibiz/style.css', import.meta.url), 'utf8');
  const agency = await readFile(new URL('../ekodibiz/ai-agency.html', import.meta.url), 'utf8');
  const p = pages();
  for (const html of [css, agency, p.homepage, p.admin, p.refund]) assert.doesNotMatch(html, /prefers-color-scheme:dark/);
  const used = new Set([home, css, agency, p.refund].flatMap((s) => [...s.matchAll(/shell\/assets\/ekodibiz\/([a-z-]+\.webp)/g)].map((m) => m[1])));
  assert.ok(used.size >= 11);
  for (const file of used) {
    const bytes = await readFile(new URL(`../shell/assets/ekodibiz/${file}`, import.meta.url));
    assert.ok(bytes.length > 5000 && bytes.length < 80000, file);
  }
  // A wide service card keeps its photo inside its own column; the bleed width is only for the tall cards.
  assert.match(css, /\.business-card\[data-service\] img\{grid-row:1\/-1;width:100%!important;/);
  assert.match(home, /data-i18n="photoNote">[^<]*AI 연출 이미지/);
});

test('tab jumps keep the panel title below the fixed header even when the shared shell adds its own html rule', () => {
  assert.match(EKODIBIZ_CHROME_CSS, /html:root\{[^}]*scroll-padding-top:calc\(var\(--biz-header-h\) \+ 12px\)\}/);
});

test('OWNER 2026-12-26: every EKODIBIZ-operated footer shows the official email ekodibiz@gmail.com', async () => {
  const read = (f) => readFile(new URL(`../${f}`, import.meta.url), 'utf8');
  for (const [id, html] of Object.entries(pages())) assert.match(part(html, 'footer'), /mailto:ekodibiz@gmail\.com/, id);
  for (const f of ['ekodibiz/index.html', 'ekodibiz/site.js', 'ekodibiz/ai-agency.html', 'ekodibiz/ai-agency-admin.html', 'sites/ekodi-mall/content/site.json', 'config/user-footer.js', 'funding-core.js']) {
    const source = await read(f);
    assert.ok(source.includes('ekodibiz@gmail.com'), f);
    assert.ok(!/joseph(?:@|%40)ekodibiz\.kr/.test(source), f);
  }
  const singles = (await read('singles-surface.js')).split('\n').find((l) => l.includes("const biz='운영 '"));
  assert.match(singles, /mailto:ekodibiz@gmail\.com/);
});

test('OWNER 2026-12-26: customer-facing EKODIBIZ enquiry text uses the official email; the filed Muan-gun query keeps its original contact', async () => {
  const read = (f) => readFile(new URL(`../${f}`, import.meta.url), 'utf8');
  for (const f of ['ekodipay-subscriptions.js', 'experience/gongbang/app.js', 'homepage-owner-mypage.js']) {
    const source = await read(f);
    assert.ok(source.includes('ekodibiz@gmail.com'), f);
    assert.ok(!/joseph(?:@|%40)ekodibiz\.kr/.test(source), f);
  }
  const old = (await read('singles-surface.js')).split('\n').filter((l) => l.includes('joseph@ekodibiz.kr'));
  assert.ok(old.length > 0 && old.every((l) => /질의인|결혼중개업 신고 대상 여부 질의서/.test(l)));
});
