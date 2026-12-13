import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { runSupplyGate, runSupplyCuration } from './worker.js';
import { hourlyRatchet } from './domeggook-release.js';

function d1(db) {
  const wrap = (sql) => { const stmt = db.prepare(sql); let args = []; const api = {
    bind(...v) { args = v.map((x) => (x === undefined ? null : typeof x === 'boolean' ? Number(x) : x)); return api; },
    async first() { return stmt.get(...args) ?? null; }, async run() { stmt.run(...args); return { success: true }; },
    async all() { return { results: stmt.all(...args) }; } }; return api; };
  return { prepare: wrap, async batch(list) { for (const s of list) await s.run(); return []; } };
}
function setup() {
  const db = new DatabaseSync(':memory:');
  const dir = new URL('./migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, dir), 'utf8'));
  db.prepare("INSERT INTO seller_profiles (user_id,email,display_name,seller_type,verification_status,direct_sale_status,created_at,updated_at) VALUES ('u-1','joseph@ekodi.kr','에코디몰','individual','google_verified','verified','t','t')").run();
  for (let i = 1; i <= 3; i += 1) {
    db.prepare(`INSERT INTO products (id,seller_id,share_code,public_url,seller_display_name,seller_type,sale_type,category,name,one_line,price,stock_quantity,fulfillment,contact,status,published_at,created_at,updated_at,supply_provider,supply_item_no)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'published','t','t','t','domeggook',?)`).run(`prd_${i}`, 'u-1', `SC${i}`, 'u', '에코디몰', 'individual', 'direct', 'living', `상품${i}`, '소개', 9900, 10, '배송', 'joseph@ekodi.kr', `${1000 + i}`);
  }
  db.prepare(`UPDATE products SET checkout_ready=1,images_json='[{"id":"i","key":"ekodimall/products/p/i.jpg"}]'`).run();
  const env = { DB: d1(db), MALL_EKODIAN_EMAILS: 'joseph@ekodi.kr', DOMEGGOOK_AUTO_ORDER_ENABLED: 'true', BUYER_PII_RELEASE_ENABLED: 'true', SUPPLIER_FORWARD_ENABLED: 'true', DOMEMAE_API_KEY: 'K', DOMEMAE_USER_ID: 'u', DOMEMAE_APPROVED_MEMBER_ID: 'u', DOMEMAE_PASSWORD: 'p', MALL_BASE_URL: 'https://ekodi.kr/ekodimall' };
  return { db, env };
}

test('EKODIan supply products stay visible but checkout waits until Domeggook purchase API approval, then go live with checkout', async () => {
  const { db, env } = setup();
  const held = await runSupplyGate(env);
  assert.equal(held.gate.approved, false);
  // 승인 전/자동발주 OFF: 노출은 유지하고 결제만 멈춘다.
  assert.equal(db.prepare("SELECT COUNT(*) n FROM products WHERE status='published'").get().n, 3);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM products WHERE checkout_ready=1").get().n, 0);
  assert.ok(db.prepare("SELECT 1 FROM mall_ops_alerts WHERE kind='supply.release_held'").get());
  db.prepare("INSERT INTO supplier_connector_checks (id,provider_id,check_type,external_ref,result_status,metadata_json,checked_at) VALUES ('c1','domemae-official','order_readiness','probe:login','ok','{}',?)").run(new Date().toISOString());
  const live = await runSupplyGate(env);
  assert.equal(live.gate.released, 3);
  const rows = db.prepare('SELECT status,checkout_ready,supply_release FROM products').all();
  assert.ok(rows.every((r) => r.status === 'published' && r.checkout_ready === 1 && r.supply_release === 'released'));
  assert.equal(db.prepare("SELECT COUNT(*) n FROM mall_ops_alerts WHERE kind='supply.release_held' AND status='open'").get().n, 0);
});

test('recent supplier login never unlocks checkout when PII or forwarding gate is disabled', async () => {
  for (const blocked of ['BUYER_PII_RELEASE_ENABLED', 'SUPPLIER_FORWARD_ENABLED']) {
    const { db, env } = setup();
    env[blocked] = 'false';
    db.prepare("INSERT INTO supplier_connector_checks (id,provider_id,check_type,external_ref,result_status,metadata_json,checked_at) VALUES ('c1','domemae-official','order_readiness','probe:login','ok','{}',?)").run(new Date().toISOString());
    const result = await runSupplyGate(env);
    assert.equal(result.gate.approved, false);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM products WHERE checkout_ready=1").get().n, 0);
  }
});

test('non-supply products are never touched by the gate', async () => {
  const { db, env } = setup();
  db.prepare("UPDATE products SET supply_provider='' WHERE id='prd_1'").run();
  await runSupplyGate(env);
  assert.equal(db.prepare("SELECT status FROM products WHERE id='prd_1'").get().status, 'published');
});

test('hourly ratchet raises the selection bar and boosts keywords that sell', async () => {
  const { db, env } = setup();
  db.prepare("INSERT INTO supply_curation_keywords (keyword,scanned_at) VALUES ('차량용 수납','t'),('수면양말','t')").run();
  db.prepare("INSERT INTO supply_candidates (item_no,keyword,title,score,status,product_id,created_at,updated_at) VALUES ('1001','차량용 수납','a',1,'imported','prd_1','t','t'),('1002','수면양말','b',1,'imported','prd_2','t','t')").run();
  const cols = db.prepare('PRAGMA table_info(orders)').all().filter((c) => c.notnull && c.dflt_value === null && c.name !== 'id');
  const vals = { product_id: 'prd_1', seller_id: 'u-1', attribution_type: 'direct', status: 'paid', quantity: 1, paid_at: new Date().toISOString() };
  db.prepare(`INSERT INTO orders (id,${cols.map((c) => c.name).join(',')}) VALUES ('o1',${cols.map(() => '?').join(',')})`).run(...cols.map((c) => vals[c.name] ?? (c.type.includes('INT') ? 1 : 'x')));
  db.prepare("UPDATE orders SET status='paid', paid_at=? WHERE id='o1'").run(new Date().toISOString());
  const r1 = await hourlyRatchet(env);
  assert.equal(r1.minScore, 0.01);
  assert.equal((await hourlyRatchet(env)).skipped, 'recent', 'once per hour');
  const r2 = await hourlyRatchet(env, { force: true });
  assert.equal(r2.minScore, 0.02);
  const w = Object.fromEntries(db.prepare('SELECT keyword,weight_adj FROM supply_curation_keywords').all().map((r) => [r.keyword, r.weight_adj]));
  assert.ok(w['차량용 수납'] > 1.09 && w['수면양말'] < 1);
});

test('staged supply products without photos are never released (image_hold)', async () => {
  const { db, env } = setup();
  db.prepare("UPDATE products SET images_json='[]' WHERE id='prd_3'").run();
  await runSupplyGate(env);
  db.prepare("INSERT INTO supplier_connector_checks (id,provider_id,check_type,external_ref,result_status,metadata_json,checked_at) VALUES ('c1','domemae-official','order_readiness','probe:login','ok','{}',?)").run(new Date().toISOString());
  const live = await runSupplyGate(env);
  assert.equal(live.gate.released, 2);
  const p3 = db.prepare("SELECT status,supply_release FROM products WHERE id='prd_3'").get();
  assert.equal(p3.status, 'draft'); assert.equal(p3.supply_release, 'image_hold');
});

test('supply products remain held when the approved member secret is missing or different', async () => {
  for (const approvedId of ['', 'not-the-supplier-account']) {
    const { db, env } = setup();
    env.DOMEMAE_APPROVED_MEMBER_ID = approvedId;
    db.prepare("INSERT INTO supplier_connector_checks (id,provider_id,check_type,external_ref,result_status,metadata_json,checked_at) VALUES ('c1','domemae-official','order_readiness','probe:login','ok','{}',?)").run(new Date().toISOString());
    const result = await runSupplyGate(env);
    assert.equal(result.gate.approved, false);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM products WHERE checkout_ready=1").get().n, 0);
  }
});

// EKODI-MALL-DOMEGGOOK-PILOT-001: 시험주문 상품 1개만 결제를 열고 즉시 알린다(멱등).
test('pilot migration opens exactly one cheap domeggook product and notifies once', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { readFileSync, readdirSync } = await import('node:fs');
  const { isImmediate } = await import('./operator-notify.js');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE products (id TEXT PRIMARY KEY, name TEXT, price INTEGER, status TEXT, stock_quantity INTEGER, supply_provider TEXT,
    supply_cost INTEGER, supply_shipping INTEGER, supply_release TEXT, checkout_ready INTEGER DEFAULT 0, images_json TEXT, public_url TEXT, updated_at TEXT);
    CREATE TABLE mall_ops_alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, severity TEXT, kind TEXT, order_id TEXT, product_id TEXT, message TEXT,
    status TEXT, occurrences INTEGER, created_at TEXT, updated_at TEXT);
    INSERT INTO products VALUES ('p_exp','비싼 상품',20000,'published',50,'domeggook',9000,3000,'catalog',0,'["a"]','https://ekodi.kr/ekodimall/p/exp',NULL);
    INSERT INTO products VALUES ('p_cheap','싼 상품',6000,'published',50,'domeggook',1500,2500,'catalog',0,'["a"]','https://ekodi.kr/ekodimall/p/cheap',NULL);
    INSERT INTO products VALUES ('p_noimg','이미지 없음',3000,'published',50,'domeggook',500,1000,'catalog',0,'[]','u',NULL);
    INSERT INTO products VALUES ('p_lowstock','재고 부족',3000,'published',2,'domeggook',500,1000,'catalog',0,'["a"]','u',NULL);
    INSERT INTO products VALUES ('p_other','직접판매',1000,'published',50,NULL,NULL,NULL,NULL,0,'["a"]','u',NULL);`);
  const sql = readFileSync(new URL('./migrations/0031_domeggook_pilot_product.sql', import.meta.url), 'utf8');
  db.exec(sql); db.exec(sql);
  const open = db.prepare("SELECT id FROM products WHERE checkout_ready=1").all().map((r) => r.id);
  assert.deepEqual(open, ['p_cheap']);
  assert.equal(db.prepare("SELECT supply_release FROM products WHERE id='p_cheap'").get().supply_release, 'manual');
  const alerts = db.prepare('SELECT kind, product_id, message FROM mall_ops_alerts').all();
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, 'supply.pilot_product_ready');
  assert.match(alerts[0].message, /https:\/\/ekodi\.kr\/ekodimall\/p\/cheap/);
  assert.equal(isImmediate({ severity: 'warn', kind: 'supply.pilot_product_ready' }), true);
  assert.ok(readdirSync(new URL('./migrations/', import.meta.url)).includes('0031_domeggook_pilot_product.sql'));
});

test('pilot migration reports when no product qualifies and opens nothing', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { readFileSync } = await import('node:fs');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE products (id TEXT PRIMARY KEY, name TEXT, price INTEGER, status TEXT, stock_quantity INTEGER, supply_provider TEXT,
    supply_cost INTEGER, supply_shipping INTEGER, supply_release TEXT, checkout_ready INTEGER DEFAULT 0, images_json TEXT, public_url TEXT, updated_at TEXT);
    CREATE TABLE mall_ops_alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, severity TEXT, kind TEXT, order_id TEXT, product_id TEXT, message TEXT,
    status TEXT, occurrences INTEGER, created_at TEXT, updated_at TEXT);
    INSERT INTO products VALUES ('p_exp','비싼 상품',20000,'published',50,'domeggook',9000,3000,'catalog',0,'["a"]','u',NULL);`);
  db.exec(readFileSync(new URL('./migrations/0031_domeggook_pilot_product.sql', import.meta.url), 'utf8'));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM products WHERE checkout_ready=1').get().n, 0);
  assert.deepEqual(db.prepare('SELECT kind FROM mall_ops_alerts').all().map((r) => r.kind), ['supply.pilot_product_missing']);
});

// EKODI-MALL-DOMEGGOOK-OPEN-ALL-001: 도매꾹 위탁상품을 에코디비즈 상점에 연결하고 판매 가능한 것만 결제를 연다.
test('open-all migration attaches the verified store and opens only sellable domeggook products', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { readFileSync } = await import('node:fs');
  const { isImmediate } = await import('./operator-notify.js');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE stores (id TEXT PRIMARY KEY, seller_id TEXT, verification_status TEXT);
    CREATE TABLE products (id TEXT PRIMARY KEY, seller_id TEXT, store_id TEXT, seller_type TEXT, sale_type TEXT, name TEXT, price INTEGER, status TEXT,
      stock_quantity INTEGER, supply_provider TEXT, supply_cost INTEGER, supply_shipping INTEGER, supply_release TEXT, checkout_ready INTEGER DEFAULT 0,
      images_json TEXT, public_url TEXT, updated_at TEXT);
    CREATE TABLE mall_ops_alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, severity TEXT, kind TEXT, order_id TEXT, product_id TEXT, message TEXT,
      status TEXT, occurrences INTEGER, created_at TEXT, updated_at TEXT);
    INSERT INTO stores VALUES ('store-ekodibiz','s1','verified'), ('store-x','s2','unverified');
    INSERT INTO products VALUES ('ok','s1',NULL,'individual','direct','ok',2100,'published',50,'domeggook',1500,0,'catalog',0,'["a"]','u',NULL);
    INSERT INTO products VALUES ('loss','s1',NULL,'individual','direct','loss',1000,'published',50,'domeggook',1500,500,'catalog',0,'["a"]','u',NULL);
    INSERT INTO products VALUES ('nostock','s1',NULL,'individual','direct','n',3000,'published',0,'domeggook',1500,0,'catalog',0,'["a"]','u',NULL);
    INSERT INTO products VALUES ('noimg','s1',NULL,'individual','direct','i',3000,'published',5,'domeggook',1500,0,'catalog',0,'[]','u',NULL);
    INSERT INTO products VALUES ('draft','s1',NULL,'individual','direct','d',3000,'draft',5,'domeggook',1500,0,'catalog',0,'["a"]','u',NULL);
    INSERT INTO products VALUES ('unverified','s2',NULL,'individual','direct','u',3000,'published',5,'domeggook',1500,0,'catalog',0,'["a"]','u',NULL);
    INSERT INTO products VALUES ('own','s1','store-ekodibiz','business','direct','own',9900,'published',5,NULL,NULL,NULL,NULL,0,'["a"]','u',NULL);`);
  const sql = readFileSync(new URL('./migrations/0032_domeggook_open_checkout.sql', import.meta.url), 'utf8');
  db.exec(sql); db.exec(sql);
  assert.deepEqual(db.prepare("SELECT id FROM products WHERE checkout_ready=1 ORDER BY id").all().map((r) => r.id), ['ok']);
  const ok = db.prepare("SELECT store_id, seller_type, supply_release FROM products WHERE id='ok'").get();
  assert.deepEqual({ ...ok }, { store_id: 'store-ekodibiz', seller_type: 'business', supply_release: 'manual' });
  assert.equal(db.prepare("SELECT store_id FROM products WHERE id='unverified'").get().store_id, null, 'unverified store never attached');
  assert.equal(db.prepare("SELECT store_id FROM products WHERE id='loss'").get().store_id, 'store-ekodibiz', 'store attached even when not opened');
  assert.equal(db.prepare("SELECT checkout_ready FROM products WHERE id='own'").get().checkout_ready, 0, 'non-domeggook products untouched');
  const alerts = db.prepare('SELECT kind, message FROM mall_ops_alerts').all();
  assert.equal(alerts.length, 1);
  assert.match(alerts[0].message, /결제 가능 1개 \/ 도매꾹 상품 전체 6개/);
  assert.doesNotMatch(alerts[0].message, /\\"/);
  assert.equal(isImmediate({ severity: 'warn', kind: 'supply.open_all_done' }), true);
});

test('importer attaches new domeggook products to the seller verified store', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('./domeggook-import.js', import.meta.url), 'utf8');
  assert.match(src, /EKODI-MALL-DOMEGGOOK-OPEN-ALL-001[\s\S]{0,400}seller_type='business' WHERE id=\? AND seller_id=\? AND store_id IS NULL/);
});
