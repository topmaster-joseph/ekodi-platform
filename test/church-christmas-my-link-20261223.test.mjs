// CHURCH-CHRISTMAS-MY-LINK-001 (2026-12-23 소유자 신고): 교회 성탄 화면의 「마이페이지」가 선교회 마이페이지로 가던 문제.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const shell = readFileSync(new URL('../space/ekodimission-shell.js', import.meta.url), 'utf8');
// 실제 셸의 판정식을 꺼내 화면별로 실행한다.
const churchExpr = /const christmasChurch=(.+);/.exec(shell)[1];
const myCode = /const state=document\.createElement\('a'\);([\s\S]+?)\n\s*state\.className=/.exec(shell)[1];
const loginExpr = /const MISSION_LOGIN=(.+);/.exec(shell)[1];
function links({ christmas, coop, path }) {
  const document = { querySelector: (s) => s === '[data-christmas-page]' && christmas ? { dataset: { christmasSite: christmas } }
    : s === '[data-coop-page]' && coop ? { dataset: { coopSite: coop } } : null };
  const location = { origin: 'https://ekodi.kr', pathname: path, href: 'https://ekodi.kr' + path };
  const church = new Function('document', `return ${churchExpr}`)(document);
  return {
    my: new Function('christmasChurch', `const state={};${myCode}\nreturn state.href;`)(church),
    login: new Function('christmasChurch', 'christmasLocale', 'location', `return ${loginExpr}`)(church, christmas ? 'ko-KR' : '', location),
  };
}

test('교회 성탄 화면과 협력 화면의 마이페이지·로그인은 에코디교회로 간다', () => {
  for (const view of [{ christmas: 'church', path: '/church/christmas/2026' }, { coop: 'church', path: '/church/christmas/2026/cooperation/join' }]) {
    const { my, login } = links(view);
    assert.equal(my, '/ekodichurch/my/');
    const url = new URL(login, 'https://ekodi.kr');
    assert.equal(url.searchParams.get('site'), 'church');
    assert.equal(url.searchParams.get('return_to'), 'https://ekodi.kr' + view.path);
  }
});

test('선교회 화면의 마이페이지는 그대로 에코디선교회로 간다', () => {
  for (const view of [{ path: '/ekodimission' }, { christmas: 'mission', path: '/mission/christmas/2026' }, { coop: 'mission', path: '/mission/christmas/2026/cooperation' }]) {
    const { my, login } = links(view);
    assert.equal(my, '/ekodimission/my/');
    assert.match(login, /\?site=mission&/);
  }
});

test('성탄 화면은 셸이 판정에 쓰는 사이트 표시와 새 버전 주소를 낸다', () => {
  const page = readFileSync(new URL('../mission-christmas-2026-page.js', import.meta.url), 'utf8');
  const hub = readFileSync(new URL('../christmas-2026-cooperation-hub.js', import.meta.url), 'utf8');
  assert.match(page, /data-christmas-site="'\+site\+'"/);
  assert.match(page, /shell\.js\?v=christmas-shared-v4/);
  assert.match(hub, /data-coop-site="'\+site\+'"/);
  assert.match(hub, /shell\.js\?v=christmas-shared-v4/);
});
