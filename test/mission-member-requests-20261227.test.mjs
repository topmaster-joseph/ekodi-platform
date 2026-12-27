// MISSION-MEMBER-REQUESTS-001 (2026-12-27 소유자 지시): 회원 등록 신청 승인은 선교회 첫 화면이 아니라 마이페이지 「사이트관리」에서만 연다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import worker from '../space-worker.js';
import { siteAdminHubMenu, siteAdminHubMenuForSite } from '../site-member-menu.js';
import { layoutSiteAdminHub } from '../site-admin-hub-layout.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const env = { ASSETS: { fetch: async (request) => {
  const path = new URL(request.url).pathname.slice(1);
  try { return new Response(readFileSync(new URL('../space/' + path, import.meta.url))); } catch { return new Response('', { status: 404 }); }
} } };
const get = (path) => worker.fetch(new Request('https://ekodi.kr' + path), env, {});

// 화면 스크립트를 최소 DOM으로 실제 실행한다.
async function run({ mode, me }) {
  class Node {
    constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.textContent = ''; this.classList = { add() {} }; }
    append(...n) { this.children.push(...n); } replaceChildren(...n) { this.children = n; }
    setAttribute() {} addEventListener() {} querySelectorAll() { return []; } remove() {}
    get text() { return [this.textContent, ...this.children.map((c) => c.text ?? String(c))].join(' '); }
  }
  const panel = new Node('div'); panel.dataset.missionMemberTier = mode;
  const calls = [];
  vm.runInNewContext(read('space/ekodimission-tiers.js'), {
    document: { querySelector: () => panel, documentElement: new Node('html'), createElement: (t) => new Node(t) },
    window: { EKODIMissionAuth: { getToken: () => 'token' }, dispatchEvent() {}, addEventListener() {} },
    location: { href: 'https://ekodi.kr/mission', search: '' }, URLSearchParams, AbortSignal, encodeURIComponent, CustomEvent: class {},
    fetch: async (url) => { calls.push(url); const status = url.endsWith('/me') && !me ? 503 : 200;
      return new Response(JSON.stringify(url.endsWith('/me') ? me : { pending: [{ personId: 'p', displayName: '홍길동', email: 'a@b.c' }] }), { status }); },
  });
  await new Promise((r) => setTimeout(r, 30));
  return { panel, calls };
}

test('첫 화면: 운영진에게도 신청 관리 칸을 그리지 않고 신청 목록을 부르지 않는다', async () => {
  const { panel, calls } = await run({ mode: '', me: { tier: 'manager' } });
  assert.equal(panel.children.length, 0);
  assert.ok(!calls.some((u) => u.includes('membership-requests')));
});

test('관리 화면: 운영진만 목록을 보고, 다른 계정과 확인 실패는 목록을 부르지 않는다', async () => {
  const manager = await run({ mode: 'manage', me: { tier: 'manager' } });
  assert.match(manager.panel.text, /대기 중인 신청 1건/); assert.match(manager.panel.text, /홍길동/);
  for (const [me, message] of [[{ tier: 'member' }, /권한이 없습니다/], [{ tier: 'account' }, /권한이 없습니다/], [{ tier: 'guest' }, /로그인한 운영진만/], [null, /확인하지 못했습니다/]]) {
    const r = await run({ mode: 'manage', me });
    assert.match(r.panel.text, message);
    assert.ok(!r.calls.some((u) => u.includes('membership-requests')));
  }
});

test('사이트관리 「회원 · 권한」에 등록 신청이 있고, 명부 권한이 없는 역할에는 없다', () => {
  const hub = layoutSiteAdminHub(siteAdminHubMenuForSite('ekodimission', { platformAdmin: true, canManage: true }), 'ekodimission');
  const item = hub.groups.find((g) => g.id === 'people').items.find((i) => i.key === 'member-requests');
  assert.equal(item.href, '/ekodimission/members/requests?embed=my'); assert.equal(item.set.label, '등록 신청');
  const keys = (role) => siteAdminHubMenu('ekodimission', { role }).groups.flatMap((g) => g.items).map((i) => i.key);
  assert.ok(keys('tenant_admin').includes('member-requests'));
  assert.ok(!keys('marketing_manager').includes('member-requests'));
});

test('관리 화면은 검색에서 빠지고 같은 출처 프레임에서만 열린다', async () => {
  const r = await get('/mission/members/requests?embed=my');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.match(r.headers.get('x-robots-tag'), /noindex/);
});

test('첫 화면 사진은 실제로 제공되는 첫 화면 전용 자산이다', async () => {
  const html = read('space/ekodimission.page'), css = read('space/ekodimission-home.css');
  const files = [...new Set([...(html + css).matchAll(/assets\/(home-[a-z]+\.webp)/g)].map((m) => m[1]))];
  assert.equal(files.length, 3);
  for (const f of files) assert.equal((await get('/mission/assets/' + f)).status, 200, f);
  assert.equal(readdirSync(new URL('../space/', import.meta.url)).filter((f) => /^mission-home-.*\.webp$/.test(f)).length, 3);
});

test('첫 화면은 토요모임이 먼저이고, 연혁은 소개·전환 탭 없이 기록이 바로 나온다', () => {
  const home = read('space/ekodimission.page');
  assert.ok(home.indexOf('data-mission-saturday>') < home.indexOf('mission-home-stories'));
  assert.match(home, /class="button primary" href="\/ekodimission#saturday">토요모임 참여/);
  assert.match(read('space/ekodimission-saturday.js'), /\[data-mission-hero-saturday\]/);
  for (const source of [read('space/ekodimission-history.page'), read('church-history-worker.js')]) {
    assert.doesNotMatch(source, /ekodi-history-tabs" aria-label|class="sub-hero"|<section class="history-hero">\s*<span/);
    assert.match(source, /<h1 class="history-title">연혁<\/h1>/);
  }
  assert.match(read('church-history-worker.js'), /href="\/ekodichurch\/history" aria-current="page">연혁/);
});
