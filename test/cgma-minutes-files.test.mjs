// CGMA-MINUTES-EVIDENCE-001 (2026-12-28 회장 지시): 상인회 회의록에 증빙 영수증·회의 사진 첨부와 공유.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleCgmaMinutes, memberPhotos } from '../cgma-minutes-api.js';
import { routeCgmaMy } from '../cgma-my-route.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
function d1() {
  const sql = new DatabaseSync(':memory:');
  const stmt = (source, args = []) => ({
    bind:(...values) => stmt(source, values),
    async run() { const x = sql.prepare(source).run(...args); return { success:true, meta:{ changes:Number(x.changes || 0) } }; },
    async first() { return sql.prepare(source).get(...args) || null; },
    async all() { return { results:sql.prepare(source).all(...args) }; },
  });
  return { sql, prepare:source => stmt(source), async batch(list) { const out = []; for (const s of list) out.push(await s.run()); return out; } };
}
function r2() { const store = new Map(); return { store, put:async (k, v) => { store.set(k, new Uint8Array(v)); }, get:async k => (store.has(k) ? { body:store.get(k) } : null), delete:async k => { store.delete(k); } }; }
const SESSIONS = { chair:{ email:'chair@x.kr', officer:true, approver:true }, officer:{ email:'officer@x.kr', officer:true, approver:false }, member:{ email:'member@x.kr', officer:false, approver:false } };
function setup(withBucket = true) {
  const env = { DB:d1(), ...(withBucket ? { R2_BUCKET:r2() } : {}) };
  let clock = null;
  const call = async (who, method, path, body) => {
    const image = body instanceof Uint8Array;
    const response = await handleCgmaMinutes(new Request(`https://ekodi.kr/s/cgma-minutes${path}`, { method, headers:{ 'content-type':image ? 'image/jpeg' : 'application/json' }, body:body ? (image ? body : JSON.stringify(body)) : undefined }), env, {
      base:'/s', json:(data, status = 200) => Response.json(data, { status }), now:() => clock || new Date().toISOString(),
      session:async () => (SESSIONS[who] ? { session:SESSIONS[who] } : { response:Response.json({}, { status:401 }) }),
    });
    const type = response.headers.get('content-type') || '';
    return { status:response.status, type, headers:response.headers, data:type.includes('json') ? await response.json() : new Uint8Array(await response.arrayBuffer()) };
  };
  return { env, call, at:value => { clock = value; } };
}
const doc = { meetingDate:'2026-12-28', kind:'임원회의', title:'임원회의', decisions:[{ text:'매월 넷째 월요일', status:'agreed' }] };
const create = async (t, extra = {}) => (await t.call('officer', 'POST', '', { ...doc, ...extra })).data.item;
const approve = (t, item) => t.call('chair', 'POST', `/${item.id}/approve`, { version:item.version, revision:item.revision });

test('임원은 영수증과 사진을 올리고 다른 임원도 함께 본다', async () => {
  const t = setup(), item = await create(t);
  const up = await t.call('officer', 'POST', `/${item.id}/files/receipt`, JPG);
  assert.equal(up.status, 201, JSON.stringify(up.data)); assert.equal(up.data.items.length, 1);
  assert.equal((await t.call('chair', 'POST', `/${item.id}/files/photo`, JPG)).status, 201);
  const { files } = (await t.call('chair', 'GET', `/${item.id}/files`)).data;
  assert.equal(files.receipt.length, 1); assert.equal(files.photo.length, 1);
  const seen = await t.call('chair', 'GET', `/${item.id}/files/receipt/${files.receipt[0].id}`);
  assert.equal(seen.type, 'image/jpeg'); assert.deepEqual(seen.data, JPG);
  assert.match(seen.headers.get('cache-control'), /no-store/);
  assert.equal((await t.call('chair', 'GET', `/${item.id}/files/photo/${files.receipt[0].id}`)).status, 404, '종류가 다르면 열리지 않는다');
  assert.equal((await t.call('chair', 'GET', '')).data.items[0].version, item.version, '첨부는 회의록 버전을 바꾸지 않아 작성 중인 글이 충돌하지 않는다');
});

test('정회원·비로그인은 첨부 목록·영수증·올리기에 접근할 수 없다', async () => {
  const t = setup(), item = await create(t, { sharePhotos:true });
  const rec = (await t.call('officer', 'POST', `/${item.id}/files/receipt`, JPG)).data.items[0];
  await approve(t, item);
  for (const [who, status] of [['member', 403], [null, 401]]) {
    assert.equal((await t.call(who, 'GET', `/${item.id}/files`)).status, status);
    assert.equal((await t.call(who, 'GET', `/${item.id}/files/receipt/${rec.id}`)).status, status);
    assert.equal((await t.call(who, 'POST', `/${item.id}/files/photo`, JPG)).status, status);
    assert.equal((await t.call(who, 'DELETE', `/${item.id}/files/receipt/${rec.id}`)).status, status);
  }
  assert.equal((await t.call('member', 'GET', `/${item.id}/photos/${rec.id}`)).status, 404, '영수증은 사진 주소로도 열리지 않는다');
  assert.doesNotMatch(JSON.stringify((await t.call('member', 'GET', '/published')).data), new RegExp(rec.id));
});

test('사진은 「사진 공개」로 승인됐을 때, 승인 전에 올린 것만 정회원에게 보인다', async () => {
  const t = setup(), closed = await create(t), open = await create(t, { sharePhotos:true });
  const hidden = (await t.call('officer', 'POST', `/${closed.id}/files/photo`, JPG)).data.items[0];
  const photo = (await t.call('officer', 'POST', `/${open.id}/files/photo`, JPG)).data.items[0];
  assert.equal((await t.call('member', 'GET', `/${open.id}/photos/${photo.id}`)).status, 404, '승인 전');
  t.at(new Date(Date.now() + 5).toISOString()); await approve(t, closed); await approve(t, open); t.at(null);
  await new Promise(done => setTimeout(done, 12));
  const late = (await t.call('officer', 'POST', `/${open.id}/files/photo`, JPG)).data.items.at(-1);
  const items = (await t.call('member', 'GET', '/published')).data.items;
  assert.deepEqual(items.find(i => i.id === open.id).photos.map(p => p.id), [photo.id]);
  assert.deepEqual(items.find(i => i.id === closed.id).photos, []);
  assert.equal((await t.call('member', 'GET', `/${open.id}/photos/${photo.id}`)).status, 200);
  assert.equal((await t.call('member', 'GET', `/${open.id}/photos/${late.id}`)).status, 404);
  assert.equal((await t.call('member', 'GET', `/${closed.id}/photos/${hidden.id}`)).status, 404);
  assert.deepEqual(memberPhotos({ approved_json:null }, [{ id:'x', uploadedAt:'' }]), []);
});

test('삭제 권한과 잘못된 입력', async () => {
  const t = setup(), item = await create(t), path = `/${item.id}/files/receipt`;
  const one = (await t.call('officer', 'POST', path, JPG)).data.items[0];
  assert.equal((await t.call('officer', 'DELETE', `/${item.id}?version=${item.version}`)).status, 409, '첨부가 있으면 회의록을 지우지 않는다');
  assert.equal((await t.call('officer', 'DELETE', `${path}/${one.id}`)).status, 200);
  assert.equal(t.env.R2_BUCKET.store.size, 0);
  const two = (await t.call('officer', 'POST', path, JPG)).data.items[0];
  await approve(t, item);
  assert.equal((await t.call('officer', 'DELETE', `${path}/${two.id}`)).status, 403, '공개 뒤에는 회장만 삭제');
  assert.equal((await t.call('chair', 'DELETE', `${path}/${two.id}`)).status, 200);
  assert.equal((await t.call('officer', 'POST', path, new Uint8Array([1, 2, 3]))).status, 422, '이미지가 아님');
  assert.equal((await t.call('officer', 'POST', `/${crypto.randomUUID()}/files/receipt`, JPG)).status, 404);
  assert.equal((await t.call('officer', 'PUT', path, JPG)).status, 405);
  for (let i = 0; i < 10; i += 1) assert.equal((await t.call('officer', 'POST', path, JPG)).status, 201);
  assert.equal((await t.call('officer', 'POST', path, JPG)).status, 422, '10장 초과');
});

test('이미지 저장소가 없어도 회의록과 공개 목록은 동작한다', async () => {
  const t = setup(false), item = await create(t, { sharePhotos:true });
  assert.equal((await t.call('officer', 'POST', `/${item.id}/files/photo`, JPG)).status, 503);
  await approve(t, item);
  assert.deepEqual((await t.call('member', 'GET', '/published')).data.items[0].photos, []);
});

test('화면: 첨부 부품은 마이페이지 경로에서 받고, 빌드·주소에 등록되어 있다', async () => {
  const js = read('prototypes/cgma-my.js');
  assert.match(js, /import\('\.\/evidence\.js\?v=/);
  assert.match(js, /영수증은 공개되지 않음/);
  assert.match(read('scripts/build.mjs'), /ledger-evidence-ui\.js`,`\$\{output\}cgma\/my\/evidence\.js/);
  const env = { ASSETS:{ fetch:async () => new Response('x', { headers:{ 'content-type':'text/javascript' } }) } };
  assert.equal((await routeCgmaMy(new Request('https://ekodi.kr/cgma/my/evidence.js?v=1'), env)).status, 200);
});
