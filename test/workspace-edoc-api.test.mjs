import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleWorkspaceEdocs, edocRoute, isEdocApiPath, sha256Hex } from '../cgma-edoc-api.js';
import { edocProfile, edocDocCode, edocKeyPrefix, edocSignPage, canonicalEdocTenant, EDOC_PROFILES } from '../workspace-edoc-profiles.js';

const MIGRATIONS = ['202610250500_cgma_edocs.sql', '202610280400_cgma_edocs_archive.sql', '202610280600_cgma_edocs_source_url.sql', '202612100100_site_subscription_plans.sql', '202701011700_cgma_edoc_shelf.sql']
  .map(name => fs.readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
const ORIGIN = 'https://ekodi.kr';
const T0 = Date.parse('2026-12-07T05:00:00Z');

function d1() {
  const sqlite = new DatabaseSync(':memory:');
  for (const sql of MIGRATIONS) sqlite.exec(sql);
  const statement = (sql, params = []) => ({
    bind(...values) { return statement(sql, values); },
    async first() { return sqlite.prepare(sql).get(...params) || null; },
    async all() { return { results: sqlite.prepare(sql).all(...params) }; },
    async run() { const r = sqlite.prepare(sql).run(...params); return { meta: { changes: Number(r.changes) } }; },
  });
  let chain = Promise.resolve();
  return {
    prepare: sql => statement(sql),
    batch(statements) {
      const run = chain.then(async () => {
        sqlite.exec('BEGIN');
        try { const out = []; for (const s of statements) out.push(await s.run()); sqlite.exec('COMMIT'); return out; }
        catch (error) { sqlite.exec('ROLLBACK'); throw error; }
      });
      chain = run.catch(() => {});
      return run;
    },
  };
}
function r2() {
  const store = new Map();
  return { store, async put(key, bytes, opts) { store.set(key, { bytes: new Uint8Array(bytes), opts }); },
    async get(key) { const v = store.get(key); return v ? { body: v.bytes } : null; } };
}
// Authority is per site: the "church" token administers only ekodi-church, the "super" token every site.
function setup() {
  const env = { DB: d1(), CGMA_EDOC_FILES: r2() };
  const seen = [];
  const options = {
    now: () => T0,
    fetch: async () => { throw new Error('network disabled'); },
    resolveAuthority: async (request, _env, { tenantSlug }) => {
      seen.push(tenantSlug);
      const auth = request.headers.get('authorization');
      if (!auth) return { ok: false, status: 401 };
      if (auth === 'Bearer super') return { ok: true, scope: 'platform', email: 'joseph@ekodi.kr' };
      if (auth === 'Bearer church' && tenantSlug === 'ekodi-church') return { ok: true, scope: 'tenant', email: 'clerk@ekodi.kr' };
      if (auth === 'Bearer store' && tenantSlug === 'pizzamaru') return { ok: true, scope: 'tenant', email: 'owner@store.example' };
      return { ok: false, status: 403 };
    },
  };
  const call = (path, { method = 'GET', body, as = 'super', token, headers = {} } = {}) => {
    const h = new Headers(headers);
    if (as) h.set('authorization', 'Bearer ' + as);
    if (token) h.set('x-ekodi-sign-token', token);
    if (method !== 'GET') { h.set('x-ekodi-edoc-request', '1'); h.set('origin', ORIGIN); }
    let payload = body;
    if (body !== undefined && !(body instanceof Uint8Array)) { payload = JSON.stringify(body); h.set('content-type', 'application/json'); }
    return handleWorkspaceEdocs(new Request(ORIGIN + path, { method, headers: h, body: payload }), env, options);
  };
  return { env, call, seen };
}
const PDF = new Uint8Array([...new TextEncoder().encode('%PDF-1.7\n'), ...new Array(120).fill(66), ...new TextEncoder().encode('\n%%EOF')]);
const sig = () => [Array.from({ length: 12 }, (_, i) => [100 + i * 20, 200 + (i % 3) * 10])];
const tokenOf = link => link.split('#')[1];

test('every site resolves to its own profile; cgma keeps its numbers and keys', () => {
  assert.equal(canonicalEdocTenant('ekodichurch'), 'ekodi-church');
  assert.equal(canonicalEdocTenant('EKODIBIZ'), 'ekodi-biz');
  assert.equal(edocDocCode('cgma'), 'CGMA');
  assert.equal(edocDocCode('ekodichurch'), 'EKODICHURCH');
  assert.equal(edocKeyPrefix('cgma'), 'cgma/edocs/');
  assert.equal(edocKeyPrefix('ekodimission'), 'workspace/ekodimission/edocs/');
  assert.equal(edocSignPage('cgma'), 'https://ekodi.kr/edocs/sign/', 'ekodi.kr/cgma/* belongs to the CGMA gateway; links use the platform page');
  assert.equal(edocSignPage('ekodi-church'), 'https://ekodi.kr/edocs/sign/');
  assert.deepEqual(edocProfile('cgma').roles, ['총무', '사무국장', '상인회장']);
  assert.deepEqual(edocProfile('ekodichurch').roles, ['서기', '재정부장', '담임목사']);
  const fallback = edocProfile('some-new-site');
  assert.ok(fallback.categories.includes('회의록') && fallback.roles.length >= 1 && fallback.required.length >= 1);
  for (const [slug, profile] of Object.entries(EDOC_PROFILES)) {
    assert.ok(profile.roles.length >= 1 && profile.roles.length <= 10, slug);
    for (const [category] of profile.required) assert.ok(profile.categories.includes(category), `${slug}: required ${category} must be a category`);
  }
});

test('routing: legacy cgma path, per-site path, shared signer path; reserved or malformed sites are refused', () => {
  assert.deepEqual(edocRoute('/api/cgma/edocs'), { tenant: 'cgma', sub: '/', legacy: true });
  assert.deepEqual(edocRoute('/api/workspace-edocs/ekodichurch/'), { tenant: 'ekodi-church', sub: '/' });
  assert.equal(edocRoute('/api/workspace-edocs/sign').signer, true);
  assert.equal(edocRoute('/api/workspace-edocs/sign/file').sub, '/sign/file');
  assert.equal(edocRoute('/api/workspace-edocs/'), null);
  assert.equal(edocRoute('/api/workspace-edocs/overview').overview, true, '최고관리자 전체 현황');
  assert.equal(edocRoute('/api/workspace-edocs/shared'), null);
  assert.equal(edocRoute('/api/workspace-edocs/Bad_Slug'), null);
  assert.equal(isEdocApiPath('/api/workspace-edocsx'), false);
});

test('a church document gets its own number, profile, R2 prefix and /edocs/sign/ links; signing completes in order', async () => {
  const { env, call } = setup();
  const list0 = await (await call('/api/workspace-edocs/ekodichurch')).json();
  assert.equal(list0.workspace.label, '에코디교회');
  assert.deepEqual(list0.default_roles, ['서기', '재정부장', '담임목사']);
  assert.ok(list0.required.every(r => r.completed === 0 && r.year === 2026));
  // A cgma-only category is refused for the church.
  const wrong = await call('/api/workspace-edocs/ekodichurch', { method: 'POST', body: { title: '견적', category: '제안서·견적서', signers: [{ role_title: '서기', signer_name: '김서기' }] } });
  assert.equal((await wrong.json()).code, 'CATEGORY_INVALID');
  const created = await (await call('/api/workspace-edocs/ekodichurch', { method: 'POST', body: { title: '2026년 12월 제직회 회의록', category: '당회·제직회 회의록',
    signers: [{ role_title: '서기', signer_name: '김서기' }, { role_title: '담임목사', signer_name: '정찬균' }] } })).json();
  assert.equal(created.doc_no, 'EKODICHURCH-2026-0001');
  const up = await call(`/api/workspace-edocs/ekodichurch/${created.id}/file`, { method: 'PUT', body: PDF, headers: { 'content-type': 'application/pdf', 'x-ekodi-file-name': encodeURIComponent('회의록.pdf') } });
  assert.equal(up.status, 200);
  assert.ok([...env.CGMA_EDOC_FILES.store.keys()].every(k => k.startsWith(`workspace/ekodi-church/edocs/${created.id}/`)));
  const started = await (await call(`/api/workspace-edocs/ekodichurch/${created.id}/start`, { method: 'POST', body: {} })).json();
  assert.ok(started.links.every(l => l.link.startsWith('https://ekodi.kr/edocs/sign/#')));
  const sha = await sha256Hex(PDF);

  // The cgma signer address never opens another site's document.
  const viaCgma = await call('/api/cgma/edocs/sign', { as: '', token: tokenOf(started.links[0].link) });
  assert.equal(viaCgma.status, 401);

  const view = await (await call('/api/workspace-edocs/sign', { as: '', token: tokenOf(started.links[0].link) })).json();
  assert.equal(view.workspace.label, '에코디교회');
  assert.equal(view.can_sign, true);
  const early = await call('/api/workspace-edocs/sign', { as: '', method: 'POST', token: tokenOf(started.links[1].link), body: { agree: true, signed_name: '정찬균', signature: sig(), content_sha256: sha } });
  assert.equal((await early.json()).code, 'SIGN_NOT_YOUR_TURN');
  for (const [i, name] of [[0, '김서기'], [1, '정찬균']]) {
    const res = await call('/api/workspace-edocs/sign', { as: '', method: 'POST', token: tokenOf(started.links[i].link), body: { agree: true, signed_name: name, signature: sig(), content_sha256: sha } });
    assert.equal(res.status, 200, name);
  }
  const detail = await (await call(`/api/workspace-edocs/ekodichurch/${created.id}`)).json();
  assert.equal(detail.document.status, 'completed');
  assert.equal(detail.chain_valid, true);
  assert.equal(detail.sign_page, 'https://ekodi.kr/edocs/sign/');
  const list1 = await (await call('/api/workspace-edocs/ekodi-church')).json();
  assert.equal(list1.required.find(r => r.category === '당회·제직회 회의록').completed, 1);
});

test('sites are isolated: lists, details and authority never cross sites', async () => {
  const { call, seen } = setup();
  const church = await (await call('/api/workspace-edocs/ekodichurch', { method: 'POST', body: { title: '공동의회 결의', category: '공동의회 결의', mode: 'archive', signers: [] } })).json();
  const mission = await (await call('/api/workspace-edocs/ekodimission', { method: 'POST', body: { title: '임원회 회의록', category: '임원회 회의록', signers: [{ role_title: '총무', signer_name: '' }] } })).json();
  assert.equal(mission.doc_no, 'EKODIMISSION-2026-0001');
  const cgmaList = await (await call('/api/cgma/edocs')).json();
  assert.equal(cgmaList.documents.length, 0);
  const missionList = await (await call('/api/workspace-edocs/ekodimission')).json();
  assert.deepEqual(missionList.documents.map(d => d.id), [mission.id]);
  assert.equal((await call(`/api/workspace-edocs/ekodimission/${church.id}`)).status, 404, 'another site\'s id is not found');
  assert.equal((await call(`/api/cgma/edocs/${church.id}`)).status, 404);
  // A church administrator administers the church only.
  assert.equal((await call('/api/workspace-edocs/ekodichurch', { as: 'church' })).status, 200);
  assert.equal((await call('/api/workspace-edocs/ekodimission', { as: 'church' })).status, 403);
  assert.equal((await call('/api/workspace-edocs/ekodichurch', { as: '' })).status, 401);
  assert.ok(seen.includes('ekodi-church') && seen.includes('ekodimission') && seen.includes('cgma'), 'authority is asked for the canonical site');
  // Cross-site writes are refused before authority.
  const cross = await handleWorkspaceEdocs(new Request(ORIGIN + '/api/workspace-edocs/ekodichurch', { method: 'POST', headers: { origin: 'https://evil.example', 'x-ekodi-edoc-request': '1', 'content-type': 'application/json' }, body: '{}' }), { DB: d1() }, {});
  assert.equal(cross.status, 403);
  assert.equal((await call('/api/workspace-edocs/overview', { as: 'church' })).status, 403, '전체 현황은 최고관리자만');
});

test('고급 구독: a free site archives only; signing needs premium; only the super admin changes the plan', async () => {
  const { env, call } = setup();
  const list = await (await call('/api/workspace-edocs/pizzamaru', { as: 'store' })).json();
  assert.deepEqual({ id: list.plan.id, can_sign: list.plan.can_sign, can_change: list.plan.can_change, billing: list.plan.billing_enabled }, { id: 'free', can_sign: false, can_change: false, billing: false });
  // 보관 문서는 무료.
  const archived = await call('/api/workspace-edocs/pizzamaru', { as: 'store', method: 'POST', body: { title: '임대차 계약서 사본', category: '계약·협약', mode: 'archive', signers: [] } });
  assert.equal(archived.status, 201);
  // 서명 문서는 고급.
  const refused = await call('/api/workspace-edocs/pizzamaru', { as: 'store', method: 'POST', body: { title: '회의록', category: '회의록', signers: [{ role_title: '대표', signer_name: '김대표' }] } });
  assert.equal(refused.status, 402);
  assert.equal((await refused.json()).code, 'PREMIUM_REQUIRED');
  // 사이트 관리자는 등급을 못 바꾸고, 최고관리자만 바꿉니다.
  const selfUpgrade = await call('/api/workspace-edocs/pizzamaru/plan', { as: 'store', method: 'PUT', body: { plan: 'premium' } });
  assert.equal(selfUpgrade.status, 403);
  assert.equal((await call('/api/workspace-edocs/pizzamaru/plan', { method: 'PUT', body: { plan: 'gold' } })).status, 400);
  const up = await (await call('/api/workspace-edocs/pizzamaru/plan', { method: 'PUT', body: { plan: 'premium', note: '시범 제공' } })).json();
  assert.deepEqual([up.previous, up.plan], ['free', 'premium']);
  const created = await (await call('/api/workspace-edocs/pizzamaru', { as: 'store', method: 'POST', body: { title: '12월 회의록', category: '회의록', content_kind: 'text', body_text: '회의 내용', signers: [{ role_title: '대표', signer_name: '김대표' }] } })).json();
  assert.ok(created.id, JSON.stringify(created));
  const started = await (await call(`/api/workspace-edocs/pizzamaru/${created.id}/start`, { as: 'store', method: 'POST', body: {} })).json();
  assert.equal(started.ok, true);
  // 무료로 내려도 이미 보낸 문서의 서명은 끝까지 진행됩니다(새 서명 요청만 막힘).
  await call('/api/workspace-edocs/pizzamaru/plan', { method: 'PUT', body: { plan: 'free' } });
  const view = await (await call('/api/workspace-edocs/sign', { as: '', token: tokenOf(started.links[0].link) })).json();
  assert.equal(view.can_sign, true);
  const reissue = await call(`/api/workspace-edocs/pizzamaru/${created.id}/signers/1/reissue`, { as: 'store', method: 'POST', body: {} });
  assert.equal(reissue.status, 200, 'reissuing a link for an already-sent document stays allowed');
  const draft = await (await call('/api/workspace-edocs/pizzamaru', { method: 'POST', body: { title: '초안', category: '회의록', mode: 'archive', signers: [] } })).json();
  assert.ok(draft.id);
  const events = await env.DB.prepare('SELECT from_plan,to_plan FROM site_subscription_plan_events WHERE workspace_id=? ORDER BY created_at, rowid').bind('pizzamaru').all();
  assert.deepEqual(events.results.map(e => `${e.from_plan}>${e.to_plan}`), ['free>premium', 'premium>free'], '변경 이력이 남습니다');
});

test('에코디 직영 사이트는 기본 고급, 외부·새 사이트는 기본 무료; 표가 없어도 기본값으로 동작', async () => {
  const { defaultSitePlan, resolveSitePlan, planAllows } = await import('../site-subscription-plans.js');
  for (const slug of ['cgma', 'ekodichurch', 'ekodimission', 'ekodibiz', 'jubilee-distribution', 'mnubiz']) assert.equal(defaultSitePlan(slug), 'premium', slug);
  for (const slug of ['pizzamaru', 'jadam', 'some-new-church']) assert.equal(defaultSitePlan(slug), 'free', slug);
  assert.equal(planAllows('free', 'edocs.archive'), true);
  assert.equal(planAllows('free', 'edocs.sign'), false);
  assert.equal(planAllows('premium', 'edocs.sign'), true);
  assert.equal(planAllows('premium', 'unknown.feature'), true);
  assert.equal(planAllows('free', 'unknown.feature'), false, 'an unlisted feature is premium');
  const broken = { DB: { prepare() { throw new Error('no such table'); } } };
  assert.equal((await resolveSitePlan(broken, 'ekodichurch')).plan, 'premium');
  assert.equal((await resolveSitePlan(broken, 'pizzamaru')).plan, 'free');
});

test('최고관리자: 모든 사이트 전자문서 현황을 한 번에 보고, 등급·필수 문서·사이트 화면 주소까지 확인', async () => {
  const { env, call } = setup();
  const raw = env.DB;
  await raw.prepare("CREATE TABLE IF NOT EXISTS customer_tenants (slug TEXT, name TEXT, status TEXT)").run();
  for (const [slug, name] of [['ekodi-church', '에코디교회'], ['cgma', '청계면상인회'], ['pizzamaru', '피자마루 목포대점']])
    await raw.prepare("INSERT INTO customer_tenants (slug,name,status) VALUES (?,?,'active')").bind(slug, name).run();
  const arc = await (await call('/api/workspace-edocs/ekodichurch', { method: 'POST', body: { title: '공동의회 결의', category: '공동의회 결의', mode: 'archive', content_kind: 'text', body_text: '예산 결의', signers: [] } })).json();
  const archivedRes = await call(`/api/workspace-edocs/ekodichurch/${arc.id}/archive`, { method: 'POST', body: {} });
  assert.equal(archivedRes.status, 200, JSON.stringify(await archivedRes.clone().json()));
  await call('/api/workspace-edocs/ekodichurch', { method: 'POST', body: { title: '제직회', category: '당회·제직회 회의록', signers: [{ role_title: '서기', signer_name: '' }] } });
  await call('/api/workspace-edocs/pizzamaru/plan', { method: 'PUT', body: { plan: 'premium', note: '시범' } });
  // 최고관리자만.
  assert.equal((await call('/api/workspace-edocs/overview', { as: 'church' })).status, 403);
  assert.equal((await call('/api/workspace-edocs/overview', { as: '' })).status, 401);
  assert.equal((await call('/api/workspace-edocs/overview', { method: 'POST', body: {} })).status, 405);
  const d = await (await call('/api/workspace-edocs/overview')).json();
  assert.equal(d.ok, true);
  const by = Object.fromEntries(d.sites.map(s => [s.tenant, s]));
  assert.deepEqual(Object.keys(by).sort(), ['cgma', 'ekodi-church', 'pizzamaru']);
  assert.equal(by['ekodi-church'].label, '에코디교회');
  assert.equal(by['ekodi-church'].admin_path, '/ekodichurch/admin/edocs');
  assert.equal(by.cgma.admin_path, '/cgma/admin/edocs');
  assert.deepEqual([by['ekodi-church'].total, by['ekodi-church'].status.archived, by['ekodi-church'].status.draft], [2, 1, 1]);
  assert.equal(by['ekodi-church'].required.find(r => r.category === '공동의회 결의').completed, 1);
  assert.equal(by['ekodi-church'].required_done, 1);
  assert.deepEqual([by.pizzamaru.plan, by.pizzamaru.plan_source, by.pizzamaru.can_sign], ['premium', 'manual', true]);
  assert.deepEqual([by.cgma.plan, by.cgma.plan_source], ['premium', 'ekodi-operated']);
  assert.equal(d.totals.sites, 3);
  assert.equal(d.billing_enabled, false);
  assert.ok(!JSON.stringify(d).includes('signature') && !JSON.stringify(d).includes('link_token'), '내용·서명·링크는 담지 않음');
});
