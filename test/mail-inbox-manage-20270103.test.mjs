// MAIL-INBOX-MANAGE-001 · MAIL-ADDRESS-SPLIT-001 (2027-01-03 소유자 지시)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mailUserPage } from '../mail-user-page.js';
import { mailAdminPage } from '../mail-admin-page.js';
import { MAIL_BOX_TABS, MAIL_HUB_LINKS } from '../mail-hub-ui.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const A = (id, emailAddress) => ({ id, emailAddress, displayName: '이름' + id, permissions: {} });
async function inbox(accounts) {
  const html = await mailUserPage().text();
  const code = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/import\{createClient\}from'[^']+';/, '').replace(/\n\s*boot\(\);\s*$/, '\n') + ';return{select,boxes,setup(a){readable=a}}';
  const node = () => ({ children: [], textContent: '', value: '', className: '', dataset: {}, style: { setProperty() {} }, setAttribute() {}, removeAttribute() {}, focus() {}, append() {}, classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, replaceChildren(...n) { this.children = n; } });
  const nodes = {}, urls = []; let href = 'https://ekodi.kr/mail/';
  const doc = { querySelector: () => null, querySelectorAll: () => [], getElementById: id => (nodes[id] ||= node()), createElement: node };
  const fetch = async url => { const u = new URL(url), q = u.searchParams.get('q') || ''; if (!/\/messages$/.test(u.pathname)) return { ok: true, status: 200, json: async () => ({}) }; urls.push(q); return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'm' + urls.length, subject: q.startsWith('{') ? 'B' : 'A', date: '2027-01-02' }] }) }; };
  const page = new Function('createClient', 'document', 'location', 'history', 'fetch', 'window', 'addEventListener', 'matchMedia', 'setTimeout', code)(() => ({}), doc, { get href() { return href; } }, { replaceState(_s, _t, u) { href = new URL(u, href).href; } }, fetch, { scrollY: 0 }, () => {}, () => ({ matches: false }), f => f());
  page.setup(accounts); return { page, nodes, urls, href: () => href };
}

test('joseph@ekodi.kr and topmaster.joseph@gmail.com are two separate boxes of one mailbox', async () => {
  const t = await inbox([A(5, 'ekodibiz@gmail.com'), A(7, 'topmaster.joseph@gmail.com')]);
  assert.deepEqual(t.page.boxes().map(b => [b.key, b.label]), [['7', 'topmaster.joseph@gmail.com'], ['7~joseph@ekodi.kr', 'joseph@ekodi.kr'], ['5', '이름5']]);
  await t.page.select('7~joseph@ekodi.kr');
  assert.equal(t.urls.at(-1), '{to:joseph@ekodi.kr cc:joseph@ekodi.kr deliveredto:joseph@ekodi.kr}');
  assert.equal(new URL(t.href()).searchParams.get('account'), '7~joseph@ekodi.kr');
  await t.page.select('7');
  assert.equal(t.urls.at(-1), '-to:joseph@ekodi.kr -cc:joseph@ekodi.kr -deliveredto:joseph@ekodi.kr');
  await t.page.select('5'); assert.equal(t.urls.at(-1), '');
  await t.page.select('all');
  assert.deepEqual(t.nodes.list.children.map(n => n.dataset.box).sort(), ['joseph@ekodi.kr', 'topmaster.joseph', undefined].sort());
});

test('an address that is connected on its own is never split out of another mailbox', async () => {
  const t = await inbox([A(7, 'topmaster.joseph@gmail.com'), A(8, 'joseph@ekodi.kr')]);
  assert.deepEqual(t.page.boxes().map(b => [b.key, b.filter]), [['7', ''], ['8', '']]);
});

test('메일 관리 moved into 메일함: no header tab, the same sub-tabs on both screens, old addresses kept', async () => {
  assert.equal(MAIL_HUB_LINKS.some(l => l.label === '메일 관리'), false);
  assert.doesNotMatch(read('my/contacts/index.html'), />메일 관리</);
  const user = await mailUserPage().text(), admin = await mailAdminPage().text();
  for (const html of [user, admin]) for (const t of MAIL_BOX_TABS) assert.ok(html.includes(`<a href="${t.href}" target="_top" data-mbox="${t.key}"`), t.key);
  assert.match(user, /data-mbox="inbox" aria-current="page">받은 메일/);
  for (const h of ['accounts', 'add', 'google', 'agent']) assert.match(admin, new RegExp(`\\[[^\\]]*'${h}'[^\\]]*\\]\\.includes\\(n\\)\\)showTab`));
});
