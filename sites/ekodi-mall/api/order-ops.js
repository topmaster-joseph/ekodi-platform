// EKODI-MALL-ORDER-OPS-001: 운영자용 주문·발주 관리.
// 주문(결제) ↔ 공급처 발주(도매꾹) ↔ 송장을 한 줄로 보여준다. 구매자 정보는 목록에서 가리고,
// 상세 열람은 운영자 감사기록(mall_ops_audit)을 남긴 뒤에만 보여준다.
import { authorizeVerificationOperations } from './verification.js';
import { MANUAL_RETRY_MARK } from './domeggook-order.js';

const BASE = '/api/internal/operations/orders';
const isoNow = () => new Date().toISOString();
const maskName = (v) => { const s = String(v || ''); return s.length <= 1 ? s : s.length === 2 ? `${s[0]}*` : `${s[0]}${'*'.repeat(s.length - 2)}${s[s.length - 1]}`; };
const region = (addr) => String(addr || '').split(/\s+/).slice(0, 2).join(' ');

// 제공 출처: 도매꾹·오너클랜(API 공급사) / 상인 위탁(상인명) / 에코디비즈 자체 / 일반 판매자
export function sourceOf(row) {
  if (row.supply_provider === 'domeggook') return { key: 'domeggook', label: '도매꾹' };
  if (row.supply_provider === 'ownerclan') return { key: 'ownerclan', label: '오너클랜' };
  if (row.source_kind === 'consigned_merchant') return { key: 'merchant', label: `상인 ${row.source_name || ''}`.trim(), contact: row.source_contact || '' };
  if (row.source_kind === 'ekodibiz_own') return { key: 'ekodibiz', label: '에코디비즈 자체' };
  return { key: 'general', label: '일반 판매' };
}
const SOURCE_SQL = {
  domeggook: "p.supply_provider='domeggook'", ownerclan: "p.supply_provider='ownerclan'",
  merchant: "p.supply_provider='' AND p.source_kind='consigned_merchant'", ekodibiz: "p.supply_provider='' AND p.source_kind='ekodibiz_own'",
  general: "p.supply_provider='' AND p.source_kind NOT IN ('consigned_merchant','ekodibiz_own')"
};

export async function listOrderOps(env, { status = '', limit = 50, source = '' } = {}) {
  const lim = Math.max(1, Math.min(200, Number(limit) || 50));
  const conds = [];
  if (status === 'supply_issue') conds.push("s.status IN ('failed','unknown','cancel_requested')");
  else if (status === 'paid') conds.push("o.status='paid'");
  else if (status === 'refunded') conds.push("o.status IN ('refunded','partially_refunded')");
  if (SOURCE_SQL[source]) conds.push(SOURCE_SQL[source]);
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const rows = await env.DB.prepare(`SELECT o.id,o.status,o.quantity,o.gross_amount,o.created_at,o.paid_at,p.name AS product_name,p.share_code,p.supply_provider,p.supply_item_no,p.source_kind,p.source_name,p.source_contact,
      b.name AS buyer_name,b.address1,s.status AS supply_status,s.supplier_order_no,s.supplier_status,s.tracking_company,s.tracking_code,s.last_error,s.expected_cost,s.updated_at AS supply_updated_at
    FROM orders o JOIN products p ON p.id=o.product_id LEFT JOIN order_buyers b ON b.order_id=o.id LEFT JOIN supplier_orders s ON s.order_id=o.id
    ${where} ORDER BY o.created_at DESC LIMIT ?`).bind(lim).all();
  const orders = (rows.results || []).map((r) => ({
    id: r.id, status: r.status, quantity: r.quantity, amount: r.gross_amount, createdAt: r.created_at, paidAt: r.paid_at,
    product: { name: r.product_name, shareCode: r.share_code, supplier: r.supply_provider || '', supplierItemNo: r.supply_item_no || '' },
    source: sourceOf(r),
    buyer: r.buyer_name ? { name: maskName(r.buyer_name), region: region(r.address1) } : null,
    supply: r.supply_status ? { status: r.supply_status, orderNo: r.supplier_order_no || '', supplierStatus: r.supplier_status || '', trackingCompany: r.tracking_company || '',
      trackingCode: r.tracking_code || '', error: r.last_error || '', expectedCost: r.expected_cost, updatedAt: r.supply_updated_at } : null
  }));
  const one = async (sql) => Number((await env.DB.prepare(sql).first())?.n || 0);
  const summary = {
    paid: await one("SELECT COUNT(*) n FROM orders WHERE status='paid'"),
    placed: await one("SELECT COUNT(*) n FROM supplier_orders WHERE status IN ('placed','shipping','delivered')"),
    shipping: await one("SELECT COUNT(*) n FROM supplier_orders WHERE status='shipping'"),
    issues: await one("SELECT COUNT(*) n FROM supplier_orders WHERE status IN ('failed','unknown','cancel_requested')"),
    awaitingSupply: await one("SELECT COUNT(*) n FROM orders o JOIN products p ON p.id=o.product_id LEFT JOIN supplier_orders s ON s.order_id=o.id WHERE o.status='paid' AND p.supply_provider<>'' AND s.id IS NULL")
  };
  const bySource = await env.DB.prepare(`SELECT CASE WHEN p.supply_provider<>'' THEN p.supply_provider WHEN p.source_kind='consigned_merchant' THEN 'merchant'
      WHEN p.source_kind='ekodibiz_own' THEN 'ekodibiz' ELSE 'general' END AS k, COUNT(*) n, SUM(CASE WHEN o.status='paid' THEN o.gross_amount ELSE 0 END) amount
    FROM orders o JOIN products p ON p.id=o.product_id GROUP BY k`).all();
  summary.bySource = Object.fromEntries((bySource.results || []).map((r) => [r.k, { orders: Number(r.n || 0), paidAmount: Number(r.amount || 0) }]));
  const probe = await env.DB.prepare("SELECT result_status,metadata_json,checked_at FROM supplier_connector_checks WHERE external_ref='probe:login' ORDER BY checked_at DESC LIMIT 1").first().catch(() => null);
  let emoney = null, emoneyLow = null; try { const m = JSON.parse(probe?.metadata_json || '{}'); emoney = m.emoney ?? null; emoneyLow = typeof m.emoneyLow === 'boolean' ? m.emoneyLow : null; } catch {}
  return { orders, summary, supplier: { domeggookLogin: probe?.result_status || 'unknown', emoney, emoneyLow, checkedAt: probe?.checked_at || null } };
}

async function audit(env, actor, action, orderId, meta = {}) {
  await env.DB.prepare('INSERT INTO mall_ops_audit (actor,action,seller_id,store_id,product_id,request_id,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?)')
    .bind(actor, action, null, null, null, orderId, JSON.stringify(meta).slice(0, 2000), isoNow()).run().catch(() => {});
}

export async function handleOrderOpsRequest(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(BASE)) return null;
  if (!env.DB) return { status: 503, body: { error: 'Mall database is not bound.' } };
  const auth = await authorizeVerificationOperations(request, env);
  if (!auth.ok) return { status: auth.status, body: { error: auth.error } };
  if (request.method === 'GET' && url.pathname === BASE) {
    return { status: 200, body: { ...(await listOrderOps(env, { status: url.searchParams.get('status') || '', source: url.searchParams.get('source') || '', limit: url.searchParams.get('limit') })), actor: auth.actor } };
  }
  const detail = url.pathname.match(/^\/api\/internal\/operations\/orders\/([A-Za-z0-9_-]{4,80})\/buyer$/);
  if (request.method === 'GET' && detail) {
    const buyer = await env.DB.prepare('SELECT name,phone,email,postcode,address1,address2,memo FROM order_buyers WHERE order_id=?').bind(detail[1]).first();
    if (!buyer) return { status: 404, body: { error: '받는 분 정보가 없습니다.' } };
    await audit(env, auth.actor, 'order.buyer.viewed', detail[1]);
    return { status: 200, body: { buyer } };
  }
  const history = url.pathname.match(/^\/api\/internal\/operations\/orders\/([A-Za-z0-9_-]{4,80})\/history$/);
  if (request.method === 'GET' && history) {
    const rows = await env.DB.prepare("SELECT actor,action,metadata_json,created_at FROM mall_ops_audit WHERE request_id=? AND action LIKE 'order.%' ORDER BY id DESC LIMIT 50").bind(history[1]).all();
    return { status: 200, body: { events: (rows.results || []).map((r) => { let meta = {}; try { meta = JSON.parse(r.metadata_json || '{}'); } catch {} return { actor: r.actor, action: r.action, meta, at: r.created_at }; }) } };
  }
  const retry = url.pathname.match(/^\/api\/internal\/operations\/orders\/([A-Za-z0-9_-]{4,80})\/retry-supply$/);
  if (request.method === 'POST' && retry) {
    // 실패(failed)만 재시도한다. 응답불명(unknown)은 이중 발주 위험이 있어 도매꾹 구매내역 확인 후 수동 처리.
    const row = await env.DB.prepare('SELECT s.id,s.status,s.supplier_order_no,o.status AS order_status FROM supplier_orders s JOIN orders o ON o.id=s.order_id WHERE s.order_id=?').bind(retry[1]).first();
    if (!row) return { status: 404, body: { error: '발주 기록이 없습니다. 결제완료 주문은 10분 안에 자동 발주됩니다.' } };
    if (row.status !== 'failed') return { status: 409, body: { error: row.status === 'unknown' ? '응답불명 발주는 이중 발주 방지를 위해 도매꾹 구매내역을 먼저 확인해 주세요.' : `재시도할 수 없는 상태입니다(${row.status}).` } };
    if (row.supplier_order_no) return { status: 409, body: { error: '이미 도매꾹 주문번호가 있는 주문입니다. 중복 발주를 막았습니다.' } };
    if (row.order_status !== 'paid') return { status: 409, body: { error: '결제완료 상태인 주문만 다시 발주할 수 있습니다.' } };
    const marked = await env.DB.prepare("UPDATE supplier_orders SET last_error=?,updated_at=? WHERE id=? AND status='failed' AND supplier_order_no IS NULL").bind(MANUAL_RETRY_MARK, isoNow(), row.id).run();
    if (marked?.meta && marked.meta.changes === 0) return { status: 409, body: { error: '발주 상태가 방금 바뀌었습니다. 새로고침 후 확인해 주세요.' } };
    await audit(env, auth.actor, 'order.supply.retry_requested', retry[1]);
    return { status: 202, body: { ok: true, message: '다음 자동 실행(10분 이내)에 다시 발주합니다.' } };
  }
  return { status: 404, body: { error: 'Order ops route not found.' } };
}
