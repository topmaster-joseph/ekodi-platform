// STORE-ORDER-PUSH-001 (2026-12-28 소유자 지시): 테이블 QR 주문의 휴대폰 알림(Control API). 결제는 다루지 않는다.
//   POST /api/store-orders/notify                       손님 화면이 주문·자리 이동·취소 뒤에 부른다  {slug,key}
//   GET  /api/store-orders/vapid                        알림 공개키
//   POST /api/store-orders/push | push/off | push/test  매장 관리자: 이 휴대폰 알림(로그인 필요)
// 주문의 정본과 권한은 데이터베이스 함수(20261228180000_store_table_orders.sql)가 정한다. notify 는 손님이 보낸 내용을 믿지 않고
// 열쇠로 실제 주문을 다시 읽어 알리며, 같은 상태는 한 번만 알린다. 알림이 실패해도 주문에는 영향이 없다.
import { validOperatorSubscription } from './operator-push.js';
import { sendWebPush, vapidPublicKey } from './notification-webpush.js';
export const STORE_ORDERS_API = '/api/store-orders';
const DEFAULT_SUPABASE = 'https://renzehysxirjilvdxacv.supabase.co', DEFAULT_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const STORES = Object.freeze({ bbqcg: 'BBQ 무안청계점', pizzamaru: '피자마루 목포대점' });
const DEVICE_DAYS = 30, MAX_BODY = 8192;
export const isStoreOrdersApiPath = (path) => path === STORE_ORDERS_API || path.startsWith(STORE_ORDERS_API + '/');
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-ekodi-route': 'store-orders', ...extra } });
const MESSAGES = { store_owner_or_admin_required: ['이 매장의 관리자 계정이 아닙니다.', 403], authentication_required: ['로그인이 필요합니다.', 401], order_not_found: ['찾지 못했습니다.', 404] };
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
  return { error: Object.hasOwn(MESSAGES, code) ? code : r.status === 401 ? 'authentication_required' : 'unavailable' };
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
const hash = async (v) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** 실제 주문을 읽어 상태가 바뀌었을 때만 한 번 알린다. */
async function notifyOrder(env, body, now, options) {
  const slug = String(body.slug || ''), key = String(body.key || '').toLowerCase();
  if (!Object.hasOwn(STORES, slug) || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(key)) return fail('invalid_body', 400);
  const r = await rpc(env, 'store_table_order_mine', { p_keys: [key], p_action: 'status', p_table: null }, '', options.fetch || fetch);
  if (r.error) return fail('unavailable', 503);
  const o = Array.isArray(r.data) ? r.data[0] : null;
  if (!o) return fail('order_not_found');
  const at = new Date(now).toISOString(), id = await hash('store-order:' + key), state = o.status === 'cancelled' ? 'cancelled' : 'table:' + o.table;
  await env.DB.prepare('DELETE FROM store_order_push_state WHERE updated_at<?').bind(new Date(now - 2 * 86400000).toISOString()).run();
  const before = await env.DB.prepare('SELECT last,sends FROM store_order_push_state WHERE key_hash=?').bind(id).first();
  if (before && (before.last === state || Number(before.sends) >= 12)) return json({ ok: true, sent: false });
  await env.DB.prepare('INSERT INTO store_order_push_state (key_hash,last,sends,updated_at) VALUES (?,?,1,?) ON CONFLICT(key_hash) DO UPDATE SET last=excluded.last,sends=sends+1,updated_at=excluded.updated_at').bind(id, state, at).run();
  const list = (o.items || []).slice(0, 3).map((i) => i.name + '×' + i.n).join(', ') + ((o.items || []).length > 3 ? ' 외' : '') + ' · ' + won(o.total), name = `[${STORES[slug]}] `;
  const message = state === 'cancelled' ? { title: name + `테이블 ${o.table} 주문 취소`, body: `${o.seq}번 주문이 취소되었습니다.` }
    : before && before.last !== 'cancelled' ? { title: name + `자리 이동 ${before.last.slice(6)} → ${o.table}`, body: `${o.seq}번 주문 · ${list}` }
      : { title: name + `테이블 ${o.table} 새 주문`, body: `${o.seq}번 주문 · ${list}` };
  const work = notifyStore(env, slug, message, now, options.send).catch(() => console.error('[store-orders] push failed'));
  if (options.ctx?.waitUntil) options.ctx.waitUntil(work); else await work;
  return json({ ok: true, sent: true });
}

async function staffPush(request, env, sub, now, options) {
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(request.headers.get('authorization') || '')?.[1];
  if (!token) return fail('authentication_required');
  const body = await readBody(request); if (!body) return fail('invalid_body', 400);
  // 권한은 매번 데이터베이스가 확인한다. 성공한 응답 뒤에만 토큰 안의 사용자 번호를 쓴다.
  const access = await rpc(env, 'store_table_order_board', { p_live: [], p_stop: [] }, token, options.fetch || fetch);
  if (access.error) return access.error === 'unavailable' ? fail('unavailable', 503) : fail(access.error);
  const user = userIdOf(token), slugs = (Array.isArray(access.data) ? access.data : []).map((s) => s.slug).filter((s) => Object.hasOwn(STORES, s));
  if (!user || !slugs.length) return fail('store_owner_or_admin_required');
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
  const sub = new URL(request.url).pathname.slice(STORE_ORDERS_API.length + 1).replace(/\/$/, ''), now = options.now ? options.now() : Date.now();
  try {
    if (request.method === 'GET') return sub === 'vapid' ? json({ ok: true, vapid: vapidPublicKey(env) || '' }) : fail('not_found', 404);
    if (request.method !== 'POST') return json({ ok: false, code: 'method_not_allowed' }, 405, { allow: 'GET, POST' });
    if (!sameOrigin(request)) return fail('origin_forbidden', 403);
    if (!env?.DB) return fail('unavailable', 503);
    if (sub === 'notify') { const body = await readBody(request); return body ? await notifyOrder(env, body, now, options) : fail('invalid_body', 400); }
    return ['push', 'push/off', 'push/test'].includes(sub) ? await staffPush(request, env, sub, now, options) : fail('not_found', 404);
  } catch (error) {
    console.error('[store-orders] failed', error?.name || 'Error');
    return fail('unavailable', 503);
  }
}
