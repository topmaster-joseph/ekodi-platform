import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('private test recording opens in a large centered viewer', () => {
  const js = read('tenant-live.js');
  assert.match(js, /function openRehearsalReview\(video\)/);
  assert.match(js, /playback\.classList\.remove\('hidden'\);openRehearsalReview\(playback\)/);
  assert.match(js, /e\.key==='Escape'/);
  const css = read('tenant-live.css');
  assert.match(css, /\.rehearsal-review\{position:fixed;inset:0/);
  assert.match(css, /max-height:calc\(100dvh - 150px\)/);
  assert.match(read('tenant-live-page.js'), /20261224-site-live-settings/);
});
test('studio uses the church site session and can open the 송출 tab directly', () => {
  const js = read('tenant-live.js');
  assert.match(js, /function siteSessionToken\(\)/);
  assert.match(js, /sessionStorage\.getItem\('ekodi-auth-token'\)\|\|siteSessionToken\(\)/);
  assert.match(js, /\{delivery:'송출',worship:'예배',chat:'채팅'\}\[new URLSearchParams\(location\.search\)\.get\('studioTab'\)/);
});
