import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withLiveMenu, siteLiveStudioPath } from '../site-live-menu.js';
import { isFirstPartySiteStudioFrame } from '../platform-security-policy.js';

const hub = Object.freeze({ role: 'owner', groups: [{ id: 'site', label: '사이트', items: [{ key: 'home', label: '홈', href: '/mission/admin/?embed=my' }] }] });
const req = (dest = 'iframe', site = 'same-origin') => ({ method: 'GET', headers: new Headers({ 'sec-fetch-dest': dest, 'sec-fetch-site': site }) });
const html = new Headers({ 'Content-Type': 'text/html; charset=utf-8' });

test('사이트관리 adds 방송설정·채널설정 for each registered live site', () => {
  const out = withLiveMenu(hub, 'ekodimission');
  const live = out.groups.find((g) => g.id === 'live');
  assert.deepEqual(live.items.map((i) => [i.label, i.href]), [
    ['방송설정', '/mission/live/?mode=studio&embed=my'],
    ['채널설정', '/mission/live/?mode=studio&embed=my&studioTab=delivery'],
  ]);
  assert.equal(withLiveMenu(out, 'ekodimission'), out, 'never duplicated');
  assert.equal(siteLiveStudioPath('cgma'), '/cgma/live/');
});

test('church keeps its own tabs; unknown sites get nothing', () => {
  assert.equal(withLiveMenu(hub, 'ekodi-church'), hub);
  assert.equal(withLiveMenu(hub, 'unknown-site'), hub);
  assert.equal(withLiveMenu(null, 'ekodimission'), null);
});

test('only same-origin iframe navigations of a registered studio with embed=my may be framed', () => {
  const ok = new URL('https://ekodi.kr/mission/live/?mode=studio&embed=my&studioTab=delivery');
  assert.equal(isFirstPartySiteStudioFrame(ok, req(), html), true);
  assert.equal(isFirstPartySiteStudioFrame(ok, req('document'), html), false);
  assert.equal(isFirstPartySiteStudioFrame(ok, req('iframe', 'cross-site'), html), false);
  assert.equal(isFirstPartySiteStudioFrame(new URL('https://ekodi.kr/mission/live/?mode=studio'), req(), html), false);
  assert.equal(isFirstPartySiteStudioFrame(new URL('https://ekodi.kr/mission/admin/?mode=studio&embed=my'), req(), html), false);
});

test('studio hides site chrome inside the frame and the hub module is wired in', () => {
  const js = readFileSync(new URL('../tenant-live.js', import.meta.url), 'utf8');
  assert.match(js, /const siteStudioEmbed=params\.get\('mode'\)==='studio'&&params\.get\('embed'\)==='my'&&window\.top!==window/);
  assert.match(readFileSync(new URL('../tenant-live.css', import.meta.url), 'utf8'), /\[data-site-studio-embed="true"\] \.live-header/);
  assert.match(readFileSync(new URL('../site-chrome-runtime.js', import.meta.url), 'utf8'), /body\.adminHub = withLiveMenu\(body\.adminHub, body\.subjectKey\)/);
});
