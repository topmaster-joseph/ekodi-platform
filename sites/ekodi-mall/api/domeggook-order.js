// EKODI-MALL-DOMEGGOOK-AUTOORDER-001
// 에코디몰에서 고객이 결제를 완료한 위탁상품만 도매꾹(도매매)에 자동 발주한다. 선발주는 없다.
// 흐름: 결제완료 주문 → (멱등 행 확보) → 공급처 상품 재확인 → 역마진 차단 → 이머니 잔액 확인
//      → setOrder → getOrderView 로 품목·수량 대조(불일치 시 즉시 구매취소) → 송장 추적 → 환불 시 구매취소.
// 근거: 도매꾹 Private API 문서(setLogin 4.1, setOrder 4.3, getOrderView 4.1, setOrdDeny 1.0, getMyAsset 1.0), 2026-10-25 확인.
// 확인필요: setOrder item[] 칸 의미는 연동 가이드(docx)에만 있어 문서 예시 형식을 기본값으로 쓰고,
//          DOMEGGOOK_ORDER_ITEM_TEMPLATE 변수로 바꿀 수 있게 했다. 발주 직후 실제 주문을 조회해 수량을 대조한다.
import { deliveryFeeFor, fetchDomeggookItem, PROVIDER } from './domeggook-import.js';
import { raiseAlert, resolveAlerts } from './ops-alerts.js';
import { approvedMemberBindingReady, autoOrderEnabled, pilotOrderIds, pilotBudgetKrw, pilotReady } from './domeggook-gates.js';
export { approvedMemberBindingReady, autoOrderEnabled, pilotOrderIds } from './domeggook-gates.js';

// 10/29 www 호스트로 바꾼 뒤 redirect:'error' 와 겹쳐 모든 로그인이 실패했다. 상품조회와 같은 공식 호스트를 쓴다.
const ENDPOINT = 'https://domeggook.com/ssl/api/';
const DEFAULT_ITEM_TEMPLATE = '{market}||P||{opt}|{qty}||{sellerMemo}||{deliMemo}';

/**
 * selectOpt(JSON)에서 주문할 옵션 코드를 고른다. 형식은 공개 문서에 없어(확인필요) 방어적으로 해석:
 *  - data/opts 맵이면 재고가 있고 추가금이 없는 첫 키, 없으면 첫 키
 *  - 옵션이 없으면 '00'
 * 실제 구조는 발주 실패 시 supplier_connector_checks(probe:selectOpt)에 기록되어 확인할 수 있다.
 */
export function chooseOptionCode(selectOpt) {
  let parsed = null;
  try { parsed = typeof selectOpt === 'string' ? JSON.parse(selectOpt) : selectOpt; } catch { return '00'; }
  const map = parsed?.data && typeof parsed.data === 'object' ? parsed.data : null;
  if (!map) return '00';
  // 실제 구조(2026-10-27 운영 확인): data:{"00":{name,dom:"1",domPrice:"0",sup:"1",supPrice:"0",qty:"434",hid:"0",hash}}
  //  dom/sup = 도매꾹/도매매 판매 여부, domPrice/supPrice = 옵션 추가금.
  const entries = Object.entries(map).filter(([, v]) => v && typeof v === 'object' && String(v.hid ?? '0') !== '1');
  const good = entries.find(([, v]) => Number(v.qty ?? 1) > 0 && String(v.sup ?? '1') !== '0' && !Number(v.supPrice || 0) && !Number(v.domPrice || 0));
  return (good || entries[0] || ['00'])[0];
}
const TRACK_INTERVAL_MS = 60 * 60 * 1000;
const isoNow = () => new Date().toISOString();
const pipeSafe = (v, max = 120) => String(v ?? '').replace(/[|\r\n]/g, ' ').trim().slice(0, max);

function redact(text, env) {
  let out = String(text || '');
  for (const secret of [env.DOMEMAE_API_KEY, env.DOMEMAE_PASSWORD]) if (secret) out = out.split(String(secret)).join('***');
  return out.slice(0, 300);
}

async function call(env, params, fetchImpl, method = 'POST') {
  const body = new URLSearchParams({ aid: env.DOMEMAE_API_KEY, om: 'json', ...params });
  // Never silently follow a redirect for a paid order: some redirects convert POST into GET.
  // 도매꾹은 공식 주소 사이에서 리다이렉트를 보낸다(11/1 진단: redirect blocked).
  // 자동 추종은 끄고(manual), https 이면서 도매꾹 소유 호스트로 가는 경우에만 같은 메서드·본문으로 최대 2번 다시 보낸다.
  // 리다이렉트 응답은 원 서버가 요청을 처리하지 않았다는 뜻이므로 재전송해도 이중 처리되지 않는다.
  let url = method === 'GET' ? `${ENDPOINT}?${body}` : ENDPOINT;
  let res;
  try {
    for (let hop = 0; hop <= 2; hop += 1) {
      res = method === 'GET'
        ? await fetchImpl(url, { headers: { accept: 'application/json' }, redirect: 'manual' })
        : await fetchImpl(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body, redirect: 'manual' });
      if (!(res.status >= 300 && res.status < 400)) break;
      const location = res.headers?.get?.('location');
      let next;
      try { next = new URL(location, url); } catch { next = null; }
      if (!next || next.protocol !== 'https:' || !/(^|\.)domeggook\.com$/i.test(next.hostname) || hop === 2) {
        const target = next ? `${next.protocol}//${next.hostname}${next.pathname}`.slice(0, 80) : 'no location';
        return { ok: false, status: res.status, root: {}, parsedJson: false, transport: `redirect blocked ${res.status} to ${target}` };
      }
      url = method === 'GET' ? `${next.origin}${next.pathname}?${body}` : `${next.origin}${next.pathname}`;
    }
  } catch (error) {
    const transport = /redirect/i.test(String(error?.message || '')) ? 'redirect blocked' : 'network failure';
    return { ok: false, status: 0, root: {}, parsedJson: false, transport };
  }
  const text = await res.text();
  let payload = null; try { payload = JSON.parse(text); } catch {}
  const root = payload?.domeggook && typeof payload.domeggook === 'object' ? payload.domeggook : payload;
  return { ok: res.ok && Boolean(root), status: res.status, root: root || {},
    parsedJson: Boolean(payload && typeof payload === 'object') };
}

function apiError(r, env) {
  const e = r.root?.errors || r.root?.error;
  if (e) return redact(e.message || e.msg || JSON.stringify(e), env);
  // The supplier may return HTTP 200 with its failure string only in result (e.g. '회원 오류').
  const result = String(r.root?.result ?? '').trim();
  if (result && !['SUCCESS', 'TRUE', '1'].includes(result.toUpperCase())) return redact(result, env);
  if (!r.ok) return `HTTP ${r.status} (API 응답 확인 필요)`;
  return '';
}

/** Supplier's human-readable failure reason with every identifier/secret removed.
 * Keeps only Korean/English words and spaces (no digits, '@', ids, keys, sessions). */
export function scrubSupplierMessage(text, env = {}) {
  let out = String(text || '');
  for (const v of [env.DOMEMAE_API_KEY, env.DOMEMAE_PASSWORD, env.DOMEMAE_USER_ID, env.DOMEMAE_APPROVED_MEMBER_ID])
    if (v) out = out.split(String(v)).join(' ');
  out = out.replace(/\S*[@:/\\]\S*/g, ' ').replace(/[^가-힣a-zA-Z\s.,!?()]/g, ' ')
    .replace(/\b[a-zA-Z]*\d[\w]*\b/g, ' ').replace(/\b[a-zA-Z]{20,}\b/g, ' ').replace(/\s+/g, ' ').trim();
  return out.slice(0, 120);
}

/** Fixed-value, secret-free diagnostic facts for failed setLogin only.
 * No API response body, user ID, credentials, session or e-money amount is stored. */
export function safeDomeggookLoginDiagnostic(env, response) {
  const rawResult = String(response?.root?.result ?? '').trim().toLowerCase();
  const supplierResult = rawResult === 'true' || rawResult === '1' || rawResult === 'success'
    ? 'success' : rawResult === 'false' ? 'false' : rawResult ? 'other' : 'missing';
  const configuredIp = String(env?.DOMEGGOOK_CLIENT_IP ?? '').trim();
  const clientIpMode = !configuredIp ? 'loopback-fallback'
    : /^(127\.|::1$|0:0:0:0:0:0:0:0$)/.test(configuredIp) ? 'loopback-configured' : 'configured';
  return {
    httpStatus: Number.isInteger(response?.status) && response.status >= 100 && response.status <= 599 ? response.status : null,
    jsonParsed: response?.parsedJson === true,
    supplierResult,
    clientIpMode
  };
}

export async function login(env, fetchImpl = fetch) {
  const r = await call(env, { ver: '4.1', mode: 'setLogin', id: env.DOMEMAE_USER_ID, pw: env.DOMEMAE_PASSWORD, loginKeep: 'off', ip: env.DOMEGGOOK_CLIENT_IP || '127.0.0.1', device: 'Third Party' }, fetchImpl);
  const sId = r.root?.sId;
  if (!r.ok || apiError(r, env) || !sId || !String(r.root?.id || '').trim()) {
    const error = new Error(`도매꾹 로그인 실패: ${apiError(r, env) || '인증 결과/회원 ID/세션 불명'}`);
    error.safeDiagnostic = safeDomeggookLoginDiagnostic(env, r);
    error.supplierMessage = r.transport || scrubSupplierMessage(apiError(r, env) || (r.parsedJson ? '' : 'non json response'), env);
    throw error;
  }
  // Deny any session bound to another member even when the supplier returned success.
  // The vendor-approved account ID is set only in a Cloudflare secret.
  if (!approvedMemberBindingReady(env) || String(r.root.id).trim() !== String(env.DOMEMAE_APPROVED_MEMBER_ID).trim())
    throw new Error('도매꾹 Private API 승인 회원과 로그인 회원이 일치하지 않습니다');
  return { id: String(r.root.id), sId: String(sId) };
}

export async function emoneyBalance(env, session, fetchImpl = fetch) {
  const r = await call(env, { ver: '1.0', mode: 'getMyAsset', id: session.id, sId: session.sId }, fetchImpl);
  const error = apiError(r, env);
  if (error) throw new Error(`도매꾹 이머니 조회 실패: ${error}`);
  const raw = r.root?.data?.currEmoney?.total;
  if (raw === undefined || raw === null || raw === '') return null;
  const total = Number(raw);
  return Number.isFinite(total) && total >= 0 ? total : null;
}

export function buildItemValue(env, { market, qty, deliMemo, opt = '00' }) {
  const template = String(env.DOMEGGOOK_ORDER_ITEM_TEMPLATE || DEFAULT_ITEM_TEMPLATE);
  return template.replaceAll('{opt}', String(opt || '00')).replaceAll('{market}', market === 'dome' ? 'dome' : 'supply').replaceAll('{qty}', String(qty))
    .replaceAll('{sellerMemo}', '에코디몰 위탁주문').replaceAll('{deliMemo}', pipeSafe(deliMemo, 80));
}

// Official 2026-07-07 setOrder v4.3 integration guide: mobile numbers must
// contain hyphens; optional supplementary contacts are not copies of the mobile.
export function formatDomeggookMobile(value) {
  const digits = String(value ?? '').replace(/[\s()-]/g, '');
  if (!/^(?:01\d{8,9}|050\d{7,8}|0707\d{7})$/.test(digits)) return '';
  if (digits.length === 10) return digits.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3');
  if (digits.length === 11) return digits.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1-$2-$3');
  return '';
}

/** Fail closed before a paid provider call; never persist recipient PII in diagnostics. */
export function validateDeliInfo(buyer) {
  if (!buyer || typeof buyer !== 'object') return 'NO_BUYER';
  const limits = { name: 20, email: 100, postcode: 5, address1: 200, address2: 200 };
  for (const field of ['name', 'postcode', 'address1', 'address2', 'phone']) {
    const value = String(buyer[field] ?? '').trim();
    if (!value || /[\r\n]/.test(value)) return 'INVALID_DELIINFO';
  }
  for (const [field, max] of Object.entries(limits)) {
    const value = String(buyer[field] ?? '').trim();
    if (value.length > max || /[\r\n]/.test(value)) return 'INVALID_DELIINFO';
  }
  if (!/^\d{5}$/.test(String(buyer.postcode).trim())) return 'INVALID_DELIINFO';
  if (!formatDomeggookMobile(buyer.phone)) return 'INVALID_DELIINFO';
  return null;
}

export function buildDeliInfo(buyer) {
  // 2026-07-07 v4.3 guide: recipient|email|ZIP5|address1|address2|mobile|extra contact|storefront.
  // Customs clearance code is a ninth OPTIONAL field for overseas items only.
  // Keep the non-applicable extra contact empty; storefront is required.
  return [
    pipeSafe(buyer.name, 20), pipeSafe(buyer.email, 100), pipeSafe(buyer.postcode, 5),
    pipeSafe(buyer.address1, 200), pipeSafe(buyer.address2, 200),
    formatDomeggookMobile(buyer.phone), '', '에코디몰'
  ].join('|');
}

async function orderView(env, session, supplierOrderNo, fetchImpl) {
  const r = await call(env, { ver: '4.1', mode: 'getOrderView', id: session.id, sId: session.sId, for: 'buy', no: String(supplierOrderNo) }, fetchImpl, 'GET');
  const raw = r.root?.items;
  const item = Array.isArray(raw) ? raw[0] : raw;
  return item && typeof item === 'object' ? item : null;
}

async function denyOrder(env, session, supplierOrderNo, memo, fetchImpl) {
  const r = await call(env, { ver: '1.0', mode: 'setOrdDeny', id: session.id, sId: session.sId, type: 'buy', no: String(supplierOrderNo), memo }, fetchImpl);
  return String(r.root?.result || '').toLowerCase();
}

async function setRow(env, id, fields) {
  const keys = Object.keys(fields);
  await env.DB.prepare(`UPDATE supplier_orders SET ${keys.map((k) => `${k}=?`).join(',')},updated_at=? WHERE id=?`)
    .bind(...keys.map((k) => fields[k]), isoNow(), id).run();
}

// EKODI-MALL-SUPPLY-IDEMPOTENCY-001: 발주 시도 기록(추가만 함). 구매자 정보·키·세션은 절대 남기지 않는다.
export async function recordSupplyEvent(env, orderId, productId, action, meta = {}, actor = 'system:auto-order') {
  await env.DB.prepare('INSERT INTO mall_ops_audit (actor,action,seller_id,store_id,product_id,request_id,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?)')
    .bind(actor, `order.supply.${action}`, null, null, productId, orderId, JSON.stringify(meta).slice(0, 2000), isoNow()).run()
    .catch((error) => console.error('supply event', error?.message));
}

/** 발주 도중 실행이 끊겨 15분 넘게 '발주중'으로 남은 주문은 결과를 알 수 없으므로 '응답불명'으로 잠근다. 자동 재발주하지 않는다. */
export async function lockStalePlacing(env) {
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const rows = (await env.DB.prepare(`UPDATE supplier_orders SET status='unknown',last_error='INTERRUPTED: 발주 처리 중 중단됨 — 도매꾹 구매내역 확인 필요',updated_at=?
    WHERE provider=? AND status='placing' AND updated_at<? RETURNING order_id,product_id`).bind(isoNow(), PROVIDER, cutoff).all()).results || [];
  for (const r of rows) {
    await recordSupplyEvent(env, r.order_id, r.product_id, 'unknown', { reason: 'interrupted' });
    await raiseAlert(env, { severity: 'error', kind: 'supply.auto_order_unknown', orderId: r.order_id, message: '발주 처리가 중간에 끊겼습니다. 도매꾹 구매내역에서 확인해 주세요. 중복 방지를 위해 자동 재발주하지 않습니다.' });
  }
  return rows.length;
}

/** 결제 완료된 위탁 주문을 발주한다. 한 번의 cron 에서 최대 limit 건. */
// 상시 자동발주 1건 상한(공급원가+배송비). 없거나 잘못되면 0 → 모든 상시 발주가 멈춘다(fail-closed). 최대 300,000원.
// EKODI-MALL-ORDER-OPS-MANUAL-RETRY-001: 운영자가 확인 후 직접 누른 재발주 표시. 이 표시가 있는 실패 주문만 기준 시각 이전이어도 1회 발주한다.
export const MANUAL_RETRY_MARK = 'EMONEY_SHORT: manual retry';

export function autoOrderSince(env) {
  const v = String(env?.DOMEGGOOK_AUTO_ORDER_SINCE || '').trim();
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(v) && Number.isFinite(Date.parse(v)) ? v : '';
}

export function maxAutoOrderKrw(env) {
  const amount = Number(env?.DOMEGGOOK_MAX_ORDER_KRW || 0);
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 300000 ? amount : 0;
}

export async function placeSupplierOrders(env, fetchImpl = fetch, limit = 3) {
  // Both full automation and supervised pilots must pass the same PII/forwarding gates.
  const full = autoOrderEnabled(env);
  if ((!full && !pilotReady(env)) || !env.DB) return { skipped: 'disabled' };
  await lockStalePlacing(env);
  const pilot = full ? [] : pilotOrderIds(env);
  // EKODI-MALL-DOMEGGOOK-AUTO-ORDER-ON-001: 상시 모드는 켠 시각 이후 결제분만 발주한다.
  // 그 전 결제분은 대표가 수동 발주했을 수 있어 이중 발주를 막는다. 기준 시각이 없으면 상시 발주하지 않는다.
  const since = full ? autoOrderSince(env) : '';
  if (full && !since) return { skipped: 'auto-order-since-missing' };
  const due = await env.DB.prepare(`SELECT o.id,o.product_id,o.quantity,o.seller_settlement_amount,p.supply_item_no,p.supply_market,p.name,s.id AS so_id,s.last_error
    FROM orders o JOIN products p ON p.id=o.product_id LEFT JOIN supplier_orders s ON s.order_id=o.id
    WHERE o.status='paid' AND p.supply_provider=? AND (s.id IS NULL OR (s.status='failed' AND s.last_error LIKE 'EMONEY_SHORT%'))
    ${pilot.length ? `AND o.id IN (${pilot.map(() => '?').join(',')})` : ''}
    ${since ? "AND (o.paid_at >= ? OR (s.status='failed' AND s.last_error=?))" : ''}
    ORDER BY o.paid_at LIMIT ?`).bind(PROVIDER, ...pilot, ...(since ? [since, MANUAL_RETRY_MARK] : []), limit).all();
  const rows = due.results || [];
  if (!rows.length) return { placed: 0 };
  let session;
  try { session = await login(env, fetchImpl); }
  catch (error) { await raiseAlert(env, { severity: 'error', kind: 'supply.login_failed', message: redact(error.message, env) }); return { placed: 0, error: 'login' }; }
  const summary = { placed: 0, failed: 0, unknown: 0 };
  for (const o of rows) {
    const now = isoNow();
    let soId = o.so_id;
    if (!soId) {
      soId = `so_${crypto.randomUUID().replaceAll('-', '')}`;
      try {
        await env.DB.prepare(`INSERT INTO supplier_orders (id,order_id,product_id,provider,item_no,quantity,status,created_at,updated_at) VALUES (?,?,?,?,?,?, 'placing',?,?)`)
          .bind(soId, o.id, o.product_id, PROVIDER, o.supply_item_no, o.quantity, now, now).run();
      } catch { continue; } // 다른 실행이 이미 잡은 주문
    } else {
      // 원자적 선점: 실행이 겹쳐도 한 쪽만 발주한다. 도매꾹 주문번호가 이미 있으면 절대 다시 발주하지 않는다.
      const claimed = await env.DB.prepare(`UPDATE supplier_orders SET status='placing',last_error='',updated_at=?
        WHERE id=? AND status='failed' AND last_error=? AND supplier_order_no IS NULL RETURNING id`).bind(isoNow(), soId, o.last_error).first();
      if (!claimed) continue;
    }
    await recordSupplyEvent(env, o.id, o.product_id, 'attempt', { itemNo: o.supply_item_no, quantity: o.quantity, manual: o.last_error === MANUAL_RETRY_MARK });
    const fail = async (code, message, severity = 'error') => {
      await recordSupplyEvent(env, o.id, o.product_id, 'failed', { code });
      await setRow(env, soId, { status: 'failed', last_error: `${code}: ${message}`.slice(0, 300) });
      await raiseAlert(env, { severity, kind: 'supply.auto_order_failed', orderId: o.id, productId: o.product_id, message: `${o.name}: ${message}` });
      summary.failed += 1;
    };
    const buyer = await env.DB.prepare('SELECT name,phone,email,postcode,address1,address2,memo FROM order_buyers WHERE order_id=?').bind(o.id).first();
    const deliveryError = validateDeliInfo(buyer);
    if (deliveryError) { await fail(deliveryError, '수령인 필수정보가 누락되었거나 유효하지 않아 주문 API 호출을 차단했습니다'); continue; }
    const fetched = await fetchDomeggookItem(env, o.supply_item_no, fetchImpl);
    if (fetched.error) { await fail('ITEM_LOOKUP', fetched.error); continue; }
    const item = fetched.item;
    if (item.status && item.status !== '판매중') { await fail('ITEM_STOPPED', `공급처 판매상태 '${item.status}' — 고객 환불 필요`); continue; }
    if (item.inventory !== null && item.inventory < o.quantity) { await fail('ITEM_STOCK', `공급처 재고 ${item.inventory}개 — 고객 환불 필요`); continue; }
    if (item.moq > o.quantity) { await fail('ITEM_MOQ', `공급처 최소구매수량 ${item.moq}개 — 발주를 멈췄습니다`); continue; }
    // 배송비는 주문 수량 기준으로 다시 계산하고, 제주 우편번호(63)는 공급처 추가배송비를 더한다.
    const baseShipping = deliveryFeeFor(item.shippingRule, o.quantity);
    const jeju = /^63\d{3}$/.test(String(buyer.postcode || '').trim());
    const shipping = baseShipping == null || (jeju && item.jejuExtra == null) ? null : baseShipping + (jeju ? item.jejuExtra : 0);
    const cost = (item.cost || 0) * o.quantity + (shipping || 0);
    if (shipping != null && item.cost) await setRow(env, soId, { expected_cost: cost });
    // One-off pilot: fail closed if shipping or stock is uncertain, or all-in
    // cost exceeds the expressly approved limit. Never submit a paid request.
    if (!full && (shipping == null || item.inventory == null || !Number.isFinite(cost)
      || cost <= 0 || cost > pilotBudgetKrw(env))) {
      await fail('PILOT_BUDGET_OR_QUOTE', '시험주문 배송비·재고가 불명확하거나 승인 한도 초과로 발주를 중단했습니다');
      continue;
    }
    // EKODI-MALL-DOMEGGOOK-AUTO-ORDER-ON-001: 상시 자동발주도 배송비 불명확·1건 상한 초과면 돈이 나가기 전에 멈춘다.
    if (full && shipping == null) {
      await fail('SHIPPING_UNKNOWN', `공급처 배송비를 계산할 수 없어 발주를 멈췄습니다(${[item.shippingRule?.pay, item.shippingRule?.type].filter(Boolean).join(' · ') || '배송비 정보 없음'})`);
      continue;
    }
    if (full && (!Number.isFinite(cost) || cost <= 0 || cost > maxAutoOrderKrw(env))) {
      await fail('AUTO_ORDER_LIMIT', `1건 상한(${maxAutoOrderKrw(env).toLocaleString('ko-KR')}원) 초과로 발주를 멈췄습니다 — 직접 확인 필요`);
      continue;
    }
    if (!item.cost || cost > Number(o.seller_settlement_amount || 0)) { await fail('NEGATIVE_MARGIN', `공급비 ${cost.toLocaleString('ko-KR')}원(상품 ${((item.cost || 0) * o.quantity).toLocaleString('ko-KR')} + 배송 ${shipping.toLocaleString('ko-KR')})이 정산액 ${Number(o.seller_settlement_amount || 0).toLocaleString('ko-KR')}원을 넘어 발주를 멈췄습니다`); continue; }
    let balance;
    try { balance = await emoneyBalance(env, session, fetchImpl); }
    catch (error) { await fail('EMONEY_PROBE', redact(error.message, env)); continue; }
    if (balance === null) { await fail('EMONEY_UNKNOWN', '이머니 잔액 미확인: 발주를 중단했습니다'); continue; }
    if (balance < cost) {
      await recordSupplyEvent(env, o.id, o.product_id, 'failed', { code: 'EMONEY_SHORT' });
      await setRow(env, soId, { status: 'failed', last_error: `EMONEY_SHORT: 잔액 ${balance} < 필요 ${cost}` });
      await raiseAlert(env, { severity: 'error', kind: 'supply.emoney_short', orderId: o.id, message: `도매꾹 이머니 충전 필요: 잔액 ${balance.toLocaleString('ko-KR')}원, 이 주문에 ${cost.toLocaleString('ko-KR')}원 필요. 충전되면 자동으로 발주합니다.` });
      summary.failed += 1;
      continue;
    }
    await setRow(env, soId, { expected_cost: cost });
    let r;
    try {
      r = await call(env, {
        ver: '4.3', mode: 'setOrder', id: session.id, sId: session.sId, receipt: '0', market: item.market === 'dome' ? 'dome' : 'supply',
        [`item[${o.supply_item_no}]`]: buildItemValue(env, { market: item.market, qty: o.quantity, deliMemo: buyer.memo, opt: chooseOptionCode(item.selectOpt) }),
        deliinfo: buildDeliInfo(buyer), ie: 'utf-8', oe: 'utf-8'
      }, fetchImpl);
    } catch { r = { ok: false, status: 0, root: {}, parsedJson: false, transport: 'network failure' }; }
    const orderNoRaw = r.root?.order?.orderNo ?? (Array.isArray(r.root?.order) ? r.root.order[0]?.orderNo : undefined);
    const succeeded = String(r.root?.result || '').toUpperCase() === 'SUCCESS';
    const refusedRedirect = r.status >= 300 && r.status < 400;
    if (!refusedRedirect && (!r.parsedJson || r.status >= 500 || (succeeded && !orderNoRaw))) {
      // 요청이 공급처에 도달했는지 알 수 없으므로 재시도하지 않는다(이중 발주 방지).
      await setRow(env, soId, { status: 'unknown', last_error: `NETWORK: 발주 결과 불명(HTTP ${r.status})` });
      await recordSupplyEvent(env, o.id, o.product_id, 'unknown', { httpStatus: r.status });
      await raiseAlert(env, { severity: 'error', kind: 'supply.auto_order_unknown', orderId: o.id, message: `${o.name}: 발주 응답을 받지 못했습니다. 도매꾹 구매내역에서 확인해 주세요.` });
      summary.unknown += 1;
      continue;
    }
    if (!succeeded || !orderNoRaw) {
      // 옵션 형식 진단용: 해당 상품의 주문옵션 원문(공개 상품정보)을 남긴다.
      const error = apiError(r, env) || `응답 ${r.status}`;
      const memberError = /회원\s*오류|member\s*error|invalid\s*(member|user|login)|인증\s*오류/i.test(error);
      // Only safe diagnostic metadata. NEVER persist aid, sId, password, delivery PII or full request/response.
      await env.DB.prepare('INSERT INTO supplier_connector_checks (id,provider_id,check_type,external_ref,result_status,metadata_json,checked_at) VALUES (?,?,?,?,?,?,?)')
        .bind(`chk_${crypto.randomUUID().replaceAll('-', '')}`, 'domemae-official', 'order_readiness', 'probe:setOrder', 'failed',
          JSON.stringify({ mode: 'setOrder', ver: '4.3', itemNo: o.supply_item_no, market: item.market, httpStatus: r.status,
            responseResult: redact(String(r.root?.result || ''), env), loggedInIdDiffersFromConfigured: session.id !== env.DOMEMAE_USER_ID,
            sessionPresent: Boolean(session.sId), apiKeyConfigured: Boolean(env.DOMEMAE_API_KEY),
            optionCode: chooseOptionCode(item.selectOpt), error }).slice(0, 4000), isoNow()).run().catch(() => {});
      await fail(memberError ? 'AUTH_MEMBER_ERROR' : 'SET_ORDER', error);
      if (memberError) { summary.error = 'member-auth'; break; } // do not repeat bad authorization across paid orders
      continue;
    }
    const supplierOrderNo = String(orderNoRaw);
    await setRow(env, soId, { status: 'placed', supplier_order_no: supplierOrderNo, checked_at: isoNow() });
    await recordSupplyEvent(env, o.id, o.product_id, 'placed', { supplierOrderNo, expectedCost: cost });
    for (const kind of ['supply.auto_order_failed', 'supply.emoney_short']) await resolveAlerts(env, { kind, orderId: o.id });
    // 발주 직후 실제 주문서를 조회해 품목·수량을 대조한다.
    const view = await orderView(env, session, supplierOrderNo, fetchImpl).catch(() => null);
    if (view && (String(view.itemNo || '') !== String(o.supply_item_no) || Number(view.orderQty) !== Number(o.quantity))) {
      const result = await denyOrder(env, session, supplierOrderNo, '에코디몰 자동발주 수량·품목 불일치 자동취소', fetchImpl).catch(() => '');
      await setRow(env, soId, { status: 'cancel_requested', last_error: `MISMATCH: item ${view.itemNo} qty ${view.orderQty}; deny=${result}` });
      await raiseAlert(env, { severity: 'error', kind: 'supply.auto_order_mismatch', orderId: o.id, message: `${o.name}: 도매꾹 주문서 수량/품목이 달라 자동 취소했습니다(주문 ${supplierOrderNo}).` });
      summary.failed += 1;
      continue;
    }
    if (view) await setRow(env, soId, { supplier_status: String(view.status || '').slice(0, 40) });
    summary.placed += 1;
  }
  return summary;
}

const SHIPPING = new Set(['WAITOK']);
const DELIVERED = new Set(['WAITRCPT', 'WAITSERV', 'DONE']);
const CANCELLED = new Set(['DENYCONFIRM', 'DENYBUY', 'DENYSELL', 'WAITDENY']);

/** 송장·배송상태 추적 + 고객 환불 시 공급처 구매취소. */
export async function trackSupplierOrders(env, fetchImpl = fetch, limit = 10) {
  if ((!autoOrderEnabled(env) && !pilotReady(env)) || !env.DB) return { skipped: 'disabled' };
  const cutoff = new Date(Date.now() - TRACK_INTERVAL_MS).toISOString();
  const rows = (await env.DB.prepare(`SELECT s.*,o.status AS order_status FROM supplier_orders s JOIN orders o ON o.id=s.order_id
    WHERE s.status IN ('placed','shipping','cancel_requested') AND s.supplier_order_no IS NOT NULL
      AND (s.checked_at IS NULL OR s.checked_at<? OR (o.status='refunded' AND s.status<>'cancel_requested'))
    ORDER BY s.checked_at LIMIT ?`).bind(cutoff, limit).all()).results || [];
  if (!rows.length) return { tracked: 0 };
  let session;
  try { session = await login(env, fetchImpl); } catch { return { tracked: 0, error: 'login' }; }
  const summary = { tracked: 0, shipped: 0, cancelled: 0 };
  for (const s of rows) {
    const now = isoNow();
    const view = await orderView(env, session, s.supplier_order_no, fetchImpl).catch(() => null);
    if (!view) { await setRow(env, s.id, { checked_at: now }); continue; }
    const mode = String(view.statusMode || '').toUpperCase();
    const delivery = view.delivery || {};
    const fields = { checked_at: now, supplier_status: String(view.status || mode).slice(0, 40),
      tracking_code: String(delivery.code || s.tracking_code || '').slice(0, 60), tracking_company: String(delivery.companyName || s.tracking_company || '').slice(0, 60) };
    if (s.order_status === 'refunded' && s.status !== 'cancel_requested' && !SHIPPING.has(mode) && !DELIVERED.has(mode) && !CANCELLED.has(mode)) {
      const result = await denyOrder(env, session, s.supplier_order_no, '고객 결제취소(환불)로 구매취소', fetchImpl).catch(() => '');
      fields.status = 'cancel_requested';
      fields.last_error = `REFUND_CANCEL: ${result}`;
      await raiseAlert(env, { severity: 'warn', kind: 'supply.cancel_requested', orderId: s.order_id, message: `고객 환불로 도매꾹 주문 ${s.supplier_order_no} 구매취소를 신청했습니다(${result || '응답 확인필요'}).` });
    } else if (s.order_status === 'refunded' && (SHIPPING.has(mode) || DELIVERED.has(mode)) && s.status !== 'cancel_requested') {
      fields.status = 'cancel_requested';
      await raiseAlert(env, { severity: 'error', kind: 'supply.refund_after_ship', orderId: s.order_id, message: `고객은 환불됐지만 도매꾹 주문 ${s.supplier_order_no}이 이미 발송됐습니다. 반품 처리가 필요합니다.` });
    } else if (CANCELLED.has(mode)) {
      fields.status = 'cancelled';
      if (s.status !== 'cancel_requested') await raiseAlert(env, { severity: 'error', kind: 'supply.supplier_cancelled', orderId: s.order_id, message: `공급처가 도매꾹 주문 ${s.supplier_order_no}을 취소했습니다(${view.status || mode}). 고객 환불이 필요합니다.` });
      summary.cancelled += 1;
    } else if (DELIVERED.has(mode)) fields.status = 'delivered';
    else if (SHIPPING.has(mode) || fields.tracking_code) { if (s.status === 'placed') summary.shipped += 1; fields.status = 'shipping'; }
    await setRow(env, s.id, fields);
    summary.tracked += 1;
  }
  return summary;
}

/** Read-only authentication probe independent of the paid setOrder switch.
 * This never invokes setOrder, setOrdDeny or customer/PII endpoints. */
export function readonlyAuthProbeEnabled(env) {
  return Boolean(env?.DB && env?.DOMEMAE_API_KEY && env?.DOMEMAE_USER_ID && env?.DOMEMAE_PASSWORD)
    && approvedMemberBindingReady(env)
    && (autoOrderEnabled(env) || String(env.DOMEGGOOK_READONLY_AUTH_PROBE_ENABLED || '').toLowerCase() === 'true');
}

/** An allowlist of error codes, never a persisted supplier response or credential. */
export function classifySupplierAuthError(message, stage = 'login') {
  const value = String(message || '').slice(0, 500);
  if (/ACCOUNT_BINDING_MISMATCH|승인 회원과 로그인 회원이 일치하지 않습니다/i.test(value)) return 'ACCOUNT_BINDING_MISMATCH';
  if (/(SNS|소셜|카카오|네이버|애플)/i.test(value) && /(비밀번호|인증|로그인|오류)/i.test(value)) return 'SNS_PASSWORD_REQUIRED';
  if (/(비밀번호|패스워드|password|wrong pw|invalid pw|비번)/i.test(value)) return 'PASSWORD_REJECTED';
  if (/(회원\s*오류|member\s*error|invalid member)/i.test(value)) return 'MEMBER_ERROR';
  if (/(권한|승인|not authorized|unauthorized|permission denied)/i.test(value)) return 'PRIVATE_API_PERMISSION';
  if (/(ip\s*(?:오류|제한)|아이피|접속\s*IP)/i.test(value)) return 'CLIENT_IP_REJECTED';
  if (stage !== 'login') return 'ASSET_PROBE_FAILED';
  if (/(false|error|실패|invalid|bad response)/i.test(value)) return 'LOGIN_REJECTED';
  return 'LOGIN_FAILED';
}

/** Login and getMyAsset ONLY, max once per 6h. No account identifiers, sessions, secrets,
 * raw supplier errors, balance amounts or buyer PII are retained in the probe evidence. */
export async function probeDomeggookLogin(env, fetchImpl = fetch, { operatorRetry = false } = {}) {
  if (!readonlyAuthProbeEnabled(env)) return { skipped: 'disabled-or-no-credentials' };
  const last = await env.DB.prepare("SELECT checked_at FROM supplier_connector_checks WHERE external_ref='probe:login' ORDER BY checked_at DESC LIMIT 1").first().catch(() => null);
  const cooldown = operatorRetry ? 15 * 60 * 1000 : 6 * 60 * 60 * 1000;
  const lastTime = last?.checked_at ? Date.parse(last.checked_at) : NaN;
  if (Number.isFinite(lastTime) && Date.now() - lastTime < cooldown)
    return { skipped: 'recent', nextEligibleAt: new Date(lastTime + cooldown).toISOString() };
  let ok = false, stage = 'login', meta = {};
  try {
    const session = await login(env, fetchImpl);
    stage = 'asset';
    const balance = await emoneyBalance(env, session, fetchImpl);
    if (balance === null) throw new Error('asset-balance-unavailable');
    const emoneyLow = balance < Number(env.DOMEGGOOK_EMONEY_MIN || 30000);
    ok = true;
    meta = { login: 'ok', asset: 'ok', loginIdMatchesConfigured: session.id === env.DOMEMAE_USER_ID, emoneyLow };
    await env.DB.prepare("UPDATE mall_ops_alerts SET status='resolved',resolved_at=?,updated_at=? WHERE status='open' AND kind='supply.login_failed'").bind(isoNow(), isoNow()).run().catch(() => {});
    if (emoneyLow) {
      await raiseAlert(env, { severity: 'warn', kind: 'supply.emoney_low', message: '도매꾹 이머니 잔액이 운영 최소 기준 미만입니다. 유상 자동발주는 OFF 상태를 유지합니다.' });
    }
  } catch (error) {
    // Vendor error text can contain identifiers/credentials: persist only a bounded category.
    // Only persist a bounded category. Never store the supplier's error body.
    meta = { login: stage === 'login' ? 'failed' : 'ok', asset: stage === 'asset' ? 'failed' : 'not-checked',
      errorCode: classifySupplierAuthError(error?.message, stage) };
    if (error?.supplierMessage) meta.supplierMessage = error.supplierMessage;
    if (stage === 'login' && error?.safeDiagnostic) {
      // Safe facts only; never persist raw result or API parameters.
      meta.diagnostic = safeDomeggookLoginDiagnostic(env, {
        status: error.safeDiagnostic.httpStatus, parsedJson: error.safeDiagnostic.jsonParsed,
        root: { result: error.safeDiagnostic.supplierResult === 'success' ? 'true'
          : error.safeDiagnostic.supplierResult === 'false' ? 'false'
          : error.safeDiagnostic.supplierResult === 'other' ? 'other' : '' }
      });
    }
    await raiseAlert(env, { severity: 'error', kind: 'supply.login_failed', message: `도매꾹 읽기 전용 인증 점검 실패: ${meta.errorCode}` });
  }
  await env.DB.prepare('INSERT INTO supplier_connector_checks (id,provider_id,check_type,external_ref,result_status,metadata_json,checked_at) VALUES (?,?,?,?,?,?,?)')
    .bind(`chk_${crypto.randomUUID().replaceAll('-', '')}`, 'domemae-official', 'order_readiness', 'probe:login', ok ? 'ok' : 'failed', JSON.stringify(meta), isoNow()).run().catch(() => {});
  return { ok, ...meta };
}
