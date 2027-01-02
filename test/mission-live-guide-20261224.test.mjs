// LIVE-GUIDE-MISSION-001 · LIVE-GUIDE-CURSOR-001 (2026-12-24 소유자 지시):
// 에코디선교회 토요모임도 교회 주일모임처럼 라이브에 순서지·PPT·나눔원고를 붙이고(진행자 따라가기),
// 방송 화면에 PPT·순서지를 겹쳐 내보낸다. 진행 위치(커서)는 서버가 방 진행자만 바꾸게 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { tenantLivePage } from '../tenant-live-page.js';
import { realtimeTenant } from '../realtime-tenant-registry.js';
import { handleRealtimeControl } from '../realtime-control.js';

const live = readFileSync(new URL('../tenant-live.js', import.meta.url), 'utf8');
const pick = (src, name) => { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1); };
const ctx = {}; vm.createContext(ctx); vm.runInContext(pick(live, 'missionGuidePacket') + ';this.missionGuidePacket=missionGuidePacket;', ctx);
const row = { service_date: '2026-12-26', service_time: '11:00', scripture: '요한일서 4:14-21', title: '온전한 사랑이 두려움을 내쫓나니', preacher: '정찬균 목사',
  songs: '여는찬양: 새찬송가 115장 기쁘다 구주 오셨네\n결단찬양: 새찬송가 304장 그 크신 하나님의 사랑', prayer: '사랑이신 하나님 … 아멘.', notice: '안내',
  sermon: { sections: [{ title: '본문 요약(원문 인용 아님)', paras: ['요약'] }, { title: '하브루타 질문', paras: ['질문 하나', '', '질문 둘'] }] } };

test('토요모임 행 → 라이브 순서지(기본 순서)·PPT·나눔원고', () => {
  const p = JSON.parse(JSON.stringify(ctx.missionGuidePacket(row)));
  assert.deepEqual(p.steps.map(s => s[0]), ['여는찬양', '말씀 읽기', '하브루타 나눔', '결단찬양', '마침기도']);
  assert.equal(p.steps[0][1], '새찬송가 115장 기쁘다 구주 오셨네');
  assert.equal(p.steps[2][1], '「온전한 사랑이 두려움을 내쫓나니」 · 정찬균 목사');
  assert.deepEqual(p.slides.map(s => s.title), ['에코디선교회 토요모임', '여는찬양', '말씀 읽기', '하브루타 나눔', '하브루타 나눔 · 질문 1', '하브루타 나눔 · 질문 2', '결단찬양', '마침기도', '모임 소식']);
  assert.ok(p.slides.every(s => s.kicker === 'EKODI MISSION'));
  assert.deepEqual(p.script.map(s => s.title), ['본문 요약(원문 인용 아님)', '하브루타 질문']);
  const empty = ctx.missionGuidePacket({ service_date: '2027-01-02' });
  assert.equal(empty.steps[1][1], '공통본문 확인필요'); assert.equal(empty.steps[0][1], '곡 미정'); assert.equal(empty.script.length, 0);
});

test('선교회 라이브 화면: 안내(순서지·PPT·나눔원고)·진행 제어·방송 겹치기 소스, 교회는 나눔원고 탭 없음', () => {
  const mission = realtimeTenant('ekodimission'); assert.ok(mission);
  return Promise.all([tenantLivePage(mission).text(), tenantLivePage({ ...realtimeTenant('ekodichurch'), path: '/live/church/' }).text()]).then(([html, church]) => {
    for (const id of ['churchLiveGuide', 'churchGuideOrderList', 'churchGuideSlidesTab', 'churchGuideScriptTab', 'churchGuideScriptBody', 'churchHostGuide', 'churchHostNext', 'slidesOverlaySource', 'orderOverlaySource']) assert.match(html, new RegExp(`id="${id}"`), id);
    assert.match(html, /토요모임 진행 안내/); assert.match(html, /선교회 모임준비실 · 순서지 검토·공개/);
    assert.match(html, /href="\/tenant-live-church\.css"/); assert.doesNotMatch(html, /교회 마이페이지 · 예배자료/);
    assert.match(html, /tenant-live\.js\?v=20261231-plain/);
    assert.doesNotMatch(church, /churchGuideScriptTab/); assert.match(church, /id="slidesOverlaySource"/);
  });
});

test('라이브 스크립트: 선교회 경로에서만 토요모임 공개 행을 읽고, 방송 겹치기는 안내의 현재 장을 그린다', () => {
  assert.match(live, /const MISSION=TENANT==='ekodimission'&&/);
  assert.match(live, /service_type:'eq\.saturday',is_published:'eq\.true'/);
  assert.match(live, /dispatchEvent\(new CustomEvent\('ekodi:live:guide'/);
  assert.match(live, /function drawGuideOverlay\(ctx,overlay,w,h\)/);
  assert.match(live, /if\(info\.tenant!==TENANT/);
});

test('끝에 / 가 없는 선교회 라이브 주소에서도 안내가 시작된다', () => {
  const re = new RegExp(live.match(/const MISSION=TENANT==='ekodimission'&&\/(.+?)\/\.test\(location\.pathname\)/)[1]);
  for (const path of ['/mission/live', '/mission/live/', '/ekodimission/live', '/ekodimission/live/']) assert.ok(re.test(path), path);
  for (const path of ['/mission/lives', '/mission', '/x/mission/live']) assert.ok(!re.test(path), path);
});

test('나눔원고 핵심 이미지: 본문 요약 다음 자리는 교회의 표시 도구로만 정하고, 본문이 다르면 붙이지 않는다', () => {
  assert.match(live, /tag\.src='\/ekodichurch\/worship\/key-images\.js\?v=/);
  assert.match(live, /place\(box,'h4',\{date,service:'saturday',passage:scripture\}\)\.catch/);
  assert.match(live, /scripture=String\(pick\.scripture\|\|''\)/);
});

// ── 진행 위치(커서) API ──
function fakeDb(room) {
  const cursors = new Map();
  return { cursors, prepare(sql) { let args = []; return { bind(...a) { args = a; return this; },
    async first() { if (/FROM realtime_rooms WHERE id=\?/.test(sql)) return args[0] === room.id ? room : null; if (/FROM realtime_presentation_cursors/.test(sql)) return cursors.get(args[0]) || null; return null; },
    async run() { if (/INSERT INTO realtime_presentation_cursors/.test(sql)) { const [room_id, tenant_id, deck_id, slide_index, updated_by, updated_at] = args; const prev = cursors.get(room_id); cursors.set(room_id, { room_id, tenant_id, deck_id, slide_index, revision: (prev?.revision || 0) + 1, updated_by, updated_at }); } return { success: true }; },
    async all() { return { results: [] }; } }; } };
}
const call = (env, method, body) => handleRealtimeControl(new Request('https://ekodi.kr/api/realtime/rooms/room_abc/presentation', { method, headers: { 'content-type': 'application/json', origin: 'https://ekodi.kr' }, body: body ? JSON.stringify(body) : undefined }), env);

test('커서 API: 시청자는 읽기, 로그인 없는 변경은 거절, 방송 중이 아니면 거절', async () => {
  const room = { id: 'room_abc', tenant_id: 'ekodimission', owner_user_id: 'u1', status: 'live', anonymous_viewers_enabled: 1 };
  const env = { DB: fakeDb(room) };
  const read = await call(env, 'GET');
  assert.equal(read.status, 200); assert.equal((await read.json()).presentation, null);
  env.DB.cursors.set('room_abc', { room_id: 'room_abc', deck_id: 'saturday-2026-12-26', slide_index: 3, revision: 2, updated_at: 't' });
  assert.deepEqual((await (await call(env, 'GET')).json()).presentation, { deckId: 'saturday-2026-12-26', index: 3, revision: 2, updatedAt: 't' });
  const anon = await call(env, 'PUT', { deckId: 'saturday-2026-12-26', index: 4 });
  assert.equal(anon.status, 401);
  room.status = 'ended';
  assert.equal((await call(env, 'PUT', { deckId: 'saturday-2026-12-26', index: 4 })).status, 409);
  assert.equal((await call(env, 'DELETE')).status, 405);
});

// LIVE-WORSHIP-LAYOUT-001 (2026-12-28 소유자 지시): 예배 배치 — 왼쪽 2/3 순서·말씀·악보, 오른쪽 위 제목, 오른쪽 아래 인도자 카메라.
test('worship layout composes left two-thirds guide, right-top title and right-bottom camera by default', async () => {
  const {readFile} = await import('node:fs/promises');
  const js = await readFile(new URL('../tenant-live.js', import.meta.url), 'utf8');
  const page = await readFile(new URL('../tenant-live-page.js', import.meta.url), 'utf8');
  assert.match(js, /function drawWorshipLayout\(ctx,w,h,camera,screen=null\)/);
  assert.match(js, /LAYOUT_SHARE=\{text:2\/3,half:1\/2,video:1\/3\}/);
  assert.match(js, /drawCameraCard\(ctx,camera,rightX,cy,rightW,ch,unit\)/);
  assert.match(js, /if\(worshipLayoutActive\(\)\)\{dropLayoutOwned/);
  assert.match(js, /image:typeof slide\?\.image==='string'\?slide\.image:''/);
  assert.match(js, /if\(\$\('worshipLayoutSource'\)\)\{state\.worshipLayout=true;/);
  assert.match(page, /id="worshipLayoutSource"[^>]*><b>예배 배치<\/b>/);
});
