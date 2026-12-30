// SITE-AUTOPOST-MANAGE-001: 사이트별 자동게시 기본값과 콘텐츠 검토·수정·보류·삭제.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { defaultPolicyRow, deleteAutopostContent, listAutopostContents, updateAutopostContent } from '../channel-autopost-manage.js';
import { autopostManageHtml } from '../channel-autopost-manage-ui.js';
import { autopostContentEligible, runOwnedTenantAutopostCycle } from '../owned-tenant-autopost-loop.js';
import { workspaceAdminScript } from '../workspace-admin-page.js';
const T = '2026-12-26T00:00:00.000Z', church = { type: 'tenant', key: 'ekodi-church' };
function database() {
  const raw = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  raw.exec(readFileSync(new URL('../migrations/0026_marketing_publication_queue.sql', import.meta.url), 'utf8'));
  for (const t of ['marketing_publish_channels', 'marketing_content_items', 'marketing_publication_jobs', 'marketing_publication_audit']) if (!raw.prepare(`PRAGMA table_info(${t})`).all().some((c) => c.name === 'workspace_id')) raw.exec(`ALTER TABLE ${t} ADD COLUMN workspace_id TEXT NOT NULL DEFAULT ''`);
  const prepare = (sql) => { const st = raw.prepare(sql); const wrap = (a) => ({ first: async () => st.get(...a) ?? null, all: async () => ({ results: st.all(...a) }), run: async () => { const r = st.run(...a); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } }); return { ...wrap([]), bind: (...a) => wrap(a) }; };
  const DB = { prepare, batch: async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out; } };
  const content = (key, state = 'auto_approved', data = { autopostEligible: true }) => Number(raw.prepare("INSERT INTO marketing_content_items(subject_type,subject_key,title,content_type,caption,asset_url,content_json,source,approval_state,created_at,updated_at) VALUES('tenant',?,'제목','short_video','설명','https://x.example/a.mp4',?,'ai',?,?,?)").run(key, JSON.stringify(data), state, T, T).lastInsertRowid);
  const channel = (key) => Number(raw.prepare("INSERT INTO marketing_publish_channels(subject_type,subject_key,provider,channel_type,display_name,external_account_id,status,created_at,updated_at) VALUES('tenant',?,'youtube','youtube_channel','채널','UC1','active',?,?)").run(key, T, T).lastInsertRowid);
  const job = (key, c, ch, status) => Number(raw.prepare("INSERT INTO marketing_publication_jobs(subject_type,subject_key,content_id,channel_id,schedule_kind,scheduled_at,status,requested_by,created_at,updated_at) VALUES('tenant',?,?,?,'scheduled',?,?,'ai',?,?)").run(key, c, ch, T, status, T, T).lastInsertRowid);
  return { raw, DB, content, channel, job };
}
test('저장한 정책이 없으면 사이트별 기본값: 직영 셋만 자율, 나머지는 검토 후 게시', () => {
  for (const key of ['ekodi-church', 'ekodimission', 'cgma']) assert.equal(defaultPolicyRow({ type: 'tenant', key }).mode, 'autonomous', key);
  for (const key of ['mnubiz', 'pizzamaru', 'ekodi-biz', 'customer-x']) assert.equal(defaultPolicyRow({ type: 'tenant', key }).mode, 'review', key);
  assert.equal(defaultPolicyRow({ type: 'person', key: 'ekodi-church' }).mode, 'review');
});
test('수정·보류·승인: 보류하면 예약이 멈추고, 승인하면 다시 게시 대상이 된다', async () => {
  const d = database(), id = d.content('ekodi-church'), ch = d.channel('ekodi-church'), j = d.job('ekodi-church', id, ch, 'scheduled');
  assert.equal((await updateAutopostContent(d.DB, church, id, { title: '새 제목', caption: '새 설명', linkUrl: 'https://ekodi.kr/' })).status, 200);
  assert.equal((await listAutopostContents(d.DB, church))[0].title, '새 제목');
  assert.equal(d.raw.prepare('SELECT approval_state s FROM marketing_content_items').get().s, 'auto_approved');
  await updateAutopostContent(d.DB, church, id, { held: true });
  assert.equal(d.raw.prepare('SELECT status s FROM marketing_publication_jobs WHERE id=?').get(j).s, 'cancelled');
  assert.equal((await listAutopostContents(d.DB, church))[0].held, true);
  await updateAutopostContent(d.DB, church, id, { held: false });
  assert.equal(d.raw.prepare('SELECT approval_state s FROM marketing_content_items').get().s, 'approved');
  assert.equal((await updateAutopostContent(d.DB, church, id, { linkUrl: 'http://x' })).status, 400);
  assert.equal((await updateAutopostContent(d.DB, church, id, { title: ' ' })).status, 400);
});
test('다른 사이트 콘텐츠와 이미 게시된 콘텐츠는 바꾸거나 지울 수 없다', async () => {
  const d = database(), other = d.content('cgma'), mine = d.content('ekodi-church'), ch = d.channel('ekodi-church');
  assert.equal((await deleteAutopostContent(d.DB, church, other)).status, 404);
  assert.equal((await updateAutopostContent(d.DB, church, other, { title: 'x' })).status, 404);
  d.job('ekodi-church', mine, ch, 'published');
  assert.equal((await deleteAutopostContent(d.DB, church, mine)).body.error, 'CONTENT_ALREADY_PUBLISHED');
});
test('삭제하면 예약이 멈추고 목록에서 빠지며, 기록은 남아 다시 만들어지지 않는다', async () => {
  const d = database(), id = d.content('ekodi-church', 'auto_approved', { autopostEligible: true, shortsKey: 'k1' }), j = d.job('ekodi-church', id, d.channel('ekodi-church'), 'queued');
  assert.equal((await deleteAutopostContent(d.DB, church, id)).status, 200);
  assert.equal(d.raw.prepare('SELECT status s FROM marketing_publication_jobs WHERE id=?').get(j).s, 'cancelled');
  assert.deepEqual(await listAutopostContents(d.DB, church), []);
  assert.match(d.raw.prepare('SELECT content_json c FROM marketing_content_items').get().c, /"shortsKey":"k1"/);
  assert.equal((await deleteAutopostContent(d.DB, church, id)).status, 404);
});
test('지난 쇼츠는 채널을 늦게 연결해도 밀려 올라가지 않는다', () => {
  const row = { approval_state: 'auto_approved', content_json: '{"autopostEligible":true,"shortsKey":"k"}', created_at: T };
  assert.equal(autopostContentEligible(row, Date.parse(T) + 86400000), true);
  assert.equal(autopostContentEligible(row, Date.parse(T) + 4 * 86400000), false);
});
test('화면: 검토 후 게시 사이트는 승인, 자율 게시 사이트는 보류 단추를 보이고, 게시된 것은 링크만', () => {
  const base = { id: 1, title: '<b>', caption: 'c', assetUrl: 'https://x/a.mp4', contentType: 'short_video', automatic: true, approved: false, held: false, job: null };
  assert.match(autopostManageHtml({ contents: [base], policy: { mode: 'review' }, channelReady: true }), /검토 필요.*data-apm="approve"/s);
  const auto = autopostManageHtml({ contents: [base], policy: { mode: 'autonomous' }, channelReady: true });
  assert.match(auto, /게시 대기.*data-apm="hold"/s); assert.doesNotMatch(auto, /<b>/);
  const done = autopostManageHtml({ contents: [{ ...base, job: { status: 'published', publishedAt: T, url: 'https://youtu.be/x' } }], view: 'history' });
  assert.match(done, /게시물 보기/); assert.doesNotMatch(done, /data-apm="delete"/);
  assert.doesNotMatch(autopostManageHtml({ contents: [{ ...base, assetUrl: 'javascript:alert(1)' }] }), /javascript:/);
});
test('관리자 스크립트는 문법이 맞고 목록 부품을 담고 있다', async () => {
  const js = await workspaceAdminScript().text(); new Function(js);
  assert.match(js, /const autopostManageHtml=/); assert.match(js, /'\/v1\/contents'/);
});
test('검토 후 게시로 바꾼 사이트는 승인한 콘텐츠만 게시 대기열에 들어가고, 보류했다 승인해도 들어간다', async () => {
  const saved = globalThis.fetch; globalThis.fetch = async () => { throw new Error('offline'); };
  try {
    const d = database(), cgma = { type: 'tenant', key: 'cgma' };
    d.raw.exec("CREATE TABLE service_subscriptions(subject_type TEXT,subject_key TEXT,site TEXT,plan_id TEXT,status TEXT,provider TEXT)");
    d.raw.prepare("INSERT INTO marketing_publish_policies(subject_type,subject_key,mode,max_daily_posts,created_at,updated_at) VALUES('tenant','cgma','review',3,?,?)").run(T, T);
    d.channel('cgma'); const id = d.content('cgma');
    const cycle = async () => (await runOwnedTenantAutopostCycle({ DB: d.DB })).results.find((r) => r.subjectKey === 'cgma');
    assert.equal((await cycle()).state, 'policy_review');
    await updateAutopostContent(d.DB, cgma, id, { held: false });
    assert.equal((await cycle()).action, 'queued');
    await updateAutopostContent(d.DB, cgma, id, { held: true });
    assert.notEqual((await cycle()).action, 'queued');
    await updateAutopostContent(d.DB, cgma, id, { held: false });
    assert.equal((await cycle()).action, 'queued');
    await deleteAutopostContent(d.DB, cgma, id);
    assert.notEqual((await cycle()).action, 'queued');
  } finally { globalThis.fetch = saved; }
});
