// LIVE-STUDIO-FRAME-001: 사이트관리 「방송설정」 틀이 360px에 갇혀 연결 설정이 방송 버튼에 가려지던 문제.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withLiveMenu } from '../site-live-menu.js';
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('every shared 방송설정 · 채널설정 menu asks for the studio frame height', () => {
  const beside = withLiveMenu({ groups: [{ id: 'c', items: [{ key: 'publishing', href: '/ekodibiz/admin/publishing' }] }] }, 'ekodi-biz');
  const alone = withLiveMenu({ groups: [{ id: 'home', items: [{ key: 'home', href: '/ekodibiz/admin' }] }] }, 'ekodi-biz');
  const live = [beside, alone].flatMap(h => h.groups.flatMap(g => g.items)).filter(i => i.key.startsWith('live-'));
  assert.equal(live.length, 3);
  for (const item of live) assert.equal(item.view?.studio, 'wide', item.label);
});
test('hub sizes wide studios to the screen and lets stacked ones follow their content', () => {
  const hub = read('shell/site-admin-hub.js');
  assert.match(hub, /if\(isStudio\(\)\)\{frame\.style\.height=Math\.max\(560,/);
  assert.match(hub, /matchMedia\('\(min-width:901px\)'\)/);
  assert.match(hub, /if\(!isStudio\(\)\)\{/);
});
test('an overfull studio panel scrolls instead of clipping behind the broadcast button', () => {
  const css = read('tenant-live.css');
  assert.match(css, /\.compact-panel\.studio-tabbed\{[^}]*overflow-y:auto\}/);
  assert.match(css, /\.compact-panel\.studio-tabbed \.broadcast-actions\{[^}]*background:#fff;/);
});
