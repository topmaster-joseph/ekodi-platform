// YOUTUBE-LIVE-AUTO-001 (2026-12-31 소유자 승인): 방송 시작 한 번으로 유튜브 제목·공개 상태를 맞추되, 시험방송이 공개되거나 키가 새지 않아야 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startYoutubeLive, stopYoutubeLive, grantedYoutubeScopes, hasLiveScope } from '../youtube-live-control.js';
import { relayTargets, youtubeAutoAllowed } from '../live-relay-policy.js';
import { cloudRelayRoute } from '../live-interpretation-control.js';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
function youtube({ streams = [], privacy, bindError, life = 'live' } = {}) {
  const calls = [], stream = { id: 'st1', snippet: { title: 'EKODI 자동 방송' }, contentDetails: { isReusable: true }, cdn: { ingestionInfo: { streamName: 'secret-key-1234', rtmpsIngestionAddress: 'rtmps://a.rtmps.youtube.com/live2' } } };
  const fetcher = async (url, init) => {
    const path = url.replace('https://www.googleapis.com/youtube/v3/', ''), body = init.body ? JSON.parse(init.body) : null; calls.push({ method: init.method, path, body });
    const ok = data => ({ ok: true, status: 200, json: async () => data });
    if (path.startsWith('liveStreams') && init.method === 'GET') return ok({ items: streams.length ? [stream] : [] });
    if (path.startsWith('liveStreams')) return ok(stream);
    if (path.startsWith('liveBroadcasts/bind')) return bindError ? { ok: false, status: 403, json: async () => ({ error: { errors: [{ reason: bindError }] } }) } : ok({ id: 'bc1' });
    if (init.method === 'GET') return ok({ items: life ? [{ status: { lifeCycleStatus: life } }] : [] });
    if (init.method === 'POST' && path.startsWith('liveBroadcasts?')) return ok({ id: 'bc1', status: { privacyStatus: privacy || body.status.privacyStatus } });
    return ok({});
  };
  return { calls, fetcher };
}
test('예배는 공개, 시험은 일부 공개로 만들고 자동 시작·종료를 켠다', async () => {
  for (const [flag, privacy, title] of [[false, 'public', '에코디 심야기도회'], [true, 'unlisted', '[시험] 에코디 심야기도회']]) {
    const y = youtube({ streams: [1] }), live = await startYoutubeLive({ token: 't', title: '에코디 심야기도회', test: flag, fetcher: y.fetcher });
    const made = y.calls.find(c => c.body?.status).body;
    assert.equal(made.status.privacyStatus, privacy); assert.equal(made.snippet.title, title); assert.equal(made.contentDetails.enableAutoStart, true); assert.equal(made.contentDetails.enableAutoStop, true);
    assert.equal(live.watchUrl, 'https://www.youtube.com/watch?v=bc1'); assert.equal(y.calls.filter(c => c.method === 'POST' && c.path.startsWith('liveStreams')).length, 0);
  }
});
test('공개 상태가 다르거나 묶기에 실패하면 만든 방송을 지우고 내보내지 않는다', async () => {
  for (const [opt, code] of [[{ privacy: 'public' }, 'youtube_live_privacy'], [{ bindError: 'liveStreamingNotEnabled' }, 'youtube_live_not_enabled']]) {
    const y = youtube(opt); await assert.rejects(startYoutubeLive({ token: 't', title: 'x', test: true, fetcher: y.fetcher }), e => e.code === code); assert.equal(y.calls.at(-1).method, 'DELETE');
  }
});
test('끝낼 때 방송 중이면 마무리하고, 시작 못 한 예약은 지운다', async () => {
  for (const [life, state] of [['live', 'completed'], ['ready', 'removed'], ['complete', 'complete'], ['', 'gone']]) { const y = youtube({ life }); assert.equal((await stopYoutubeLive({ token: 't', broadcastId: 'bc1', fetcher: y.fetcher })).state, state); }
});
test('라이브 권한은 켤 때만 요청하고, 실제 허용된 범위만 기록한다', () => {
  assert.match(read('google-drive-storage-control.js'), /live===true\?\[YOUTUBE_LIVE_SCOPE\]:\[\]/);
  assert.match(read('marketing-growth-worker.js'), /live:body\.live===true/);
  assert.equal(hasLiveScope(grantedYoutubeScopes('openid https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube')), true);
  assert.equal(hasLiveScope(grantedYoutubeScopes('')), false);
});
const rows = (yt = true) => [{ id: 'y', platform: 'youtube', url: 'u', streamKey: 'manual', enabled: yt }, { id: 'f', platform: 'facebook', url: 'f', streamKey: 'fb', enabled: true }];
test('자동 방송은 손으로 넣은 유튜브 키를 대신하고 두 번 나가지 않으며, 시험·예배가 섞이지 않는다', () => {
  const live = { url: 'a', streamKey: 'auto', privacy: 'public', at: 1000 }, trial = { ...live, privacy: 'unlisted' }, keys = (r, s, l, n = 2000) => relayTargets(r, s, l, n).map(d => d.streamKey);
  assert.deepEqual(keys(rows(), 'live', live), ['fb', 'auto']); assert.deepEqual(keys(rows(), 'test', trial), ['auto']);
  assert.deepEqual(keys(rows(), 'test', live), ['manual']); assert.deepEqual(keys(rows(), 'live', trial), ['manual', 'fb'].sort().reverse());
  assert.deepEqual(keys(rows(false), 'live', live), ['fb']); assert.deepEqual(keys([], 'live', live), ['auto']); assert.deepEqual(keys([], 'live', live, 1e12), []);
  assert.equal(youtubeAutoAllowed(rows(false)), false);
});
const json = (_r, _e, body, status = 200) => ({ status, body });
function server({ allowed = true, start = { ok: true, broadcastId: 'b2', watchUrl: 'w2', privacy: 'public', url: 'u', streamKey: 'secret-key-1234', channel: '에코디교회' }, old = null } = {}) {
  const log = []; let live = old;
  const relay = { youtubeAllowed: async () => allowed, youtubeLive: async () => live, setYoutubeLive: async (_t, v) => { live = v; } };
  const growth = { youtubeLiveStart: async i => { log.push(['start', i.test, i.title]); return start; }, youtubeLiveStop: async i => { log.push(['stop', i.broadcastId]); return { ok: true }; }, youtubeLiveStatus: async () => ({ ok: true, connected: true, ready: true, channel: '에코디교회' }) };
  const env = { LIVE_RELAY_CONTROL: relay, MARKETING_GROWTH: growth, DB: { prepare: () => ({ bind: () => ({ run: async () => ({}) }) }) } };
  const requireHost = async t => t === 'ekodichurch' ? { config: { apiTenant: t, id: 'ekodi-church', aliases: ['church'], name: '에코디교회', home: '/ekodichurch/' }, actor: 'u' } : { response: { status: 403, body: {} } };
  return { log, live: () => live, call: (method, path, input) => cloudRelayRoute({ request: { method }, env, url: new URL('https://ekodi.kr/api/realtime/cloud-relay' + path), input, json, requireHost }) };
}
test('스트림 키는 응답에 없고, 방송 관리자만 쓸 수 있다', async () => {
  const s = server(), r = await s.call('POST', '/youtube/start', { tenant: 'ekodichurch', title: '기도회' });
  assert.equal(r.body.active, true); assert.doesNotMatch(JSON.stringify(r.body), /secret-key/); assert.equal(s.live().streamKey, 'secret-key-1234');
  for (const [m, p] of [['POST', '/youtube/start'], ['POST', '/youtube/stop'], ['GET', '/youtube?tenant=x']]) assert.equal((await s.call(m, p, { tenant: 'x' })).status, 403);
  assert.equal((await s.call('GET', '/youtube?tenant=ekodichurch')).body.expected, '@ekodichurch');
});
test('유튜브를 꺼 두면 만들지 않고, 실패하면 이전 정보를 남기지 않으며, 늦은 종료 신호는 새 방송을 끄지 않는다', async () => {
  const off = server({ allowed: false }); assert.equal((await off.call('POST', '/youtube/start', { tenant: 'ekodichurch' })).body.active, false); assert.deepEqual(off.log, []);
  const bad = server({ old: { broadcastId: 'b1', watchUrl: 'w1' }, start: { ok: false, error: 'youtube_live_quota' } }); assert.equal((await bad.call('POST', '/youtube/start', { tenant: 'ekodichurch' })).body.reason, 'youtube_live_quota'); assert.equal(bad.live(), null); assert.deepEqual(bad.log[0], ['stop', 'b1']);
  const s = server(); await s.call('POST', '/youtube/start', { tenant: 'ekodichurch' }); await s.call('POST', '/youtube/stop', { tenant: 'ekodichurch', watchUrl: 'w1' }); assert.ok(s.live()); await s.call('POST', '/youtube/stop', { tenant: 'ekodichurch', watchUrl: 'w2' }); assert.equal(s.live(), null);
});
test('정해 둔 채널이 아니면 라이브를 만들지 않고, 자동 설정 실패 때 시험방송을 유튜브로 보내지 않는다', () => {
  assert.match(read('marketing-growth-worker.js'), /!keys\.some\(key => unexpectedYoutubeChannel/);
  assert.match(read('live-interpretation.js'), /return ytLive\.active\|\|ytLive\.reason==='youtube_off'\|\|!liveTest;/);
});
test('송출 목록의 이름·키를 고칠 수 있고, 키를 비우면 그대로 두며 응답에 키가 없다', async () => {
  const seen = [], id = 'cloud_' + 'a'.repeat(24), relay = { updateDestination: async (_t, i, e) => { seen.push(e); return { ok: true, destination: { id: i, label: e.label, keyHint: e.keyHint } }; } };
  const call = input => cloudRelayRoute({ request: { method: 'POST' }, env: { LIVE_RELAY_CONTROL: relay, DB: { prepare: () => ({ bind: () => ({ run: async () => ({}) }) }) } }, url: new URL('https://ekodi.kr/api/realtime/cloud-relay/destinations/' + id), input: { tenant: 'ekodichurch', ...input }, json, requireHost: async t => ({ config: { apiTenant: t } }) });
  assert.equal((await call({ label: ' 교회 유튜브 ', streamKey: '' })).status, 200); assert.deepEqual(seen[0], { label: '교회 유튜브' });
  const r = await call({ label: '교회', streamKey: 'new-key-9876' }); assert.equal(seen[1].keyHint, '••••9876'); assert.doesNotMatch(JSON.stringify(r.body), /new-key/);
  assert.equal((await call({ label: '' })).status, 400); assert.equal((await call({ label: 'a', streamKey: '키 값' })).status, 400);
});
