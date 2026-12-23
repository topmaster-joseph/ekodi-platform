import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateDestinations } from '../tools/ekodi-relay/relay-agent.mjs';
const read = f => readFileSync(new URL('../tools/ekodi-relay/' + f, import.meta.url), 'utf8');

test('relay agent accepts RTMP(S) destinations and refuses unsafe ones', () => {
  const ok = validateDestinations([{ label: 'YouTube', url: 'rtmps://a.rtmps.youtube.com/live2/', streamKey: 'abcd-1234-efgh' }]);
  assert.equal(ok.ok, true);
  assert.equal(ok.destinations[0].url, 'rtmps://a.rtmps.youtube.com/live2');
  assert.equal(ok.destinations[0].enabled, true);
  assert.equal(validateDestinations([{ url: 'http://x.example.com', streamKey: 'abcd' }]).error, 'url_must_be_rtmp');
  assert.equal(validateDestinations([{ url: 'rtmp://127.0.0.1/live', streamKey: 'abcd' }]).error, 'host_must_be_public_name');
  assert.equal(validateDestinations([{ url: 'rtmp://a.example.com/live', streamKey: 'bad key' }]).error, 'invalid_stream_key');
  assert.equal(validateDestinations(Array(11).fill({ url: 'rtmp://a.example.com/l', streamKey: 'abcd' })).ok, false);
});

test('relay config keeps keys and internals private', () => {
  const mtx = read('mediamtx.yml');
  assert.match(mtx, /pass: __PUBLISH_SECRET__/, 'publish secret is a placeholder in the repository');
  assert.match(mtx, /apiAddress: 127\.0\.0\.1:9997/);
  assert.match(mtx, /rtspAddress: 127\.0\.0\.1:8554/);
  assert.match(mtx, /runOnReadyRestart: yes/);
  const fan = read('fanout.sh');
  assert.match(fan, /onfail=ignore/, 'one failing channel never stops the others');
  assert.match(fan, /-c:v copy -c:a aac/);
  assert.match(fan, /\*\*\*\*/, 'stream keys are masked in the log');
  const agent = read('relay-agent.mjs');
  assert.match(agent, /timingSafeEqual/);
  assert.match(agent, /mode: 0o600/);
  assert.doesNotMatch(agent + fan + mtx + read('install.sh'), /[0-9a-f]{40,}/, 'no secret-looking value committed');
  assert.match(read('install.sh'), /sha256sum -c/, 'MediaMTX binary verified against official checksums');
});
