// CHANNEL-QUICK-CONNECT-001
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXPECTED_YOUTUBE_CHANNELS, QUICK_CONNECT_PATHS, quickConnectHtml, unexpectedYoutubeChannel } from '../channel-quick-connect-ui.js';
import { workspaceAdminScript } from '../workspace-admin-page.js';
import { CHANNEL_PUBLISHING_TARGET_IDS } from '../channel-publishing-catalog.js';
import { pendingYoutubeSites } from '../site-channel-boards-admin.js';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const platform = { youtubeConfigured: true, metaConfigured: true, threadsConfigured: true }, mission = EXPECTED_YOUTUBE_CHANNELS.ekodimission;
const yt = (id, status = 'active') => ({ provider: 'youtube', external_id: id, display_name: '채널', status });
test('채널 정보는 기존 등록표와 같고 이메일은 담지 않는다', () => {
  const known = read('social-registry-api.js') + read('deploy/manifests/social.worker.json');
  for (const key of ['ekodi-church', 'ekodimission', 'cgma']) { assert.ok(known.includes(EXPECTED_YOUTUBE_CHANNELS[key].id), key); assert.ok(known.includes(EXPECTED_YOUTUBE_CHANNELS[key].handle), key); }
  assert.doesNotMatch(read('channel-quick-connect-ui.js'), /[\w.]+@[\w-]+\.(?:com|kr)/);
  assert.deepEqual(Object.keys(QUICK_CONNECT_PATHS).sort(), Object.keys(EXPECTED_YOUTUBE_CHANNELS).sort());
});
test('연결 전에는 단추 하나, 맞는 채널이 연결되면 사라지고, 다른 채널이면 알린다', () => {
  assert.match(quickConnectHtml({ expected: mission, platform }), /에코디선교회<\/b> @ekodicommunity.*data-quick-connect="youtube"/s);
  assert.doesNotMatch(quickConnectHtml({ expected: mission, platform, connections: [yt(mission.id)] }), /data-quick-connect="youtube"/);
  assert.match(quickConnectHtml({ expected: mission, platform, connections: [yt('UCother')] }), /다른 채널.*data-quick-connect="youtube"/s);
  assert.doesNotMatch(quickConnectHtml({ expected: null, platform, connections: [yt('UCany')] }), /data-quick-connect="youtube"/);
  assert.match(quickConnectHtml({ expected: mission, platform: {} }), /data-quick-connect="youtube" disabled/);
  assert.equal(quickConnectHtml({ expected: mission, platform, connections: [yt(mission.id), { provider: 'facebook', status: 'active' }, { provider: 'threads', status: 'active' }] }), '');
});
test('아는 사이트에 다른 채널이 연결되면 자동게시를 끈 채로 둔다', () => {
  assert.equal(unexpectedYoutubeChannel({ type: 'tenant', key: 'cgma' }, mission.id), true);
  assert.equal(unexpectedYoutubeChannel({ type: 'tenant', key: 'ekodimission' }, mission.id), false);
  assert.equal(unexpectedYoutubeChannel({ type: 'tenant', key: 'customer' }, 'UCx'), false);
  assert.match(read('marketing-growth-worker.js'), /unexpectedYoutubeChannel\(subject,externalId\)\?\{autoPublishEnabled:false,autoPublishSource:'manual'\}/);
});
test('최고관리자 화면은 아직 연결되지 않은 사이트만 모아 보인다', () => {
  const boards = [{ key: 'ekodi-church', rows: [{ provider: 'youtube', state: 'on' }] }, { key: 'cgma', rows: [{ provider: 'youtube', state: 'reconnect' }] }];
  assert.deepEqual(pendingYoutubeSites(boards).map((s) => s.key), ['ekodimission', 'cgma', 'ekodi-biz']);
});
test('관리자 스크립트 문법과 연결 부품', async () => {
  const js = await workspaceAdminScript().text(); new Function(js);
  assert.match(js, /const quickConnectHtml=/); assert.match(js, /outer\.location\.assign\(d\.authorizationUrl\)/);
});
test('연결 단추는 모두 채널 카탈로그에 있는 이름을 쓴다', () => {
  const ids = new Set(CHANNEL_PUBLISHING_TARGET_IDS), used = [...quickConnectHtml({ platform }).matchAll(/data-quick-connect="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(used, ['youtube', 'facebook', 'threads']); for (const id of used) assert.ok(ids.has(id), id);
});
