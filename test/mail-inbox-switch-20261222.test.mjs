// MAIL-INBOX-SWITCH-001 (2026-12-22): 메일 계정 탭 전환·사이트관리 화면 정리.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mailUserPage } from '../mail-user-page.js';
import { mailAdminPage } from '../mail-admin-page.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const tick = () => new Promise((r) => setTimeout(r, 0));

// 화면 스크립트를 최소 DOM 위에서 실제로 실행한다(계정별 응답 시점을 시험이 정한다).
async function inbox() {
  const html = await mailUserPage().text();
  const code = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/import\{createClient\}from'[^']+';/, '').replace(/\n\s*boot\(\);\s*$/, '\n')
    + ';return{select,setup(a){readable=a}}';
  const node = () => ({ children: [], textContent: '', value: '', className: '', dataset: {}, style: { setProperty() {} }, setAttribute() {}, removeAttribute() {}, focus() {}, classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, toggle(c, on) { on ? this.add(c) : this.remove(c); } }, append(...n) { this.children.push(...n); }, replaceChildren(...n) { this.children = n; }, addEventListener() {} });
  const nodes = {}; const waiting = {}; let href = 'https://ekodi.kr/mail/?account=9&message=abc';
  const doc = { querySelector: () => null, querySelectorAll: () => [], getElementById: (id) => (nodes[id] ||= node()), createElement: node };
  const fetch = (url) => new Promise((resolve) => {
    const m = String(url).match(/accounts\/(\d+)\/messages/);
    const reply = (status, d) => resolve({ ok: status < 400, status, json: async () => d });
    if (!m) return reply(200, {});
    (waiting[m[1]] ||= []).push(reply);
  });
  const page = new Function('createClient', 'document', 'location', 'history', 'fetch', 'window', 'addEventListener', 'matchMedia', 'setTimeout', code)(() => ({}), doc, { get href() { return href; } }, { state: null, replaceState(_s, _t, u) { href = new URL(u, href).href; } }, fetch, {}, () => {}, () => ({ matches: false }), (f) => { f(); });
  page.setup([1, 2].map((id) => ({ id, displayName: 'box' + id, emailAddress: `b${id}@example.com`, permissions: {} })));
  const list = () => nodes.list.children.map((n) => n.textContent);
  const answer = async (id, subject) => { waiting[id].shift()(subject ? 200 : 502, subject ? { messages: [{ id: 'm', subject, date: '2026-12-22' }] } : { error: 'x' }); await tick(); await tick(); };
  return { page, nodes, list, answer, href: () => href };
}

test('계정을 바꾸면 앞 목록이 바로 사라지고, 늦게 온 앞 계정 응답이 화면을 덮지 않는다', async () => {
  const t = await inbox();
  t.page.select('1'); await t.answer(1, 'first');
  assert.deepEqual(t.list(), ['first']);
  t.page.select('1'); t.page.select('2');
  assert.deepEqual(t.list(), ['메일을 불러오는 중입니다…']);
  await t.answer(2, 'second'); await t.answer(1, 'late');
  assert.deepEqual(t.list(), ['second']);
  assert.equal(t.href(), 'https://ekodi.kr/mail/?account=2');
});

test('전체: 도착한 계정부터 보이고, 실패한 계정 수를 알린다', async () => {
  const t = await inbox();
  t.page.select('all'); assert.equal(t.href(), 'https://ekodi.kr/mail/');
  await t.answer(1, 'quick');
  assert.deepEqual(t.list(), ['quick']); assert.match(t.nodes.status.textContent, /1\/2 계정/);
  await t.answer(2, null); await t.answer(2, null); // 잠깐의 오류는 한 번 더 시도한 뒤 실패로 본다
  assert.deepEqual(t.list(), ['quick']); assert.match(t.nodes.failBtn.textContent, /1개 계정 확인 필요/); assert.equal(t.nodes.failBtn.classList.set.has('hide'), false);
});

test('메일 관리: 메일함 링크는 /mail/ 로, 사이트관리 프레임 밖(현재 창)에서 연다', async () => {
  const html = await mailAdminPage().text();
  assert.match(html, /<a href="\/mail\/" target="_top"[^>]*>메일함<\/a>/);
  assert.match(html, /open\.href='\/mail\/\?account='/);
  assert.doesNotMatch(html, /href='\/\?account=/);
});

test('사이트관리 화면: 메일 계정 탭·빈 마이페이지 탭·숨긴 메뉴 줄이 겹쳐 보이지 않는다', async () => {
  assert.match(await mailUserPage().text(), /<nav class="mhub-page" id="tabs"[^>]*data-ekodi-mypage-content>/);
  const my = read('shell/site-mypage.js');
  assert.match(my, /n\.hasAttribute\('data-ekodi-mypage-content'\)/);
  assert.match(my, /if\(viewMode&&NO_MYPAGE\.has\(first\)\)setHidden\(state\.tabButtons\.my,has\)/);
  assert.match(read('shell/user-ui-shell.css'), /\[data-ekodi-tabs\]\):not\(\[hidden\]\)\{\s*display:flex!important/);
});
