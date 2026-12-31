// EKODI Invest — live stage 1: owner-approved small orders through Toss (INVEST-LIVE-STAGE1-001).
// Owner decision 2027-01-01: total 1,000,000 KRW, per order 100,000 KRW, daily buys 300,000 KRW,
// KR stocks/ETF only, LIMIT only, regular session only, every order approved by the owner with OTP.
//
// Locks (all must hold for money to move):
//   1. INVEST_LIVE_STAGE1_ENABLED === 'true' on the Worker, and the owner kill switch is off.
//   2. The owner, with OTP (AAL2), creates and confirms the exact order (the confirmation is the approval).
//   3. The order is claimed within 10 minutes by the Toss relay PC that holds the lease, and that PC
//      has TOSS_ORDER_ENABLED=true with its own per-order cap. Workers never call Toss.
// The legacy POST /live/orders endpoint stays hard-locked (423); this is a separate, capped path.
export const LIVE_STAGE1 = Object.freeze({
  id: 'live-stage1-owner-approved-v1',
  totalCapitalKrw: 1_000_000,
  perOrderKrw: 100_000,
  dailyBuyKrw: 300_000,
  approvalTtlMs: 10 * 60e3,
  market: 'KR', orderType: 'LIMIT',
  session: { open: '09:00', lastApproval: '15:20', close: '15:30' },
});
const SYMBOL_RE = /^[0-9]{6}$/;
const KST = 9 * 3600e3;
const kstParts = now => { const d = new Date(now + KST); return { day: d.toISOString().slice(0, 10), dow: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes() }; };
export const stage1Enabled = env => String(env?.INVEST_LIVE_STAGE1_ENABLED || '').trim() === 'true';

// Pure: may an order be approved right now (weekday 09:00–15:20 KST)? Holidays are refused by Toss.
export function inApprovalWindow(now) {
  const { dow, min } = kstParts(now);
  return dow >= 1 && dow <= 5 && min >= 9 * 60 && min <= 15 * 60 + 20;
}

// Pure: validate an order request against stage-1 rules and current usage.
export function validateStage1Order(input, { now = Date.now(), usage = { dailyBuyKrw: 0, openExposureKrw: 0 } } = {}) {
  const symbol = String(input?.symbol ?? '').trim();
  const side = String(input?.side ?? '').trim().toUpperCase();
  const quantity = Number(input?.quantity), limitPrice = Number(input?.limitPrice), confirmAmount = Number(input?.confirmAmount);
  if (!SYMBOL_RE.test(symbol)) return { ok: false, code: 'SYMBOL_KR_6_DIGITS_REQUIRED' };
  if (side !== 'BUY' && side !== 'SELL') return { ok: false, code: 'SIDE_INVALID' };
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10_000) return { ok: false, code: 'QUANTITY_INVALID' };
  if (!Number.isSafeInteger(limitPrice) || limitPrice < 1 || limitPrice > 10_000_000) return { ok: false, code: 'PRICE_INVALID' };
  const amount = quantity * limitPrice;
  if (!Number.isSafeInteger(amount) || amount > LIVE_STAGE1.perOrderKrw) return { ok: false, code: 'PER_ORDER_CAP_EXCEEDED', amount, cap: LIVE_STAGE1.perOrderKrw };
  if (confirmAmount !== amount) return { ok: false, code: 'AMOUNT_CONFIRMATION_MISMATCH', amount };
  if (!inApprovalWindow(now)) return { ok: false, code: 'OUTSIDE_APPROVAL_WINDOW' };
  if (side === 'BUY') {
    if (usage.dailyBuyKrw + amount > LIVE_STAGE1.dailyBuyKrw) return { ok: false, code: 'DAILY_BUY_CAP_EXCEEDED', remaining: Math.max(0, LIVE_STAGE1.dailyBuyKrw - usage.dailyBuyKrw) };
    if (usage.openExposureKrw + amount > LIVE_STAGE1.totalCapitalKrw) return { ok: false, code: 'TOTAL_CAPITAL_CAP_EXCEEDED', remaining: Math.max(0, LIVE_STAGE1.totalCapitalKrw - usage.openExposureKrw) };
  }
  return { ok: true, order: { symbol, side, quantity, limitPrice, amount } };
}

const ACTIVE_BUY = `status IN ('approved','dispatched','submitted','partial','filled')`;
export async function stage1Usage(db, subject, now = Date.now()) {
  const day = kstParts(now).day;
  // Daily buys: anything approved today that has not been canceled/rejected/expired.
  const daily = await db.prepare(`SELECT COALESCE(SUM(CASE WHEN status IN ('filled','partial') THEN filled_amount ELSE amount END),0) AS v FROM investment_live_orders WHERE subject_type=? AND subject_key=? AND side='BUY' AND kst_day=? AND ${ACTIVE_BUY}`).bind(subject.type, subject.key, day).first();
  // Exposure: buys committed or filled minus sells filled (stage-1 orders only).
  const buys = await db.prepare(`SELECT COALESCE(SUM(CASE WHEN status IN ('filled','partial') THEN filled_amount ELSE amount END),0) AS v FROM investment_live_orders WHERE subject_type=? AND subject_key=? AND side='BUY' AND ${ACTIVE_BUY}`).bind(subject.type, subject.key).first();
  const sells = await db.prepare(`SELECT COALESCE(SUM(filled_amount),0) AS v FROM investment_live_orders WHERE subject_type=? AND subject_key=? AND side='SELL' AND status IN ('filled','partial')`).bind(subject.type, subject.key).first();
  return { day, dailyBuyKrw: Number(daily?.v || 0), openExposureKrw: Math.max(0, Number(buys?.v || 0) - Number(sells?.v || 0)) };
}

async function halted(db) {
  try { return Number((await db.prepare(`SELECT halted FROM investment_live_controls WHERE id=1`).first())?.halted || 0) === 1; } catch { return false; }
}

const ORDER_FIELDS = `id,symbol,side,quantity,limit_price AS limitPrice,amount,status,error_code AS errorCode,filled_quantity AS filledQuantity,filled_amount AS filledAmount,avg_fill_price AS avgFillPrice,cancel_requested AS cancelRequested,created_at AS createdAt,approved_at AS approvedAt,expires_at AS expiresAt,submitted_at AS submittedAt,updated_at AS updatedAt`;

// ---- Owner API (workspace worker; owner email + OTP already enforced by the caller) -----------
export async function handleOwnerStage1(request, env, ctx, { path, json, body, aal2, now = Date.now(), uuid = () => crypto.randomUUID() }) {
  const db = env.DB;
  if (path === '/v1/invest/autopilot/live/stage1' && request.method === 'GET') {
    const usage = await stage1Usage(db, ctx.subject, now).catch(() => null);
    const rows = await db.prepare(`SELECT ${ORDER_FIELDS} FROM investment_live_orders WHERE subject_type=? AND subject_key=? ORDER BY created_at DESC LIMIT 20`).bind(ctx.subject.type, ctx.subject.key).all().catch(() => ({ results: [] }));
    return json(request, env, { schema: 'ekodi.invest.live-stage1.v1', caps: LIVE_STAGE1, enabled: stage1Enabled(env), halted: await halted(db),
      otpVerified: aal2, approvalWindowOpen: inApprovalWindow(now), usage, orders: rows.results || [],
      executesVia: 'toss-relay-pc', legacyLiveOrdersEndpoint: 'locked-423' });
  }
  if (!stage1Enabled(env)) return json(request, env, { error: 'LIVE_STAGE1_DISABLED' }, 423);
  if (!aal2) return json(request, env, { error: 'STRONG_MFA_AAL2_REQUIRED' }, 403);
  if (path === '/v1/invest/autopilot/live/stage1/halt' && request.method === 'POST') {
    const input = await body(request);
    const on = input?.halted !== false;
    const iso = new Date(now).toISOString();
    await db.prepare(`INSERT INTO investment_live_controls(id,halted,halted_at,updated_at) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET halted=excluded.halted,halted_at=excluded.halted_at,updated_at=excluded.updated_at`).bind(on ? 1 : 0, on ? iso : null, iso).run();
    if (on) {
      await db.prepare(`UPDATE investment_live_orders SET status='canceled',error_code='OWNER_HALT',updated_at=? WHERE subject_type=? AND subject_key=? AND status='approved'`).bind(iso, ctx.subject.type, ctx.subject.key).run();
      await db.prepare(`UPDATE investment_live_orders SET cancel_requested=1,updated_at=? WHERE subject_type=? AND subject_key=? AND status IN ('dispatched','submitted','partial')`).bind(iso, ctx.subject.type, ctx.subject.key).run();
    }
    return json(request, env, { ok: true, halted: on });
  }
  const cancel = path.match(/^\/v1\/invest\/autopilot\/live\/stage1\/orders\/([0-9a-f-]{36})\/cancel$/);
  if (cancel && request.method === 'POST') {
    const iso = new Date(now).toISOString();
    const a = await db.prepare(`UPDATE investment_live_orders SET status='canceled',error_code='OWNER_CANCELED',updated_at=? WHERE id=? AND subject_type=? AND subject_key=? AND status='approved'`).bind(iso, cancel[1], ctx.subject.type, ctx.subject.key).run();
    if (Number(a?.meta?.changes || 0) === 1) return json(request, env, { ok: true, status: 'canceled' });
    const b = await db.prepare(`UPDATE investment_live_orders SET cancel_requested=1,updated_at=? WHERE id=? AND subject_type=? AND subject_key=? AND status IN ('dispatched','submitted','partial')`).bind(iso, cancel[1], ctx.subject.type, ctx.subject.key).run();
    return Number(b?.meta?.changes || 0) === 1 ? json(request, env, { ok: true, status: 'cancel_requested' }) : json(request, env, { error: 'ORDER_NOT_CANCELABLE' }, 409);
  }
  if (path === '/v1/invest/autopilot/live/stage1/orders' && request.method === 'POST') {
    if (await halted(db)) return json(request, env, { error: 'LIVE_STAGE1_HALTED' }, 423);
    const usage = await stage1Usage(db, ctx.subject, now);
    const v = validateStage1Order(await body(request), { now, usage });
    if (!v.ok) return json(request, env, { error: v.code, ...v, ok: undefined }, 422);
    const o = v.order, id = uuid(), iso = new Date(now).toISOString();
    await db.prepare(`INSERT INTO investment_live_orders(id,subject_type,subject_key,symbol,side,quantity,limit_price,amount,status,client_order_id,kst_day,created_at,approved_at,expires_at,updated_at) VALUES(?,?,?,?,?,?,?,?,'approved',?,?,?,?,?,?)`)
      .bind(id, ctx.subject.type, ctx.subject.key, o.symbol, o.side, o.quantity, o.limitPrice, o.amount, 'ekodi-' + id, usage.day, iso, iso, new Date(now + LIVE_STAGE1.approvalTtlMs).toISOString(), iso).run();
    return json(request, env, { ok: true, id, status: 'approved', order: o, expiresInSeconds: LIVE_STAGE1.approvalTtlMs / 1000,
      note: '승인되었습니다. 집·교회 PC 중계기가 10분 안에 토스로 지정가 주문을 보냅니다. 보내기 전에는 취소할 수 있습니다.' });
  }
  return json(request, env, { error: 'NOT_FOUND' }, 404);
}

// ---- Relay API (Control API; signed by the relay PC, lease holder only) ----------------------
async function isLeaseHolder(db, relayId, now) {
  const lease = await db.prepare(`SELECT holder,expires_at FROM investment_toss_relay_lease WHERE id=1`).first().catch(() => null);
  return Boolean(lease && lease.holder === relayId && lease.expires_at > new Date(now).toISOString());
}

// Claim: expire stale approvals, then hand the oldest approved order (and cancel requests) to the leader.
export async function relayClaim(db, relayId, { now = Date.now(), enabled = true } = {}) {
  const iso = new Date(now).toISOString();
  await db.prepare(`UPDATE investment_live_orders SET status='expired',error_code='APPROVAL_EXPIRED',updated_at=? WHERE status='approved' AND expires_at<?`).bind(iso, iso).run();
  // A dispatched order that never got a Toss order id within 9.5 minutes is uncertain: Toss idempotency
  // (same clientOrderId) only lasts 10 minutes, so stop retrying and ask the owner to check the Toss app.
  await db.prepare(`UPDATE investment_live_orders SET status='failed',error_code='SUBMIT_UNCERTAIN_CHECK_TOSS_APP',updated_at=? WHERE status='dispatched' AND toss_order_id IS NULL AND dispatched_at<?`).bind(iso, new Date(now - 9.5 * 60e3).toISOString()).run();
  if (!enabled) return { orders: [], cancels: [], reason: 'LIVE_STAGE1_DISABLED' };
  if (!(await isLeaseHolder(db, relayId, now))) return { orders: [], cancels: [], reason: 'NOT_LEASE_HOLDER' };
  if (await halted(db)) return { orders: [], cancels: await cancels(db), reason: 'LIVE_STAGE1_HALTED' };
  const orders = [];
  // Re-send (same clientOrderId → Toss returns the original result) orders this relay took but could not confirm.
  const retry = await db.prepare(`SELECT id,symbol,side,quantity,limit_price,amount,client_order_id FROM investment_live_orders WHERE status='dispatched' AND toss_order_id IS NULL AND dispatched_to=? LIMIT 3`).bind(relayId).all();
  for (const o of retry.results || []) orders.push({ id: o.id, clientOrderId: o.client_order_id, symbol: o.symbol, side: o.side, orderType: 'LIMIT', quantity: String(o.quantity), price: String(o.limit_price), amount: o.amount, retry: true });
  const next = await db.prepare(`SELECT id FROM investment_live_orders WHERE status='approved' AND expires_at>=? ORDER BY created_at ASC LIMIT 1`).bind(iso).first();
  if (next) {
    const r = await db.prepare(`UPDATE investment_live_orders SET status='dispatched',dispatched_at=?,dispatched_to=?,updated_at=? WHERE id=? AND status='approved'`).bind(iso, relayId, iso, next.id).run();
    if (Number(r?.meta?.changes || 0) === 1) {
      const o = await db.prepare(`SELECT id,symbol,side,quantity,limit_price,amount,client_order_id FROM investment_live_orders WHERE id=?`).bind(next.id).first();
      orders.push({ id: o.id, clientOrderId: o.client_order_id, symbol: o.symbol, side: o.side, orderType: 'LIMIT', quantity: String(o.quantity), price: String(o.limit_price), amount: o.amount });
    }
  }
  return { orders, cancels: await cancels(db), polls: await polls(db) };
}
async function cancels(db) {
  const r = await db.prepare(`SELECT id,toss_order_id FROM investment_live_orders WHERE cancel_requested=1 AND status IN ('submitted','partial') AND toss_order_id IS NOT NULL LIMIT 5`).all();
  return (r.results || []).map(x => ({ id: x.id, tossOrderId: x.toss_order_id }));
}
async function polls(db) {
  const r = await db.prepare(`SELECT id,toss_order_id FROM investment_live_orders WHERE status IN ('submitted','partial') AND toss_order_id IS NOT NULL ORDER BY submitted_at ASC LIMIT 5`).all();
  return (r.results || []).map(x => ({ id: x.id, tossOrderId: x.toss_order_id }));
}

const TERMINAL = { FILLED: 'filled', CANCELED: 'canceled', REJECTED: 'rejected' };
const CODE_RE = /^[A-Za-z0-9_-]{2,60}$/;
const ORDER_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
// Report: the relay tells what Toss answered. Returns a notice for the owner when something final happens.
export async function relayReport(db, relayId, input, { now = Date.now() } = {}) {
  const id = String(input?.id || '');
  if (!/^[0-9a-f-]{36}$/.test(id)) return { ok: false, code: 'ORDER_ID_INVALID' };
  const row = await db.prepare(`SELECT id,symbol,side,quantity,amount,status,dispatched_to FROM investment_live_orders WHERE id=?`).bind(id).first();
  if (!row || row.dispatched_to !== relayId) return { ok: false, code: 'ORDER_NOT_DISPATCHED_TO_RELAY' };
  const iso = new Date(now).toISOString();
  const code = input?.code == null ? null : (CODE_RE.test(String(input.code)) ? String(input.code) : 'RELAY_ERROR');
  const tossOrderId = ORDER_ID_RE.test(String(input?.tossOrderId || '')) ? String(input.tossOrderId) : null;
  const ex = input?.execution || {};
  const fq = Number.isSafeInteger(Number(ex.filledQuantity)) ? Math.min(Number(ex.filledQuantity), row.quantity) : 0;
  const famt = Number.isSafeInteger(Math.round(Number(ex.filledAmount))) ? Math.round(Number(ex.filledAmount)) : 0;
  const avg = Number.isFinite(Number(ex.averageFilledPrice)) ? Math.round(Number(ex.averageFilledPrice)) : null;
  let status;
  if (input?.outcome === 'rejected') status = 'rejected';
  else if (input?.outcome === 'failed') status = 'failed';
  else if (input?.outcome === 'submitted') status = TERMINAL[String(input?.tossStatus || '')] || (fq > 0 ? (fq >= row.quantity ? 'filled' : 'partial') : 'submitted');
  else return { ok: false, code: 'OUTCOME_INVALID' };
  if (['filled', 'canceled', 'rejected', 'failed'].includes(row.status)) return { ok: true, status: row.status, unchanged: true };
  await db.prepare(`UPDATE investment_live_orders SET status=?,error_code=COALESCE(?,error_code),toss_order_id=COALESCE(?,toss_order_id),filled_quantity=MAX(filled_quantity,?),filled_amount=MAX(filled_amount,?),avg_fill_price=COALESCE(?,avg_fill_price),submitted_at=COALESCE(submitted_at,?),updated_at=? WHERE id=?`)
    .bind(status, code, tossOrderId, fq, famt, avg, status === 'submitted' || fq > 0 ? iso : null, iso, id).run();
  const changed = status !== row.status;
  const label = { submitted: '접수', partial: '일부 체결', filled: '체결 완료', canceled: '취소', rejected: '거부', failed: '전송 실패' }[status];
  const notice = changed && status !== 'submitted' ? {
    source: 'invest', subject: `토스 실주문 ${label}`,
    lines: [`${row.side === 'BUY' ? '매수' : '매도'} ${row.symbol} ${row.quantity}주 · ${row.amount.toLocaleString('ko-KR')}원 한도`, fq ? `체결 ${fq}주${avg ? ` · 평균 ${avg.toLocaleString('ko-KR')}원` : ''}` : (code ? `사유: ${code}` : '')].filter(Boolean),
    link: 'https://ekodi.kr/invest/my/live',
  } : null;
  return { ok: true, status, notice };
}
