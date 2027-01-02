// 2027-01-03 소유자 지시: 카메라 문제 해결 · 선교회 바닥글 중복/배치 · AI 작업이력 목록
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { siteAiHistoryAsset } from '../site-ai-history-page.js';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const js = read('tenant-live.js');
function studio({ policy = true, gum, states = {}, live = false }) {
  const calls = [], store = new Map(); let reloads = 0;
  const ctx = { state: { isLive: live }, document: { featurePolicy: { allowsFeature: () => policy } }, Date, String, Number, Object, Error, Promise,
    sessionStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, window: { top: { location: { reload: () => { reloads++; } } } },
    navigator: { permissions: { query: async ({ name }) => ({ state: states[name] || 'prompt' }) }, mediaDevices: { getUserMedia: async o => { calls.push(o); return gum(o); } } } };
  vm.createContext(ctx);
  vm.runInContext(js.slice(js.indexOf("const RELOAD_KEY"), js.indexOf('async function acquireCamera()')) + ';globalThis.open=openStudioDevices;globalThis.mic=micNote;', ctx);
  return { ctx, calls, reloads: () => reloads };
}
const fail = (name, message = '') => { throw Object.assign(new Error(message), { name }); };
test('예전 상태로 열린 페이지는 한 번만 스스로 새로고침하고, 방송 중에는 하지 않는다', async () => {
  const s = studio({ policy: false, gum: () => ({}) });
  await assert.rejects(s.ctx.open(), e => /최신으로/.test(e.hint)); await assert.rejects(s.ctx.open(), e => /F5/.test(e.hint));
  assert.equal(s.reloads(), 1); assert.equal(s.calls.length, 0);
  const on = studio({ policy: false, live: true, gum: () => ({}) }); await assert.rejects(on.ctx.open()); assert.equal(on.reloads(), 0);
});
test('마이크가 없거나 막혀도 영상은 켜고, 소리가 나가지 않는다고 알린다', async () => {
  for (const [name, states] of [['NotFoundError', {}], ['NotAllowedError', { microphone: 'denied', camera: 'granted' }]]) {
    const s = studio({ states, gum: o => o.audio ? fail(name) : { ok: 1 } });
    assert.equal((await s.ctx.open()).ok, 1); assert.match(s.ctx.mic(), /소리는 나가지 않습니다/);
  }
});
test('막힌 곳을 구분해 안내한다', async () => {
  const hint = async (message, states) => { const s = studio({ states, gum: () => fail('NotAllowedError', message) }); try { await s.ctx.open(); } catch (e) { return e.hint; } };
  assert.match(await hint('Permission denied by system', {}), /윈도우 설정/);
  assert.match(await hint('Permission denied', { camera: 'denied', microphone: 'denied' }), /「차단」/);
  assert.match(await hint('Permission dismissed', {}), /「허용」을 눌러/);
});
test('선교회 바닥글: 약관은 저작권 줄 하나에만', () => {
  const shell = read('space/ekodimission-shell.js');
  assert.match(shell, /bottom\.append\(el\('span','',copyright\),legal,top\)/);
  assert.match(shell, /inner\.append\(brand,links,info,\.\.\.\(note\?\[note\]:\[\]\),bottom\)/);
});
test('AI 작업이력은 한 줄 목록이고 누르면 세부내용이 열린다', async () => {
  const src = await siteAiHistoryAsset(new Request('https://ekodi.kr/site-ai-history.js')).text();
  assert.doesNotThrow(() => new Function(src)); assert.match(src, /aria-expanded/);
  assert.match(await siteAiHistoryAsset(new Request('https://ekodi.kr/site-ai-history?site=a')).text(), /@media\(min-width:760px\)/);
});
