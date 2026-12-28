// STORE-TABLE-ORDER-001 (2026-12-28 소유자 지시): 테이블 QR 주문접수 API(Control API). 결제는 다루지 않는다.
//   GET  /api/store-orders/open?slug=     손님: 지금 주문을 받는지
//   POST /api/store-orders/submit         손님: 주문 보내기  {slug,key,table,items:[{id,q}],total}
//   POST /api/store-orders/guest          손님: 내 주문 보기·자리 이동·취소  {key,action,table}
//   POST /api/store-orders/push | push/off | push/test   매장 직원: 이 휴대폰 주문 알림(로그인 필요)
// 가격·판매 여부·한도·권한은 데이터베이스 함수가 정한다(20261228130000_store_table_orders.sql).
// 매장 화면(/bbqcg/orders)은 로그인한 직원 권한으로 데이터베이스 함수를 직접 부른다.
import { validOperatorSubscription } from './operator-push.js';
import { sendWebPush, vapidPublicKey } from './notification-webpush.js';
export const STORE_ORDERS_API = '/api/store-orders';
const DEFAULT_SUPABASE = 'https://renzehysxirjilvdxacv.supabase.co', DEFAULT_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const STORES = Object.freeze({ bbqcg: 'BBQ 무안청계점', pizzamaru: '피자마루 목포대점' });
const DEVICE_DAYS = 30, MAX_BODY = 8192;
export const isStoreOrdersApiPath = (path) => path === STORE_ORDERS_API || path.startsWith(STORE_ORDERS_API + '/');
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-ekodi-route': 'store-orders', ...extra } });
const MESSAGES = {
  not_accepting: ['지금은 휴대폰 주문을 받지 않습니다. 직원에게 말씀해 주세요.', 409], invalid_table: ['테이블 번호를 다시 골라 주세요.', 400],
  item_changed: ['방금 판매가 끝난 메뉴가 있습니다. 화면을 새로고침한 뒤 다시 담아 주세요.', 409], price_changed: ['메뉴 가격이 바뀌었습니다. 화면을 새로고침한 뒤 다시 확인해 주세요.', 409],
  too_many: ['주문이 잠시 몰렸습니다. 직원에게 말씀해 주세요.', 429], order_not_found: ['주문을 찾지 못했습니다.', 404], order_closed: ['이미 끝난 주문입니다.', 409],
  already_accepted: ['매장에서 이미 접수했습니다. 취소는 직원에게 말씀해 주세요.', 409], store_not_found: ['매장을 찾지 못했습니다.', 404],
  store_staff_required: ['이 매장의 직원 계정이 아닙니다.', 403], authentication_required: ['로그인이 필요합니다.', 401]
};
const fail = (code, status) => json({ ok: false, code, error: MESSAGES[code]?.[0] || '요청을 처리하지 못했습니다.' }, status || MESSAGES[code]?.[1] || 400);
const sameOrigin = (request) => { const origin = request.headers.get('origin'), site = request.headers.get('sec-fetch-site'); return (!origin || origin === 'https://ekodi.kr') && (!site || ['same-origin', 'none'].includes(site)) && request.headers.get('x-ekodi-intake-request') === '1'; };
async function readBody(request) {
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return null;
  const raw = await request.text(); if (raw.length > MAX_BODY) return null;
  try { const v = JSON.parse(raw); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}
async function rpc(env, name, args, token, fetchImpl) {
  const key = env.SUPABASE_PUBLISHABLE_KEY || DEFAULT_KEY;
  const r = await fetchImpl((env.SUPABASE_URL || DEFAULT_SUPABASE) + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: key, ...(token ? { authorization: 'Bearer ' + token } : {}), 'content-type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(8000) });
  const data = await r.json().catch(() => null);
  if (r.ok) return { data };
  const code = String(data?.message || '');
  return { error: Object.hasOwn(MESSAGES, code) || /^invalid_/.test(code) ? code : r.status === 401 ? 'authentication_required' : 'unavailable' };
}
const userIdOf = (token) => { try { return String(JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || ''); } catch { return ''; } };
const won = (n) => Number(n || 0).toLocaleString('ko-KR') + '원';

/** 매장의 등록 기기로 알림. 한 기기의 실패가 주문이나 다른 기기를 막지 않는다. */
export async function notifyStore(env, slug, message, now = Date.now(), send = sendWebPush) {
  const since = new Date(now - DEVICE_DAYS * 86400000).toISOString();
  const list = (await env.DB.prepare('SELECT * FROM store_order_push_devices WHERE updated_at>? AND instr(slugs,?)>0').bind(since, ',' + slug + ',').all()).results || [];
  let sent = 0;
  await Promise.all(list.map(async (d) => {
    try {
      const r = await send(d, { ...message, targetPath: '/bbqcg/orders', service: 'operator', urgency: 'high' }, env);
      if (r.ok) sent += 1; else if (r.status === 404 || r.status === 410) await env.DB.prepare('DELETE FROM store_order_push_devices WHERE id=?').bind(d.id).run();
    } catch { /* 다음 기기로 */ }
  }));
  return { devices: list.length, sent };
}
const summary = (o) => `${(o.items || []).slice(0, 3).map((i) => i.name + '×' + i.quantity).join(', ')}${(o.items || []).length > 3 ? ' 외' : ''} · ${won(o.total)}`;

async function staffPush(request, env, sub, now, options) {
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(request.headers.get('authorization') || '')?.[1];
  if (!token) return fail('authentication_required');
  const body = await readBody(request); if (!body) return fail('invalid_body', 400);
  // 권한은 매번 데이터베이스가 확인한다. 성공한 응답 뒤에만 토큰 안의 사용자 번호를 쓴다.
  const access = await rpc(env, 'store_order_inbox', {}, token, options.fetch || fetch);
  if (access.error) return access.error === 'unavailable' ? fail('unavailable', 503) : fail(access.error);
  const user = userIdOf(token), slugs = (access.data?.stores || []).map((s) => s.slug).filter((s) => Object.hasOwn(STORES, s));
  if (!user || !slugs.length) return fail('store_staff_required');
  if (sub === 'push/off') {
    await env.DB.prepare('DELETE FROM store_order_push_devices WHERE user_id=? AND endpoint=?').bind(user, String(body.endpoint || '')).run();
    return json({ ok: true, on: false });
  }
  if (sub === 'push/test') {
    const d = await env.DB.prepare('SELECT * FROM store_order_push_devices WHERE user_id=? AND endpoint=?').bind(user, String(body.endpoint || '')).first();
    if (!d) return fail('order_not_found');
    const r = await (options.send || sendWebPush)(d, { title: '주문 알림 시험', body: '이 알림이 보이면 주문이 들어올 때도 이렇게 알려 드립니다.', targetPath: '/bbqcg/orders', service: 'operator' }, env).catch(() => null);
    return json({ ok: Boolean(r?.ok) }, r?.ok ? 200 : 502);
  }
  if (!validOperatorSubscription(body.subscription)) return fail('invalid_subscription', 400);
  const s = body.subscription, at = new Date(now).toISOString();
  await env.DB.prepare(`INSERT INTO store_order_push_devices (id,user_id,endpoint,p256dh,auth_secret,slugs,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,slugs=excluded.slugs,updated_at=excluded.updated_at`)
    .bind(crypto.randomUUID(), user, s.endpoint, s.keys.p256dh, s.keys.auth, ',' + slugs.join(',') + ',', at, at).run();
  await env.DB.prepare('DELETE FROM store_order_push_devices WHERE user_id=? AND id NOT IN (SELECT id FROM store_order_push_devices WHERE user_id=? ORDER BY updated_at DESC LIMIT 10)').bind(user, user).run();
  return json({ ok: true, on: true });
}

export async function handleStoreOrders(request, env, options = {}) {
  const url = new URL(request.url), sub = url.pathname.slice(STORE_ORDERS_API.length + 1).replace(/\/$/, ''), now = options.now ? options.now() : Date.now(), call = options.fetch || fetch;
  const later = async (work) => { const p = Promise.resolve().then(work).catch(() => console.error('[store-orders] push failed')); if (options.ctx?.waitUntil) options.ctx.waitUntil(p); else await p; };
  try {
    if (request.method === 'GET') {
      if (sub === 'vapid') return json({ ok: true, vapid: (options.vapid || vapidPublicKey)(env) || '' });
      if (sub !== 'open') return fail('not_found', 404);
      const slug = url.searchParams.get('slug') || '';
      if (!Object.hasOwn(STORES, slug)) return fail('store_not_found');
      const r = await rpc(env, 'store_table_order_open', { p_slug: slug }, '', call);
      return r.error ? fail('unavailable', 503) : json({ ok: true, open: r.data?.open === true, tables: Number(r.data?.tables || 0) });
    }
    if (request.method !== 'POST') return json({ ok: false, code: 'method_not_allowed' }, 405, { allow: 'GET, POST' });
    if (!sameOrigin(request)) return fail('origin_forbidden', 403);
    if (['push', 'push/off', 'push/test'].includes(sub)) return env?.DB ? await staffPush(request, env, sub, now, options) : fail('unavailable', 503);
    if (!['submit', 'guest'].includes(sub)) return fail('not_found', 404);
    const b = await readBody(request); if (!b) return fail('invalid_body', 400);
    const submit = sub === 'submit';
    if (submit && !Object.hasOwn(STORES, String(b.slug))) return fail('store_not_found');
    const r = submit
      ? await rpc(env, 'store_table_order_submit', { p_slug: String(b.slug), p_key: String(b.key || ''), p_table: String(b.table || ''), p_items: Array.isArray(b.items) ? b.items : null, p_total: Number.isSafeInteger(b.total) ? b.total : -1 }, '', call)
      : await rpc(env, 'store_table_order_guest', { p_key: String(b.key || ''), p_action: String(b.action || ''), p_table: b.table == null ? null : String(b.table) }, '', call);
    if (r.error) return r.error === 'unavailable' ? fail('unavailable', 503) : fail(r.error);
    const { created, changed, moved_from: from, slug: guestSlug, ...order } = r.data, slug = submit ? String(b.slug) : guestSlug;
    if (env?.DB && Object.hasOwn(STORES, slug)) {
      if (submit && created) await later(() => notifyStore(env, slug, { title: `[${STORES[slug]}] 테이블 ${order.table} 새 주문`, body: summary(order) }, now, options.send));
      if (!submit && changed) await later(() => notifyStore(env, slug, b.action === 'move' ? { title: `[${STORES[slug]}] 자리 이동 ${from} → ${order.table}`, body: `${order.no}번 주문 · ${summary(order)}` } : { title: `[${STORES[slug]}] 테이블 ${order.table} 주문 취소`, body: `${order.no}번 주문을 손님이 취소했습니다.` }, now, options.send));
    }
    return json({ ok: true, order }, submit && created ? 201 : 200);
  } catch (error) {
    console.error('[store-orders] failed', error?.name || 'Error');
    return fail('unavailable', 503);
  }
}
