// EKODI-VILLAGE-RESIDENT-001 — 이름 + 휴대폰 번호 주민 로그인(소유자 결정 2026-12-27).
//
// - 사이트관리자가 등록했거나 가입 신청을 승인한 주민만 들어온다. 명단은 마을별로 나뉜다.
// - 에코디 계정이 아니라 한 마을 안의 「주민」 권한만 주는 출입증이다. 글쓰기·관리·회계 권한은 절대 주지 않는다.
//   (이름과 번호는 이웃도 알 수 있으므로 그 이상을 맡기지 않는다. 에코디 계정 로그인은 그대로 함께 쓴다.)
// - 번호 원문은 저장하지 않는다. 서버 비밀키로 만든 되돌릴 수 없는 값과 확인용 끝 4자리만 둔다.
// - 틀린 이름과 틀린 번호는 같은 답을 준다. 반복해서 틀리면 접속지와 이름을 잠시 막는다.
import { VillageInputError } from './village-space-core.js';

export const RESIDENT_HEADER = 'x-ekodi-village-resident';
export const RESIDENT_SESSION_DAYS = 30;
export const LOGIN_WINDOW_MS = 30 * 60 * 1000;
export const LOGIN_FAILURES_PER_NAME = 10;
export const LOGIN_FAILURES_PER_IP = 20;
export const APPLY_PER_IP = 10;
const MAX_RESIDENTS = 2000;
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const iso = (ms = Date.now()) => new Date(ms).toISOString();
const TOKEN_RE = /^[0-9a-f]{64}$/;
export const RESIDENT_ID_RE = /^vr-[0-9a-f-]{36}$/;

export const residentReady = (env) => Boolean(String(env?.MAIL_CREDENTIAL_KEY || '').trim());
// 배포가 절대 바꾸지 않는 서버 비밀키에서 이 용도만의 키를 따로 만든다.
async function keyed(env, purpose, value) {
  const material = String(env?.MAIL_CREDENTIAL_KEY || '').trim();
  if (!material) throw Error('RESIDENT_KEY_MISSING');
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(`ekodi-village-resident-v1:${material}`));
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${purpose}:${value}`)));
}
export function cleanResident(input) {
  const name = String(input?.name ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim();
  let phone = String(input?.phone ?? '').replace(/\D/g, '');
  if (phone.startsWith('82')) phone = '0' + phone.slice(2).replace(/^0/, '');
  if (name.length < 2 || name.length > 30 || /\d/.test(name)) throw new VillageInputError('이름을 확인해 주세요.');
  if (!/^01[016789]\d{7,8}$/.test(phone)) throw new VillageInputError('휴대폰 번호를 확인해 주세요.');
  return { name, nameKey: name.replace(/\s/g, '').toLowerCase(), phone };
}
const phoneHash = (env, village, phone) => keyed(env, 'phone', `${village}:${phone}`);
const ipOf = (request) => String(request.headers.get('cf-connecting-ip') || '').trim();
async function buckets(request, env, village, kind, nameKey) {
  const ip = ipOf(request);
  return { ip: ip ? await keyed(env, 'ip', `${village}:${kind}:${ip}`) : '', name: nameKey ? await keyed(env, 'name', `${village}:${kind}:${nameKey}`) : '' };
}
async function attempts(env, bucket) {
  if (!bucket) return 0;
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM village_resident_attempts WHERE bucket=? AND created_at>?').bind(bucket, iso(Date.now() - LOGIN_WINDOW_MS)).first();
  return Number(r?.n || 0);
}
const record = (env, list) => env.DB.batch(list.filter(Boolean).map((b) => env.DB.prepare('INSERT INTO village_resident_attempts (bucket,created_at) VALUES (?,?)').bind(b, iso())));

export async function residentLogin(request, env, village, input) {
  const p = cleanResident(input), b = await buckets(request, env, village, 'login', p.nameKey);
  if (await attempts(env, b.ip) >= LOGIN_FAILURES_PER_IP || await attempts(env, b.name) >= LOGIN_FAILURES_PER_NAME) return { status: 429, code: 'TOO_MANY_ATTEMPTS', error: '여러 번 맞지 않아 잠시 막았습니다. 30분 뒤에 다시 해 주세요.' };
  const row = await env.DB.prepare('SELECT * FROM village_residents WHERE village=? AND name_key=? AND phone_hash=?').bind(village, p.nameKey, await phoneHash(env, village, p.phone)).first();
  if (!row) { if (b.ip || b.name) await record(env, [b.ip, b.name]); return { status: 401, code: 'RESIDENT_NOT_FOUND', error: '이름과 번호가 주민 명단과 맞지 않습니다. 처음이시면 「주민 등록 신청」을 해 주세요.' }; }
  if (row.state !== 'active') return { status: 403, code: 'RESIDENT_PENDING', error: '등록 신청을 확인하고 있습니다. 승인되면 들어올 수 있습니다.' };
  const token = hex(crypto.getRandomValues(new Uint8Array(32))), expires = iso(Date.now() + RESIDENT_SESSION_DAYS * 86400e3);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO village_resident_sessions (token_hash,village,resident_id,created_at,expires_at) VALUES (?,?,?,?,?)').bind(await keyed(env, 'session', token), village, row.id, iso(), expires),
    env.DB.prepare('UPDATE village_residents SET last_login_at=? WHERE id=?').bind(iso(), row.id),
  ]);
  return { status: 200, token, name: row.name, expiresAt: expires };
}
export async function residentFromRequest(request, env, village) {
  const token = String(request.headers.get(RESIDENT_HEADER) || '');
  if (!TOKEN_RE.test(token) || !residentReady(env)) return null;
  const row = await env.DB.prepare("SELECT r.id,r.name FROM village_resident_sessions s JOIN village_residents r ON r.id=s.resident_id WHERE s.token_hash=? AND s.village=? AND r.village=? AND r.state='active' AND s.expires_at>?").bind(await keyed(env, 'session', token), village, village, iso()).first();
  return row ? { id: 'resident:' + row.id, name: row.name } : null;
}
export async function residentLogout(request, env, village) {
  const token = String(request.headers.get(RESIDENT_HEADER) || '');
  if (TOKEN_RE.test(token)) await env.DB.prepare('DELETE FROM village_resident_sessions WHERE token_hash=? AND village=?').bind(await keyed(env, 'session', token), village).run();
}
// 이미 등록된 사람인지 알려주지 않는다(같은 답).
export async function residentApply(request, env, village, input) {
  if (input?.agreed !== true) throw new VillageInputError('개인정보 안내에 동의해 주세요.', 'CONSENT_REQUIRED');
  const p = cleanResident(input), b = await buckets(request, env, village, 'apply', '');
  if (await attempts(env, b.ip) >= APPLY_PER_IP) return { status: 429, code: 'TOO_MANY_ATTEMPTS', error: '신청이 많아 잠시 막았습니다. 30분 뒤에 다시 해 주세요.' };
  await env.DB.prepare("INSERT OR IGNORE INTO village_residents (id,village,name,name_key,phone_hash,phone_last4,state,created_by,created_at) SELECT ?,?,?,?,?,?,'pending','self',? WHERE (SELECT COUNT(*) FROM village_residents WHERE village=?)<?")
    .bind('vr-' + crypto.randomUUID(), village, p.name, p.nameKey, await phoneHash(env, village, p.phone), p.phone.slice(-4), iso(), village, MAX_RESIDENTS).run();
  if (b.ip) await record(env, [b.ip]);
  return { status: 201, message: '신청을 받았습니다. 사이트관리자가 확인하면 이름과 번호로 들어올 수 있습니다.' };
}
export async function addResidents(env, village, actor, input) {
  const list = Array.isArray(input?.people) ? input.people : [];
  if (!list.length || list.length > 200) throw new VillageInputError('한 번에 1명 이상 200명 이하로 등록해 주세요.');
  const people = list.map((x, i) => { try { return cleanResident(x); } catch (e) { throw new VillageInputError(`${i + 1}번째 줄: ${e.message}`); } });
  const statements = [];
  for (const p of people) statements.push(env.DB.prepare("INSERT INTO village_residents (id,village,name,name_key,phone_hash,phone_last4,state,created_by,created_at) VALUES (?,?,?,?,?,?,'active',?,?) ON CONFLICT(village,name_key,phone_hash) DO UPDATE SET state='active'")
    .bind('vr-' + crypto.randomUUID(), village, p.name, p.nameKey, await phoneHash(env, village, p.phone), p.phone.slice(-4), actor, iso()));
  await env.DB.batch(statements);
  return people.length;
}
export async function approveResident(env, village, id) {
  const r = await env.DB.prepare("UPDATE village_residents SET state='active' WHERE id=? AND village=? AND state='pending'").bind(id, village).run();
  return Number(r?.meta?.changes || 0) === 1;
}
export async function removeResident(env, village, id) {
  const [, r] = await env.DB.batch([
    env.DB.prepare('DELETE FROM village_resident_sessions WHERE resident_id=? AND village=?').bind(id, village),
    env.DB.prepare('DELETE FROM village_residents WHERE id=? AND village=?').bind(id, village),
  ]);
  return Number(r?.meta?.changes || 0) === 1;
}
export async function listResidents(env, village) {
  const rows = (await env.DB.prepare("SELECT id,name,phone_last4,state,created_at,last_login_at FROM village_residents WHERE village=? ORDER BY CASE state WHEN 'pending' THEN 0 ELSE 1 END,name LIMIT 2000").bind(village).all())?.results || [];
  return rows.map((r) => ({ id: r.id, name: r.name, last4: r.phone_last4, state: r.state, createdAt: r.created_at, lastLoginAt: r.last_login_at }));
}
export async function purgeResidentRecords(env) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM village_resident_sessions WHERE expires_at<?').bind(iso()),
    env.DB.prepare('DELETE FROM village_resident_attempts WHERE created_at<?').bind(iso(Date.now() - 86400e3)),
    env.DB.prepare("DELETE FROM village_residents WHERE state='pending' AND created_at<?").bind(iso(Date.now() - 90 * 86400e3)),
  ]);
}
