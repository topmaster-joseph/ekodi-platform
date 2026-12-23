import './support-cloudflare-workers-stub.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { normalizeSmsWebhook, smsText, isMailNotice, saveOperatorSms, operatorSmsStatus, relayOperatorSms, clearOperatorSms, SMS_DAILY_LIMIT } from '../operator-sms.js';
import { sendOperatorPush } from '../operator-push.js';
import { encryptMailCredential, decryptMailCredential } from '../mail-credential-vault.js';
import { mailReadFailure, googleAccessForAccount } from '../mail-control.js';
import { mailAdminPage } from '../mail-admin-page.js';
const URL_OK = 'https://trigger.macrodroid.com/c306bcd7-5f78-4895-bee4-677d4d000000/ekodi';
const ME = 'joseph@ekodi.kr';
function d1() {
  const db = new DatabaseSync(':memory:');
  const st = (sql, a = []) => ({ bind: (...x) => st(sql, x), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }), first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { prepare: (sql) => st(sql), raw: db };
}
const mk = () => ({ DB: d1(), MAIL_CREDENTIAL_KEY: 'k'.repeat(64) });

test('only a MacroDroid webhook address is accepted', () => {
  assert.equal(normalizeSmsWebhook(' ' + URL_OK + '?x=1 '), URL_OK);
  for (const bad of ['', 'http' + URL_OK.slice(5), 'https://trigger.macrodroid.com.evil.kr/' + 'a'.repeat(20) + '/x', 'https://a@trigger.macrodroid.com/' + 'a'.repeat(20) + '/x', 'https://trigger.macrodroid.com:444/' + 'a'.repeat(20) + '/x', 'https://127.0.0.1/x', 'https://trigger.macrodroid.com/' + 'a'.repeat(20)]) assert.equal(normalizeSmsWebhook(bad), null, bad);
});

test('text is one short SMS with title only and no contact details', () => {
  const t = smsText('[에코디] 새 신청 010-1234-5678 a.b@example.com ' + '가'.repeat(80));
  assert.doesNotMatch(t, /1234|example/);
  assert.ok([...t].reduce((n, c) => n + (c.codePointAt(0) < 128 ? 1 : 2), 0) <= 80);
  assert.equal(smsText('새 주문 3건 25,000원'), '[에코디] 새 주문 3건 25,000원');
  assert.equal(isMailNotice('/mail/?account=3'), true); assert.equal(isMailNotice('/mail/admin'), false);
});

test('address is sealed, repeats are limited, mail notices are opt-in, the daily cap holds', async () => {
  const env = mk(); const calls = []; const fetchImpl = async (u) => { calls.push(u); return { status: 200 }; };
  await saveOperatorSms(env, ME, { webhookUrl: URL_OK });
  assert.doesNotMatch(JSON.stringify(env.DB.raw.prepare('SELECT * FROM operator_sms_relay').all()), /macrodroid|c306bcd7/);
  const status = await operatorSmsStatus(env, ME); assert.equal(status.enabled, true); assert.doesNotMatch(JSON.stringify(status), /macrodroid|c306/);
  const now = Date.parse('2026-12-23T03:00:00Z'); const send = (title, targetPath, at) => relayOperatorSms(env, { title, targetPath, emails: [ME] }, { fetchImpl, now: at });
  assert.equal((await send('새 주문', '/x', now)).sent, 1);
  assert.equal(new URL(calls[0]).searchParams.get('ekodi_sms'), '[에코디] 새 주문');
  assert.equal((await send('새 주문', '/x', now + 1000)).results[0].code, 'SMS_LIMITED');
  assert.equal((await send('새 메일', '/mail/?account=1', now)).sent, 0);
  await saveOperatorSms(env, ME, { enabled: true, includeMail: true });
  assert.equal((await send('새 메일', '/mail/?account=1', now)).sent, 1);
  for (let i = 0; i < 40; i++) await send('알림 ' + i, '/x', now + i);
  assert.equal(calls.length, SMS_DAILY_LIMIT);
  assert.equal((await send('다음 날', '/x', now + 86400000)).sent, 1);
  await saveOperatorSms(env, ME, { enabled: false }); assert.equal((await send('꺼짐', '/x', now + 86400000)).sent, 0);
  assert.equal((await operatorSmsStatus({ ...env, MAIL_CREDENTIAL_KEY: 'other' }, ME)).readable, false);
  await clearOperatorSms(env, ME); assert.equal((await operatorSmsStatus(env, ME)).configured, false);
  await assert.rejects(saveOperatorSms(env, ME, {}), /웹훅 주소/);
});

test('SMS joins operator push without breaking it', async () => {
  const seen = []; const msg = { title: 't', body: 'b', targetPath: '/x' };
  const r = await sendOperatorPush(mk(), msg, { sms: async (_e, m) => { seen.push(m); return { sent: 1 }; } });
  assert.equal(r.ok, true); assert.equal(r.sms, 1); assert.deepEqual(seen[0].emails, ['topmaster.joseph@gmail.com', ME]);
  assert.equal((await sendOperatorPush(mk(), msg, { sms: async () => { throw new Error('x'); } })).ok, false);
  await sendOperatorPush(mk(), { ...msg, sms: false }, { sms: async () => assert.fail('test push must not text') });
  await sendOperatorPush({ ...mk(), NOTIFICATION_VAPID_PUBLIC_KEY: 'p', NOTIFICATION_VAPID_PRIVATE_JWK: '{"kty":"EC","crv":"P-256"}' }, { ...msg, operatorEmail: 'x@y.z' }, { sms: async () => assert.fail('not an operator') });
});

test('a credential sealed with a replaced key asks for one reconnect instead of an unnamed error', async () => {
  const sealed = await encryptMailCredential({ MAIL_CREDENTIAL_KEY: 'old' }, { refreshToken: 'r' });
  const row = { credential_ciphertext: sealed.ciphertext, credential_iv: sealed.iv, scopes: '' };
  await assert.rejects(decryptMailCredential({ MAIL_CREDENTIAL_KEY: 'new' }, row), { code: 'MAIL_CREDENTIAL_UNREADABLE' });
  const db = { prepare: () => ({ bind: () => ({ first: async () => row }) }) };
  const error = await googleAccessForAccount({ MAIL_CREDENTIAL_KEY: 'new', MAIL_GOOGLE_CLIENT_ID: 'c', MAIL_GOOGLE_CLIENT_SECRET: 's' }, db, { id: 1 }).catch((e) => e);
  assert.equal(error.code, 'MAIL_CREDENTIAL_REAUTH'); assert.match(mailReadFailure(error).error, /다시 연결/);
  assert.match(mailReadFailure(new TypeError('secret detail')).error, /MAIL_READ_FAILED · TypeError/); assert.doesNotMatch(mailReadFailure(new TypeError('secret detail')).error, /secret/);
  const wf = readFileSync(new URL('../.github/workflows/deploy-control-api.yml', import.meta.url), 'utf8');
  assert.match(wf, /refusing to touch MAIL_CREDENTIAL_KEY/); assert.doesNotMatch(wf, /secret list --config wrangler\.api\.toml 2>\/dev\/null \|\| true\)\n\s+if ! printf '%s' "\$names" \| grep -Fq 'MAIL_CREDENTIAL_KEY'/);
});

test('scope changes only through the query button and inputs share one style', () => {
  const html = String(mailAdminPage.toString()) + readFileSync(new URL('../mail-admin-page.js', import.meta.url), 'utf8');
  assert.match(html, /id="scopeQuery">조회</);
  const onchange = html.match(/sel\.onchange=\(\)=>\{[^\n]*/)[0]; assert.doesNotMatch(onchange, /selectScope|refresh/);
  assert.match(html, /\.ma input:not\(\[type=checkbox\]\):not\(\[type=radio\]\)/);
  assert.match(html, /id="docNoAccount"/); assert.match(html, /label:'문자로 받기'/);
});
