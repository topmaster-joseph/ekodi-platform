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
  assert.match(read('tenant-live-page.js'), /20261225-site-session-refresh/);
});
test('studio uses the church site session and can open the 송출 tab directly', () => {
  const js = read('tenant-live.js');
  assert.match(js, /function siteSessionToken\(\)/);
  assert.match(js, /sessionStorage\.getItem\('ekodi-auth-token'\)\|\|siteSessionToken\(\)/);
  assert.match(js, /\{delivery:'송출',worship:'예배',chat:'채팅'\}\[new URLSearchParams\(location\.search\)\.get\('studioTab'\)/);
});
test('2026-12-25: expired My Page session is refreshed before 방송설정 asks to log in', () => {
  const js = read('tenant-live.js');
  assert.match(js, /async function siteSessionRefresh\(\)/);
  assert.match(js, /window\.parent\.ekodiChurchToken/);
  assert.match(js, /const current=token\(\)\|\|await siteSessionRefresh\(\)/);
  assert.match(js, /if\(!\(await ensureFreshToken\(\)\)\)\{renderExternalDestinations\(\[\]\)/);
  assert.match(js, /async function verifyHostAccess\(\)\{\n  if\(!\(await ensureFreshToken\(\)\)\)\{/);
});
