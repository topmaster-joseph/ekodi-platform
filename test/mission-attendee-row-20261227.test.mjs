// MISSION-ATTENDEE-ROW-001 (2026-12-27 소유자 지시): 참가자 명단은 휴대폰에서도 한 사람 가로 한 줄.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {workspaceAdminCss,workspaceAdminScript} from '../workspace-admin-page.js';
test('토요모임 명단: 이름·연락처·참석·동반·버튼이 모두 첫 줄에 있다',()=>{
  const css=readFileSync(new URL('../space/ekodimission-saturday-event.css',import.meta.url),'utf8');
  for(const [n,area] of [[1,'1/1'],[2,'1/2'],[3,'1/3'],[4,'1/4'],[5,'1/5'],[8,'1/6']])assert.ok(css.includes(`.se-person td:nth-child(${n}){grid-area:${area}`),n);
});
test('행사 참가자: 값을 바꾸면 저장 버튼이 나타난다',async()=>{
  const css=await (await workspaceAdminCss()).text(),js=await (await workspaceAdminScript()).text();
  assert.match(css,/tr\[data-dirty\] td:nth-child\(6\)\{display:block/);
  assert.match(js,/row\.dataset\.dirty='1'/);
});
