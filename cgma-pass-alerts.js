// 청계패스 휴대폰 알림(2026-12-31 회장 지시). 두 쪽에서 함께 쓴다.
//  - 공유 사이트(화면·거래): 기기 등록, 거래가 바뀐 뒤 거래번호만 알림 서버에 넘긴다.
//  - Control API(알림 열쇠 보관): 거래번호로 실제 상태를 다시 읽어 알린다. 보낸 쪽 내용을 믿지 않으며 같은 일은 한 번만 알린다.
// 알림에는 손님 이름·연락처를 넣지 않는다. 알림이 실패해도 거래에는 영향이 없다.
import { validOperatorSubscription } from './operator-push.js';
import { sendWebPush, vapidPublicKey } from './notification-webpush.js';
export const ALERT_API = '/api/cgpass';
const DEVICE_MS = 90 * 86400000, DEVICES = 5, TEST_MS = 20000, LOG_MS = 100 * 86400000;
export const alertTables = [
  'CREATE TABLE IF NOT EXISTS cp_push_devices(id TEXT PRIMARY KEY, uid TEXT NOT NULL, endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth_secret TEXT NOT NULL, seen INTEGER NOT NULL, tested INTEGER NOT NULL DEFAULT 0)',
  'CREATE INDEX IF NOT EXISTS cp_push_uid ON cp_push_devices(uid,seen)',
  'CREATE TABLE IF NOT EXISTS cp_push_log(order_id TEXT NOT NULL, event TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(order_id,event))',
];
const ACTIONS = new Set(['push_key', 'push_on', 'push_off', 'push_test']);
export const isAlertAction = (a) => ACTIONS.has(a);
const relay = (env, path, body) => env.CONTROL_API.fetch(new Request('https://ekodi.kr' + ALERT_API + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}));

/** 화면 쪽: 로그인한 본인의 기기만 등록·해제·시험한다. */
export async function alertAction({ sql, one, check }, uid, b, now, env) {
  if (b.action === 'push_key') {
    const r = env?.CONTROL_API ? await relay(env, '/vapid').then((x) => (x.ok ? x.json() : null)).catch(() => null) : null;
    check(r?.vapid, '알림 준비가 되지 않았습니다. 잠시 후 다시 시도해 주세요.', 503);
    return { vapid: r.vapid };
  }
  if (b.action === 'push_on') {
    check(validOperatorSubscription(b.subscription), '이 기기의 알림 정보를 확인하지 못했습니다.');
    const s = b.subscription;
    await sql(`INSERT INTO cp_push_devices(id,uid,endpoint,p256dh,auth_secret,seen) VALUES(?,?,?,?,?,?)
      ON CONFLICT(endpoint) DO UPDATE SET uid=excluded.uid,p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,seen=excluded.seen`, crypto.randomUUID(), uid, s.endpoint, s.keys.p256dh, s.keys.auth, now).run();
    await sql(`DELETE FROM cp_push_devices WHERE uid=? AND id NOT IN (SELECT id FROM cp_push_devices WHERE uid=? ORDER BY seen DESC LIMIT ${DEVICES})`, uid, uid).run();
    return { ok: true };
  }
  const endpoint = String(b.endpoint || '').slice(0, 1000);
  if (b.action === 'push_off') { await sql('DELETE FROM cp_push_devices WHERE uid=? AND endpoint=?', uid, endpoint).run(); return { ok: true }; }
  await one('UPDATE cp_push_devices SET tested=? WHERE uid=? AND endpoint=? AND tested<?', now, uid, endpoint, now - TEST_MS);
  const r = env?.CONTROL_API ? await relay(env, '/test', { endpoint, at: now }).catch(() => null) : null;
  check(r?.ok, '시험 알림을 보내지 못했습니다. 알림을 껐다가 다시 켜 주세요.', 502);
  return { ok: true };
}
/** 거래가 바뀐 뒤 부른다. 실패는 삼킨다. */
export const NOTIFY_AFTER = new Set(['reserve', 'stamp', 'practice_order', 'report', 'complete', 'cancel', 'refund', 'refund_ask', 'refund_decline', 'partial']);
export function notifyOrder(env, id) {
  if (!env?.CONTROL_API?.fetch || !id) return Promise.resolve();
  return relay(env, '/notify', { id }).then(() => {}).catch(() => {});
}

const won = (n) => Number(n || 0).toLocaleString('ko-KR') + '원';
/** 지금 상태에서 알릴 일. 받는 사람(to)과 한 번만 보내기 위한 이름표(event). */
export function alertsFor(o) {
  const code = o.id.slice(0, 4).toUpperCase(), net = won(o.gross - o.discount - o.points), list = [];
  const shop = (event, title, body) => list.push({ to: o.owner, event, title: `[${o.name}] ${title}`, body, targetPath: '/cgma/my/sales' });
  const guest = (event, title, body) => list.push({ to: o.buyer, event, title, body, targetPath: '/cgma/my/pass/my' });
  // 손님이 결제를 알려야 완료되는 거래(지원 쿠폰·이체)는 알린 뒤에, 나머지는 쿠폰을 쓸 때 알린다.
  const waits = Boolean(o.fund) || o.method === '이체';
  if (o.state === 'reported' || (o.state === 'held' && !waits)) shop('ready', `수납 확인 ${code}`, `${net} · ${o.method} · 결제를 받은 뒤 「수납 확인」을 눌러 주세요.`);
  if (o.ask === 'open') shop('ask' + o.asks, `취소·환불 요청 ${code}`, `${o.ask_amount ? won(o.ask_amount) + '어치' : '전체'} 취소를 요청했습니다. 확인해 주세요.`);
  if (o.ask === 'declined') guest('decline' + o.asks, `${o.name}의 답변`, '취소·환불 요청에 매장이 답했습니다.');
  if (o.state === 'done' && !o.partials) guest('done', `${o.name} 결제 확인`, `${net} 결제를 매장이 확인했습니다.`);
  if (o.state === 'done' && o.partials) guest('part' + o.partials, `${o.name} 일부 환불`, '매장이 일부 환불을 기록했습니다. 환불받은 금액을 확인해 주세요.');
  if (o.state === 'cancelled' && o.actor === o.owner) guest('cancelled', `${o.name} 거래 취소`, '매장이 취소 또는 환불을 기록했습니다.');
  return list;
}
const reply = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-ekodi-route': 'cgpass-alerts' } });
export const isPassAlertPath = (path) => path === ALERT_API || path.startsWith(ALERT_API + '/');
/** Control API 쪽. 거래번호(추측할 수 없는 값)와 실제 상태만 쓰므로 밖에서 불러도 이미 알린 일을 다시 보내지 않는다. */
export async function handlePassAlerts(request, env, options = {}) {
  const sub = new URL(request.url).pathname.slice(ALERT_API.length + 1), now = options.now || Date.now(), send = options.send || sendWebPush;
  try {
    if (request.method === 'GET' && sub === 'vapid') return reply({ vapid: vapidPublicKey(env) || '' });
    if (request.method !== 'POST' || !['notify', 'test'].includes(sub)) return reply({ error: 'not_found' }, 404);
    const raw = await request.text(); if (raw.length > 2048) return reply({ error: 'too_large' }, 413);
    let b; try { b = JSON.parse(raw) || {}; } catch { return reply({ error: 'invalid' }, 400); }
    const all = async (q, ...a) => (await env.DB.prepare(q).bind(...a).all()).results || [], run = (q, ...a) => env.DB.prepare(q).bind(...a).run();
    const deliver = async (d, m) => {
      try {
        const r = await send(d, { ...m, service: 'operator', urgency: 'high' }, env);
        if (r.status === 404 || r.status === 410) await run('DELETE FROM cp_push_devices WHERE id=?', d.id);
        return Boolean(r.ok);
      } catch { return false; }
    };
    if (sub === 'test') {
      // 화면 쪽이 방금 남긴 시험 시각과 같을 때만, 한 번 보낸다.
      const at = Number(b.at), [d] = await all('SELECT * FROM cp_push_devices WHERE endpoint=? AND tested=?', String(b.endpoint || ''), at);
      if (!d || at > now || now - at >= TEST_MS) return reply({ error: 'not_found' }, 404);
      await run('UPDATE cp_push_devices SET tested=tested+15000 WHERE id=?', d.id);
      const ok = await deliver(d, { title: '청계패스 알림 시험', body: '이 알림이 보이면 결제 확인과 취소 요청도 이렇게 알려 드립니다.', targetPath: '/cgma/my/pass' });
      return reply({ ok }, ok ? 200 : 502);
    }
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(String(b.id))) return reply({ error: 'invalid' }, 400);
    const [o] = await all(`SELECT r.id,r.buyer,r.gross,r.method,r.state,r.actor,o.discount,s.owner,s.name,fo.fund,k.ask,k.amount ask_amount,COALESCE(k.times,0) asks,COALESCE(z.times,0) partials,
      COALESCE((SELECT store_amt+cgma_amt FROM cp_point_holds WHERE order_id=r.id),0) points
      FROM cp_orders r JOIN cp_offers o ON o.id=r.offer JOIN cp_stores s ON s.id=o.store LEFT JOIN cp_fund_offers fo ON fo.offer=o.id
      LEFT JOIN cp_refund_asks k ON k.order_id=r.id LEFT JOIN cp_partials z ON z.order_id=r.id WHERE r.id=?`, b.id);
    if (!o) return reply({ error: 'not_found' }, 404);
    await run('DELETE FROM cp_push_log WHERE at<?', now - LOG_MS);
    let sent = 0;
    for (const a of alertsFor(o)) {
      const fresh = await run('INSERT OR IGNORE INTO cp_push_log VALUES(?,?,?)', o.id, a.event, now);
      if (!(fresh.meta.changes >= 1)) continue;
      const { to, event, ...message } = a;
      const list = await all('SELECT * FROM cp_push_devices WHERE uid=? AND seen>?', to, now - DEVICE_MS);
      sent += (await Promise.all(list.map((d) => deliver(d, message)))).filter(Boolean).length;
    }
    return reply({ ok: true, sent });
  } catch (error) {
    console.error('[cgpass-alerts] failed', error?.name || 'Error');
    return reply({ error: 'unavailable' }, 503);
  }
}
