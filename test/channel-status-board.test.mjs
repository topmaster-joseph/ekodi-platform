import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { channelStatusRows, channelStatusBoardHtml, bindChannelStatusBoard } from '../channel-status-board-ui.js';

test('board functions are self-contained for toString injection', () => {
  for (const fn of [channelStatusRows, channelStatusBoardHtml, bindChannelStatusBoard]) assert.doesNotThrow(() => new Function(`return ${fn.toString()}`)());
});

test('rows show per-channel state with failing and off first', () => {
  const now = Date.now();
  const rows = channelStatusRows({ now, publishChannels:[
    { id:1, provider:'youtube', status:'active', config_json:'{}' },
    { id:2, provider:'instagram', status:'paused', config_json:'{"autoPublishEnabled":false}' },
    { id:3, provider:'facebook', status:'active', config_json:'{}' }],
    jobs:[{ channel_id:1, status:'published', published_at:new Date(now).toISOString() }, { channel_id:3, status:'failed', updated_at:new Date(now).toISOString() }] });
  assert.deepEqual(rows.map(r => [r.id, r.state]), [[3,'failing'],[2,'off'],[1,'on']]);
  const html = channelStatusBoardHtml({ rows, siteLabel:'에코디교회', siteKey:'ekodi-church' });
  assert.match(html, /채널별 자동화 현황판/);
  assert.match(html, /data-csb-toggle="2"/);
  assert.doesNotMatch(html, /token|credential/i);
});

test('admin toggles are remembered as manual so auto-enable respects them', () => {
  const src = readFileSync(new URL('../marketing-publishing-worker.js', import.meta.url), 'utf8');
  assert.match(src, /next=\{\.\.\.existing,\.\.\.control,autoPublishSource:'manual'\}/);
  assert.match(src, /'\/v1\/admin\/channel-sites'[\s\S]{0,200}SUPER_ADMIN_REQUIRED/);
});

test('site admin and super admin use the same board component', () => {
  const ws = readFileSync(new URL('../workspace-admin-page.js', import.meta.url), 'utf8');
  const sa = readFileSync(new URL('../site-channel-boards-admin.js', import.meta.url), 'utf8');
  assert.match(ws, /channelStatusBoardHtml\(\{rows:channelStatusRows/);
  assert.match(sa, /from '\.\/channel-status-board-ui\.js'/);
});
