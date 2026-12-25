// CHANNEL-CONNECT-GUIDE-001: 필요한 정보는 화면이 모으고, 모자란 것만 요청해 채널을 연결한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { channelConnectReason, channelIdFromAddress, channelConnectGuideModel, channelConnectGuideHtml, channelConnectRequestText } from '../channel-connect-guide-ui.js';
import { workspaceAdminScript, workspaceAdminCss } from '../workspace-admin-page.js';

const platform = { youtubeConfigured: true, metaConfigured: true, threadsConfigured: false };
const states = (m) => Object.fromEntries(m.items.map((i) => [i.id, i.state]));

test('아무것도 연결되지 않은 사이트: 한 번에 하나씩, 입력 없이 연결 버튼만', () => {
  const m = channelConnectGuideModel({ platform });
  assert.deepEqual(states(m), { youtube: 'ready', meta: 'ready', threads: 'platform', naver_blog: 'address', kakao_channel: 'address' });
  assert.equal(m.next, 'youtube');
  const html = channelConnectGuideHtml(m);
  assert.match(html, /data-ccg-connect="youtube"/); assert.match(html, /data-ccg-connect="facebook"/); assert.doesNotMatch(html, /data-ccg-connect="threads"/);
  assert.doesNotMatch(html, /type="(password|email)"/);
});
test('연결된 채널은 이름과 자동게시 상태를 보여 주고, 빠진 Instagram과 만료를 알린다', () => {
  const m = channelConnectGuideModel({ platform,
    connections: [{ provider: 'youtube', external_id: 'UC1', status: 'expired', last_error: 'invalid_grant' }, { provider: 'facebook', external_id: '9', display_name: '<선교회>', status: 'active' }],
    publishChannels: [{ provider: 'facebook', external_account_id: '9', status: 'active', config: { autoPublishEnabled: true } }] });
  assert.equal(states(m).youtube, 'again'); assert.equal(states(m).meta, 'partial');
  assert.match(m.items[1].need, /Instagram/); assert.match(m.items[1].found[0], /자동게시 켜짐/); assert.match(m.items[0].problem, /만료/);
  assert.match(channelConnectGuideHtml(m), /&lt;선교회&gt;/);
});
test('실패 사유는 다음 할 일로, 모르는 사유는 원문 그대로', () => {
  assert.match(channelConnectReason('access_denied'), /취소/); assert.equal(channelConnectReason('WEIRD_1'), '최근 오류: WEIRD_1'); assert.equal(channelConnectReason(''), '');
  const m = channelConnectGuideModel({ platform, oauthNotice: { status: 'error', provider: 'meta', reason: 'META_PUBLISH_RESOURCE_NOT_FOUND' } });
  assert.match(m.items[1].problem, /기존 설정 편집/);
});
test('공개 주소에서만 식별자를 뽑고, 다른 주소는 거절한다', () => {
  assert.equal(channelIdFromAddress('naver_blog', 'blog.naver.com/ekodi_mission/123'), 'ekodi_mission');
  assert.equal(channelIdFromAddress('naver_blog', 'https://blog.naver.com/PostList.naver?blogId=ekodi'), 'ekodi');
  assert.equal(channelIdFromAddress('kakao_channel', 'https://pf.kakao.com/_AbCdE/chat'), '_AbCdE');
  for (const bad of ['https://evil.example/ekodi', 'javascript:alert(1)', 'https://pf.kakao.com/abc', '']) { assert.equal(channelIdFromAddress('naver_blog', bad), ''); assert.equal(channelIdFromAddress('kakao_channel', bad), ''); }
});
test('요청문에는 남은 채널만 담고 비밀번호를 요구하지 않는다', () => {
  const m = channelConnectGuideModel({ platform, connections: [{ provider: 'youtube', external_id: 'UC1', status: 'active' }] });
  const text = channelConnectRequestText(m, { siteLabel: '에코디선교회', href: 'https://ekodi.kr/x' });
  assert.doesNotMatch(text, /YouTube|Threads/); assert.match(text, /Facebook/); assert.match(text, /비밀번호는 보내지 마시고/);
});
test('사이트 관리자 화면에 연결되고, 스크립트가 온전하다', async () => {
  const js = await workspaceAdminScript().text();
  assert.doesNotThrow(() => new vm.Script(js));
  for (const f of ['channelConnectReason', 'channelIdFromAddress', 'channelConnectGuideModel', 'channelConnectGuideHtml', 'channelConnectRequestText', 'bindChannelConnectGuide']) assert.ok(js.includes(`const ${f}=`), f);
  assert.match(js, /connectGuide=service\?null:/); assert.match(await workspaceAdminCss().text(), /\.ccg\{/);
});
