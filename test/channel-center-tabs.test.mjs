// CHANNEL-CENTER-TABS-001 (2026-12-13): 사이트별 「채널관리」 탭·링크 확인, 최고관리자 「사이트별 채널관리」 모아보기.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { channelPublicLink, channelLinkCheckRows, channelLinkCheckHtml, mountChannelCenterTabs, CHANNEL_CENTER_TABS_CSS } from '../channel-center-tabs-ui.js';
import { CHURCH_ADMIN_MENU } from '../church-admin-navigation.js';
import { workspaceAdminScript } from '../workspace-admin-page.js';
import { getAdminMenuLabel } from '../admin-menu-registry.js';

test('public channel links are built only from known identifiers', () => {
  assert.equal(channelPublicLink('youtube', 'UCabcdefghijklmnopqrstuv'), 'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv');
  assert.equal(channelPublicLink('youtube', 'not-a-channel'), '');
  assert.equal(channelPublicLink('facebook', '1234567890'), 'https://www.facebook.com/1234567890');
  assert.equal(channelPublicLink('instagram', '17841400000', { username: '@ekodichurch' }), 'https://www.instagram.com/ekodichurch/');
  assert.equal(channelPublicLink('threads', 'x'), '', 'no handle, no guessed link');
  assert.equal(channelPublicLink('youtube', 'x', { channelUrl: 'https://www.youtube.com/@ekodi' }), 'https://www.youtube.com/@ekodi');
  assert.equal(channelPublicLink('youtube', 'x', { channelUrl: 'javascript:alert(1)' }), '');
});

test('link check rows show each check and put problems first', () => {
  const now = Date.parse('2026-12-13T00:00:00Z');
  const publishChannels = [
    { id: 1, provider: 'youtube', display_name: '교회', external_account_id: 'UCabcdefghijklmnopqrstuv', status: 'active', config: { autoPublishEnabled: true } },
    { id: 2, provider: 'facebook', display_name: '페이지', external_account_id: '1234567890', status: 'credentials_required', config: '{}' },
  ];
  const connections = [{ provider: 'youtube', external_id: 'UCabcdefghijklmnopqrstuv', status: 'active' }];
  const jobs = [{ channel_id: 2, status: 'failed', updated_at: '2026-12-12T00:00:00Z' }];
  const rows = channelLinkCheckRows({ connections, publishChannels, jobs, now });
  assert.deepEqual(rows.map((r) => [r.provider, r.ok]), [['facebook', false], ['youtube', true]]);
  assert.deepEqual(rows[0].checks.map((c) => c.state), ['no', 'no', 'no', 'no', 'ok']);
  const superAdmin = channelLinkCheckRows({ connections: null, publishChannels, jobs, now });
  assert.equal(superAdmin.find((r) => r.provider === 'youtube').checks[0].state, 'na', 'OAuth not checked where connections are not loaded');
  const html = channelLinkCheckHtml({ rows, siteLabel: '<교회>', adminHref: '/ekodichurch/admin/publishing' });
  assert.match(html, /&lt;교회&gt; · 채널 링크 확인/);
  assert.match(html, /확인 필요 1개/);
  assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /href="\/ekodichurch\/admin\/publishing">이 사이트 채널관리 열기/);
  assert.match(CHANNEL_CENTER_TABS_CSS, /@media\(max-width:720px\)/);
});

test('site admin menus are named 채널관리 and the channel page is split into tabs', async () => {
  assert.equal(CHURCH_ADMIN_MENU.find((g) => g.id === 'channels').label, '채널관리');
  const js = await workspaceAdminScript().text();
  assert.doesNotThrow(() => new vm.Script(js));
  assert.match(js, /const mountChannelCenterTabs=/);
  assert.match(js, /const channelPublicLink=/);
  assert.match(js, /mountChannelCenterTabs\(document\.querySelector\('\.channel-workbench'\)/);
  const src = mountChannelCenterTabs.toString();
  for (const label of ['한눈에 보기', '링크 확인', '채널 연결', '자동게시 설정', '게시 기록', '검색·홍보']) assert.ok(src.includes(label), label);
  assert.match(src, /#ch=/, 'selected tab can be linked');
});

test('super admin sees channel management gathered by site with filters, link checks and per-site links', () => {
  assert.equal(getAdminMenuLabel('promotion-channels', 'ko'), '사이트별 채널관리');
  const src = readFileSync(new URL('../site-channel-boards-admin.js', import.meta.url), 'utf8');
  for (const filter of ['all', 'needs', 'ok', 'links']) assert.match(src, new RegExp(`data-scb-filter="${filter}"`));
  assert.match(src, /'ekodi-church':'\/ekodichurch\/admin\/publishing'/);
  assert.match(src, /채널관리 열기 →/);
  assert.match(src, /channelLinkCheckRows\(\{ connections:null/);
  const worker = readFileSync(new URL('../site-worker.js', import.meta.url), 'utf8');
  assert.match(worker, /'\/channel-center-tabs-ui\.js'/);
});
