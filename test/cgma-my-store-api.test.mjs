// 청계면상인회 마이페이지 「내 가게」: 본인 가게와 가게 AI 구독 상품에 맞춘 서비스 안내(읽기 전용).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleCgmaMyStore, storeAiView, STORE_AI_PILOT } from '../cgma-my-store-api.js';

const STORE = '11111111-2222-4333-8444-555555555555';
const db = rows => ({ prepare:sql => ({ bind:() => ({ first:async () => (sql.includes('service_subscriptions') ? rows.sub : rows.ws) || null }) }) });
const call = (env, { token = 'a.b.c', workspaces = [], user = { id:'u' } } = {}) => handleCgmaMyStore(
  new Request('https://ekodi.kr/api/control/storage/google/cgma-my-store', { headers:token ? { authorization:'Bearer ' + token } : {} }), env,
  { base:'/api/control/storage/google', json:(d, s = 200) => Response.json(d, { status:s }), supabaseJson:async path => (path.includes('rpc') ? workspaces : user) });

test('구독 상품에 맞춰 쓸 수 있는 서비스와 상위 상품 서비스를 나눈다', () => {
  const pro = storeAiView({ store_id:STORE, store_name:'청계 가게', role:'store_owner' }, { plan_id:'pro', status:'active', current_period_end:'2027-01-20T00:00:00Z' }, { status:'active', canonical_domain:'store.example.com', landing_path:'/' });
  assert.equal(pro.plan.label, 'PRO');
  assert.ok(pro.services.find(s => s.key === 'domain').included);
  assert.equal(pro.services.find(s => s.key === 'automation').included, false);
  assert.equal(pro.next.label, 'AUTO');
  assert.equal(pro.workspaceUrl, 'https://store.example.com');
  const lapsed = storeAiView({ store_id:STORE }, { plan_id:'pro', status:'past_due' }, null);
  assert.equal(lapsed.plan.id, 'free', '이용 중이 아니면 기본 혜택만');
  assert.deepEqual(lapsed.services.filter(s => s.included).map(s => s.key), ['draft']);
});

test('본인 계정에 연결된 점포만, 로그인 필요', async () => {
  assert.equal((await call({}, { token:'' })).status, 401);
  const res = await call({ DB:db({ sub:{ plan_id:'plus', status:'active' } }) }, { workspaces:[
    { store_id:STORE, workspace_key:`store:${STORE}`, store_name:'청계 가게', role:'store_owner' },
    { store_id:STORE, workspace_key:`store:${STORE}`, store_name:'중복' },
    { store_id:'not-a-store', workspace_key:'tenant:x' },
  ] });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.stores.length, 1);
  assert.equal(body.stores[0].plan.label, 'PLUS');
  assert.ok(body.stores[0].services.find(s => s.key === 'schedule').included);
  const none = await (await call({ DB:db({}) }, { workspaces:[] })).json();
  assert.deepEqual(none.stores, []);
});

test('무료 버전은 시범 가게만 열고 나머지는 준비 중, 유료 이용 가게는 그대로 연다', () => {
  assert.equal(storeAiView({ store_id:STORE }, null, null).open, false);
  for (const id of STORE_AI_PILOT) assert.equal(storeAiView({ store_id:id }, null, null).open, true);
  assert.equal(storeAiView({ store_id:STORE }, { plan_id:'flex', status:'active' }, null).open, true);
  assert.equal(storeAiView({ store_id:STORE }, { plan_id:'flex', status:'past_due' }, null).open, false);
});
