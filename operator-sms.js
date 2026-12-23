// EKODI-OPERATOR-SMS-001 (2026-12-23 소유자 지시 「휴대폰 알림을 문자메시지로도 무료로」)
// 유료 문자 발송사를 쓰지 않고, 운영자 본인 안드로이드폰의 자동화 앱(MacroDroid 웹훅)이 본인 요금제로 문자를 보낸다.
// - 받는 전화번호는 휴대폰 앱 안에만 있다. 에코디는 번호를 받지도 저장하지도 않는다.
// - 웹훅 주소는 비밀번호와 같으므로 암호화해 보관하고, 화면에는 끝 4자리만 보인다.
// - 문자에는 알림 제목만 넣고 이메일·전화번호 모양은 지운다. 본문·보낸 사람은 넣지 않는다.
// - 같은 내용은 10분에 한 번, 하루 30건까지. 새 메일 알림은 켠 경우에만 보낸다.
import { encryptMailCredential, decryptMailCredential } from './mail-credential-vault.js';

export const SMS_VARIABLE = 'ekodi_sms';
export const SMS_DAILY_LIMIT = 30;
export const SMS_REPEAT_MS = 10 * 60 * 1000;
export const SMS_MAX_BYTES = 80; // 국내 단문(90바이트) 안쪽: 넘으면 장문(MMS)으로 바뀐다.

/** MacroDroid 웹훅 주소만 받는다(다른 곳으로 요청이 나가지 않게 주소를 고정). 뒤에 붙은 ?변수는 버린다. */
export function normalizeSmsWebhook(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { return null; }
  if (url.protocol !== 'https:' || url.host !== 'trigger.macrodroid.com' || url.username || url.password) return null;
  if (!/^\/[A-Za-z0-9-]{16,64}\/[A-Za-z0-9_-]{1,60}\/?$/.test(url.pathname)) return null;
  return 'https://trigger.macrodroid.com' + url.pathname.replace(/\/$/, '');
}

const width = (ch) => (ch.codePointAt(0) < 128 ? 1 : 2);
/** 알림 제목 → 단문 한 통. */
export function smsText(title) {
  const plain = String(title || '').replace(/^\s*\[에코디\]\s*/, '')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '메일계정')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '번호')
    .replace(/\s+/g, ' ').trim() || '새 알림이 있습니다';
  let out = '[에코디] ';
  let used = [...out].reduce((n, c) => n + width(c), 0);
  for (const ch of plain) { if (used + width(ch) > SMS_MAX_BYTES) break; out += ch; used += width(ch); }
  return out;
}

export const isMailNotice = (targetPath) => /^\/mail\/?\?account=/.test(String(targetPath || ''));
const kstDay = (ms) => new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);

export async function ensureOperatorSmsSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS operator_sms_relay (
    owner_email TEXT PRIMARY KEY, credential_ciphertext TEXT NOT NULL, credential_iv TEXT NOT NULL, url_hint TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1, include_mail INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL,
    last_text TEXT NOT NULL DEFAULT '', last_sent_ms INTEGER NOT NULL DEFAULT 0, last_status INTEGER, day_key TEXT NOT NULL DEFAULT '', day_count INTEGER NOT NULL DEFAULT 0)`).run();
}

const rowFor = (db, email) => db.prepare('SELECT * FROM operator_sms_relay WHERE owner_email=?').bind(email).first();
async function webhookOf(env, row) {
  try { return normalizeSmsWebhook((await decryptMailCredential(env, row))?.url); } catch { return null; }
}

/** 화면용 상태. 주소 자체는 절대 돌려주지 않는다. */
export async function operatorSmsStatus(env, email, now = Date.now()) {
  await ensureOperatorSmsSchema(env.DB);
  const row = await rowFor(env.DB, email);
  if (!row) return { configured: false, enabled: false, includeMail: false, dailyLimit: SMS_DAILY_LIMIT };
  return { configured: true, readable: Boolean(await webhookOf(env, row)), enabled: Boolean(row.enabled), includeMail: Boolean(row.include_mail), hint: row.url_hint,
    lastSentAt: Number(row.last_sent_ms) ? new Date(Number(row.last_sent_ms)).toISOString() : null, lastStatus: row.last_status == null ? null : Number(row.last_status),
    todayCount: row.day_key === kstDay(now) ? Number(row.day_count) : 0, dailyLimit: SMS_DAILY_LIMIT };
}

export async function saveOperatorSms(env, email, { webhookUrl, enabled = true, includeMail = false }, now = new Date().toISOString()) {
  await ensureOperatorSmsSchema(env.DB);
  if (String(webhookUrl || '').trim()) {
    const url = normalizeSmsWebhook(webhookUrl);
    if (!url) throw Object.assign(new Error('MacroDroid 웹훅 주소(https://trigger.macrodroid.com/…/ekodi)를 그대로 붙여넣어 주세요.'), { code: 'INVALID_SMS_WEBHOOK', status: 400 });
    const sealed = await encryptMailCredential(env, { url });
    await env.DB.prepare(`INSERT INTO operator_sms_relay (owner_email,credential_ciphertext,credential_iv,url_hint,enabled,include_mail,updated_at) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(owner_email) DO UPDATE SET credential_ciphertext=excluded.credential_ciphertext,credential_iv=excluded.credential_iv,url_hint=excluded.url_hint,enabled=excluded.enabled,include_mail=excluded.include_mail,updated_at=excluded.updated_at,last_status=NULL`)
      .bind(email, sealed.ciphertext, sealed.iv, '…' + url.slice(-4), enabled ? 1 : 0, includeMail ? 1 : 0, now).run();
    return;
  }
  if (!(await rowFor(env.DB, email))) throw Object.assign(new Error('먼저 MacroDroid 웹훅 주소를 붙여넣어 주세요.'), { code: 'SMS_WEBHOOK_REQUIRED', status: 400 });
  await env.DB.prepare('UPDATE operator_sms_relay SET enabled=?,include_mail=?,updated_at=? WHERE owner_email=?').bind(enabled ? 1 : 0, includeMail ? 1 : 0, now, email).run();
}

export async function clearOperatorSms(env, email) {
  await ensureOperatorSmsSchema(env.DB);
  await env.DB.prepare('DELETE FROM operator_sms_relay WHERE owner_email=?').bind(email).run();
}

/** 켜 둔 운영자 휴대폰에 문자 발송을 요청한다. 2xx 는 '요청 접수'일 뿐 문자 도착 증명이 아니다. */
export async function relayOperatorSms(env, { title, targetPath = '', emails = [], test = false }, { fetchImpl = fetch, now = Date.now() } = {}) {
  if (!env?.DB || !emails.length) return { sent: 0, results: [] };
  await ensureOperatorSmsSchema(env.DB);
  const text = smsText(title); const day = kstDay(now); const results = [];
  for (const email of emails) {
    const row = await rowFor(env.DB, email);
    if (!row?.credential_ciphertext) continue;
    if (!test && (!row.enabled || (isMailNotice(targetPath) && !row.include_mail))) continue;
    const url = await webhookOf(env, row);
    if (!url) { results.push({ ok: false, code: 'SMS_WEBHOOK_UNREADABLE' }); continue; }
    // 반복·한도 검사를 한 문장으로 처리해 동시에 온 알림도 한 번만 나간다.
    const claim = await env.DB.prepare(`UPDATE operator_sms_relay SET last_text=?1,last_sent_ms=?2,day_count=CASE WHEN day_key=?3 THEN day_count+1 ELSE 1 END,day_key=?3
      WHERE owner_email=?4 AND (last_text<>?1 OR last_sent_ms<?5) AND (day_key<>?3 OR day_count<?6)`).bind(text, now, day, email, now - (test ? 60000 : SMS_REPEAT_MS), SMS_DAILY_LIMIT).run();
    if (!Number(claim?.meta?.changes)) { results.push({ ok: false, code: 'SMS_LIMITED' }); continue; }
    let status = 0;
    try { status = (await fetchImpl(`${url}?${SMS_VARIABLE}=${encodeURIComponent(text)}`, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(6000) })).status; } catch { status = -1; }
    await env.DB.prepare('UPDATE operator_sms_relay SET last_status=? WHERE owner_email=?').bind(status, email).run();
    results.push({ ok: status >= 200 && status < 300, status });
  }
  return { sent: results.filter((r) => r.ok).length, results };
}
