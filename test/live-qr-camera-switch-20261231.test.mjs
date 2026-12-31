// LIVE-QR-CAMERA-SWITCH-001: 카메라를 하나만 열 수 있는 휴대폰에서도 전·후면이 바뀌어야 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const live = readFileSync(new URL('../tenant-live.js', import.meta.url), 'utf8');
function phone({ broken = [], slow = 0, facing = ['user', 'environment'] } = {}) {
  const notes = [], sent = [], els = { managementCameraPreview: { play: async () => {} }, managementCameraSwitch: {} }; let open = 0, peak = 0, wait = slow;
  const fail = name => Object.assign(new Error('Could not start video source'), { name });
  const getUserMedia = async ({ video }) => {
    const want = video.facingMode.exact || video.facingMode.ideal, exact = Boolean(video.facingMode.exact);
    if (open) throw fail('NotReadableError');
    if (broken.includes(want)) throw fail('NotReadableError');
    if (!facing.includes(want) && exact) throw fail('OverconstrainedError');
    if (wait-- > 0) throw fail('NotReadableError');
    open++; peak = Math.max(peak, open);
    const got = facing.includes(want) ? want : facing[0], track = { kind: 'video', readyState: 'live', stop() { if (this.readyState === 'live') { this.readyState = 'ended'; open--; } }, getSettings: () => ({ facingMode: got }) };
    return { getTracks: () => [track], getVideoTracks: () => [track], got };
  };
  const sender = { track: { kind: 'video' }, replaceTrack: async t => { sent.push(t.getSettings().facingMode); sender.track = t; } };
  const ctx = { state: { managementFacing: 'environment', managementDevicePc: { getSenders: () => [sender] }, managementDeviceSession: { id: 's' } }, navigator: { mediaDevices: { getUserMedia } }, $: id => els[id], note: t => notes.push(t), setTimeout: f => setTimeout(f, 0), Object, String, Error, Promise };
  vm.createContext(ctx);
  vm.runInContext(live.slice(live.indexOf('const cameraFacingName='), live.indexOf('async function publishManagementDeviceCamera(')) + live.slice(live.indexOf('async function switchManagementDeviceCamera()'), live.indexOf('function setupProgramDrop(')), ctx);
  return { ctx, notes, sent, peak: () => peak, open: () => open, button: els.managementCameraSwitch };
}
test('켜진 카메라를 먼저 끄고 반대쪽을 열어, 전·후면이 계속 오간다', async () => {
  const p = phone(); await p.ctx.acquireManagementDeviceCamera();
  await p.ctx.switchManagementDeviceCamera(); assert.equal(p.ctx.state.managementFacing, 'user'); assert.equal(p.notes.at(-1), '전면 카메라 · 연결됨');
  await p.ctx.switchManagementDeviceCamera(); assert.equal(p.ctx.state.managementFacing, 'environment');
  assert.deepEqual(p.sent, ['environment', 'user', 'environment']); assert.equal(p.peak(), 1); assert.equal(p.open(), 1); assert.equal(p.button.disabled, false);
});
test('휴대폰이 카메라를 늦게 놓아 주면 다시 시도한다', async () => {
  const p = phone(); await p.ctx.acquireManagementDeviceCamera(); const q = phone({ slow: 1 }); await q.ctx.switchManagementDeviceCamera(); assert.equal(q.ctx.state.managementFacing, 'user');
});
test('반대쪽이 안 열리면 원래 카메라로 돌아오고 쉬운 말로 알린다', async () => {
  for (const opt of [{ broken: ['user'] }, { facing: ['environment'] }]) {
    const p = phone(opt); await p.ctx.acquireManagementDeviceCamera(); await p.ctx.switchManagementDeviceCamera();
    assert.equal(p.ctx.state.managementFacing, 'environment'); assert.equal(p.open(), 1); assert.equal(p.ctx.state.managementDeviceStream.got, 'environment');
    assert.match(p.notes.at(-1), /후면 카메라로 계속합니다/); assert.doesNotMatch(p.notes.at(-1), /Could not/);
  }
});
test('연달아 눌러도 한 번만 바꾼다', async () => {
  const p = phone(); await p.ctx.acquireManagementDeviceCamera(); await Promise.all([p.ctx.switchManagementDeviceCamera(), p.ctx.switchManagementDeviceCamera()]); assert.equal(p.ctx.state.managementFacing, 'user');
});
