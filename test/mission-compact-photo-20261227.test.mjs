// MISSION-COMPACT-PHOTO-001 · 2026-12-27 소유자 지시: 불필요한 중복 링크 삭제, 줄간격 최소화, 실제 사진.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../space-worker.js';

const read = (path) => readFile(new URL('../' + path, import.meta.url));
const env = { ASSETS: { fetch: async (request) => new Response(await read('space' + new URL(request.url).pathname)) } };
const page = async (path) => { const r = await worker.fetch(new Request('https://ekodi.kr' + path), env, {}); assert.equal(r.status, 200, path); return r.text(); };

test('함께하기·협력·소식은 짧은 본문과 실제 사진으로 바로 보인다', async () => {
  for (const path of ['participate', 'partners', 'stories']) {
    const html = await page('/ekodimission/' + path), main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    assert.match(main, /<figure class="mission-photo"><img src="\/volunteer\/assets\/coal-2026\/\d+\.jpg" alt="[^"]+"/, path);
    assert.doesNotMatch(main, /class="(?:back|eyebrow|sub-hero|callout)/, path);
    const links = [...main.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(links).size, links.length, path + ': 같은 링크를 두 번 두지 않는다');
  }
});

test('문의는 안내 화면을 거치지 않고 그 자리에서 접수한다', async () => {
  const html = await page('/ekodimission/contact'), script = String(await read('space/ekodimission.js'));
  assert.match(html, /<form[^>]*data-mission-contact/);
  assert.doesNotMatch(html, /\/mail\/contact|공통 문의|COMMON CONTACT/);
  assert.match(script, /fetch\('\/api\/mail\/contact'/);
  assert.match(script, /문의가 정상 접수되었습니다/);
});

test('공통 셸이 덧씌워지는 화면도 선교회 머리글 배치와 색을 유지한다', async () => {
  assert.match(await page('/ekodimission/activities'), /<html[^>]*data-ekodi-header-standard="off"/);
  assert.match(String(await read('space/ekodimission-shell.css')), /:root\[data-ekodi-service="mission"\]\{--accent:#315c46!important\}/);
});

test('탭 줄은 머리글 바로 아래에 고정되고 토요모임은 세 갈래로 나뉜다', async () => {
  const [css, trip, shell, home] = await Promise.all(['space/ekodimission.css', 'space/ekodimission-mission-trip.css', 'space/ekodimission-shell.js', 'space/ekodimission.page'].map(async (p) => String(await read(p))));
  assert.match(css, /\.mission-content-tabs:not\(#_\)\{position:sticky;top:var\(--mission-sticky-top,0px\)/);
  assert.match(trip, /\.mt-tabs\{position:sticky;top:var\(--mission-sticky-top,0px\)/);
  assert.match(shell, /setProperty\('--mission-sticky-top'/);
  for (const key of ['attend', 'guide', 'list']) {
    assert.equal(home.split('data-mission-subtab="' + key + '"').length, 2);
    assert.equal(home.split('data-mission-subtab-panel="' + key + '"').length, 2);
  }
});

test('선교여행 참가신청만 로그인 없이 받고 이름·연락처·동의는 필수다', async () => {
  const { routeMissionTripApi } = await import('../mission-trip-route.js');
  const calls = [];
  const env = { DATA_ENABLED: 'true', SUPABASE_URL: 'https://x.test', SUPABASE_PUBLISHABLE_KEY: 'k' };
  const send = async (body, headers = {}) => (await routeMissionTripApi(new Request('https://ekodi.kr/ekodimission/api/mission-trip/2027-fukuoka', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://ekodi.kr', ...headers }, body: JSON.stringify(body) }), env, '/ekodimission/api/mission-trip/2027-fukuoka',
    { json: (data, status) => Response.json(data, { status }) }, { fetchImpl: async (url, init) => { calls.push([url, init]); return Response.json({ ok: true, guest: true }); } })).status;
  const form = { name: '박비회', phone: '010-7777-8888', consent: true };
  assert.equal(await send({ action: 'apply', form: { ...form, name: '' } }), 400);
  assert.equal(await send({ action: 'apply', form: { ...form, phone: '' } }), 400);
  assert.equal(await send({ action: 'apply', form: { ...form, consent: false } }), 400);
  assert.equal(await send({ action: 'apply', cancel: true }), 401);
  for (const action of ['me', 'post', 'vote', 'interest', 'admin_state', 'admin_application']) assert.equal(await send({ action, form }), 401, action);
  assert.equal(await send({ action: 'apply', form }, { authorization: 'Bearer short' }), 401);
  assert.equal(await send({ action: 'apply', form }, { origin: 'https://evil.example' }), 403);
  assert.equal(await send({ action: 'apply', form: { ...form, website: 'spam' } }), 200);
  assert.equal(calls.length, 0, '거절되거나 걸러진 요청은 저장소에 닿지 않는다');
  assert.equal(await send({ action: 'apply', form }), 200);
  assert.match(calls[0][0], /rpc\/mission_trip_guest_apply$/);
  assert.equal(calls[0][1].headers.authorization, undefined);
});
