import test from 'node:test';
import assert from 'node:assert/strict';
import { Script, createContext } from 'node:vm';
import { ADMIN_PAGE_DESCRIPTION_PRELUDE, mountAdminPageDescriptionToggle } from '../admin-page-description.js';
import { workspaceAdminScript } from '../workspace-admin-page.js';
import { storeAdminScript } from '../store-admin-engine.js';
import { churchPastorAdminScript } from '../church-pastor-admin-page.js';

test('관리자 화면 공통: 제목을 누르면 설명이 펼쳐지는 코드가 운영공간·상점·교회 관리자 묶음 모두에 붙는다', async () => {
  for (const make of [workspaceAdminScript, storeAdminScript, churchPastorAdminScript]) {
    const js = await make().text();
    assert.ok(js.includes(ADMIN_PAGE_DESCRIPTION_PRELUDE), make.name);
    assert.doesNotThrow(() => new Script(js), make.name);
  }
});

test('설명은 숨기고, 제목이 그대로일 때 들어온 안내·오류는 바로 보인다; esbuild __name 주입에도 전역 누수 없음', () => {
  const bundled = ADMIN_PAGE_DESCRIPTION_PRELUDE.replace('const run=', '__name(function x(){}, "x");const run=');
  const context = createContext({ document: { readyState:'loading', addEventListener(){} } });
  assert.doesNotThrow(() => new Script(bundled).runInContext(context));
  assert.equal(context.__name, undefined);
  const src = mountAdminPageDescriptionToggle.toString();
  assert.match(src, /c\.hidden=!!desc\.trim\(\)/);
  assert.match(src, /text!==desc\)c\.hidden=false/);
  assert.doesNotMatch(src, /localStorage|sessionStorage/);
});
