import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteMemberMenu } from '../site-member-menu.js';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('임원 사이트관리에는 전체 상가상인명단과 정회원명단이 각각의 탭으로 있고, 일반 회원에게는 없다', () => {
  const lists = role => siteMemberMenu('cgma', { role }).groups.find(g => g.id === 'cgma-members')?.items.map(i => i.label) || [];
  assert.deepEqual(lists('tenant_admin'), ['전체 상가상인명단', '정회원명단']);
  assert.deepEqual(lists('member'), []);
  assert.match(read('prototypes/cgma-my.js'), /label:'상가 · 회원 명단',keys:\['stores','member'\]/);
});
test('휴대폰에서 정회원 입력칸은 추가·수정·승인 때 펼쳐지고 표는 가로로 넘치지 않는 격자다', () => {
  const js = read('cgma-member-admin.js'), css = read('cgma-member-admin.css');
  assert.match(js, /id="cgmaMemberNew">\+ 정회원 추가/);
  assert.equal((js.match(/openForm\(true\)/g) || []).length, 3);
  assert.match(css, /\.cgma-member\.form-open \.cgma-member-add\{display:grid/);
  const version = js.match(/cgma-member-admin\.css\?v=([\w-]+)/)[1];
  assert.equal(read('workspace-admin-page.js').split(`cgma-member-admin.js?v=${version}`).length - 1, 2);
});
