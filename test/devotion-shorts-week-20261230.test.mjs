import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { listDevotionPlan, materializeDevotionPlan, devotionPlanEntry, planDates } from '../channel-devotion-plan.js';
import { deleteAutopostContent, listAutopostContents, updateAutopostContent } from '../channel-autopost-manage.js';
import { autopostManageHtml } from '../channel-autopost-manage-ui.js';
import { autopostContentEligible, ingestShortsManifest } from '../owned-tenant-autopost-loop.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const church = { type: 'tenant', key: 'ekodi-church' }, mission = { type: 'tenant', key: 'ekodimission' }, now = new Date('2026-12-30T08:00:00Z');
function d1() {
  const raw = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  raw.exec(read('migrations/0026_marketing_publication_queue.sql')); raw.exec(read('migrations/10001_devotion_activity_overrides.sql'));
  const wrap = (sql, args = []) => ({ bind: (...next) => wrap(sql, next), first: async () => raw.prepare(sql).get(...args) ?? null, all: async () => ({ results: raw.prepare(sql).all(...args) }), run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } });
  const add = (site, key, state = 'auto_approved', at = now.toISOString(), extra = {}) => Number(raw.prepare("INSERT INTO marketing_content_items(subject_type,subject_key,title,content_type,caption,asset_url,content_json,source,approval_state,created_by,created_at,updated_at) VALUES('tenant',?,?,'short_video','c','https://x/a.mp4',?,'ai',?,'ekodi-shorts-factory',?,?)").run(site, key, JSON.stringify({ autopostEligible: true, shortsKey: key, ...extra }), state, at, at).lastInsertRowid);
  const job = (site, id, status) => raw.prepare("INSERT INTO marketing_publication_jobs(subject_type,subject_key,content_id,channel_id,schedule_kind,scheduled_at,status,requested_by,published_at,external_post_url,created_at,updated_at) VALUES('tenant',?,?,1,'scheduled','x',?,'ai',?,'https://youtu.be/x','x','x')").run(site, id, status, now.toISOString());
  return { raw, add, job, prepare: sql => wrap(sql), batch: async list => { for (const s of list) await s.run(); } };
}
const manifest = (site, date, now) => ingestShortsManifest({ DB: manifest.DB }, { now: Date.parse(`${date}T00:00:00Z`), fetcher: async () => ({ ok: true, json: async () => ({ items: [{ site, key: `${site}-devotion-${date}`, title: '공장 제목', caption: '공장 설명', linkUrl: 'https://ekodi.kr/', createdAt: `${date}T00:00:00Z`, assetUrl: `https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/media/shorts/${site}/${date}.mp4` }] }) }) });

test('church and mission see today plus seven days; other sites see none', async () => {
  const DB = d1(); DB.job('ekodi-church', DB.add('ekodi-church', 'ekodi-church-devotion-2026-12-30'), 'published');
  const plan = await listDevotionPlan(DB, church, now);
  assert.deepEqual(plan.map(p => p.date), ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06']);
  assert.ok(plan.every(p => p.scripture && p.written && p.title.length <= 100)); assert.match(plan[1].title, /열왕기상 1:1-10 \| 에코디 매일묵상 \| 270101$/);
  assert.equal((await listDevotionPlan(DB, mission, now)).length, 8);
  assert.deepEqual(await listDevotionPlan(DB, { type: 'tenant', key: 'cgma' }, now), []);
});

test('a day without a common scripture is shown as missing and cannot be edited', async () => {
  const DB = d1(), late = new Date('2027-01-29T00:00:00Z'), plan = await listDevotionPlan(DB, church, late);
  assert.deepEqual(plan.map(p => p.scripture), [true, true, true, false, false, false, false, false]);
  assert.deepEqual(devotionPlanEntry('ekodi-church', '2027-02-01'), { date: '2027-02-01', scripture: false });
  const html = autopostManageHtml({ plan, policy: { mode: 'autonomous' }, channelReady: true });
  assert.equal((html.match(/공통본문 없음/g) || []).length, 5);
  assert.equal(await materializeDevotionPlan(DB, church, '2027-02-01', late), null);
  assert.equal(await materializeDevotionPlan(DB, church, '2027-03-01', late), null);
});

test('an edit made ahead survives the day the video is made; a deleted day is never made', async () => {
  const DB = d1(); manifest.DB = DB;
  const id = await materializeDevotionPlan(DB, church, '2027-01-02', now);
  assert.equal(await materializeDevotionPlan(DB, church, '2027-01-02', now), id);
  await updateAutopostContent(DB, church, id, { title: '내가 고친 제목' });
  const listed = (await listAutopostContents(DB, church, now))[0];
  assert.deepEqual([listed.planned, listed.edited, listed.plannedDate], [true, true, '2027-01-02']);
  assert.ok(!(await listDevotionPlan(DB, church, now)).some(p => p.date === '2027-01-02'));
  const row = () => DB.raw.prepare('SELECT * FROM marketing_content_items WHERE id=?').get(id), noon = Date.parse('2027-01-02T03:00:00Z');
  assert.equal(autopostContentEligible(row(), noon), false);
  await manifest('ekodi-church', '2027-01-02');
  assert.equal(row().title, '내가 고친 제목'); assert.match(row().asset_url, /2027-01-02\.mp4$/);
  assert.equal(autopostContentEligible({ ...row(), created_at: '2027-01-02T00:00:00Z' }, noon), true);

  const gone = await materializeDevotionPlan(DB, church, '2027-01-03', now); await deleteAutopostContent(DB, church, gone);
  assert.ok(!(await listDevotionPlan(DB, church, now)).some(p => p.date === '2027-01-03'));
  await manifest('ekodi-church', '2027-01-03');
  assert.equal(DB.raw.prepare("SELECT approval_state s FROM marketing_content_items WHERE id=?").get(gone).s, 'rejected');
  assert.equal(DB.raw.prepare('SELECT count(*) n FROM marketing_content_items').get().n, 2);
  const held = await materializeDevotionPlan(DB, church, '2027-01-04', now); await updateAutopostContent(DB, church, held, { held: true }); await manifest('ekodi-church', '2027-01-04');
  const h = DB.raw.prepare('SELECT title,approval_state s FROM marketing_content_items WHERE id=?').get(held); assert.deepEqual([h.title, h.s], ['공장 제목', 'draft']);
});

test('the cleanup removes only unpublished daily shorts up to Dec 29 of church and mission', async () => {
  const DB = d1(), old = DB.add('ekodi-church', 'ekodi-church-2026-12-29'), done = DB.add('ekodimission', 'ekodimission-2026-12-20'), other = DB.add('cgma', 'cgma-2026-12-29'), live = DB.add('ekodi-church', 'live-ekodi-church-2026-12-27', 'auto_approved', now.toISOString(), { liveHighlight: true }), today = DB.add('ekodi-church', 'ekodi-church-devotion-2026-12-30');
  DB.job('ekodi-church', old, 'retrying'); DB.job('ekodimission', done, 'published');
  DB.raw.exec(read('migrations/202612301700_shorts_backlog_cleanup.sql'));
  const states = Object.fromEntries(DB.raw.prepare('SELECT id,approval_state s FROM marketing_content_items').all().map(r => [r.id, r.s]));
  assert.deepEqual([states[old], states[done], states[other], states[live], states[today]], ['rejected', 'auto_approved', 'auto_approved', 'auto_approved', 'auto_approved']);
  assert.equal(DB.raw.prepare('SELECT status s FROM marketing_publication_jobs WHERE content_id=?').get(old).s, 'cancelled');
  assert.equal(JSON.parse(DB.raw.prepare('SELECT content_json c FROM marketing_content_items WHERE id=?').get(old).c).autopostDisabled, true);
});

test('expired automatic shorts leave the waiting list by themselves', async () => {
  const DB = d1(); DB.add('ekodimission', 'ekodimission-devotion-2026-12-30');
  assert.equal((await listAutopostContents(DB, mission, now)).length, 1);
  assert.equal((await listAutopostContents(DB, mission, new Date('2026-12-31T03:00:00Z'))).length, 0);
});

test('screens: published items live only in history, upcoming rows are folded and sorted by day', () => {
  const base = { id: 1, title: '게시한 것', caption: 'c', contentType: 'short_video', automatic: true }, contents = [{ ...base, job: { status: 'published', publishedAt: now.toISOString(), url: 'https://youtu.be/x' } }, { ...base, id: 2, title: '고친 예정', planned: true, edited: true, plannedDate: '2027-01-02', job: null }];
  const plan = ['2026-12-31', '2027-01-01'].map(d => devotionPlanEntry('ekodi-church', d)), args = { contents, plan, policy: { mode: 'autonomous' }, channelReady: true };
  const up = autopostManageHtml(args), past = autopostManageHtml({ ...args, view: 'history' });
  assert.doesNotMatch(up, /게시한 것/); assert.match(past, /게시한 것[\s\S]*게시물 보기/); assert.doesNotMatch(past, /고친 예정|data-apm="/);
  assert.ok(up.indexOf('plan-2026-12-31') < up.indexOf('plan-2027-01-01') && up.indexOf('plan-2027-01-01') < up.indexOf('고친 예정'));
  assert.equal((up.match(/<details class="apm-item"/g) || []).length, 3); assert.doesNotMatch(up, /<details[^>]* open/);
  assert.equal(planDates(now).length, 8);
});
