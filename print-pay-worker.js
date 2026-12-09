// EKODI-PRINT-PAY-001 — 에코디인쇄 토스 카드결제 (2026-12-09 소유자 지시).
// 큐티인 Worker(ekodi-qtin-order)에 함께 배포되어 같은 실결제 상점(MID q_ekodib62hb) 키를 쓴다. 키는 Worker secret 에만 있다.
//  • 금액은 서버가 Supabase 의 본인 주문(RLS, 고객 토큰)과 단가표로 다시 계산한다. 브라우저 금액은 쓰지 않는다.
//  • 결제 승인 후 토스 결제 조회 결과(주문번호·금액·DONE)가 원장과 같을 때만 '결제 완료'로 기록한다.
//  • 외주(와우프레스) 주문은 관리자가 직접 하고, 진행 단계(발주·발송·완료)만 관리자 토큰으로 기록한다.
import PRICES from './print-studio/unit-prices.json' with { type: 'json' };
import * as ekodipay from './ekodipay-core.js';
import { checkoutAmount } from './print-pay-core.js';

export const PRINT_PAY_BASE = '/print/pay';
const API = `${PRINT_PAY_BASE}/api`;
const SB_URL = 'https://renzehysxirjilvdxacv.supabase.co';
const SB_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ORDER_ID = /^PRINT-[A-Za-z0-9_-]{8,56}$/;
const KIND = { cards: '명함', banners: '현수막', flyers: '전단지', posters: '포스터', stickers: '스티커', booklets: '리플릿·책자' };
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

function headers(extra = {}) {
  return { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY', 'cache-control': 'no-store', ...extra };
}
function json(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: headers({ 'content-type': 'application/json; charset=utf-8' }) }); }
function html(body, nonce, status = 200) {
  const csp = ["default-src 'self'", "img-src 'self' data: https://*.tosspayments.com https://*.toss.im", "style-src 'self' 'unsafe-inline'",
    `script-src 'self' 'nonce-${nonce}' https://js.tosspayments.com`, `connect-src 'self' https://*.tosspayments.com https://*.toss.im ${SB_URL}`,
    'frame-src https://*.tosspayments.com https://*.toss.im', "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self' https://*.tosspayments.com https://*.toss.im"].join('; ');
  return new Response(body, { status, headers: headers({ 'content-type': 'text/html; charset=utf-8', 'content-security-policy': csp }) });
}
const nonce = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/[^A-Za-z0-9]/g, '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';
const staging = env => String(env?.DATA_MODE || '') === 'isolated-staging';
const readiness = env => ekodipay.readiness(env, { profileId: ekodipay.activeProfileId(env), staging: staging(env) });

async function sb(token, path, fetcher = fetch) {
  const r = await fetcher(SB_URL + path, { headers: { apikey: SB_KEY, authorization: `Bearer ${token}` } });
  if (!r.ok) { const e = new Error('SUPABASE_' + r.status); e.status = r.status; throw e; }
  return r.json();
}
function bearer(request) { const m = /^Bearer\s+([A-Za-z0-9._-]{20,4096})$/.exec(request.headers.get('authorization') || ''); return m ? m[1] : ''; }
export async function principal(request, fetcher = fetch) {
  const token = bearer(request);
  if (!token) return null;
  try { const u = await sb(token, '/auth/v1/user', fetcher); return UUID.test(u?.id || '') ? { id: u.id, email: clean(u.email, 200), token } : null; }
  catch { return null; }
}
async function isManager(who, fetcher) {
  try { const ops = await sb(who.token, `/rest/v1/print_service_operators?select=role,active&user_id=eq.${who.id}`, fetcher); return Array.isArray(ops) && ops.some(o => o.active); }
  catch { return false; }
}
async function ownRows(who, ids, fetcher) {
  const rows = await sb(who.token, `/rest/v1/print_requests?select=id,owner_id,product_key,service_mode,format_label,quantity,headline,fulfillment_mode,design_snapshot&id=in.(${ids.join(',')})`, fetcher);
  return (Array.isArray(rows) ? rows : []).filter(r => r.owner_id === who.id);
}
/** 판매가 조회(공개 함수, 원가는 돌려주지 않는 anon 키로 호출). */
export function priceQuote(fetcher = fetch) {
  return async (product, label, qty, sides) => {
    try {
      const r = await fetcher(SB_URL + '/rest/v1/rpc/print_price_quote', { method: 'POST', headers: { apikey: SB_KEY, authorization: `Bearer ${SB_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ p_product: String(product || ''), p_label: String(label || ''), p_qty: Math.trunc(Number(qty)) || 0, p_sides: String(sides || '단면') }) });
      if (!r.ok) return undefined;
      const q = await r.json();
      return q && typeof q === 'object' ? { sale: Number(q.sale) || 0 } : null;
    } catch { return undefined; }
  };
}
async function audit(env, orderId, actor, action, detail = '') {
  await env.DB.prepare('INSERT INTO print_pay_audit(order_id,actor,action,detail,created_at) VALUES(?,?,?,?,?)')
    .bind(orderId, clean(actor, 80), action, clean(typeof detail === 'string' ? detail : JSON.stringify(detail), 500), new Date().toISOString()).run();
}
async function paidRequestIds(env, ids) {
  if (!ids.length) return new Set();
  const q = await env.DB.prepare(`SELECT i.request_id FROM print_pay_items i JOIN print_pay_orders o ON o.id=i.order_id WHERE o.status='paid' AND i.request_id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
  return new Set((q.results || []).map(r => r.request_id));
}

/** POST /print/pay/api/orders {ids} — 본인 주문만, 서버 계산 금액으로 결제 대기 주문 생성. */
export async function createOrder(env, request, { fetcher = fetch, now = new Date() } = {}) {
  const ready = readiness(env);
  const who = await principal(request, fetcher);
  if (!who) return json({ error: '로그인이 필요합니다.' }, 401);
  if (!ready.ready || (ready.mode !== 'live' && !(await isManager(who, fetcher)))) return json({ error: '카드결제 준비 중입니다. 잠시 후 다시 시도해 주세요.' }, 503);
  let body; try { body = await request.json(); } catch { body = null; }
  const ids = [...new Set((Array.isArray(body?.ids) ? body.ids : []).map(String))].filter(id => UUID.test(id)).slice(0, 20);
  if (!ids.length) return json({ error: '결제할 주문을 찾지 못했습니다.' }, 400);
  let rows;
  try { rows = await ownRows(who, ids, fetcher); } catch { return json({ error: '주문을 불러오지 못했습니다.' }, 502); }
  if (rows.length !== ids.length) return json({ error: '본인 주문만 결제할 수 있습니다.' }, 403);
  const paid = await paidRequestIds(env, ids);
  if (paid.size) return json({ error: '이미 결제된 주문이 포함되어 있습니다.', paid: [...paid] }, 409);
  const quote = await checkoutAmount(PRICES, rows, priceQuote(fetcher));
  if (!quote) return json({ error: '자동 견적이 없는 주문이 있어 카드결제를 할 수 없습니다. 담당자 견적 후 결제해 주세요.' }, 422);
  const orderId = `PRINT-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const first = rows.find(r => r.id === quote.items[0].id) || rows[0];
  const orderName = clean(`에코디인쇄 ${KIND[first.product_key] || '인쇄'} ${clean(first.headline, 30)}${rows.length > 1 ? ` 외 ${rows.length - 1}건` : ''}`, 100);
  const ts = now.toISOString(), expires = new Date(now.getTime() + 30 * 60e3).toISOString();
  const stmts = [env.DB.prepare('INSERT INTO print_pay_orders(id,owner_id,amount,order_name,breakdown,price_version,status,expires_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .bind(orderId, who.id, quote.amount, orderName, JSON.stringify(quote), quote.version, 'payment_pending', expires, ts, ts)];
  for (const it of quote.items) stmts.push(env.DB.prepare('INSERT INTO print_pay_items(order_id,request_id,amount) VALUES(?,?,?)').bind(orderId, it.id, it.subtotal));
  await env.DB.batch(stmts);
  await audit(env, orderId, `user:${who.id}`, 'order.created', { amount: quote.amount, mode: ready.mode });
  const base = String(env.PRINT_PUBLIC_BASE_URL || 'https://ekodi.kr/print/pay').replace(/\/$/, '');
  return json({ orderId, orderName, amount: quote.amount, breakdown: quote, mode: ready.mode,
    clientKey: ekodipay.merchantKeys(env, ready.profile).clientKey, customerKey: `print-${who.id}`,
    widgetVariant: String(env.TOSS_WIDGET_VARIANT || 'qtin'), customerEmail: who.email || undefined,
    successUrl: `${base}/success`, failUrl: `${base}/fail` }, 201);
}

/** 토스 결제 승인 — 원장 금액과 토스 결제 조회 결과가 같아야 완료. */
export async function confirm(env, { paymentKey, orderId, amount }, { toss = ekodipay.tossRequest, now = new Date() } = {}) {
  if (!ORDER_ID.test(String(orderId || '')) || !/^[A-Za-z0-9_-]{6,220}$/.test(String(paymentKey || ''))) return { ok: false, message: '결제 정보가 올바르지 않습니다.' };
  const ready = readiness(env);
  if (!ready.ready) return { ok: false, message: '카드결제 준비 중입니다.' };
  const order = await env.DB.prepare('SELECT * FROM print_pay_orders WHERE id=?').bind(orderId).first();
  if (!order) return { ok: false, message: '결제 주문을 찾지 못했습니다.' };
  if (order.status === 'paid') return order.payment_key === paymentKey ? { ok: true, order } : { ok: false, message: '이미 다른 결제로 완료된 주문입니다.' };
  if (Math.trunc(Number(amount)) !== Number(order.amount)) { await audit(env, orderId, 'toss', 'confirm.amount_mismatch', { amount }); return { ok: false, message: '결제 금액이 주문 금액과 달라 승인하지 않았습니다.' }; }
  if (order.status !== 'payment_pending' || new Date(order.expires_at) < now) return { ok: false, message: '결제 시간이 지났습니다. 다시 결제해 주세요.' };
  let payment;
  try { payment = await toss(env, ready.profile, '/v1/payments/confirm', { method: 'POST', body: { paymentKey, orderId, amount: order.amount }, idempotencyKey: `print-confirm-${orderId}` }); }
  catch (error) {
    await audit(env, orderId, 'toss', 'confirm.failed', { code: error?.code, status: error?.status });
    if (error?.code === 'ALREADY_PROCESSED_PAYMENT') payment = await toss(env, ready.profile, `/v1/payments/${encodeURIComponent(paymentKey)}`, {}).catch(() => null);
    if (!payment) return { ok: false, message: error?.message || '결제 승인에 실패했습니다.' };
  }
  if (payment.orderId !== orderId || Math.trunc(Number(payment.totalAmount)) !== Number(order.amount) || payment.status !== 'DONE') {
    await audit(env, orderId, 'toss', 'confirm.mismatch', { orderId: payment.orderId, total: payment.totalAmount, status: payment.status });
    return { ok: false, message: '결제 정보가 주문과 일치하지 않아 관리자 확인이 필요합니다.' };
  }
  const ts = now.toISOString();
  await env.DB.prepare(`UPDATE print_pay_orders SET status='paid', payment_key=?, payment_method=?, approved_at=?, receipt_url=?, updated_at=? WHERE id=? AND status='payment_pending'`)
    .bind(clean(paymentKey, 220), clean(payment.method, 60), clean(payment.approvedAt, 60) || ts, clean(payment.receipt?.url, 500), ts, orderId).run();
  await audit(env, orderId, 'toss', 'payment.paid', { method: payment.method });
  return { ok: true, order: await env.DB.prepare('SELECT * FROM print_pay_orders WHERE id=?').bind(orderId).first() };
}

/** GET /print/pay/api/status?ids= — 본인 주문(관리자는 전체)의 결제·진행 상태. */
export async function status(env, request, url, { fetcher = fetch } = {}) {
  const who = await principal(request, fetcher);
  if (!who) return json({ error: '로그인이 필요합니다.' }, 401);
  const ids = [...new Set(String(url.searchParams.get('ids') || '').split(','))].filter(id => UUID.test(id)).slice(0, 100);
  const manager = await isManager(who, fetcher);
  const ready = readiness(env);
  if (!ids.length) return json({ manager, payReady: ready.ready && ready.mode === 'live', items: {} });
  let visible;
  try { visible = await sb(who.token, `/rest/v1/print_requests?select=id&id=in.(${ids.join(',')})`, fetcher); } catch { return json({ error: '주문을 불러오지 못했습니다.' }, 502); }
  const allowed = (Array.isArray(visible) ? visible : []).map(r => r.id).filter(id => ids.includes(id));
  const items = {};
  if (allowed.length) {
    const q = await env.DB.prepare(`SELECT i.request_id, o.id order_id, o.amount, o.status, o.approved_at, o.payment_method, o.receipt_url, o.vendor_ref, o.shipped_ref, o.completed_at
      FROM print_pay_items i JOIN print_pay_orders o ON o.id=i.order_id WHERE o.status='paid' AND i.request_id IN (${allowed.map(() => '?').join(',')})`).bind(...allowed).all();
    for (const r of q.results || []) items[r.request_id] = { orderId: r.order_id, amount: r.amount, paidAt: r.approved_at, method: r.payment_method, receipt: r.receipt_url || '',
      vendor: manager ? r.vendor_ref || '' : !!r.vendor_ref, shipped: manager ? r.shipped_ref || '' : r.shipped_ref || '', completed: r.completed_at || '' };
  }
  return json({ manager, payReady: ready.ready && ready.mode === 'live', items });
}

/** POST /print/pay/api/admin/progress {orderId, step, ref} — 관리자 전용: 외주 발주 → 발송 → 완료. */
export async function progress(env, request, { fetcher = fetch, now = new Date() } = {}) {
  const who = await principal(request, fetcher);
  if (!who || !(await isManager(who, fetcher))) return json({ error: '관리자만 기록할 수 있습니다.' }, 403);
  let body; try { body = await request.json(); } catch { body = null; }
  const orderId = String(body?.orderId || ''), step = String(body?.step || ''), ref = clean(body?.ref, 200);
  if (!ORDER_ID.test(orderId) || !['vendor', 'shipped', 'completed'].includes(step) || (step !== 'completed' && !ref)) return json({ error: '입력값을 확인해 주세요.' }, 400);
  const order = await env.DB.prepare('SELECT * FROM print_pay_orders WHERE id=?').bind(orderId).first();
  if (!order || order.status !== 'paid') return json({ error: '결제 완료된 주문만 기록할 수 있습니다.' }, 409);
  if (step === 'shipped' && !order.vendor_ref) return json({ error: '외주 발주를 먼저 기록하세요.' }, 409);
  if (step === 'completed' && !order.vendor_ref) return json({ error: '외주 발주를 먼저 기록하세요.' }, 409);
  const col = { vendor: 'vendor_ref', shipped: 'shipped_ref', completed: 'completed_at' }[step];
  const ts = now.toISOString();
  await env.DB.prepare(`UPDATE print_pay_orders SET ${col}=?, updated_at=? WHERE id=?`).bind(step === 'completed' ? ts : ref, ts, orderId).run();
  await audit(env, orderId, `manager:${who.id}`, `progress.${step}`, ref);
  return json({ ok: true });
}

function shell(title, body, n, script = '') {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · 에코디인쇄</title>
<meta name="robots" content="noindex"><style>body{margin:0;font-family:system-ui,-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;background:#f3f6f4;color:#14201b}
main{max-width:560px;margin:0 auto;padding:24px 16px 64px}h1{font-size:1.35rem}.card{background:#fff;border-radius:14px;padding:18px;margin:14px 0;box-shadow:0 1px 3px #0001}
.row{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid #eef2ef}.row b{white-space:nowrap}.total{font-size:1.15rem}
.button{display:inline-block;width:100%;box-sizing:border-box;text-align:center;padding:14px;border-radius:12px;border:0;background:#174a3c;color:#fff;font-size:1rem;font-weight:700;text-decoration:none;cursor:pointer}
.button[disabled]{opacity:.5}.link{display:inline-block;margin-top:12px;color:#174a3c}.msg{color:#b42318;min-height:1.2em}small{color:#5b6b64}</style></head>
<body><main><a class="link" href="/print/status/">← 진행 현황</a><h1>${esc(title)}</h1>${body}</main>${script ? `<script nonce="${n}">${script}</script>` : ''}</body></html>`;
}

/* 결제 페이지 스크립트: 같은 출처의 EKODI 로그인 세션으로 서버에 결제 주문을 만들고 토스 결제창을 연다. */
function checkoutClient() {
  const $ = id => document.getElementById(id);
  const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';
  const ids = (new URLSearchParams(location.search).get('ids') || '').split(',').filter(Boolean);
  function token() {
    try { const raw = JSON.parse(localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token') || 'null'); const s = raw?.currentSession || raw?.session || raw;
      return s?.access_token && Number(s.expires_at || 0) * 1000 > Date.now() + 30000 ? s.access_token : ''; } catch { return ''; }
  }
  const msg = t => { $('msg').textContent = t; };
  let data = null, widgets = null;
  async function start() {
    const t = token();
    if (!t) { msg('로그인 후 결제할 수 있습니다.'); $('pay').textContent = '로그인하기'; $('pay').disabled = false; $('pay').onclick = () => { location.href = '/print/status/'; }; return; }
    if (!ids.length) { msg('결제할 주문이 없습니다.'); return; }
    const r = await fetch('/print/pay/api/orders', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t }, body: JSON.stringify({ ids }) });
    data = await r.json().catch(() => ({}));
    if (!r.ok) { msg(data.error || '결제를 준비하지 못했습니다.'); return; }
    const b = data.breakdown, list = $('lines'); list.replaceChildren();
    const line = (k, v, cls) => { const d = document.createElement('div'); d.className = 'row' + (cls ? ' ' + cls : ''); const s = document.createElement('span'); s.textContent = k; const w = document.createElement('b'); w.textContent = v; d.append(s, w); list.append(d); };
    line('주문', data.orderName);
    line('인쇄·제작 (부가세 별도)', won(b.subtotal)); line('부가세', won(b.vat)); line('배송비', b.shipping ? won(b.shipping) : '무료'); line('결제 금액', won(data.amount), 'total');
    if (typeof window.TossPayments !== 'function') { msg('결제 모듈을 불러오지 못했습니다. 새로고침해 주세요.'); return; }
    if (/^(test|live)_gck_/.test(String(data.clientKey || ''))) {
      widgets = window.TossPayments(data.clientKey).widgets({ customerKey: data.customerKey });
      await widgets.setAmount({ currency: 'KRW', value: data.amount });
      await Promise.all([widgets.renderPaymentMethods({ selector: '#methods', variantKey: data.widgetVariant || 'qtin' }), widgets.renderAgreement({ selector: '#agreement', variantKey: 'AGREEMENT' })]);
    }
    $('pay').textContent = won(data.amount) + ' 결제하기'; $('pay').disabled = false;
  }
  $('pay').addEventListener('click', async () => {
    if (!data) return;
    $('pay').disabled = true; msg('');
    const req = { orderId: data.orderId, orderName: data.orderName, successUrl: data.successUrl, failUrl: data.failUrl };
    if (data.customerEmail) req.customerEmail = data.customerEmail;
    try {
      if (widgets) await widgets.requestPayment(req);
      else await window.TossPayments(data.clientKey).payment({ customerKey: data.customerKey }).requestPayment({ ...req, method: 'CARD', amount: { currency: 'KRW', value: data.amount } });
    } catch (e) { msg(e?.message || '결제를 진행하지 못했습니다.'); $('pay').disabled = false; }
  });
  start().catch(() => msg('결제를 준비하지 못했습니다. 새로고침해 주세요.'));
}

export function renderCheckout() {
  const n = nonce();
  const body = `<div class="card"><div id="lines"><small>주문 금액을 확인하는 중…</small></div></div>
<div id="methods"></div><div id="agreement"></div><p class="msg" id="msg"></p>
<button type="button" class="button" id="pay" disabled>결제 준비 중</button>
<p><small>금액은 에코디인쇄 단가표로 서버에서 다시 계산됩니다. 결제 후 담당자가 외주 인쇄를 발주합니다. 판매자: 에코디비즈</small></p>
<script src="https://js.tosspayments.com/v2/standard"></script>`;
  // esbuild keepNames 가 넣는 __name 호출이 브라우저에서도 동작하도록 큐티인과 같은 prelude 를 붙인다.
  return html(shell('카드 결제', body, n, `(()=>{const __name=(target,value)=>Object.defineProperty(target,"name",{value,configurable:true});\n(${checkoutClient.toString()})();})();`), n);
}

export async function handlePrintPay(request, env, { fetcher = fetch, toss } = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method;
  if (path === PRINT_PAY_BASE && method === 'GET') return renderCheckout();
  if (path === `${API}/orders` && method === 'POST') return createOrder(env, request, { fetcher });
  if (path === `${API}/status` && method === 'GET') return status(env, request, url, { fetcher });
  if (path === `${API}/admin/progress` && method === 'POST') return progress(env, request, { fetcher });
  if (path === `${PRINT_PAY_BASE}/success` && method === 'GET') {
    const r = await confirm(env, { paymentKey: url.searchParams.get('paymentKey'), orderId: url.searchParams.get('orderId'), amount: url.searchParams.get('amount') }, toss ? { toss } : {});
    const n = nonce();
    const body = r.ok
      ? `<div class="card"><p><b>${esc(r.order.order_name)}</b></p><div class="row"><span>결제 금액</span><b>${won(r.order.amount)}</b></div><p>결제가 완료되었습니다. 담당자가 인쇄를 발주하고 진행 현황에서 알려 드립니다.</p>${r.order.receipt_url ? `<a class="link" href="${esc(r.order.receipt_url)}" rel="noopener" target="_blank">카드 영수증</a>` : ''}</div><a class="button" href="/print/status/">진행 현황 보기</a>`
      : `<div class="card"><p class="msg">${esc(r.message)}</p></div><a class="button" href="/print/status/">진행 현황으로</a>`;
    return html(shell(r.ok ? '결제 완료' : '결제 확인 필요', body, n), n, r.ok ? 200 : 409);
  }
  if (path === `${PRINT_PAY_BASE}/fail` && method === 'GET') {
    const n = nonce(), orderId = String(url.searchParams.get('orderId') || '');
    if (ORDER_ID.test(orderId)) { await env.DB.prepare(`UPDATE print_pay_orders SET status='payment_failed', updated_at=? WHERE id=? AND status='payment_pending'`).bind(new Date().toISOString(), orderId).run().catch(() => {}); }
    return html(shell('결제가 취소되었습니다', `<div class="card"><p>${esc(clean(url.searchParams.get('message'), 200) || '결제가 완료되지 않았습니다.')}</p></div><a class="button" href="/print/status/">진행 현황에서 다시 결제</a>`, n), n);
  }
  return json({ error: 'not found' }, 404);
}
