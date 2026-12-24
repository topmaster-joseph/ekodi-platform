import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withLiveMenu, siteLiveStudioPath, siteLiveDeliveryPaths } from '../site-live-menu.js';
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

test('CHANNEL-CENTER-UNIFIED-001: channel settings live only in 채널관리, with 방송설정 right beside it', () => {
  const withCenter = { groups: [{ id: 'communication', label: '소통 · 홍보', items: [{ key: 'publishing', label: '채널관리', href: '/ekodimission/admin/publishing?embed=my' }, { key: 'mail', label: '메일', href: '/x' }] }] };
  const out = withLiveMenu(withCenter, 'ekodimission');
  assert.deepEqual(out.groups.map((g) => g.items.map((i) => i.key)), [['publishing', 'live-broadcast', 'mail']]);
  assert.equal(withLiveMenu(out, 'ekodimission'), out);
  const paths = siteLiveDeliveryPaths();
  assert.equal(paths.ekodimission, '/mission/live/?mode=studio&embed=my&studioTab=delivery');
  assert.equal(paths['ekodi-church'], '/live/church/?mode=studio&embed=church-mypage&studioTab=delivery');
  for (const [key, src] of Object.entries(paths)) if (key !== 'ekodi-church' && key !== 'ekodichurch') assert.equal(isFirstPartySiteStudioFrame(new URL(src, 'https://ekodi.kr'), req(), html), true, key);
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
