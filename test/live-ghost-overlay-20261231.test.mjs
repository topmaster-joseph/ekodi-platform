// LIVE-LAYOUT-003 (2026-12-31): 예배 배치에서 방송에 안 나가는 빈 「순서지·PPT」 창이 글자를 가리지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const live = readFileSync(new URL('../tenant-live.js', import.meta.url), 'utf8');
const block = live.slice(live.indexOf('const LAYOUT_OWNED='), live.indexOf('function removeOverlay('));
function studio({ worship = true, sharing = false } = {}) {
  const notes = [], row = id => [id, { id, visible: false }];
  const ctx = { notes, state: { worshipLayout: worship, screen: sharing ? {} : null, overlays: new Map(['slides', 'order', 'chat', 'cam'].map(row)) },
    $: () => ({ videoWidth: sharing ? 1280 : 0 }), document: { documentElement: { classList: { contains: () => false } } },
    note: t => notes.push(t), syncOverlayHandles() {}, renderSourceCards() {} };
  vm.runInNewContext(block, ctx); return ctx;
}
test('예배 배치에서는 순서지·PPT 창을 켜지 않고 이미 나온다고 알려 준다', () => {
  const s = studio(); s.addOverlay('slides'); s.addOverlay('order'); s.addOverlay('chat'); s.addOverlay('cam');
  assert.deepEqual([...s.state.overlays.values()].map(o => o.visible), [false, false, true, true]);
  assert.equal(s.notes.length, 2);
});
test('예배 배치를 끄면 예전처럼 겹칠 수 있고, 배치로 돌아오면 정리된다', () => {
  for (const s of [studio({ worship: false }), studio({ worship: false, sharing: true })]) {
    s.addOverlay('slides'); s.addOverlay('chat'); assert.equal(s.state.overlays.get('slides').visible, true);
    s.dropLayoutOwned(); assert.equal(s.state.overlays.get('slides').visible, false); assert.equal(s.state.overlays.get('chat').visible, true);
  }
});
test('추가 카메라·채팅은 예배 배치 위에도 실제 방송 화면에 그리고, 방송이 끝나면 첫 순서로 돌아간다', () => {
  assert.match(live, /dropLayoutOwned\(\);drawWorshipLayout\(ctx,w,h,camera,state\.screen&&screen\?\.videoWidth\?screen:null\);drawOverlays\(ctx,w,h\)/);
  assert.match(live, /role='';room='';revision=0;index=0;render\(\);/);
});
