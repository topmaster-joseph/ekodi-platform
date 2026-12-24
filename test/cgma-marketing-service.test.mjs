// 상인회 마케팅 AI(CGMA-MARKETING-TIERS-001): 등급·기능 스위치·월 횟수·권한.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { AI_DAILY_TOTAL, FEATURES, defaultFeatures, handleCgmaMarketing, normalizeFeatures } from '../cgma-marketing-service.js';
import { proxyCanonicalMarketing } from '../marketing-canonical-projection.js';
import { CGMA_MARKETING_PUBLIC_SCRIPT } from '../cgma-marketing-public-script.js';

const BASE = '/api/control/storage/google', STORE = '11111111-2222-4333-8444-555555555555';
function d1() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`CREATE TABLE service_subscriptions(subject_type TEXT,subject_key TEXT,site TEXT,plan_id TEXT,status TEXT)`);
  const prepare = text => { const make = args => ({ bind:(...a) => make(a), run:async () => ({ meta:{ changes:Number(sql.prepare(text).run(...args).changes) } }), first:async () => sql.prepare(text).get(...args) || null, all:async () => ({ results:sql.prepare(text).all(...args) }) }); return make([]); };
  return { sql, prepare, batch:async list => { for (const s of list) await s.run(); } };
}
function setup({ ai } = {}) {
  const DB = d1(), env = { DB, ...(ai ? { AI:{ run:ai } } : {}) };
  const who = { chair:{ officer:true, approver:true }, officer:{ officer:true, approver:false }, member:{ officer:false }, premium:null, visitor:null };
  const deps = { base:BASE, json:(d, s = 200) => Response.json(d, { status:s }), now:() => new Date('2026-12-24T15:30:00Z'),
    session:async request => { const id = (request.headers.get('authorization') || '').slice(7); return who[id] ? { session:{ email:id + '@example.org', ...who[id] } } : { response:Response.json({ error:'x' }, { status:id ? 403 : 401 }) }; },
    supabaseJson:async (path, token) => { if (token === 'expired') throw Object.assign(new Error('x'), { status:401 }); return path.includes('rpc') ? (token === 'premium' ? [{ store_id:STORE, workspace_key:`store:${STORE}` }] : []) : { id:token }; } };
  const call = async (path, { as, body, method, ip = '1.1.1.1' } = {}) => { const r = await handleCgmaMarketing(new Request('https://ekodi.kr' + BASE + '/cgma-marketing' + path, { method:method || (body ? 'POST' : 'GET'), headers:{ 'cf-connecting-ip':ip, ...(as ? { authorization:'Bearer ' + as } : {}) }, body:body ? JSON.stringify(body) : undefined }), env, deps); return { status:r.status, ...(await r.json()) }; };
  const open = async (patch = f => f) => { const s = await call('/settings', { as:'chair' }); return call('/settings', { as:'chair', method:'PUT', body:{ version:s.version, enabled:true, features:patch(s.features) } }); };
  return { DB, call, open };
}
const post = (mode, extra = {}) => ({ mode, kind:mode === 'association' ? 'coupon' : 'caption', tone:'warm', name:'청계 가게', focus:'겨울 할인', ...extra });

test('처음에는 닫혀 있고 아무 기능도 열리지 않는다', async () => {
  const { call } = setup();
  assert.deepEqual(await call('/public'), { status:200, ok:true, enabled:false, tiers:[], features:[] });
  assert.equal((await call('/me', { as:'member' })).enabled, false);
  assert.equal((await call('/draft', { as:'member', body:post('template') })).code, 'CGMA_MARKETING_OFF');
});

test('설정은 임원만 보고 회장만 바꾼다, 이력이 남고 먼저 바뀐 설정은 덮어쓰지 않는다', async () => {
  const { call, open } = setup();
  assert.equal((await call('/settings')).status, 401);
  assert.equal((await call('/settings', { as:'member' })).status, 403);
  const seen = await call('/settings', { as:'officer' });
  assert.equal(seen.canEdit, false); assert.equal(seen.enabled, false);
  assert.equal((await call('/settings', { as:'officer', method:'PUT', body:{ version:0, enabled:true, features:{} } })).status, 403);
  const saved = await open();
  assert.equal(saved.enabled, true); assert.match(saved.events[0].detail, /전체 켬/); assert.equal(saved.events[0].actor, 'chair@example.org');
  assert.equal((await call('/settings', { as:'chair', method:'PUT', body:{ version:0, enabled:false, features:{} } })).code, 'CGMA_MARKETING_STALE');
});

test('비회원은 월 3회, 정회원은 문장 틀 제한 없음, 비회원 AI는 켤 수 없다', async () => {
  const { call, open } = setup({ ai:async () => ({ response:'글' }) });
  await open(f => ({ ...f, ai:{ ...f.ai, guest:{ on:true, limit:99 } } }));
  for (const left of [2, 1, 0]) assert.equal((await call('/draft', { body:post('template') })).features[0].left, left);
  assert.equal((await call('/draft', { body:post('template') })).code, 'CGMA_MARKETING_LIMIT');
  assert.equal((await call('/draft', { body:post('template'), ip:'2.2.2.2' })).status, 200);
  assert.equal((await call('/draft', { body:post('ai'), ip:'2.2.2.2' })).code, 'CGMA_MARKETING_NOT_ALLOWED');
  assert.equal((await call('/me', { as:'visitor' })).tier, 'guest');
  assert.equal((await call('/me', { as:'expired' })).status, 401);
  for (let i = 0; i < 5; i++) assert.equal((await call('/draft', { as:'member', body:post('template') })).status, 200);
  assert.match((await call('/draft', { as:'member', body:post('association') })).text, /사용 기간/);
});

test('끈 기능은 서버가 거절하고 화면 목록에서도 빠진다', async () => {
  const { call, open } = setup();
  await open(f => ({ ...f, association:{ ...f.association, member:{ on:false, limit:0 } } }));
  assert.ok(!(await call('/me', { as:'member' })).features.some(f => f.key === 'association'));
  assert.equal((await call('/draft', { as:'member', body:post('association') })).code, 'CGMA_MARKETING_NOT_ALLOWED');
});

test('고급구독은 본인 가게 구독이 이용 중일 때만', async () => {
  const { DB, call, open } = setup(); await open();
  DB.sql.prepare('INSERT INTO service_subscriptions VALUES(?,?,?,?,?)').run('store', STORE, 'marketing', 'plus', 'active');
  assert.equal((await call('/me', { as:'premium' })).tier, 'premium');
  DB.sql.exec(`UPDATE service_subscriptions SET status='past_due'`);
  assert.equal((await call('/me', { as:'premium' })).tier, 'guest');
});

test('AI: 정회원 월 10회, 실패하면 횟수를 돌려준다, 전체 하루 한도', async () => {
  let broken = true, n = 0;
  const { DB, call, open } = setup({ ai:async () => { n++; if (broken) throw new Error('down'); return { response:'완성 글' }; } });
  await open();
  assert.equal((await call('/draft', { as:'member', body:post('ai') })).code, 'CGMA_MARKETING_AI_FAILED');
  assert.equal((await call('/me', { as:'member' })).features.find(f => f.key === 'ai').left, 10);
  broken = false;
  for (let i = 0; i < 10; i++) assert.equal((await call('/draft', { as:'member', body:post('ai') })).text, '완성 글');
  assert.equal((await call('/draft', { as:'member', body:post('ai') })).code, 'CGMA_MARKETING_LIMIT');
  assert.equal(n, 11);
  DB.sql.prepare(`UPDATE cgma_marketing_usage SET used=? WHERE subject='all'`).run(AI_DAILY_TOTAL);
  assert.equal((await call('/draft', { as:'chair', body:post('ai') })).code, 'CGMA_MARKETING_AI_DAILY');
  assert.equal((await call('/me', { as:'chair' })).features.find(f => f.key === 'ai').left, 10);
  assert.equal(n, 11, '한도를 넘으면 AI를 부르지 않는다');
});

test('메일·접속 주소는 저장하지 않고, 입력 확인', async () => {
  const { DB, call, open } = setup(); await open();
  await call('/draft', { body:post('template'), ip:'9.8.7.6' }); await call('/draft', { as:'member', body:post('template') });
  assert.doesNotMatch(JSON.stringify(DB.sql.prepare('SELECT * FROM cgma_marketing_usage').all()), /9\.8\.7\.6|member@|user:/);
  assert.equal((await call('/draft', { as:'member', body:post('template', { focus:' ' }) })).status, 400);
  assert.equal((await call('/draft', { as:'member', body:post('publish') })).status, 400);
  assert.deepEqual(normalizeFeatures({ template:{ guest:{ on:false, limit:-1 } }, x:1 }).template.guest, { on:false, limit:3 });
  assert.equal(Object.keys(defaultFeatures()).length, FEATURES.length);
});

test('/cgma/marketing: 안내 화면에 서비스 스크립트를 더하고 다른 가게 화면은 그대로', async () => {
  const page = async () => new Response('<html><body><main>x</main></body></html>', { headers:{ 'content-type':'text/html' } });
  assert.match(await (await proxyCanonicalMarketing(new Request('https://ekodi.kr/cgma/marketing'), page)).text(), /<script src="\/cgma\/marketing\/service\.js" defer>/);
  assert.doesNotMatch(await (await proxyCanonicalMarketing(new Request('https://ekodi.kr/jadam/marketing'), page)).text(), /service\.js/);
  const js = await proxyCanonicalMarketing(new Request('https://ekodi.kr/cgma/marketing/service.js'), page);
  assert.match(js.headers.get('content-type'), /javascript/); assert.equal(js.headers.get('x-ekodi-route'), 'marketing-canonical-projection');
  assert.doesNotThrow(() => new Function(CGMA_MARKETING_PUBLIC_SCRIPT)); assert.doesNotMatch(CGMA_MARKETING_PUBLIC_SCRIPT, /innerHTML/);
});
