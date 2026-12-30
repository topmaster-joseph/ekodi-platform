import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cloudRelayRoute } from '../live-interpretation-control.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const json = (_r, _e, body, status = 200) => ({ status, body });
const DB = { prepare: () => ({ bind: () => ({ run: async () => ({}) }) }) };
const allow = async t => t === 'ekodimission' || t === 'ekodichurch' ? { config: { apiTenant: t }, actor: 'u' } : { response: { status: 403, body: { ok: false } } };
function call(method, path, input, relay, requireHost = allow) {
  return cloudRelayRoute({ request: { method }, env: { DB, LIVE_RELAY_CONTROL: relay }, url: new URL('https://ekodi.kr/api/realtime/cloud-relay' + path), input, json, requireHost });
}
test('진행자 권한이 없으면 중계장치를 부르지 않는다', async () => {
  let used = 0; const relay = new Proxy({}, { get: () => () => { used++; } });
  for (const [m, p, i] of [['GET', '?tenant=other'], ['POST', '/ticket', { tenant: 'other' }], ['POST', '/destinations', { tenant: 'other' }], ['DELETE', '/destinations/cloud_aaaaaaaaaaaaaaaaaaaa?tenant=other']])
    assert.equal((await call(m, p, i, relay)).status, 403);
  assert.equal(used, 0);
});
test('교회와 선교회 채널은 서로 섞이지 않고, 키는 응답에 돌아오지 않는다', async () => {
  const seen = []; const relay = { addDestination: async (t, d) => { seen.push([t, d]); return { ok: true, destination: { id: 'x', label: d.label, keyHint: d.keyHint } }; } };
  for (const tenant of ['ekodichurch', 'ekodimission']) {
    const r = await call('POST', '/destinations', { tenant, platform: 'youtube', streamKey: 'abcd-efgh-ijkl-1234' }, relay);
    assert.equal(r.status, 201); assert.doesNotMatch(JSON.stringify(r.body), /abcd-efgh-ijkl/);
  }
  assert.deepEqual(seen.map(x => x[0]), ['ekodichurch', 'ekodimission']);
  assert.equal(seen[0][1].url, 'rtmps://a.rtmps.youtube.com/live2');
});
test('허용되지 않은 송출 주소와 잘못된 키는 거절한다', async () => {
  const relay = { addDestination: async () => assert.fail() };
  assert.equal((await call('POST', '/destinations', { tenant: 'ekodichurch', platform: 'youtube', url: 'rtmps://evil.example/live2', streamKey: 'abcd1234' }, relay)).status, 400);
  assert.equal((await call('POST', '/destinations', { tenant: 'ekodichurch', platform: 'youtube', streamKey: 'ab|cd[x]' }, relay)).status, 400);
});
test('입장권은 에코디 주소로만 발급되고, 중계장치가 없거나 오류여도 에코디 방송은 막지 않는다', async () => {
  const ok = await call('POST', '/ticket', { tenant: 'ekodimission' }, { issueTicket: async () => ({ ok: true, ticket: 'f'.repeat(64) }) });
  assert.match(ok.body.ingestUrl, /^wss:\/\/ekodi\.kr\/api\/realtime\/cloud-relay\/ingest\?tenant=ekodimission&ticket=f{64}$/);
  assert.equal((await call('POST', '/ticket', { tenant: 'ekodimission' }, null)).status, 503);
  assert.equal((await call('GET', '?tenant=ekodimission', null, { status: async () => { throw new Error('x'); } })).status, 503);
});
test('방송 화면: 시작·종료에 맞춰 중계가 켜지고 꺼지며, 설정 칸 전체가 스크롤된다', () => {
  const live = read('tenant-live.js'), addon = read('live-interpretation.js'), css = read('tenant-live.css');
  assert.match(live, /ekodi:live:room-live/); assert.match(addon, /ekodi:live:room-live'[\s\S]*ekodi:live:room-ended'/);
  assert.match(addon, /videoKeyFrameIntervalDuration:2000/);
  assert.match(css, /#studioView \.compact-panel\.studio-tabbed\{overflow-y:auto\}/);
  assert.match(css, /#programStage>#programBadge\{top:auto;bottom:14px\}/);
  assert.match(read('wrangler.api.toml'), /binding = "LIVE_RELAY_CONTROL"\nservice = "ekodi-live-relay"\nentrypoint = "LiveRelayControl"/);
});
