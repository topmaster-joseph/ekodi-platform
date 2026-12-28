// 2026-12-20 회장 지시: 상인회 마이페이지 맨 위를 [마이페이지 | 사이트관리 | 플랫폼관리]로 크게 나누고 권한대로 보인다.
// 마이페이지는 관리자여도 일반 이용자 메뉴만, 사이트관리는 흩어져 있던 상인회 메뉴를 일의 종류로 다시 묶는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { siteMemberMenu } from '../site-member-menu.js';
import { cgmaAdminHandoff, CGMA_DEDICATED_ADMIN_KEYS } from '../cgma-my-route.js';

const read = p => readFile(new URL(`../${p}`, import.meta.url), 'utf8');

test('맨 위 구분은 크게, 권한에 맞는 칸 수로 같은 폭, 스크롤해도 머리 바로 밑에 고정', async () => {
  const html = await read('prototypes/cgma-my.html');
  const js = await read('prototypes/cgma-my.js');
  assert.match(html, /\.my-top\{position:sticky;top:var\(--cgma-my-head,0px\);z-index:40;display:grid;grid-template-columns:repeat\(var\(--my-top-n,3\),minmax\(0,1fr\)\)/);
  assert.match(html, /\.my-top \.my-top-tab\{justify-content:center;min-height:52px;font-size:17px/);
  // 상인회 공통 responsive.css 의 :where(html,body){overflow-x:hidden} 이 sticky 를 막는다 — 마이페이지만 clip.
  assert.match(html, /@supports \(overflow:clip\)\{body\.cgma-user-page\{overflow-x:clip\}\}/);
  assert.match(js, /top\.style\.setProperty\('--my-top-n',String\(top\.children\.length\)\);pinTopTabs\(\);/);
  assert.match(js, /function pinTopTabs\(\)\{const head=document\.querySelector\('header\.cgma-shared-header'\)/);
  assert.match(js, /new ResizeObserver\(set\)\.observe\(head\)/, '헤더 높이가 바뀌어도(모바일 고정 헤더) 바로 밑에 붙는다');
  // 권한: 사이트관리는 관리할 메뉴가 있을 때만, 플랫폼관리는 최고관리자만(새 창).
  assert.match(js, /if\(sections\.site\.length\)tab\('site','사이트관리'\);/);
  assert.match(js, /if\(data\.platformAdmin\)\{const a=document\.createElement\('a'\);a\.className='my-top-tab my-top-link';a\.textContent='플랫폼관리 ↗'/);
});

test('마이페이지 탭은 관리자여도 일반 이용자용 메뉴만', async () => {
  const js = await read('prototypes/cgma-my.js');
  const my = /const MY_GROUP=Object\.freeze\(\{id:'mine',label:'마이페이지',items:Object\.freeze\(\[(.*?)\]\)\}\);/.exec(js);
  assert.ok(my, 'MY_GROUP');
  assert.doesNotMatch(my[1], /\/cgma\/admin\//, '관리 화면은 마이페이지 탭에 넣지 않는다');
  assert.doesNotMatch(my[1], /\/sosik\/cgma\/admin/);
});

test('흩어져 있던 상인회 관리 메뉴를 회원·상가 / 행사·참여 / 회계·문서로 다시 묶는다', () => {
  const groups = siteMemberMenu('cgma', { role: 'tenant_admin' }).groups;
  assert.deepEqual(groups.map(g => g.label), ['상가 · 회원 명단', '행사 · 참여', '회계 · 문서']);
  assert.deepEqual(groups.map(g => g.items.map(i => i.key)), [
    ['stores', 'member'],
    ['checkin', 'booths', 'festival', 'education-survey'],
    ['accounting', 'edocs', 'bylaws', 'ip-archive'],
  ]);
  // 재배치해도 빠진 메뉴가 없다(이전 상인회·심사 7 + 상인회·운영 3 = 10).
  assert.equal(groups.flatMap(g => g.items).length, 10);
  // 일반 회원·조회 권한에게는 사이트관리 메뉴가 없다.
  for (const role of ['member', 'viewer']) assert.equal(siteMemberMenu('cgma', { role }).groups.length, 0, role);
});

test('사이트관리의 모든 /cgma/admin 메뉴는 마이페이지 프레임(embed=my)에서 본문만 열린다', async () => {
  const js = await read('prototypes/cgma-my.js');
  const groups = siteMemberMenu('cgma', { role: 'tenant_admin' }).groups;
  const hrefs = [...groups.flatMap(g => g.items.map(i => i.href)), '/cgma/admin/services', '/cgma/admin/members'];
  for (const href of hrefs.filter(h => h.startsWith('/cgma/admin/'))) {
    const url = new URL(href + '?embed=my', 'https://ekodi.kr');
    assert.deepEqual(cgmaAdminHandoff(url)?.embed, true, href);
  }
  assert.match(js, /const SITE_MEMBERS=Object\.freeze\(\{key:'site-members',label:'관리자 · 권한',href:'\/cgma\/admin\/members'\}\);/);
  assert.equal(cgmaAdminHandoff(new URL('https://ekodi.kr/cgma/admin/members')), null, '프레임 밖 관리자·권한은 기존 관리자 화면 그대로');
  assert.equal(cgmaAdminHandoff(new URL('https://ekodi.kr/cgma/admin/overview?embed=my')), null, '운영 홈은 마이페이지에 넣지 않는다');
  for (const key of ['member', 'stores', 'booths', 'festival', 'education-survey', 'accounting', 'edocs', 'bylaws', 'ip-archive']) assert.ok(CGMA_DEDICATED_ADMIN_KEYS.includes(key), key);
});

test('관리자 화면(/cgma/admin) 왼쪽 메뉴도 같은 분류', async () => {
  const page = await read('workspace-admin-page.js');
  assert.match(page, /\{id:'cgma-members',label:'상가 · 회원 명단',sections:\[\['stores','전체 상가상인명단'\],\['member','정회원명단'\]\]\}/);
  assert.match(page, /\{id:'cgma-events',label:'행사 · 참여',sections:\[\['booths','축제 참여부스 선정'\],\['festival','모터페스티벌 신청'\],\['education-survey','AI 교육 신청현황'\]\]\}/);
  assert.match(page, /\{id:'cgma-docs',label:'회계 · 문서',sections:\[\['accounting','수입·지출 관리'\],\['edocs','전자문서 · 서명'\],\['bylaws','상인회 정관'\],\['ip-archive','지식재산권 자료실'\]\]\}/);
});

test('모바일 고정 머리 밑 빈칸을 살린 상인회 CSS 버전을 쓴다 — 마이페이지 윗부분이 머리에 가리지 않게', async () => {
  const html = await read('prototypes/cgma-my.html');
  // cheonggye-market #310: cgma-compact-tabs.css 가 [data-ekodi-mobile-header-spacer] 를 숨기지 않는다.
  assert.match(html, /<link rel="stylesheet" href="\/cgma\/cgma-compact-tabs\.css\?v=20261220-spacer">/);
  assert.match(html, /<script src="\/shell\/mobile-fixed-header\.js[^"]*">/);
});
