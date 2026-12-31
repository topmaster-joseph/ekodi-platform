// LIVE-PROGRAM-BIZ-001 (2026-12-31 소유자 지시): 에코디비즈 방송설정을 교회처럼 맞춤형으로.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanProgram } from '../live-relay-policy.js';
import { tenantLivePage } from '../tenant-live-page.js';
import { realtimeTenant } from '../realtime-tenant-registry.js';
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const js = read('tenant-live.js'), page = id => tenantLivePage(realtimeTenant(id)).text();

test('에코디비즈 방송 종류는 모두 저장할 수 있고 기본 문구가 있다', () => {
  const types = [...js.match(/BIZ_TYPES=\[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.equal(types.length, 7);
  const texts = js.slice(js.indexOf('if(BIZ)Object.assign(DEFAULT_TEXT'), js.indexOf("const CACHE='ekodi-live-schedule-v1'"));
  for (const type of types) {
    assert.equal(cleanProgram({ activity: type, layout: 'half' }).ok, true, type);
    if (type !== 'live') assert.match(texts, new RegExp(`(?:'${type}'|\\b${type}):'`), type);
  }
  assert.doesNotMatch(texts, /[\d,]+\s*원/, '바뀔 수 있는 요금은 기본 문구에 적지 않는다');
  assert.doesNotMatch(texts, /예배|기도|말씀/);
});
test('에코디비즈 화면에는 사업용 선택·진행·내용이 있고 예배 자료는 없다', async () => {
  const html = await page('ekodi-biz');
  for (const id of ['programSelect', 'programLayoutSelect', 'programPages', 'programText', 'worshipLayoutSource', 'testLiveButton']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /내용 크게/); assert.match(html, /안내 배치/);
  assert.doesNotMatch(html, /churchLiveGuide|churchHostGuide|예배 배치|말씀·순서/);
});
test('교회·선교회와 다른 사이트의 화면 구성은 그대로다', async () => {
  for (const id of ['ekodi-church', 'ekodimission']) { const html = await page(id); assert.doesNotMatch(html, /programPages|안내 배치/); }
  assert.doesNotMatch(await page('cgma'), /programPicker|programPages/);
  assert.match(js, /BIZ\?'에코디비즈':MISSION\?'에코디선교회':'에코디교회'/);
});
test('마이페이지 안의 방송 준비실에서만 카메라·마이크를 이 사이트에 허용한다', () => {
  const router = read('platform-router-entry-worker.js');
  assert.match(router, /searchParams\.get\('view'\)==='my'\)routed\.headers\.set\('permissions-policy','camera=\(self\), microphone=\(self\), display-capture=\(self\), geolocation=\(\)'\)/);
  assert.match(read('ekodibiz-worker.js'), /'permissions-policy': 'camera=\(\), microphone=\(\)/, '공개 첫 화면은 계속 막는다');
});
