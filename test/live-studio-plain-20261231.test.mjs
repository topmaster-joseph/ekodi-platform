// LIVE-STUDIO-PLAIN-001 (2026-12-31 소유자 지시): 머리글과 같은 폭, 중복 없는 한눈에 보기, 탭 메뉴, 작아진 영상 제목.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tenantLivePage } from '../tenant-live-page.js';
import { realtimeTenant } from '../realtime-tenant-registry.js';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), js = read('tenant-live.js'), css = read('tenant-live.css');
test('방송 종류·배치 탭은 영상 바로 아래에 한 번만 나온다', async () => {
  for (const id of ['ekodichurch', 'ekodimission']) {
    const html = await tenantLivePage({ ...realtimeTenant(id), ...(id === 'ekodichurch' ? { path: '/live/church/' } : {}) }).text();
    for (const mark of ['id="programPicker"', 'id="programSelect"', 'id="programLayoutSelect"', 'id="studioPager"']) assert.equal(html.split(mark).length - 1, 1, mark);
    const at = m => html.indexOf(m); assert.ok(at('id="programStage"') < at('class="studio-under"') && at('class="studio-under"') < at('class="panel compact-panel"'));
    for (const layout of ['text-full', 'text', 'half', 'video', 'video-full']) assert.match(html, new RegExp(`<button type="button" data-layout="${layout}"`));
  }
});
test('비슷한 탭은 묶고, 예배 진행화면 안의 방송 칸은 예전 구성을 지킨다', () => {
  assert.match(js, /\{소스:'화면',채팅:'참여',예배:'내용'\}/);
  assert.match(js, /if\(dock\)\{view\.classList\.remove\('studio-plain'\)/);
  assert.match(js, /b\.dataset\.tab===group\(wantTab\)/);
});
test('교회 방송 준비실 폭은 1120px이고, 영상 제목은 작게 맨 아래에 둔다', () => {
  assert.match(css, /#studioView\.studio\{\s*width:100%;max-width:1120px/);
  assert.match(js, /big=Math\.round\(unit\*\.036\),small=Math\.round\(unit\*\.023\)/);
});
test('마이페이지 안에서는 창을 내용만큼 늘려 스크롤이 겹치지 않는다', () => {
  assert.match(js, /host\.style\.setProperty\('min-height',h\+2\+'px','important'\)/);
  assert.match(css, /\.studio-embed #studioView#studioView\.studio-plain \.compact-panel\{[^}]*max-height:none;overflow:visible/);
});
