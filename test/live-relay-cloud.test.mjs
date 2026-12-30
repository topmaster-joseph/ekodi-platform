import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { readFileSync } from 'node:fs';
import { RelaySession, ffmpegArgs, headerEnd, outputUrl, sanitizeLog } from '../tools/live-relay-container/relay.mjs';
import { destinationView, relayStatusView, tenantKey } from '../live-relay-policy.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const CLUSTER = Buffer.from([0x1f, 0x43, 0xb6, 0x75]);
function fakeSpawn() {
  const made = [];
  const spawnImpl = (cmd, args) => {
    const p = new EventEmitter(); p.stdin = new PassThrough(); p.stdout = new PassThrough(); p.stderr = new PassThrough();
    p.kill = () => {}; p.args = args; p.got = []; p.stdin.on('data', d => p.got.push(d)); made.push(p); return p;
  };
  return { made, spawnImpl };
}
const dest = id => ({ id, url: 'rtmps://a.rtmps.youtube.com/live2/', streamKey: 'abcd-secret' });

test('영상은 다시 압축하지 않고 음성만 AAC로 바꿔 내보낸다', () => {
  const a = ffmpegArgs('rtmps://x/y');
  assert.equal(a[a.indexOf('-c:v') + 1], 'copy'); assert.equal(a[a.indexOf('-c:a') + 1], 'aac');
  assert.equal(a.at(-1), 'rtmps://x/y');
  assert.equal(outputUrl(dest('a')), 'rtmps://a.rtmps.youtube.com/live2/abcd-secret');
});
test('WebM 머리 정보 위치를 찾고, 아직 없으면 기다린다', () => {
  assert.equal(headerEnd(Buffer.from('1a45dfa3', 'hex')), -1);
  assert.equal(headerEnd(Buffer.concat([Buffer.from('head'), CLUSTER])), 4);
});
test('한 채널이 끊겨도 다른 채널은 계속 나가고, 다시 붙을 때 머리 정보부터 보낸다', async () => {
  const { made, spawnImpl } = fakeSpawn();
  const s = new RelaySession([dest('a'), dest('b')], { spawnImpl });
  s.push(Buffer.concat([Buffer.from('HEAD'), CLUSTER, Buffer.from('one')]));
  made[0].stderr.write('Error rtmps://a.rtmps.youtube.com/live2/abcd-secret refused');
  await new Promise(r => setImmediate(r));
  made[0].emit('close', 1);
  assert.equal(s.status().outputs[0].state, 'retrying');
  assert.doesNotMatch(JSON.stringify(s.status()), /abcd-secret/);
  await new Promise(r => setTimeout(r, 1100));
  assert.equal(made.length, 3);
  s.push(Buffer.from('two'));
  await new Promise(r => setImmediate(r));
  assert.equal(Buffer.concat(made[2].got).toString('latin1'), 'HEADtwo');
  assert.match(Buffer.concat(made[1].got).toString('latin1'), /onetwo$/);
  s.close();
});
test('스트림 키는 로그·상태·목록 어디에도 나오지 않는다', () => {
  assert.doesNotMatch(sanitizeLog('open rtmps://h/live2/KEY1 and KEY1', ['KEY1']), /KEY1/);
  const view = destinationView({ id: 'x', platform: 'youtube', label: 'Y', host: 'h', url: 'rtmps://h', streamKey: 'SECRET', keyHint: '••••1234' });
  assert.doesNotMatch(JSON.stringify(view), /SECRET|rtmps:/);
  const st = relayStatusView([view], true, { live: true, session: { receiving: true, outputs: [{ id: 'x', state: 'live' }] } });
  assert.equal(st.destinations[0].state, 'live'); assert.equal(st.receiving, true);
});
test('공개 입력은 한 번 쓰는 입장권과 에코디 주소에서만 열린다', () => {
  const w = read('live-relay-worker.js');
  assert.match(w, /storage\.delete\('ticket'\)/); assert.match(w, /origin'\) !== 'https:\/\/ekodi\.kr'/);
  assert.match(w, /class LiveRelayControl extends WorkerEntrypoint/);
  assert.throws(() => tenantKey('__probe__')); assert.equal(tenantKey('ekodimission'), 'ekodimission');
});
test('중계장치는 방송이 없으면 스스로 꺼지고, 기존 요금제 안의 작은 크기로만 돈다', () => {
  const w = read('live-relay-worker.js'), t = read('wrangler.live-relay.toml');
  assert.match(w, /now - activeAt > IDLE_STOP_MS \|\| now - startedAt > MAX_RUN_MS/);
  assert.match(t, /instance_type = "basic"/); assert.match(t, /invocation_logs = false/); assert.match(t, /workers_dev = false/);
});
