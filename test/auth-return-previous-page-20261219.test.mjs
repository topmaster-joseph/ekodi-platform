// AUTH-RETURN-PREVIOUS-PAGE-001 (2026-12-19 소유자 지시)
// "모든 사이트는 로그인 후 에코디 첫화면이나 마이에코디 페이지가 아니라 직전 페이지로 이동하게 해줘"
// + 휴대폰 머리글 배치(계정 영역이 폭 0으로 눌리거나 「AI 자동」 글자가 세로로 쪼개지던 문제).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const client = read('auth-site/client-auth.js');
const between = (src, start, end) => { const i = src.indexOf(start); const j = src.indexOf(end, i); assert.ok(i >= 0 && j > i, start); return src.slice(i, j); };
const realms = runInNewContext(`${between(client, 'const realms=', 'const params=')}\nrealms`, { URL });
const returnFor = (site) => {
  const ctx = { URL, config: realms[site], DIRECT_LOGIN: false };
  const fn = runInNewContext(`${between(client, 'function safeReturn(raw){', 'const RETURN_TO=')}\n({safeReturn,PREVIOUS_PAGE_ONLY})`, ctx);
  return fn;
};

test('등록되지 않은 사이트 로그인(portal)은 같은 출처 직전 페이지로 돌아간다 — 첫화면·마이에코디로 떨어지지 않는다', () => {
  const { safeReturn, PREVIOUS_PAGE_ONLY } = returnFor('portal');
  for (const page of [
    'https://ekodi.kr/mnubiz/?view=my',
    'https://ekodi.kr/mnubiz/members',
    'https://ekodi.kr/mokpo-presbytery/?view=my&tab=site',
    'https://ekodi.kr/bbqcg/menu',
    'https://ekodi.kr/raonsiuteo/',
    'https://ekodi.kr/mnubiz/admin/overview',
  ]) {
    assert.equal(safeReturn(page), page, page);
    assert.ok(PREVIOUS_PAGE_ONLY.has(page), `${page}: 같은 출처 직전 페이지 — 토큰 없이 이동`);
  }
  // 이미 정해진 복귀(구로·QR 출석·영상회의)는 그대로(토큰을 받는 화면) — 직전 페이지 전용 표시가 붙지 않는다.
  for (const page of ['https://ekodi.kr/guro/my', 'https://ekodi.kr/checkin?site=mnubiz', 'https://ekodi.kr/meet/']) {
    assert.equal(safeReturn(page), page, page);
    assert.equal(PREVIOUS_PAGE_ONLY.has(page), false, page);
  }
  // 제외: 로그인 화면, 플랫폼 관리 콘솔(자체 관리자 로그인), 내부 주소, 다른 출처, http, 계정 정보가 든 주소
  for (const bad of ['https://ekodi.kr/auth/?site=portal', 'https://ekodi.kr/admin/control', 'https://ekodi.kr/admin', 'https://ekodi.kr/api/x',
    'https://ekodi.kr/workspace-api/v1/x', 'https://ekodi.kr/shell/x.js', 'https://evil.example/mnubiz/', 'http://ekodi.kr/mnubiz/', 'https://u:p@ekodi.kr/mnubiz/']) {
    assert.equal(safeReturn(bad), 'https://ekodi.kr/', bad);
  }
  assert.equal(safeReturn(''), 'https://ekodi.kr/', '돌아갈 곳이 없을 때만 첫화면');
  // 해시는 지운다
  assert.equal(safeReturn('https://ekodi.kr/mnubiz/?view=my#x'), 'https://ekodi.kr/mnubiz/?view=my');
});

test('사이트 전용 로그인 영역의 경계(교회·상인회 등)는 그대로 — 넓히는 것은 영역 없는 로그인뿐', () => {
  const church = returnFor('church').safeReturn;
  assert.equal(church('https://ekodi.kr/ekodichurch/my/'), 'https://ekodi.kr/ekodichurch/my/');
  assert.equal(church('https://ekodi.kr/mnubiz/'), 'https://ekodi.kr/ekodichurch/');
  const cgma = returnFor('cgma').safeReturn;
  assert.equal(cgma('https://ekodi.kr/cgma/my'), 'https://ekodi.kr/cgma/my');
  assert.equal(cgma('https://ekodi.kr/ekodimall'), 'https://ekodi.kr/cgma/');
});

test('직전 페이지 복귀는 저장된 로그인 세션을 쓰므로 일회용 토큰을 주소에 붙이지 않는다', () => {
  assert.match(client, /if\(target\.origin===location\.origin&&PREVIOUS_PAGE_ONLY\.has\(target\.href\)\)\{location\.assign\(target\.href\);return;\}\n  target\.hash=new URLSearchParams\(\{ekodi_token:proof\.tokenHash/);
  assert.match(client, /persistSession:true/);
  assert.match(read('auth-site/auth-router.js'), /client-auth\.js\?v=20261219-previous-page-1/);
  assert.ok(read('deploy/manifests/shared-site.worker.json').includes('"client-auth.js?v=20261219-previous-page-1"'));
});

test('공통 화면틀(ekodi·community)로 그려진 사이트의 로그인 링크는 그 페이지로 돌아오는 영역을 쓴다', () => {
  const src = read('shell/unified-user-auth.js');
  const body = between(src, 'function loginSite(){', 'function originalPageLogin(){');
  const run = (pathname, service) => runInNewContext(`${body}\nloginSite()`, {
    location: { pathname }, document: { documentElement: { dataset: { ekodiService: service } }, body: { dataset: {} } },
  });
  assert.equal(run('/mnubiz/', 'community'), 'space', '경영동문회(커뮤니티 화면틀) → 같은 출처 어디로든 돌아오는 영역');
  assert.equal(run('/mokpo-presbytery/', 'community'), 'space');
  assert.equal(run('/community/', 'community'), 'community');
  assert.equal(run('/ekodichurch/', 'community'), 'church');
  assert.equal(run('/hub', 'ekodi'), 'space');
  assert.equal(run('/print/', 'print'), 'print');
  assert.equal(realms.space.kind, 'space');
  const { safeReturn } = (() => { const ctx = { URL, config: realms.space, DIRECT_LOGIN: false }; return runInNewContext(`${between(client, 'function safeReturn(raw){', 'const RETURN_TO=')}\n({safeReturn})`, ctx); })();
  assert.equal(safeReturn('https://ekodi.kr/mnubiz/?view=my'), 'https://ekodi.kr/mnubiz/?view=my');
  // 마이페이지 「로그인」과 머리글 로그인 모두 지금 보던 화면을 return_to 로 보낸다
  assert.match(src, /auth\.searchParams\.set\('return_to',location\.origin\+location\.pathname\+location\.search\);/);
  assert.match(read('shell/site-mypage.js'), /u\.searchParams\.set\('return_to',location\.origin\+location\.pathname\+location\.search\)/);
});

test('휴대폰 머리글: 계정 영역은 눌려 사라지지 않고 AI 칩 글자는 한 줄, 경영동문회 메뉴는 줄바꿈', () => {
  assert.match(read('shell/user-ui-shell.css'), /\.ekodi-unified-auth\{flex-shrink:0\}/);
  assert.match(read('shell/personal-ai-switch.js'), /html \.ekodi-pai-chip,html\[data-ekodi-user-ui\] \.ekodi-pai-chip\{flex:0 0 auto!important;white-space:nowrap!important;overflow-wrap:normal!important;word-break:keep-all!important\}`;/);
  const page = read('mnubiz-public-page.js');
  assert.match(page, / {2}\.mnubiz-nav\{justify-content:flex-start;flex-wrap:wrap;row-gap:2px;padding-bottom:2px\}/);
  assert.doesNotMatch(page, /\.mnubiz-nav\{[^}]*overflow-x:auto/);
  assert.match(page, /site\.css\?v=20261219-1/);
});
