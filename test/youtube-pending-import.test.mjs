import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PENDING_YOUTUBE_IMPORTS, pendingImportSourceAllowed, runPendingYoutubeImports } from '../marketing-publishing-worker.js';

const src = readFileSync(new URL('../marketing-publishing-worker.js', import.meta.url), 'utf8');

test('pending sources are limited to GitHub temporary media branches', () => {
  for (const item of PENDING_YOUTUBE_IMPORTS) assert.equal(pendingImportSourceAllowed(item.sourceUrl), true, item.key);
  assert.equal(pendingImportSourceAllowed('https://evil.example/x.mp4'), false);
  assert.equal(pendingImportSourceAllowed('http://raw.githubusercontent.com/topmaster-joseph/a/media/t/x.mp4'), false);
  assert.equal(pendingImportSourceAllowed('https://raw.githubusercontent.com/someone/a/media/t/x.mp4'), false);
});

test('cron waits for a connected channel and never repeats a finished import', async () => {
  const calls = [];
  const db = (channel, history) => ({ prepare(sql) { return { bind(...a) { calls.push(sql); return {
    all: async () => ({ results: sql.includes('marketing_publication_audit') ? history : [] }),
    first: async () => (sql.includes('marketing_publish_channels') ? channel : null),
    run: async () => ({}) }; } }; } });
  const waiting = await runPendingYoutubeImports({ DB: db(null, []) }, PENDING_YOUTUBE_IMPORTS.slice(0,1));
  assert.deepEqual(waiting.map(r=>r.status), ['waiting_channel']);
  const done = await runPendingYoutubeImports({ DB: db({ id:1 }, [{ action:'youtube_import_done', detail:'{"key":"kpmc-2026-12-05-1"}', created_at:new Date().toISOString() }]) }, PENDING_YOUTUBE_IMPORTS.slice(0,1));
  assert.deepEqual(done.map(r=>r.status), ['done']);
  const busy = await runPendingYoutubeImports({ DB: db({ id:1 }, [{ action:'youtube_import_started', detail:'{"key":"kpmc-2026-12-05-1"}', created_at:new Date().toISOString() }]) }, PENDING_YOUTUBE_IMPORTS.slice(0,1));
  assert.deepEqual(busy.map(r=>r.status), ['in_progress']);
});

test('cron is wired every 5 minutes and public listing exposes no tokens', () => {
  assert.match(src, /getUTCMinutes\(\) % 5 === 2\) tasks\.push\(runPendingYoutubeImports\(env\)\)/);
  const fn = src.slice(src.indexOf('async function listPublicYoutubeImports'), src.indexOf('\nasync function listChannels'));
  assert.doesNotMatch(fn.replace(/credential_ref LIKE 'oauth:%'/g,''), /refresh|token_ciphertext|credential_ref,|secret/i);
  assert.match(src, /'\/v1\/public\/youtube-imports'/);
});

test('EKODI first-party church workspace can connect channels without a subscription', async () => {
  const { currentAutomationPlan, firstPartyWorkspace } = await import('../channel-automation-runtime.js');
  assert.equal(firstPartyWorkspace({ type:'workspace', key:'ekodichurch' }), true);
  assert.equal(firstPartyWorkspace({ type:'person', key:'ekodichurch' }), false);
  assert.equal(firstPartyWorkspace({ type:'workspace', key:'other-church' }), false);
  assert.equal(await currentAutomationPlan({}, { type:'workspace', key:'ekodichurch' }), 'enterprise');
  assert.equal(await currentAutomationPlan({}, { type:'workspace', key:'other-church' }), 'free');
});

test('a channel connected in site admin (Growth service) is used when no publishing channel exists', async () => {
  const audits = [];
  const DB = { prepare(sql) { return { bind(...a) { return {
    all: async () => ({ results: [] }),
    first: async () => null,
    run: async () => { if (sql.includes('INSERT INTO marketing_publication_audit')) audits.push(a[4]); return {}; } }; } }; } };
  const calls = [];
  const env = { DB, MARKETING_GROWTH: { uploadPendingYoutube: async input => { calls.push(input); return { status:'uploaded', videoId:'abc123' }; } } };
  const out = await runPendingYoutubeImports(env, PENDING_YOUTUBE_IMPORTS.slice(0,1));
  assert.deepEqual(out.map(r=>r.status), ['uploaded']);
  assert.deepEqual(calls[0].subjectKeys, ['ekodichurch','ekodi-church']);
  assert.deepEqual(audits, ['youtube_import_started','youtube_import_done']);
});

test('pending import subjects fit the audit table subject_type CHECK (person/tenant/store)', () => {
  for (const item of PENDING_YOUTUBE_IMPORTS) assert.ok(['person','tenant','store'].includes(item.subjectType), item.key);
  assert.ok(PENDING_YOUTUBE_IMPORTS.every(i => i.subjectKeys.includes('ekodi-church')));
});
