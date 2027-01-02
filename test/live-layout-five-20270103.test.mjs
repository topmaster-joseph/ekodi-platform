// LIVE-LAYOUT-004 (2027-01-03 소유자 지시): 다섯 가지 화면 배치, 지금 순서는 영상 위 고정, 화면공유는 PPT 칸에만.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const live = readFileSync(new URL('../tenant-live.js', import.meta.url), 'utf8');
const part = (a, b) => live.slice(live.indexOf(a), live.indexOf(b));
const W = 1280, H = 720;
function draw(mode, { screen = null, guide = {}, meta = {}, w = W, h = H, image = null } = {}) {
  const texts = [], frames = [];
  const ctx = new Proxy({ font: '', measureText(t) { return { width: [...t].length * Number(/(\d+)px/.exec(this.font)?.[1] || 10) * .9 }; },
    fillText: (t, x, y) => texts.push({ t, x, y }), drawImage: (src, ...a) => frames.push({ src: src.id, a: a.slice(-4), strip: a.length === 8 && src.id === 'slide' }), createLinearGradient: () => ({ addColorStop() {} }) },
    { get: (o, k) => k in o ? o[k] : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  const box = { Image: class { constructor() { Object.assign(this, { id: 'slide', complete: true, naturalWidth: 1600, naturalHeight: 900 }); } }, Map, Set, scheduleDraw() {}, $: () => null, document: { body: { dataset: { name: '에코디교회' } }, documentElement: { classList: { contains: () => false } } },
    state: { programLayout: mode, programMeta: { org: '', title: '에코디교회 주일예배', when: '1월 3일(일) 오전 11시', sub: '맹세한 대로 오늘 이루리라', ...meta },
      guide: { kicker: '예배부름', title: 'Call to Worship *', lines: ['약속을 이루시는 하나님'], steps: [['예배부름 *', '인도자'], ['입례찬송 *', '다같이']], current: 0, image: image || '', fullImage: Boolean(image), ...guide } } };
  vm.runInNewContext(part('function drawContained(', 'function createOverlayVideo(') + part('function wrapText(', 'function drawGuideOverlay(') + part('const WORSHIP_IMAGES', 'function renderWorshipLayoutButton(') + ';this.draw=drawWorshipLayout', box);
  box.draw(ctx, w, h, { id: 'camera', videoWidth: 1280, videoHeight: 720 }, screen);
  return { texts, frames, has: t => texts.filter(row => row.t.includes(t)), cam: frames.find(f => f.src === 'camera') };
}
test('지금 순서는 어느 배치에서나 진행자 영상 바로 위에 있고 글자가 칸을 벗어나지 않는다', () => {
  for (const mode of ['text', 'half', 'video']) for (const guide of [{}, { current: 1 }, { steps: [['말씀선포 — 맹세한 대로 오늘 이루리라', '정찬균 목사'], ['말씀기도', '다같이']] }]) {
    const d = draw(mode, { guide }), [now] = d.has('지금 순서');
    assert.ok(now.x > d.cam.a[0] && now.y < d.cam.a[1], mode);
    for (const row of d.texts.filter(row => row.x > d.cam.a[0])) assert.ok(row.y < d.cam.a[1], `${mode}: ${row.t}`);
  }
});
test('악보·PPT 그림으로 넘어가도 영상과 지금 순서 자리는 그대로이고, 그림은 왼쪽을 가득 채운다', () => {
  for (const mode of ['text', 'half', 'video']) {
    const a = draw(mode), b = draw(mode, { image: '/p07.webp' });
    assert.deepEqual(a.cam.a, b.cam.a); assert.deepEqual(a.has('지금 순서'), b.has('지금 순서'));
    assert.equal(b.frames.filter(f => f.strip).length, 2, '위아래 여백을 PPT 색으로 채운다');
  }
});
test('같은 문구를 두 번 쓰지 않는다', () => {
  const d = draw('text'); assert.equal(d.has('예배부름').length, 1); assert.equal(d.texts.map(r => r.t).join(' ').split('에코디교회').length - 1, 1);
  const sermon = draw('half', { guide: { kicker: '말씀선포', steps: [['말씀선포 — 맹세한 대로 오늘 이루리라', '정찬균 목사']] } });
  assert.equal(sermon.texts.map(r => r.t).join(' ').split('맹세한').length - 1, 1);
});
test('화면공유는 왼쪽 PPT 칸에만 들어가고 진행자 영상은 그대로다', () => {
  const screen = { id: 'screen', videoWidth: 1920, videoHeight: 1080 };
  for (const mode of ['text', 'half', 'video']) {
    const d = draw(mode, { screen }), s = d.frames.find(f => f.src === 'screen');
    assert.ok(s.a[0] + s.a[2] <= d.cam.a[0], mode); assert.deepEqual(d.cam.a, draw(mode).cam.a); assert.equal(d.has('Call to Worship').length, 0);
  }
  assert.equal(draw('text-full', { screen }).cam, undefined);
  assert.equal(draw('video-full', { screen }).frames.some(f => f.src === 'screen'), false);
});
test('말씀 전부는 PPT만, 영상 전부는 영상만 전체로 나온다', () => {
  const t = draw('text-full'); assert.equal(t.cam, undefined); assert.equal(t.has('지금 순서').length, 0); assert.equal(t.has('Call to Worship').length, 1);
  const v = draw('video-full'); assert.deepEqual(v.cam.a, [0, 0, W, H]); assert.equal(v.has('Call to Worship').length, 0);
  const width = m => draw(m).cam.a[2]; assert.ok(width('text') < width('half') && width('half') < width('video'));
});
test('세로 방송에서도 지금 순서가 영상 위에 있다', () => {
  for (const mode of ['text', 'half', 'video']) { const d = draw(mode, { w: 720, h: 1280 }); assert.ok(d.has('지금 순서')[0].y < d.cam.a[1]); assert.ok(d.has('Call to')[0].y > d.cam.a[1] + d.cam.a[3]); }
});
