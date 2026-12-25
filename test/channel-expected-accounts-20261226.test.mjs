// CHANNEL-EXPECTED-001
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXPECTED_YOUTUBE_CHANNELS, pendingYoutubeSites, unexpectedYoutubeChannel } from '../channel-expected-accounts.js';
import { channelConnectGuideHtml, channelConnectGuideModel } from '../channel-connect-guide-ui.js';
import { workspaceAdminScript } from '../workspace-admin-page.js';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const platform = { youtubeConfigured: true, metaConfigured: true, threadsConfigured: true }, mission = EXPECTED_YOUTUBE_CHANNELS.ekodimission;
const model = (id) => channelConnectGuideModel({ platform, expected: mission, connections: id ? [{ provider: 'youtube', status: 'active', external_id: id, display_name: '채널' }] : [] });
const youtube = (id) => model(id).items.find((i) => i.id === 'youtube');
test('채널 정보는 기존 등록표와 같고 이메일은 담지 않는다', () => {
  const known = read('social-registry-api.js') + read('deploy/manifests/social.worker.json');
  for (const key of ['ekodi-church', 'ekodimission', 'cgma']) { assert.ok(known.includes(EXPECTED_YOUTUBE_CHANNELS[key].id), key); assert.ok(known.includes(EXPECTED_YOUTUBE_CHANNELS[key].handle), key); }
  assert.doesNotMatch(read('channel-expected-accounts.js'), /[\w.]+@[\w-]+\.(?:com|kr)/);
});
test('안내 화면은 고를 채널을 알려 주고, 맞는 채널이면 완료, 다른 채널이면 다시 요청한다', () => {
  assert.equal(youtube('').state, 'ready'); assert.match(youtube('').need, /에코디선교회 @ekodicommunity/);
  assert.equal(youtube(mission.id).state, 'done');
  assert.equal(youtube('UCother').state, 'partial'); assert.match(youtube('UCother').problem, /다른 채널/);
  assert.match(channelConnectGuideHtml(model('UCother')), /맞는 채널 연결/);
  assert.equal(channelConnectGuideModel({ platform }).items[0].need, 'Google 로그인 후 게시할 채널 선택');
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
test('관리자 스크립트에 채널 정보가 실리고 승인은 바깥 창에서 연다', async () => {
  const js = await workspaceAdminScript().text(); new Function(js);
  assert.match(js, /const EXPECTED_YOUTUBE_CHANNELS=/); assert.match(js, /outer\.location\.assign\(d\.authorizationUrl\)/);
});
