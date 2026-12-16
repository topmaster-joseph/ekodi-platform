// EKODI-MAIL-AGENT-ACCESS-001: 승인 기반 AI 메일 읽기 전용 사용 계약.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleMailAgentAccess, normalizeDomains, scopedQuery, domainAllowed, senderDomain, effectiveStatus, PENDING_TTL_MS } from '../mail-agent-access.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE mail_accounts (id INTEGER PRIMARY KEY, email_address TEXT, provider TEXT, connection_status TEXT, enabled INTEGER, owner_type TEXT, owner_key TEXT);
    INSERT INTO mail_accounts VALUES (7,'ekodibiz@gmail.com','gmail','connected',1,'person','owner-1');
    INSERT INTO mail_accounts VALUES (8,'old@naver.com','naver','connected',1,'person','owner-1');`);
  const wrap = (stmt, args = []) => ({
    bind: (...a) => wrap(stmt, a),
    first: async () => stmt.get(...args) ?? null,
    all: async () => ({ results: stmt.all(...args) }),
    run: async () => stmt.run(...args)
  });
  return { raw: db, prepare: (sql) => wrap(db.prepare(sql)) };
}

const MANAGER = { userId: 'owner-1', email: 'topmaster.joseph@gmail.com' };
const OUTSIDER = { userId: 'other', email: 'x@example.com' };
function deps(extra = {}) {
  const pushes = [];
  const seen = {};
  return {
    pushes, seen,
    mailActor: async (req) => ({ 'Bearer manager': MANAGER, 'Bearer outsider': OUTSIDER })[req.headers.get('authorization')] || null,
    accountAccess: async (_db, actor, id) => (actor.userId === 'owner-1' && Number(id) === 7 ? { permissions: { read: true, send: true, manage: true } } : null),
    sendPush: async (_env, notice) => { pushes.push(notice); return { sent: true }; },
    accountAuth: async () => ({ accessToken: 'at', scopes: 'gmail.readonly' }),
    listMessages: async (_t, opts) => {
      seen.lastList = opts;
      return { messages: [
        { id: 'msg00001', from: '도매꾹OpenAPI <techsupport@ggook.com>', subject: '[RE]API 관련 문의' },
        { id: 'msg00002', from: 'Bank <notice@mybank.co.kr>', subject: '잔액 안내' },
        { id: 'msg00003', from: 'mail@domeggook.com', subject: '[도매꾹] API 권한 승인' }
      ] };
    },
    getMessage: async (_t, id) => ({ msg00001: { id: 'msg00001', from: 'techsupport@ggook.com', subject: 's', body: 'b', attachments: [{ filename: 'a.pdf', mimeType: 'application/pdf', size: 3, attachmentId: 'secret-att' }] },
      msg00002: { id: 'msg00002', from: 'notice@mybank.co.kr', subject: 'bank', body: 'private' } })[id],
    ...extra
  };
}
const call = (env, dep, path, { method = 'GET', auth = '', body } = {}) => handleMailAgentAccess(new Request(`https://ekodi.kr/api/mail/control/agent${path}`, {
  method, headers: { ...(auth ? { authorization: auth } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined
}), env, dep);
const REQ = { agent: 'claude', accountEmail: 'ekodibiz@gmail.com', purpose: '도매꾹 기술지원 회신 확인', senderDomains: ['ggook.com', 'domeggook.com'], days: 7 };

test('domain rules refuse broad mailbox domains and malformed input', () => {
  assert.deepEqual(normalizeDomains(['GGOOK.com', '@domeggook.com', 'ggook.com']).domains, ['ggook.com', 'domeggook.com']);
  assert.equal(normalizeDomains(['gmail.com']).error, 'BROAD_DOMAIN_NOT_ALLOWED');
  assert.equal(normalizeDomains(['naver.com']).error, 'BROAD_DOMAIN_NOT_ALLOWED');
  assert.equal(normalizeDomains(['a b']).error, 'INVALID_DOMAIN');
  assert.equal(normalizeDomains([]).error, 'DOMAIN_REQUIRED');
  assert.equal(normalizeDomains(['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com']).error, 'TOO_MANY_DOMAINS');
});

test('scoped query cannot escape the sender filter and sender check is exact', () => {
  const q = scopedQuery(['ggook.com'], ') OR (from:bank.com');
  assert.equal(q, 'from:(ggook.com) (OR from:bank.com)', 'user parentheses stripped; extra terms stay inside one group ANDed with the sender filter');
  assert.equal(senderDomain('도매꾹 <TechSupport@GGOOK.com>'), 'ggook.com');
  assert.equal(domainAllowed('x@mail.ggook.com', ['ggook.com']), true);
  assert.equal(domainAllowed('x@notggook.com', ['ggook.com']), false);
  assert.equal(domainAllowed('x@ggook.com.evil.io', ['ggook.com']), false);
});

test('request → push → pending token has no power → approval opens read-only scoped access', async () => {
  const db = d1(); const env = { DB: db }; const dep = deps();
  const created = await call(env, dep, '/requests', { method: 'POST', body: REQ });
  assert.equal(created.status, 201);
  const c = await created.json();
  assert.match(c.token, /^ekma_/);
  assert.equal(dep.pushes.length, 1);
  assert.equal(dep.pushes[0].targetPath, '/mail/admin#agent');
  const stored = db.raw.prepare('SELECT token_hash FROM mail_agent_grants').get();
  assert.notEqual(stored.token_hash, c.token, 'raw token is never stored');

  const before = await call(env, dep, '/messages', { auth: `Bearer ${c.token}` });
  assert.equal(before.status, 403);
  assert.equal((await before.json()).code, 'APPROVAL_PENDING');

  assert.equal((await call(env, dep, `/requests/${c.requestId}/decision`, { method: 'POST', auth: 'Bearer outsider', body: { decision: 'approve' } })).status, 403);
  const widen = await call(env, dep, `/requests/${c.requestId}/decision`, { method: 'POST', auth: 'Bearer manager', body: { decision: 'approve', senderDomains: ['ggook.com', 'bank.co.kr'] } });
  assert.equal((await widen.json()).code, 'SCOPE_WIDENING');
  const ok = await call(env, dep, `/requests/${c.requestId}/decision`, { method: 'POST', auth: 'Bearer manager', body: { decision: 'approve', days: 60 } });
  const g = (await ok.json()).grant;
  assert.equal(g.status, 'approved');
  assert.equal(g.days, 7, 'cannot extend beyond requested days');

  const list = await (await call(env, dep, '/messages?q=API', { auth: `Bearer ${c.token}` })).json();
  assert.deepEqual(list.messages.map((m) => m.id), ['msg00001', 'msg00003'], 'out-of-scope sender dropped even if Gmail returned it');
  assert.equal(dep.seen.lastList.q, 'from:(ggook.com OR domeggook.com) (API)');
  assert.equal(dep.seen.lastList.inboxOnly, false);

  const m1 = await (await call(env, dep, '/messages/msg00001', { auth: `Bearer ${c.token}` })).json();
  assert.equal(m1.message?.body, 'b', JSON.stringify(m1));
  assert.equal(m1.message.attachments[0].attachmentId, undefined, 'no attachment download handle');
  const m2 = await call(env, dep, '/messages/msg00002', { auth: `Bearer ${c.token}` });
  assert.equal(m2.status, 404);

  const revoked = await call(env, dep, `/requests/${c.requestId}/decision`, { method: 'POST', auth: 'Bearer manager', body: { decision: 'revoke' } });
  assert.equal((await revoked.json()).grant.status, 'revoked');
  assert.equal((await call(env, dep, '/messages', { auth: `Bearer ${c.token}` })).status, 403);
  const actions = db.raw.prepare('SELECT action FROM mail_agent_access_log ORDER BY id').all().map((r) => r.action);
  assert.deepEqual(actions, ['request', 'approve', 'list', 'read', 'read', 'read_denied', 'revoke']);
});

test('requests are limited, need a connected Gmail account and a known agent', async () => {
  const db = d1(); const env = { DB: db }; const dep = deps();
  assert.equal((await call(env, dep, '/requests', { method: 'POST', body: { ...REQ, agent: 'stranger' } })).status, 400);
  assert.equal((await call(env, dep, '/requests', { method: 'POST', body: { ...REQ, accountEmail: 'old@naver.com' } })).status, 404);
  assert.equal((await call(env, dep, '/requests', { method: 'POST', body: { ...REQ, senderDomains: ['gmail.com'] } })).status, 400);
  for (let i = 0; i < 3; i += 1) assert.equal((await call(env, dep, '/requests', { method: 'POST', body: REQ })).status, 201);
  assert.equal((await call(env, dep, '/requests', { method: 'POST', body: REQ })).status, 429);
  assert.equal((await call(env, dep, '/messages', { auth: 'Bearer ekma_' + 'x'.repeat(43) })).status, 401);
  const mine = await (await call(env, dep, '/requests', { auth: 'Bearer manager' })).json();
  assert.equal(mine.grants.length, 3);
  const theirs = await (await call(env, dep, '/requests', { auth: 'Bearer outsider' })).json();
  assert.equal(theirs.grants.length, 0);
});

test('pending requests and approvals expire on their own', () => {
  const now = Date.parse('2026-12-10T00:00:00Z');
  assert.equal(effectiveStatus({ status: 'pending', requested_at: new Date(now - PENDING_TTL_MS - 1).toISOString() }, now), 'expired');
  assert.equal(effectiveStatus({ status: 'approved', expires_at: new Date(now - 1).toISOString() }, now), 'expired');
  assert.equal(effectiveStatus({ status: 'approved', expires_at: new Date(now + 1000).toISOString() }, now), 'approved');
});

test('mail control routes the agent prefix and the admin/vault pages expose the approval surface', () => {
  const control = readFileSync(new URL('../mail-control.js', import.meta.url), 'utf8');
  assert.match(control, /handleMailAgentAccess\(request,env,\{mailActor,accountAccess\}\)/);
  const admin = readFileSync(new URL('../mail-admin-page.js', import.meta.url), 'utf8');
  assert.match(admin, /id="agentAccess"/);
  assert.match(admin, /\/agent\/requests'/);
  const vault = readFileSync(new URL('../my/security/vault/index.html', import.meta.url), 'utf8');
  assert.match(vault, /href="\/mail\/admin#agent"/);
});
