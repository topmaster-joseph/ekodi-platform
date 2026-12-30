import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { placeSupplierOrders, trackSupplierOrders, buildDeliInfo, validateDeliInfo, formatDomeggookMobile, buildItemValue, probeDomeggookLogin, approvedMemberBindingReady, autoOrderEnabled, classifySupplierAuthError, safeDomeggookLoginDiagnostic, chooseOptionCode } from './domeggook-order.js';

function d1(db) {
  const wrap = (sql) => { const stmt = db.prepare(sql); let args = []; const api = {
    bind(...v) { args = v.map((x) => (x === undefined ? null : typeof x === 'boolean' ? Number(x) : x)); return api; },
    async first() { return stmt.get(...args) ?? null; }, async run() { stmt.run(...args); return { success: true }; },
    async all() { return { results: stmt.all(...args) }; } }; return api; };
  return { prepare: wrap, async batch(list) { for (const s of list) await s.run(); return []; } };
}
function setup(extra = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=OFF');
  const dir = new URL('./migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, dir), 'utf8'));
  db.exec('PRAGMA foreign_keys=OFF');
  db.prepare(`INSERT INTO products (id,seller_id,share_code,public_url,seller_display_name,seller_type,sale_type,category,name,price,status,created_at,updated_at,supply_provider,supply_item_no,supply_market)
    VALUES ('prd_1','u-1','SC1','u','에코디몰','individual','direct','living','대나무 칫솔',15000,'published','t','t','domeggook','55501234','supply')`).run();
  const cols = db.prepare("PRAGMA table_info(orders)").all().filter((c) => c.notnull && c.dflt_value === null && c.name !== 'id');
  const values = { attribution_type: 'direct', product_id: 'prd_1', seller_id: 'u-1', quantity: 2, status: 'paid', gross_amount: 30000, seller_settlement_amount: 27900, paid_at: '2026-10-25T00:00:00Z' };
  const names = ['id', ...cols.map((c) => c.name)];
  const v = names.map((n) => n === 'id' ? 'ord_1' : (values[n] ?? (c => c.type.includes('INT') ? 0 : 'x')(cols.find((c) => c.name === n))));
  db.prepare(`INSERT INTO orders (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`).run(...v);
  db.prepare("UPDATE orders SET status='paid', quantity=2, seller_settlement_amount=27900, paid_at='2026-10-25T00:00:00Z' WHERE id='ord_1'").run();
  db.prepare(`INSERT INTO order_buyers (order_id,name,phone,email,postcode,address1,address2,memo,privacy_consent_at,created_at) VALUES ('ord_1','김철수','010-1111-2222','a@b.kr','07328','서울 영등포구 국제금융로6길 30','5층|A','문앞','t','t')`).run();
  const env = { DB: d1(db), DOMEMAE_API_KEY: 'AK', DOMEMAE_USER_ID: 'test-approved-member', DOMEMAE_APPROVED_MEMBER_ID: 'test-approved-member', DOMEMAE_PASSWORD: 'PW!', DOMEGGOOK_AUTO_ORDER_ENABLED: 'true', BUYER_PII_RELEASE_ENABLED: 'true', SUPPLIER_FORWARD_ENABLED: 'true', DOMEGGOOK_MAX_ORDER_KRW: '100000', DOMEGGOOK_AUTO_ORDER_SINCE: '2000-01-01T00:00:00Z', ...extra };
  return { db, env };
}
function supplier({ emoney = 100000, qty = 2, cost = 8000, setOrderOk = true, viewMode = 'WAITCHK', delivery = {} } = {}, log = []) {
  return async (url, init = {}) => {
    const params = init.body ? new URLSearchParams(String(init.body)) : new URL(String(url)).searchParams;
    const mode = params.get('mode'); log.push({ mode, params });
    const J = (o) => new Response(JSON.stringify(o));
    if (mode === 'setLogin') return J({ domeggook: { result: 'true', sId: 'SID1', id: 'test-approved-member' } });
    if (mode === 'getItemView') return J({ domeggook: { basis: { no: '55501234', title: '대나무 칫솔', status: '판매중' }, price: { supply: cost }, qty: { inventory: 50 }, deli: { supply: { type: '고정', fee: 3000 } }, desc: { license: { usable: true } } } });
    if (mode === 'getMyAsset') return J({ domeggook: { result: 'true', data: { currEmoney: { total: emoney } } } });
    if (mode === 'setOrder') return J(setOrderOk ? { domeggook: { result: 'SUCCESS', order: { orderNo: 9001, itemNo: 55501234 } } } : { errors: { message: 'invalid item' } });
    if (mode === 'getOrderView') return J({ items: { itemNo: '55501234', orderQty: qty, status: '결제완료', statusMode: viewMode, delivery } });
    if (mode === 'setOrdDeny') return J({ result: 'complete' });
    return new Response('?', { status: 404 });
  };
}

test('format helpers strip pipes and follow v4.3 recipient schema', () => {
  const buyer={ name:'김|철수',email:'a@b.kr',postcode:'07328',address1:'서울 주소',address2:'5층',phone:'010 2345 6789' };
  assert.equal(buildDeliInfo(buyer),'김 철수|a@b.kr|07328|서울 주소|5층|010-2345-6789||에코디몰');
  assert.equal(buildItemValue({}, { market: 'supply', qty: 2, deliMemo: '문앞|부탁' }), 'supply||P||00|2||에코디몰 위탁주문||문앞 부탁');
});

test('delivery validation conforms to v4.3 and fails closed', () => {
  const valid={name:'김철수',phone:'010-1111-2222',postcode:'07328',address1:'서울 영등포구',address2:'5층',email:'a@b.kr'};
  assert.equal(validateDeliInfo(valid),null);
  assert.equal(formatDomeggookMobile('010 2345 6789'),'010-2345-6789');
  assert.equal(formatDomeggookMobile('01023456789'),'010-2345-6789');
  for(const field of ['name','phone','postcode','address1','address2'])
    assert.equal(validateDeliInfo({...valid,[field]:' '}),'INVALID_DELIINFO');
  for(const invalid of [{phone:'not-a-phone'},{postcode:'1234'},{postcode:'123456'},{name:'가'.repeat(21)},{address2:'5층\nX-Injected: 1'}])
    assert.equal(validateDeliInfo({...valid,...invalid}),'INVALID_DELIINFO');
});

test('invalid delivery data never reaches paid setOrder API', async () => {
  const { db, env } = setup();
  db.prepare("UPDATE order_buyers SET postcode='' WHERE order_id='ord_1'").run();
  const log = [];
  const result = await placeSupplierOrders(env, supplier({}, log));
  assert.equal(result.placed, 0);
  assert.equal(result.failed, 1);
  assert.equal(log.some((x) => x.mode === 'setOrder'), false);
  const error = db.prepare('SELECT last_error FROM supplier_orders').get().last_error;
  assert.match(error, /^INVALID_DELIINFO:/);
  assert.ok(!error.includes('010-1111-2222'), 'buyer PII must not appear in supplier diagnostics');
});

test('paid supplier orders fail closed when either buyer-PII or supplier-forwarding gate is off', async () => {
  for (const blocked of ['BUYER_PII_RELEASE_ENABLED', 'SUPPLIER_FORWARD_ENABLED']) {
    for (const mode of ['full', 'pilot']) {
      const { env } = setup({
        [blocked]: 'false',
        DOMEGGOOK_AUTO_ORDER_ENABLED: mode === 'full' ? 'true' : 'false',
        DOMEGGOOK_PILOT_ORDER_IDS: mode === 'pilot' ? 'mall_pilot_000001' : ''
      });
      const calls = [];
      assert.equal(autoOrderEnabled(env), false, blocked);
      assert.equal((await placeSupplierOrders(env, supplier({}, calls))).skipped, 'disabled');
      assert.equal(calls.length, 0, 'no login, lookup, buyer disclosure or paid order before policy clearance');
    }
  }
});

test('paid supply order is placed once, verified, then tracked to shipping', async () => {
  const { db, env } = setup();
  const log = [];
  const r = await placeSupplierOrders(env, supplier({}, log));
  assert.equal(r.placed, 1, JSON.stringify(r));
  const set = log.find((c) => c.mode === 'setOrder').params;
  assert.equal(set.get('sId'), 'SID1');
  assert.equal(set.get('id'), 'test-approved-member', 'uses the member id returned by login');
  assert.equal(set.get('item[55501234]'), 'supply||P||00|2||에코디몰 위탁주문||문앞');
  assert.equal(set.get('deliinfo'), '김철수|a@b.kr|07328|서울 영등포구 국제금융로6길 30|5층 A|010-1111-2222||에코디몰');
  const row = db.prepare('SELECT status,supplier_order_no,expected_cost FROM supplier_orders').get();
  assert.deepEqual({ ...row }, { status: 'placed', supplier_order_no: '9001', expected_cost: 19000 });
  const again = await placeSupplierOrders(env, supplier({}, log));
  assert.equal(again.placed, 0, 'idempotent: never orders twice');
  assert.equal(log.filter((c) => c.mode === 'setOrder').length, 1);
  db.prepare('UPDATE supplier_orders SET checked_at=NULL').run();
  const t = await trackSupplierOrders(env, supplier({ viewMode: 'WAITOK', delivery: { code: '123456789', companyName: 'CJ대한통운' } }));
  assert.equal(t.shipped, 1);
  assert.deepEqual({ ...db.prepare('SELECT status,tracking_code,tracking_company FROM supplier_orders').get() }, { status: 'shipping', tracking_code: '123456789', tracking_company: 'CJ대한통운' });
});

test('low e-money blocks ordering with an alert and retries after top-up', async () => {
  const { db, env } = setup();
  const log = [];
  await placeSupplierOrders(env, supplier({ emoney: 1000 }, log));
  assert.equal(log.filter((c) => c.mode === 'setOrder').length, 0);
  assert.ok(db.prepare("SELECT 1 FROM mall_ops_alerts WHERE kind='supply.emoney_short'").get());
  const r = await placeSupplierOrders(env, supplier({ emoney: 50000 }, log));
  assert.equal(r.placed, 1);
});

test('negative margin and quantity mismatch never leave a wrong order standing', async () => {
  const a = setup();
  await placeSupplierOrders(a.env, supplier({ cost: 20000 }));
  assert.match(a.db.prepare('SELECT last_error FROM supplier_orders').get().last_error, /NEGATIVE_MARGIN/);
  const b = setup();
  const log = [];
  await placeSupplierOrders(b.env, supplier({ qty: 1 }, log));
  assert.ok(log.some((c) => c.mode === 'setOrdDeny'));
  assert.equal(b.db.prepare('SELECT status FROM supplier_orders').get().status, 'cancel_requested');
});

test('customer refund before shipping cancels the supplier order; disabled without credentials', async () => {
  const { db, env } = setup();
  await placeSupplierOrders(env, supplier());
  db.prepare("UPDATE orders SET status='refunded'").run();
  const log = [];
  await trackSupplierOrders(env, supplier({}, log));
  assert.ok(log.some((c) => c.mode === 'setOrdDeny'));
  assert.equal(db.prepare('SELECT status FROM supplier_orders').get().status, 'cancel_requested');
  assert.equal((await placeSupplierOrders(setup({ DOMEMAE_PASSWORD: '' }).env, supplier())).skipped, 'disabled');
});

test('login probe records readiness and low e-money without secrets', async () => {
  const { db, env } = setup();
  const r = await probeDomeggookLogin(env, supplier({ emoney: 5000 }));
  assert.equal(r.ok, true);
  const row = db.prepare("SELECT result_status,metadata_json FROM supplier_connector_checks WHERE external_ref='probe:login'").get();
  assert.equal(row.result_status, 'ok');
  assert.ok(!row.metadata_json.includes('PW!') && !row.metadata_json.includes('SID1'));
  assert.ok(db.prepare("SELECT 1 FROM mall_ops_alerts WHERE kind='supply.emoney_low'").get());
  assert.equal((await probeDomeggookLogin(env, supplier())).skipped, 'recent');
});

test('option code is taken from selectOpt (in stock, no surcharge), defaulting to 00', () => {
  assert.equal(chooseOptionCode(''), '00');
  assert.equal(chooseOptionCode('{"type":"combination","data":{"00":{"name":"빨강","dom":"1","sup":"1","domPrice":"0","supPrice":"0","qty":"0"},"01":{"name":"파랑","dom":"1","sup":"1","domPrice":"0","supPrice":"0","qty":"5"},"02":{"name":"대형","dom":"1","sup":"1","supPrice":"500","qty":"9"}}}'), '01');
  assert.equal(chooseOptionCode('not json'), '00');
});


test('supplier member error is preserved as a diagnostic and stops further order attempts', async () => {
  const { db, env } = setup();
  const log = [];
  const base = supplier({}, log);
  const fetchImpl = async (url, init) => {
    const params = init?.body ? new URLSearchParams(String(init.body)) : new URL(String(url)).searchParams;
    if (params.get('mode') === 'setOrder') {
      log.push({ mode: 'setOrder', params });
      return new Response(JSON.stringify({ domeggook: { result: '회원 오류' } }));
    }
    return base(url, init);
  };
  const result = await placeSupplierOrders(env, fetchImpl);
  assert.equal(result.placed, 0);
  assert.equal(result.error, 'member-auth');
  assert.match(db.prepare('SELECT last_error FROM supplier_orders').get().last_error, /AUTH_MEMBER_ERROR: 회원 오류/);
  const probe = db.prepare("SELECT metadata_json FROM supplier_connector_checks WHERE external_ref='probe:setOrder'").get();
  assert.ok(probe);
  assert.equal(JSON.parse(probe.metadata_json).mode, 'setOrder');
  assert.ok(!probe.metadata_json.includes('SID1') && !probe.metadata_json.includes('PW!') && !probe.metadata_json.includes('AK'));
  assert.equal(log.filter((v) => v.mode === 'setOrder').length, 1);
  await placeSupplierOrders(env, fetchImpl);
  assert.equal(log.filter((v) => v.mode === 'setOrder').length, 1, 'failed auth is never blindly retried');
});

test('missing or failed e-money probe must never result in a paid order', async () => {
  for (const response of [{ domeggook: { result: 'true', data: {} } }, { domeggook: { result: '회원 오류' } }]) {
    const { db, env } = setup();
    const log = [];
    const base = supplier({}, log);
    const fetchImpl = async (url, init) => {
      const params = init?.body ? new URLSearchParams(String(init.body)) : new URL(String(url)).searchParams;
      if (params.get('mode') === 'getMyAsset') return new Response(JSON.stringify(response));
      return base(url, init);
    };
    const result = await placeSupplierOrders(env, fetchImpl);
    assert.equal(result.placed, 0);
    assert.equal(log.some((v) => v.mode === 'setOrder'), false);
    assert.match(db.prepare('SELECT last_error FROM supplier_orders').get().last_error, /EMONEY_(UNKNOWN|PROBE)/);
  }
});

test('failed login response containing a session ID is still rejected', async () => {
  const { db, env } = setup();
  const log = [];
  const base = supplier({}, log);
  const fetchImpl = async (url, init) => {
    const params = init?.body ? new URLSearchParams(String(init.body)) : new URL(String(url)).searchParams;
    if (params.get('mode') === 'setLogin') return new Response(JSON.stringify({ domeggook: { result: '회원 오류', sId: 'BAD', id: 'ekodi' } }));
    return base(url, init);
  };
  const r = await placeSupplierOrders(env, fetchImpl);
  assert.equal(r.error, 'login');
  assert.equal(log.some((v) => v.mode === 'setOrder'), false);
  assert.equal(db.prepare('SELECT count(*) AS n FROM supplier_orders').get().n, 0);
});

test('private order calls use canonical HTTPS and prohibit automatic redirects', async () => {
  const { env } = setup();
  const log = [];
  const base = supplier({}, log);
  const urls = [];
  const fetchImpl = async (url, init) => {
    const mode = init?.body ? new URLSearchParams(String(init.body)).get('mode') : new URL(String(url)).searchParams.get('mode');
    if (mode !== 'getItemView') {
      urls.push(String(url));
      assert.equal(init?.redirect, 'manual');
    }
    return base(url, init);
  };
  const r = await placeSupplierOrders(env, fetchImpl);
  assert.equal(r.placed, 1);
  assert.ok(urls.every((url) => url.startsWith('https://domeggook.com/ssl/api/')));
});


test('read-only login probe runs with paid auto-order OFF without issuing a setOrder request', async () => {
  const { db, env } = setup({ DOMEGGOOK_AUTO_ORDER_ENABLED: 'false', DOMEGGOOK_READONLY_AUTH_PROBE_ENABLED: 'true' });
  const log = [];
  const r = await probeDomeggookLogin(env, supplier({}, log));
  assert.equal(r.ok, true);
  assert.equal(r.login, 'ok');
  assert.equal(r.asset, 'ok');
  assert.equal(r.loginIdMatchesConfigured, true, 'probe uses the individually approved login member');
  assert.deepEqual(log.map(x => x.mode), ['setLogin','getMyAsset']);
  const check = db.prepare("SELECT metadata_json FROM supplier_connector_checks WHERE external_ref='probe:login'").get().metadata_json;
  for (const secret of ['AK', 'PW!', 'SID1', 'test-approved-member', '100000']) assert.ok(!check.includes(secret), 'probe metadata excludes secrets, account identifiers and balance');
  assert.equal((await probeDomeggookLogin(env, supplier({}, log))).skipped, 'recent');
});

test('read-only probe does not execute with missing credentials or without a separate opt-in', async () => {
  for (const opts of [
    { DOMEGGOOK_AUTO_ORDER_ENABLED: 'false', DOMEGGOOK_READONLY_AUTH_PROBE_ENABLED: 'false' },
    { DOMEGGOOK_AUTO_ORDER_ENABLED: 'false', DOMEGGOOK_READONLY_AUTH_PROBE_ENABLED: 'true', DOMEMAE_PASSWORD: '' },
  ]) {
    const { env } = setup(opts);
    const calls = [];
    const result = await probeDomeggookLogin(env, supplier({}, calls));
    assert.equal(result.skipped, 'disabled-or-no-credentials');
    assert.equal(calls.length, 0);
  }
});

test('read-only probe sanitizes a supplier member-error response and never places an order', async () => {
  const { db, env } = setup({ DOMEGGOOK_AUTO_ORDER_ENABLED: 'false', DOMEGGOOK_READONLY_AUTH_PROBE_ENABLED: 'true' });
  const calls = [];
  const base = supplier({}, calls);
  const fetchImpl = async (url, init) => {
    const params = init?.body ? new URLSearchParams(String(init.body)) : new URL(String(url)).searchParams;
    if (params.get('mode') === 'getMyAsset') {
      calls.push({ mode: 'getMyAsset' });
      return new Response(JSON.stringify({ domeggook: { result: '회원 오류', debug: 'SID1 AK PW!' } }));
    }
    return base(url, init);
  };
  const r = await probeDomeggookLogin(env, fetchImpl);
  assert.equal(r.ok, false);
  assert.equal(r.errorCode, 'MEMBER_ERROR');
  const check = db.prepare("SELECT metadata_json FROM supplier_connector_checks WHERE external_ref='probe:login'").get().metadata_json;
  assert.ok(!check.includes('SID1') && !check.includes('PW!') && !check.includes('AK'));
  assert.deepEqual(calls.map(x => x.mode), ['setLogin','getMyAsset']);
});

test('supplier-approved account secret is required even when the paid-order flag is enabled', async () => {
  for (const extra of [
    { DOMEMAE_APPROVED_MEMBER_ID: '' },
    { DOMEMAE_APPROVED_MEMBER_ID: 'other-approved-member' },
    { DOMEMAE_USER_ID: 'other-login-member' },
  ]) {
    const { env } = setup(extra), requests = [];
    assert.equal(approvedMemberBindingReady(env), false);
    assert.equal(autoOrderEnabled(env), false);
    assert.equal((await placeSupplierOrders(env, supplier({}, requests))).skipped, 'disabled');
    assert.equal(requests.length, 0, 'no supplier request for an unapproved account');
  }
});

test('read-only supplier probe never logs in with an unapproved or unconfigured account', async () => {
  for (const extra of [
    { DOMEMAE_APPROVED_MEMBER_ID: '', DOMEGGOOK_AUTO_ORDER_ENABLED: 'false', DOMEGGOOK_READONLY_AUTH_PROBE_ENABLED: 'true' },
    { DOMEMAE_USER_ID: 'not-the-approved-member', DOMEGGOOK_AUTO_ORDER_ENABLED: 'false', DOMEGGOOK_READONLY_AUTH_PROBE_ENABLED: 'true' }
  ]) {
    const { env } = setup(extra), calls = [];
    const r = await probeDomeggookLogin(env, supplier({}, calls));
    assert.equal(r.skipped, 'disabled-or-no-credentials');
    assert.equal(calls.length, 0);
  }
});

test('supplier login session must belong to the separately approved member', async () => {
  const { db, env } = setup({ DOMEGGOOK_AUTO_ORDER_ENABLED: 'false', DOMEGGOOK_READONLY_AUTH_PROBE_ENABLED: 'true' });
  const calls = [];
  const base = supplier({}, calls);
  const fetchImpl = async (url, init) => {
    const params = init?.body ? new URLSearchParams(String(init.body)) : new URL(String(url)).searchParams;
    if (params.get('mode') === 'setLogin') {
      calls.push({ mode: 'setLogin' });
      return new Response(JSON.stringify({ domeggook: { result: 'true', sId: 'UNAPPROVED_SESSION', id: 'another-member' } }));
    }
    return base(url, init);
  };
  const r = await probeDomeggookLogin(env, fetchImpl);
  assert.equal(r.ok, false);
  assert.equal(r.errorCode, 'ACCOUNT_BINDING_MISMATCH');
  assert.deepEqual(calls.map(x => x.mode), ['setLogin'], 'do not call getMyAsset or setOrder on mismatched session');
  const saved = db.prepare("SELECT metadata_json FROM supplier_connector_checks WHERE external_ref='probe:login'").get().metadata_json;
  assert.ok(!saved.includes('another-member') && !saved.includes('UNAPPROVED_SESSION'));
});

test('supplier errors are classified to safe codes', () => {
  assert.equal(classifySupplierAuthError('도매꾹 로그인 실패: false'), 'LOGIN_REJECTED');
  assert.equal(classifySupplierAuthError('SNS 회원 로그인은 별도 비밀번호 필요'), 'SNS_PASSWORD_REQUIRED');
  assert.equal(classifySupplierAuthError('비밀번호 오류'), 'PASSWORD_REJECTED');
  assert.equal(classifySupplierAuthError('회원 오류'), 'MEMBER_ERROR');
  assert.equal(classifySupplierAuthError('Private API 권한 거절'), 'PRIVATE_API_PERMISSION');
  assert.equal(classifySupplierAuthError('승인 회원과 로그인 회원이 일치하지 않습니다'), 'ACCOUNT_BINDING_MISMATCH');
  assert.equal(classifySupplierAuthError('unrecognized failure', 'asset'), 'ASSET_PROBE_FAILED');
});

test('operator read-only retry permits one login in 15 minutes, cron keeps 6-hour limit', async () => {
  const { db, env } = setup({ DOMEGGOOK_AUTO_ORDER_ENABLED: 'false', DOMEGGOOK_READONLY_AUTH_PROBE_ENABLED: 'true' });
  const calls=[];
  let r=await probeDomeggookLogin(env,supplier({},calls),{operatorRetry:true});
  assert.equal(r.ok,true);
  const first=calls.length;
  r=await probeDomeggookLogin(env,supplier({},calls),{operatorRetry:true});
  assert.equal(r.skipped,'recent');
  assert.ok(r.nextEligibleAt);
  assert.equal(calls.length,first);
  db.prepare("UPDATE supplier_connector_checks SET checked_at=? WHERE external_ref='probe:login'").run(new Date(Date.now()-16*60*1000).toISOString());
  r=await probeDomeggookLogin(env,supplier({},calls));
  assert.equal(r.skipped,'recent');
  r=await probeDomeggookLogin(env,supplier({},calls),{operatorRetry:true});
  assert.equal(r.ok,true);
  assert.equal(calls.filter(x=>x.mode==='setOrder').length,0);
});

test('supplier false login records only safe HTTP/JSON/IP diagnostics; no order occurs', async () => {
  const { db, env } = setup({ DOMEGGOOK_AUTO_ORDER_ENABLED: 'false', DOMEGGOOK_READONLY_AUTH_PROBE_ENABLED: 'true' });
  const calls = [];
  const fetchImpl = async (_url, init) => {
    const params = new URLSearchParams(String(init?.body || ''));
    calls.push(params.get('mode'));
    return new Response(JSON.stringify({
      domeggook: { result: 'false', message: 'private: PW! AK SID1 ID test-approved-member' }
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const result = await probeDomeggookLogin(env, fetchImpl, { operatorRetry: true });
  assert.equal(result.ok, false);
  assert.equal(result.errorCode, 'LOGIN_REJECTED');
  assert.deepEqual(result.diagnostic, {
    httpStatus: 200, jsonParsed: true, supplierResult: 'false', clientIpMode: 'loopback-fallback'
  });
  assert.deepEqual(calls, ['setLogin']);
  const saved = db.prepare("SELECT metadata_json FROM supplier_connector_checks WHERE external_ref='probe:login'").get().metadata_json;
  for (const raw of ['PW!', 'AK', 'SID1', 'test-approved-member', 'private:']) assert.ok(!saved.includes(raw));
});

test('supplier login evidence tracks HTTP and JSON shape but never raw response values', () => {
  const env = { DOMEMAE_API_KEY: 'secret' };
  assert.deepEqual(safeDomeggookLoginDiagnostic(env, { status: 403, parsedJson: false, root: {} }), {
    httpStatus: 403, jsonParsed: false, supplierResult: 'missing', clientIpMode: 'loopback-fallback'
  });
  assert.equal(safeDomeggookLoginDiagnostic({ DOMEGGOOK_CLIENT_IP: '198.51.100.20' }, {
    status: 200, parsedJson: true, root: { result: 'unexpected-PII' }
  }).supplierResult, 'other');
});

test('supplier login reason is kept only after scrubbing ids, secrets and numbers', async () => {
  const { scrubSupplierMessage } = await import('./domeggook-order.js');
  const env = { DOMEMAE_USER_ID: 'myid77', DOMEMAE_PASSWORD: 'pw!123', DOMEMAE_API_KEY: 'abcdef0123456789abcdef', DOMEMAE_APPROVED_MEMBER_ID: 'sns@952821' };
  const out = scrubSupplierMessage('아이디(myid77) 또는 비밀번호(pw!123) 불일치 sns@952821 abcdef0123456789abcdef 010-1234', env);
  for (const bad of ['myid77', 'pw!123', '952821', 'abcdef', '1234']) assert.ok(!out.includes(bad), bad);
  assert.ok(out.includes('비밀번호'));
});

test('setLogin goes to the official host and a blocked redirect is reported as transport, not supplier rejection', async () => {
  const { login } = await import('./domeggook-order.js');
  const env = { DOMEMAE_API_KEY: 'K', DOMEMAE_USER_ID: 'u', DOMEMAE_PASSWORD: 'p', DOMEMAE_APPROVED_MEMBER_ID: 'sns@1' };
  const seen = [];
  await assert.rejects(login(env, async (url) => { seen.push(String(url)); throw new TypeError('fetch failed: redirect mode is set to error'); }), (e) => /^redirect blocked/.test(e.supplierMessage));
  assert.equal(seen[0], 'https://domeggook.com/ssl/api/');
});

test('login follows an https redirect inside domeggook.com with the same POST body, and blocks foreign redirects', async () => {
  const { login } = await import('./domeggook-order.js');
  const env = { DOMEMAE_API_KEY: 'K', DOMEMAE_USER_ID: 'sns@1', DOMEMAE_PASSWORD: 'p', DOMEMAE_APPROVED_MEMBER_ID: 'sns@1' };
  const seen = [];
  const ok = await login(env, async (url, init) => {
    seen.push([String(url), init.method, String(init.body).includes('mode=setLogin')]);
    if (String(url) === 'https://domeggook.com/ssl/api/') return new Response('', { status: 301, headers: { location: 'https://www.domeggook.com/ssl/api/' } });
    return new Response(JSON.stringify({ domeggook: { id: 'sns@1', sId: 'S' } }), { status: 200 });
  });
  assert.equal(ok.id, 'sns@1');
  assert.deepEqual(seen[1], ['https://www.domeggook.com/ssl/api/', 'POST', true]);
  await assert.rejects(login(env, async () => new Response('', { status: 302, headers: { location: 'https://evil.example/x' } })),
    (e) => /redirect blocked 302 to https:\/\/evil\.example/.test(e.supplierMessage));
});

test('supervised pilot: only one allow-listed order within 5,000 KRW is permitted', async () => {
  const off = setup({ DOMEGGOOK_AUTO_ORDER_ENABLED: 'false' });
  assert.equal((await placeSupplierOrders(off.env, supplier({}, []))).skipped, 'disabled');
  const config = { DOMEGGOOK_AUTO_ORDER_ENABLED: 'false', DOMEGGOOK_PILOT_ORDER_IDS: 'mall_pilot_000001', DOMEGGOOK_PILOT_MAX_TOTAL_KRW: '5000' };
  for (const extra of [
    { DOMEGGOOK_PILOT_MAX_TOTAL_KRW: '' },
    { DOMEGGOOK_PILOT_MAX_TOTAL_KRW: '5001' },
    { DOMEGGOOK_PILOT_ORDER_IDS: 'mall_pilot_000001,mall_another_000002' }
  ]) {
    const { env } = setup({ ...config, ...extra }), log = [];
    assert.equal((await placeSupplierOrders(env, supplier({}, log))).skipped, 'disabled');
    assert.equal(log.length, 0);
  }
  const other = setup({ ...config, DOMEGGOOK_PILOT_ORDER_IDS: 'mall_someotherorder1' });
  const log0 = [];
  assert.equal((await placeSupplierOrders(other.env, supplier({}, log0))).placed, 0);
  assert.equal(log0.filter((c) => c.mode === 'setOrder').length, 0);
  const { db, env } = setup(config);
  db.prepare("UPDATE orders SET id='mall_pilot_000001' WHERE id='ord_1'").run();
  db.prepare("UPDATE order_buyers SET order_id='mall_pilot_000001'").run();
  const log = [];
  assert.equal((await placeSupplierOrders(env, supplier({ cost:1000 }, log))).placed, 1);
  assert.equal(log.filter((c) => c.mode === 'setOrder').length, 1);
  assert.equal((await placeSupplierOrders(env, supplier({ cost:1000 }, log))).placed, 0, 'no duplicate pilot order');
  assert.equal(log.filter((c) => c.mode === 'setOrder').length, 1);
});

test('supervised pilot blocks costly or uncertain supplier quotes before paid API', async () => {
  for (const supplierOptions of [{ cost: 1001 }, { cost: 1000, shippingUnknown: true }]) {
    const { db, env } = setup({ DOMEGGOOK_AUTO_ORDER_ENABLED:'false', DOMEGGOOK_PILOT_ORDER_IDS:'mall_pilot_000001', DOMEGGOOK_PILOT_MAX_TOTAL_KRW:'5000' });
    db.prepare("UPDATE orders SET id='mall_pilot_000001' WHERE id='ord_1'").run();
    db.prepare("UPDATE order_buyers SET order_id='mall_pilot_000001'").run();
    const calls = [];
    const base = supplier({ cost: supplierOptions.cost }, calls);
    const fetchImpl = async (url, init) => {
      const params = init?.body ? new URLSearchParams(String(init.body)) : new URL(String(url)).searchParams;
      if (params.get('mode') === 'getItemView' && supplierOptions.shippingUnknown) return new Response(JSON.stringify({ domeggook: {
        basis:{no:'55501234',title:'테스트상품',status:'판매중'},price:{supply:1000},qty:{inventory:50},
        deli:{supply:{type:'조건부',fee:''}},desc:{license:{usable:true}}
      }}));
      return base(url, init);
    };
    const result = await placeSupplierOrders(env, fetchImpl);
    assert.equal(result.placed, 0);
    assert.equal(result.failed, 1);
    assert.equal(calls.some(c => c.mode === 'setOrder'), false);
    assert.match(db.prepare('SELECT last_error FROM supplier_orders').get().last_error, /PILOT_BUDGET_OR_QUOTE/);
  }
});

// EKODI-MALL-DOMEGGOOK-AUTO-ORDER-ON-001: 상시 자동발주의 1건 상한·배송비 불명확은 돈이 나가기 전에 멈춘다.
test('full auto-order stops before setOrder when the per-order cap is missing or exceeded', async () => {
  const { maxAutoOrderKrw } = await import('./domeggook-order.js');
  assert.equal(maxAutoOrderKrw({}), 0);
  assert.equal(maxAutoOrderKrw({ DOMEGGOOK_MAX_ORDER_KRW: '100000' }), 100000);
  assert.equal(maxAutoOrderKrw({ DOMEGGOOK_MAX_ORDER_KRW: '999999' }), 0, 'above 300,000 fails closed');
  for (const cap of ['', '5000']) {
    const { db, env } = setup({ DOMEGGOOK_MAX_ORDER_KRW: cap });
    const log = [];
    const r = await placeSupplierOrders(env, supplier({}, log));
    assert.equal(r.placed, 0);
    assert.equal(log.some((x) => x.mode === 'setOrder'), false, `cap=${cap || 'unset'} must not order`);
    assert.match(db.prepare('SELECT last_error FROM supplier_orders').get().last_error, /^AUTO_ORDER_LIMIT:/);
  }
});

test('production config carries the per-order cap; privacy and checkout disclose supplier handoff', async () => {
  const { readFileSync } = await import('node:fs');
  const toml = readFileSync(new URL('./wrangler.toml', import.meta.url), 'utf8');
  for (const k of ['BUYER_PII_RELEASE_ENABLED', 'SUPPLIER_FORWARD_ENABLED', 'DOMEGGOOK_AUTO_ORDER_ENABLED']) assert.match(toml, new RegExp(`^${k} = "true"$`, 'm'));
  assert.match(toml, /^DOMEGGOOK_MAX_ORDER_KRW = "100000"$/m);
  const wf = readFileSync(new URL('../../../.github/workflows/deploy-ekodi-mall.yml', import.meta.url), 'utf8');
  assert.match(wf, /BUYER_PII_RELEASE_ENABLED = "false"/);
  assert.match(wf, /SUPPLIER_FORWARD_ENABLED = "false"/);
  const pages = JSON.parse(readFileSync(new URL('../content/pages.json', import.meta.url), 'utf8'));
  const privacy = pages.policies.find((p) => p.slug === 'privacy').body.join(' ');
  assert.match(privacy, /지앤지커머스\(도매꾹·도매매\)/);
  assert.match(readFileSync(new URL('../assets/mall-checkout.js', import.meta.url), 'utf8'), /도매꾹\(지앤지커머스\)을 통해 해당 공급사에 전달/);
});

test('full auto-order only takes orders paid after the enable time and refuses without it', async () => {
  const { autoOrderSince } = await import('./domeggook-order.js');
  assert.equal(autoOrderSince({ DOMEGGOOK_AUTO_ORDER_SINCE: 'yesterday' }), '');
  for (const [since, expectOrder] of [['', false], ['2999-01-01T00:00:00Z', false], ['2000-01-01T00:00:00Z', true]]) {
    const { env } = setup({ DOMEGGOOK_AUTO_ORDER_SINCE: since });
    const log = [];
    await placeSupplierOrders(env, supplier({}, log));
    assert.equal(log.some((x) => x.mode === 'setOrder'), expectOrder, `since=${since || 'unset'}`);
  }
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('./wrangler.toml', import.meta.url), 'utf8'), /^DOMEGGOOK_AUTO_ORDER_SINCE = "2026-12-14T11:45:00Z"$/m);
});

// EKODI-MALL-ORDER-OPS-MANUAL-RETRY-001
test('an operator-confirmed retry places a pre-cutoff failed order; other pre-cutoff failures stay blocked', async () => {
  const { MANUAL_RETRY_MARK } = await import('./domeggook-order.js');
  for (const [mark, status, orderStatus, expected] of [
    [MANUAL_RETRY_MARK, 'failed', 'paid', 1], ['AUTH_MEMBER_ERROR: 회원오류', 'failed', 'paid', 0],
    ['EMONEY_SHORT: 잔액 0 < 필요 1500', 'failed', 'paid', 0], [MANUAL_RETRY_MARK, 'unknown', 'paid', 0], [MANUAL_RETRY_MARK, 'failed', 'refunded', 0]
  ]) {
    const { db, env } = setup({ DOMEGGOOK_AUTO_ORDER_SINCE: '2999-01-01T00:00:00Z' });
    db.prepare("INSERT INTO supplier_orders (id,order_id,product_id,provider,item_no,quantity,status,last_error,created_at,updated_at) VALUES ('so1','ord_1','prd_1','domeggook','55501234',2,?,?,'t','t')").run(status, mark);
    db.prepare("UPDATE orders SET status=?").run(orderStatus);
    const log = [];
    await placeSupplierOrders(env, supplier({}, log));
    await placeSupplierOrders(env, supplier({}, log)); // 두 번째 실행에서 이중 발주가 없어야 한다
    assert.equal(log.filter((x) => x.mode === 'setOrder').length, expected, `${status}/${orderStatus}/${mark}`);
  }
});

// EKODI-MALL-SUPPLY-IDEMPOTENCY-001
test('ambiguous setOrder results are locked as unknown and never re-ordered', async () => {
  const cases = { network: () => { throw new Error('reset'); }, http500: () => new Response('{"errors":{"message":"x"}}', { status: 500 }), html: () => new Response('<html>'), noNumber: () => new Response('{"domeggook":{"result":"SUCCESS"}}') };
  for (const [name, reply] of Object.entries(cases)) {
    const { db, env } = setup(); const log = []; const base = supplier({}, log);
    const f = async (url, init) => { const res = await base(url, init); return log.at(-1).mode === 'setOrder' ? reply() : res; };
    await placeSupplierOrders(env, f); await placeSupplierOrders(env, f);
    assert.equal(db.prepare('SELECT status FROM supplier_orders').get().status, 'unknown', name);
    assert.equal(log.filter((x) => x.mode === 'setOrder').length, 1, name);
  }
});

test('overlapping runs order once; attempts are recorded without buyer PII; interrupted placing is locked', async () => {
  const { MANUAL_RETRY_MARK } = await import('./domeggook-order.js');
  const seed = (db, status, no = null) => db.prepare("INSERT INTO supplier_orders (id,order_id,product_id,provider,item_no,quantity,status,supplier_order_no,last_error,created_at,updated_at) VALUES ('so1','ord_1','prd_1','domeggook','55501234',2,?,?,?,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z')").run(status, no, MANUAL_RETRY_MARK);
  const a = setup(); seed(a.db, 'failed'); const log = [];
  await Promise.all([placeSupplierOrders(a.env, supplier({}, log)), placeSupplierOrders(a.env, supplier({}, log))]);
  assert.equal(log.filter((x) => x.mode === 'setOrder').length, 1);
  const events = a.db.prepare("SELECT action,metadata_json FROM mall_ops_audit WHERE request_id='ord_1' ORDER BY id").all();
  assert.deepEqual(events.map((e) => e.action), ['order.supply.attempt', 'order.supply.placed']);
  assert.ok(!JSON.stringify(events).includes('김철수') && !JSON.stringify(events).includes('1111-2222'));
  const b = setup(); seed(b.db, 'failed', '9001'); const log2 = [];
  await placeSupplierOrders(b.env, supplier({}, log2));
  assert.equal(log2.some((x) => x.mode === 'setOrder'), false);
  const c = setup(); seed(c.db, 'placing'); const log3 = [];
  await placeSupplierOrders(c.env, supplier({}, log3));
  assert.equal(c.db.prepare('SELECT status FROM supplier_orders').get().status, 'unknown');
  assert.equal(log3.some((x) => x.mode === 'setOrder'), false);
});

test('migration 0033 re-queues only the approved failed order and only once', () => {
  const sql = readFileSync(new URL('./migrations/0033_supply_retry_owner_approved.sql', import.meta.url), 'utf8');
  const id = 'mall_mvqml8z9_mdJ9sVYfrQpDS3';
  for (const [status, no, orderStatus, expected] of [['failed', null, 'paid', 1], ['failed', '9', 'paid', 0], ['placed', '9', 'paid', 0], ['failed', null, 'refunded', 0]]) {
    const { db } = setup();
    db.prepare('UPDATE orders SET id=?,status=?').run(id, orderStatus);
    db.prepare("INSERT INTO supplier_orders (id,order_id,product_id,provider,item_no,quantity,status,supplier_order_no,last_error,created_at,updated_at) VALUES ('so1',?,'prd_1','domeggook','1',1,?,?,'AUTH_MEMBER_ERROR: 회원오류','t','t')").run(id, status, no);
    db.exec(sql); db.exec(sql);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM supplier_orders WHERE last_error='EMONEY_SHORT: manual retry'").get().n, expected);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM mall_ops_audit WHERE request_id=?").get(id).n, expected);
  }
});

// EKODI-MALL-SUPPLY-SHIPPING-001
test('supplier shipping follows every documented Domeggook fee type and fails closed otherwise', async () => {
  const { deliveryRule, deliveryFeeFor } = await import('./domeggook-import.js');
  const fee = (deli, qty = 1) => deliveryFeeFor(deliveryRule(deli, 'supply'), qty);
  const prop = { pay: '선결제', supply: { type: '수량별비례', tbl: '50+2500|100+2000' } };
  assert.deepEqual([1, 50, 51, 150, 151].map((q) => fee(prop, q)), [2500, 2500, 4500, 4500, 6500]);
  const tier = { supply: { type: '수량별차등', tbl: '1+2500|20+2350|40+2100|60+2000' } };
  assert.deepEqual([1, 19, 20, 45, 99].map((q) => fee(tier, q)), [2500, 2500, 2350, 2100, 2000]);
  assert.equal(fee({ supply: { type: '고정배송비', fee: 3000 } }), 3000);
  assert.equal(fee({ pay: '무료배송' , dome: { type: '고정배송비', fee: 0 } }), 0);
  assert.equal(fee({ dome: { type: '수량별비례', tbl: '200+3000|200+3000' } }), 3000, 'supply 설정이 없으면 dome 설정');
  for (const bad of [{}, { supply: { type: '금액비노출' } }, { pay: '착불', supply: { type: '고정배송비', fee: 3000 } }, { supply: { type: '수량별비례', tbl: 'x' } }, { supply: { type: '수량별비례' } }, { supply: { type: '고정배송비', fee: '' } }]) assert.equal(fee(bad), null, JSON.stringify(bad));
});

test('quantity-proportional shipping is charged into cost: profitable orders place, losing orders stop before setOrder', async () => {
  for (const [settlement, orders, code] of [[100000, 1, ''], [2000, 0, 'NEGATIVE_MARGIN']]) {
    const { db, env } = setup(); db.prepare('UPDATE orders SET seller_settlement_amount=?').run(settlement);
    const log = []; const base = supplier({}, log);
    const f = async (url, init) => { const res = await base(url, init); if (log.at(-1).mode !== 'getItemView') return res;
      const j = await res.json(); j.domeggook.deli = { pay: '선결제', dome: { type: '수량별비례', tbl: '200+3000|200+3000' } }; return new Response(JSON.stringify(j)); };
    await placeSupplierOrders(env, f);
    assert.equal(log.filter((x) => x.mode === 'setOrder').length, orders);
    const row = db.prepare('SELECT expected_cost,last_error FROM supplier_orders').get();
    assert.equal(row.expected_cost, 19000); assert.ok(row.last_error.startsWith(code));
  }
});
