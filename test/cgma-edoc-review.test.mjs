import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleCgmaEdocs, sha256Hex, EDOC_API_PREFIX } from '../cgma-edoc-api.js';
import { memberProjection } from '../cgma-minutes-api.js';
import { prefillFromHash, signRequestText } from '../cgma-edoc-admin.js';
import { deflateRawSync } from 'node:zlib';

const MIGRATION = fs.readFileSync(new URL('../migrations/202610250500_cgma_edocs.sql', import.meta.url), 'utf8');
const MIGRATION_ARCHIVE = fs.readFileSync(new URL('../migrations/202610280400_cgma_edocs_archive.sql', import.meta.url), 'utf8');
const MIGRATION_SOURCE_URL = fs.readFileSync(new URL('../migrations/202610280600_cgma_edocs_source_url.sql', import.meta.url), 'utf8');
const MIGRATION_REVIEW = fs.readFileSync(new URL('../migrations/202612291900_cgma_edoc_reviews.sql', import.meta.url), 'utf8');
const ORIGIN = 'https://ekodi.kr';
const T0 = Date.parse('2026-10-25T05:00:00Z');

function d1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(MIGRATION);
  sqlite.exec(MIGRATION_ARCHIVE);
  sqlite.exec(MIGRATION_SOURCE_URL);
  sqlite.exec(MIGRATION_REVIEW);
  sqlite.exec(fs.readFileSync(new URL('../migrations/202612302300_cgma_edoc_signer_accounts.sql', import.meta.url), 'utf8'));
  sqlite.exec(fs.readFileSync(new URL('../migrations/202701011700_cgma_edoc_shelf.sql', import.meta.url), 'utf8'));
  const statement = (sql, params = []) => ({
    bind(...values) { return statement(sql, values); },
    async first() { return sqlite.prepare(sql).get(...params) || null; },
    async all() { return { results: sqlite.prepare(sql).all(...params) }; },
    async run() { const r = sqlite.prepare(sql).run(...params); return { meta: { changes: Number(r.changes) } }; },
  });
  let chain = Promise.resolve();
  const db = {
    sqlite,
    prepare: sql => statement(sql),
    batch(statements) {
      // D1 batches are atomic and serialized; model both.
      const run = chain.then(async () => {
        sqlite.exec('BEGIN');
        try { const out = []; for (const s of statements) out.push(await s.run()); sqlite.exec('COMMIT'); return out; }
        catch (error) { sqlite.exec('ROLLBACK'); throw error; }
      });
      chain = run.catch(() => {});
      return run;
    },
  };
  return db;
}
function r2() {
  const store = new Map();
  return { store, async put(key, bytes, opts) { store.set(key, { bytes: new Uint8Array(bytes), opts }); },
    async get(key) { const v = store.get(key); return v ? { body: v.bytes } : null; } };
}
function setup({ scope = 'tenant', fetch: fetchImpl } = {}) {
  const env = { DB: d1(), CGMA_EDOC_FILES: r2() };
  let now = T0;
  const options = {
    now: () => now,
    // 실제로는 중앙 인증이 로그인 토큰을 확인한다. 시험에서는 'Bearer login:<이메일>'을 그 계정으로 본다.
    resolveSigner: async request => { const m = (request.headers.get('authorization') || '').match(/^Bearer login:(.+)$/); return m ? { email: m[1] } : null; },
    fetch: fetchImpl || (async () => { throw new Error('network disabled in tests'); }),
    resolveAuthority: async request => {
      const auth = request.headers.get('authorization');
      if (!auth) return { ok: false, status: 401 };
      if (auth === 'Bearer outsider') return { ok: false, status: 403 };
      return { ok: true, scope, email: 'Chair@CGMA.or.kr', role: 'owner' };
    },
  };
  const call = (path, { method = 'GET', body, headers = {}, admin = true, token } = {}) => {
    const h = new Headers(headers);
    if (admin) h.set('authorization', 'Bearer admin');
    if (token) h.set('x-ekodi-sign-token', token);
    if (method !== 'GET') { if (!h.has('x-ekodi-edoc-request')) h.set('x-ekodi-edoc-request', '1'); if (!h.has('origin')) h.set('origin', ORIGIN); }
    let payload = body;
    if (body !== undefined && !(body instanceof Uint8Array) && typeof body !== 'string') { payload = JSON.stringify(body); h.set('content-type', 'application/json'); }
    if (typeof body === 'string' && !h.has('content-type')) h.set('content-type', 'application/json');
    return handleCgmaEdocs(new Request(ORIGIN + EDOC_API_PREFIX + path, { method, headers: h, body: payload }), env, options);
  };
  return { env, call, setNow: value => { now = value; } };
}
const sig = (n = 12) => [Array.from({ length: n }, (_, i) => [100 + i * 20, 200 + (i % 3) * 10])];
const tokenOf = link => link.split('#')[1];
const signBody = (sha, name, extra = {}) => ({ agree: true, signed_name: name, signature: sig(), content_sha256: sha, ...extra });

const people = [['총무', '김총무'], ['사무국장', '이국장'], ['홍보팀장', '박홍보'], ['상인회장', '최회장']];
const MAIL = ['chong@gmail.com', 'guk@gmail.com', 'hong@gmail.com', 'boss@gmail.com, boss@ekodi.kr'];
const BODY = '새 사업 운영 기준', ITEMS = ['제1호 운영 기준을 승인한다.', '제2호 비용 기준을 승인한다.'];
const reviewDraft = (extra = {}) => ({ title: '새 사업 의결안', category: '결의서', content_kind: 'text', body_text: BODY, mode: 'review', items: ITEMS, signers: people.map(([role_title, signer_name], i) => ({ role_title, signer_name, email: MAIL[i] })), ...extra });
async function started(ctx) {
  const { id } = await (await ctx.call('', { method: 'POST', body: reviewDraft() })).json();
  const { links } = await (await ctx.call(`/${id}/start`, { method: 'POST', body: '{}' })).json();
  const sha = await sha256Hex(BODY), token = i => tokenOf(links[i].link);
  const send = (i, answers, opinion = '', extra = {}, login = MAIL[i].split(',')[0]) => ctx.call('/sign', { method: 'POST', admin: false, token: token(i), headers: login ? { authorization: `Bearer login:${login}` } : {}, body: signBody(sha, people[i][1], { answers, opinion, ...extra }) });
  const see = async i => (await ctx.call('/sign', { admin: false, token: token(i) })).json();
  return { id, send, see, admin: async () => (await ctx.call(`/${id}`)).json() };
}
test('안건이 없거나 너무 많으면 만들 수 없다', async () => {
  const ctx = setup();
  for (const items of [undefined, [], [''], Array(21).fill('안건'), 'x', ['가'.repeat(301)]]) assert.equal((await ctx.call('', { method: 'POST', body: reviewDraft({ items }) })).status, 400);
});
test('순서 없이 각자 검토하고, 모두 마칠 때까지 의견과 집계는 관리자에게도 보이지 않는다', async () => {
  const ctx = setup(), doc = await started(ctx);
  for (let i = 0; i < 4; i++) assert.equal((await doc.see(i)).can_sign, true);
  assert.equal((await doc.send(3, ['yes'])).status, 422);
  assert.equal((await doc.send(3, ['yes', '__proto__'])).status, 422);
  assert.equal((await doc.send(3, ['yes', 'yes'], '가'.repeat(501))).status, 422);
  // 마지막 순번부터 내도 된다.
  assert.deepEqual((({ ok, completed, next }) => ({ ok, completed, next }))(await (await doc.send(3, ['yes', 'abstain'], '비밀의견')).json()), { ok: true, completed: false, next: null });
  assert.equal((await doc.send(3, ['no', 'no'])).status, 409, '다시 낼 수 없다');
  for (const view of [await doc.see(0), await doc.admin()]) {
    assert.equal(view.review.done, 1); assert.equal(view.review.results, undefined);
    assert.doesNotMatch(JSON.stringify(view), /비밀의견|abstain/);
  }
  assert.deepEqual((await doc.see(0)).signers[3].signature, []);
  assert.equal(ctx.env.DB.sqlite.prepare("SELECT count(*) n FROM cgma_minutes").get().n, 0, '아직 공개되지 않는다');
});
test('모두 마치면 완료되고 정회원 회의록에 결정만 공개된다', async () => {
  const ctx = setup(), doc = await started(ctx);
  await doc.send(2, ['yes', 'no'], '비용이 걱정됩니다'); await doc.send(0, ['yes', 'no']); await doc.send(3, ['yes', 'abstain']);
  const last = await (await doc.send(1, ['no', 'yes'])).json();
  assert.equal(last.completed, true); assert.equal(last.published, true);
  const view = await doc.see(0);
  assert.equal(view.document.status, 'completed');
  assert.deepEqual(view.review.results.map(r => [r.yes, r.no, r.abstain, r.passed]), [[3, 1, 0, true], [1, 2, 1, false]]);
  assert.equal(view.review.reviews[2].opinion, '비용이 걱정됩니다');
  const detail = await doc.admin(); assert.equal(detail.chain_valid, true); assert.equal(detail.events.at(-1).detail.results[0].passed, true);
  const row = ctx.env.DB.sqlite.prepare('SELECT * FROM cgma_minutes').get(), shown = memberProjection(row);
  assert.deepEqual(shown.decisions, [ITEMS[0]]);
  assert.match(shown.summary, /4명이 전자문서로 각자/); assert.match(shown.summary, /제2호 .*부결 \(찬성 1, 반대 2, 기권 1\)/);
  assert.doesNotMatch(JSON.stringify(shown), /걱정|이국장/);
  assert.throws(() => ctx.env.DB.sqlite.exec("UPDATE cgma_edoc_reviews SET opinion='x'"), /immutable/);
});
test('동시에 마쳐도 완료를 놓치지 않고 한 번만 공개한다', async () => {
  const ctx = setup(), doc = await started(ctx);
  const rs = await Promise.all([0, 1, 2, 3].map(i => doc.send(i, ['yes', 'yes'])));
  assert.deepEqual(rs.map(r => r.status), [200, 200, 200, 200]);
  assert.equal((await doc.admin()).document.status, 'completed');
  assert.equal(ctx.env.DB.sqlite.prepare('SELECT count(*) n FROM cgma_minutes').get().n, 1);
});
test('취소한 검토는 받지도 공개하지도 않는다', async () => {
  const ctx = setup(), doc = await started(ctx); await doc.send(0, ['yes', 'yes']);
  await ctx.call(`/${doc.id}/cancel`, { method: 'POST', body: { reason: '내용 수정' } });
  assert.notEqual((await doc.send(1, ['yes', 'yes'])).status, 200);
});
test('채워진 링크를 읽고, 망가진 링크는 무시하며, 요청 문구에 순서를 적지 않는다', async () => {
  const value = { title: '의결안', category: '결의서', body: '본문', items: ITEMS, signers: people.map((p, i) => [...p, MAIL[i]]) };
  const got = await prefillFromHash('#edoc=' + deflateRawSync(JSON.stringify(value)).toString('base64url'));
  assert.equal(got.title, '의결안'); assert.deepEqual(got.items, ITEMS); assert.deepEqual(got.signers, value.signers);
  for (const bad of ['', '#edoc=', '#edoc=%%%', '#edoc=AAAA', '#ekodi_token=x']) assert.equal(await prefillFromHash(bad), null);
  const text = signRequestText({ mode: 'review', doc_no: 'CGMA-1', title: '의결안' }, [{ role_title: '총무', signer_name: '김총무', status: 'active', link: 'https://x' }]);
  assert.match(text, /순서는 없습니다/); assert.doesNotMatch(text, /왼쪽부터/);
});
test('링크가 있어도 지정한 계정으로 로그인한 본인만 의결할 수 있다', async () => {
  const ctx = setup(), doc = await started(ctx);
  const none = await doc.send(0, ['yes', 'yes'], '', {}, ''); assert.equal(none.status, 401); assert.equal((await none.json()).code, 'SIGNER_LOGIN_REQUIRED');
  // 링크를 모두 볼 수 있는 회장도 다른 임원 대신 의결할 수 없다.
  const other = await doc.send(0, ['yes', 'yes'], '', {}, 'boss@gmail.com'); assert.equal(other.status, 403); assert.doesNotMatch(await other.text(), /chong@gmail/);
  assert.equal((await doc.send(0, ['yes', 'yes'], '', {}, 'CHONG@gmail.com')).status, 200);
  assert.equal((await doc.send(3, ['yes', 'yes'], '', {}, 'boss@ekodi.kr')).status, 200, '두 번째 계정');
  const view = await doc.see(1); assert.equal(view.me.account, 'gu***@gmail.com'); assert.doesNotMatch(JSON.stringify(view), /chong@|boss@|guk@/);
  const detail = await doc.admin(); assert.equal(detail.signers[1].email, 'guk@gmail.com'); assert.equal(detail.events.at(-1).detail.verified_account, 'bo***@ekodi.kr');
  assert.throws(() => ctx.env.DB.sqlite.exec("DELETE FROM cgma_edoc_signer_accounts"), /locked/);
  assert.throws(() => ctx.env.DB.sqlite.exec(`INSERT INTO cgma_edoc_signer_accounts VALUES('${doc.id}',9,'x@x.kr')`), /before the request starts/);
});
test('이메일이 비었거나 겹치면 시작할 수 없고, 초안에서 채우면 시작된다', async () => {
  const ctx = setup(), signers = reviewDraft().signers, empty = signers.map((s, i) => i === 2 ? { ...s, email: '' } : s);
  assert.equal((await ctx.call('', { method: 'POST', body: reviewDraft({ signers: signers.map(s => ({ ...s, email: 'nope' })) }) })).status, 400);
  const { id } = await (await ctx.call('', { method: 'POST', body: reviewDraft({ signers: empty }) })).json();
  const start = () => ctx.call(`/${id}/start`, { method: 'POST', body: '{}' }), put = list => ctx.call(`/${id}/signers`, { method: 'PUT', body: { signers: list } });
  const no = await start(); assert.equal(no.status, 409); assert.match((await no.json()).error, /홍보팀장 박홍보/);
  await put(signers.map(s => ({ ...s, email: 'same@gmail.com' }))); assert.match((await (await start()).json()).error, /두 사람/);
  assert.equal((await put(signers)).status, 200); assert.equal((await start()).status, 200);
});
test('목록 정리: 삭제하면 링크가 막히고 되살리면 그대로 돌아온다', async () => {
  const ctx = setup(), doc = await started(ctx), act = a => ctx.call(`/${doc.id}/${a}`, { method: 'POST', body: '{}' });
  const list = async q => (await (await ctx.call(q || '')).json());
  assert.equal((await act('keep')).status, 409, '진행 중에는 보관할 수 없다');
  assert.equal((await act('remove')).status, 200);
  assert.equal((await doc.send(0, ['yes', 'yes'])).status, 410);
  const all = await list(); assert.equal(all.documents.length, 0); assert.equal(all.summary.removed, 1); assert.equal(all.summary.in_progress, 0);
  assert.equal((await list('?status=removed')).documents[0].removed, true);
  assert.equal((await act('cancel')).status, 409, '삭제한 문서는 되살리기 전까지 바꿀 수 없다');
  assert.equal((await act('restore')).status, 200);
  const view = await doc.see(1); assert.doesNotMatch(JSON.stringify(view), /shelf_by/);
  assert.equal((await doc.send(0, ['yes', 'yes'])).status, 200);
  const detail = await doc.admin(); assert.equal(detail.chain_valid, true);
  assert.deepEqual(detail.events.slice(-3).map(e => e.action), ['removed', 'restored', 'signed']);
});
test('수정과 보관: 요청한 문서의 문서명은 잠기고, 초안은 보관·삭제·되살리기를 오간다', async () => {
  const ctx = setup(), doc = await started(ctx);
  const edit = (id, v) => ctx.call(`/${id}/details`, { method: 'PUT', body: { title: '새 이름', category: '공문', doc_date: '2026-12-01', summary: '', ...v } });
  assert.equal((await edit(doc.id)).status, 409);
  const { id } = await (await ctx.call('', { method: 'POST', body: reviewDraft() })).json();
  assert.equal((await edit(id, { doc_date: '2026-02-31' })).status, 400);
  assert.equal((await edit(id, { category: '없음' })).status, 400);
  assert.equal((await edit(id)).status, 200);
  const act = a => ctx.call(`/${id}/${a}`, { method: 'POST', body: '{}' }), get = async () => (await (await ctx.call(`/${id}`)).json());
  assert.equal((await act('keep')).status, 200); assert.equal((await act('start')).status, 409);
  assert.equal((await act('remove')).status, 200); assert.equal((await act('restore')).status, 200);
  const d = await get(); assert.equal(d.document.archived, true); assert.equal(d.document.title, '새 이름'); assert.equal(d.chain_valid, true);
  assert.equal(d.events.find(e => e.action === 'details_updated').detail.after.category, '공문');
  assert.equal((await (await ctx.call('?status=archived')).json()).documents.length, 1);
  assert.equal((await act('restore')).status, 200); assert.equal((await get()).document.archived, false);
});
test('2026년 1~7번만 보관으로 옮기고 8번부터는 그대로 둔다', () => {
  const sql = fs.readFileSync(new URL('../migrations/202701011700_cgma_edoc_shelf.sql', import.meta.url), 'utf8');
  const ctx = setup(), db = ctx.env.DB.sqlite;
  const add = (n, ws, status) => db.prepare("INSERT INTO cgma_edoc_documents (id,workspace_id,doc_no,title,category,content_kind,status,created_by,created_at,updated_at) VALUES (?,?,?,'t','기타','file',?,'a','2026','2026')").run(ws + n, ws, `${ws === 'cgma' ? 'CGMA' : 'CHURCH'}-2026-${String(n).padStart(4, '0')}`, status);
  for (let n = 1; n <= 9; n++) add(n, 'cgma', ['draft', 'in_progress', 'completed', 'cancelled'][n % 4]); add(1, 'ekodi-church', 'draft');
  db.exec(sql.slice(sql.indexOf('UPDATE')));
  assert.deepEqual(db.prepare("SELECT id FROM cgma_edoc_documents WHERE shelf='kept' ORDER BY id").all().map(x => x.id), [1, 2, 3, 4, 5, 6, 7].map(n => 'cgma' + n));
});
