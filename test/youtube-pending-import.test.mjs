import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PENDING_YOUTUBE_IMPORTS, pendingImportSourceAllowed, runPendingYoutubeImports } from '../marketing-publishing-worker.js';
import { SCHEDULED_GATES } from '../marketing-publishing-worker.js';
import { cronFiringTimes, tomlCrons } from '../scripts/scheduled-cadence-contract.mjs';

const src = readFileSync(new URL('../marketing-publishing-worker.js', import.meta.url), 'utf8');

test('pending sources are limited to GitHub temporary media branches and listed public Drive files', () => {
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
  // 뜻은 "5분마다 돈다" 이다. 2026-12-12 까지 그것을 워커 소스의 분 산술 문자열로
  // 적어 두어, 주기를 바꾸는 것은 물론 조건을 표로 옮기는 것조차 막았다. 지금은
  // 설정된 크론으로 실제 간격을 재서 확인한다 — 뜻은 그대로, 표현은 자유롭게.
  assert.match(src, /SCHEDULED_GATES\.youtubeImports\.due\(scheduledAt\)\) tasks\.push\(runPendingYoutubeImports\(env\)\)/);
  const [cron] = tomlCrons(readFileSync(new URL('../wrangler.marketing-publishing.toml', import.meta.url), 'utf8'));
  const firings = cronFiringTimes(cron).filter(at => SCHEDULED_GATES.youtubeImports.due(at) === true);
  assert.ok(firings.length > 0, '설정된 크론 "' + cron + '" 으로는 YouTube 가져오기가 한 번도 돌지 않는다');
  const gaps = [...new Set(firings.slice(1).map((at, i) => (at - firings[i]) / 60000))];
  assert.deepEqual(gaps, [5], '하루 중 모든 실행 간격이 5분이어야 한다 (실제: ' + gaps.join(',') + '분)');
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
  assert.ok(PENDING_YOUTUBE_IMPORTS.every(i => i.subjectKeys.includes('ekodi-church') || i.subjectKeys.includes('cgma')));
});

const shorts = PENDING_YOUTUBE_IMPORTS.filter(i => i.key.startsWith('cgma-shorts-2026-public-'));
test('merchant association shorts go only to its own channel, public by order of the chair', () => {
  assert.equal(shorts.length, 6); assert.equal(new Set(shorts.map(i => i.sourceUrl)).size, 6);
  for (const i of shorts) { assert.equal(i.expectedChannelId, 'UC001JT9opxVBt9z_h-tsx8A'); assert.equal(i.privacy, 'public'); assert.ok(i.title.length <= 100, i.title); }
  assert.equal(pendingImportSourceAllowed('https://drive.usercontent.google.com/other?id=1HstM_JUwFbFTybWLnA5ZfMnYb6seEOam&export=download&confirm=t'), false);
  assert.equal(pendingImportSourceAllowed('https://drive.usercontent.google.com/download?id=../x&export=download&confirm=t'), false);
});
test('large imports use only the channel-checking method', async () => {
  const DB = { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }), first: async () => null, run: async () => ({}) }) }) };
  const calls = [];
  const env = { DB, MARKETING_GROWTH: { uploadPendingYoutube: async () => assert.fail('old method'), uploadPendingYoutubeChunked: async i => { calls.push(i); return { status:'wrong_channel' }; } } };
  assert.deepEqual((await runPendingYoutubeImports(env, shorts.slice(0,1))).map(r => r.status), ['wrong_channel']);
  assert.equal(calls[0].expectedChannelId, 'UC001JT9opxVBt9z_h-tsx8A');
});
function rangeServer({ size = 10, type = 'video/mp4', noRange = false, flaky = false } = {}) {
  const data = Uint8Array.from({ length:size }, (_, i) => i), got = []; let starts = 0, reads = 0;
  const fetchImpl = async (url, init = {}) => {
    if (String(url).includes('uploadType=resumable')) { starts += 1; return new Response('{}', { headers:{ location:'https://up.example/1' } }); }
    if (init.method === 'PUT') { got.push(...init.body); return got.length < size ? new Response(null, { status:308, headers:{ range:`bytes=0-${got.length-1}` } }) : Response.json({ id:'vid', status:{ privacyStatus:'unlisted' } }); }
    reads += 1; if (flaky && reads === 2) return new Response('', { status:503 });
    if (noRange) return new Response(data, { headers:{ 'content-type':type } });
    const [, a, b] = /bytes=(\d+)-(\d+)/.exec(init.headers.range), end = Math.min(Number(b), size - 1);
    return new Response(data.slice(Number(a), end + 1), { status:206, headers:{ 'content-type':type, 'content-range':`bytes ${a}-${end}/${size}` } });
  };
  return { fetchImpl, got, data, starts: () => starts };
}
test('chunked upload sends every byte once, retries a source hiccup, and opens no upload for a bad source', async () => {
  const { uploadYoutubeFromRangeSource } = await import('../channel-publish-hardening.js');
  const go = s => uploadYoutubeFromRangeSource({ accessToken:'t', sourceUrl:'https://src', metadata:{}, fetchImpl:s.fetchImpl, chunkBytes:4 });
  for (const s of [rangeServer(), rangeServer({ flaky:true }), rangeServer({ size:8 }), rangeServer({ size:3 })]) { assert.deepEqual({ ...(await go(s)), bytes:0 }, { id:'vid', bytes:0, privacyStatus:'unlisted' }); assert.deepEqual(s.got, [...s.data]); }
  for (const [s, code] of [[rangeServer({ noRange:true }), 'SOURCE_RANGE_UNSUPPORTED'], [rangeServer({ type:'text/html' }), 'SOURCE_NOT_VIDEO']]) { await assert.rejects(go(s), { code }); assert.equal(s.starts(), 0); }
});
test('the daily upload limit is waited out instead of giving up', async () => {
  const run = async (errors, ageMs) => {
    const history = errors.map((error, i) => ({ action:'youtube_import_failed', detail:JSON.stringify({ key:shorts[0].key, error }), created_at:new Date(Date.now() - ageMs - i * 1000).toISOString() }));
    const DB = { prepare: sql => ({ bind: () => ({ all: async () => ({ results: sql.includes('marketing_publication_audit') ? history : [] }), first: async () => null, run: async () => ({}) }) }) };
    return (await runPendingYoutubeImports({ DB, MARKETING_GROWTH:{ uploadPendingYoutube(){}, uploadPendingYoutubeChunked: async () => ({ status:'uploaded', videoId:'v' }) } }, shorts.slice(0,1)))[0].status;
  };
  const limit = 'YOUTUBE_UPLOAD_START_400_uploadLimitExceeded', H = 3600000;
  assert.equal(await run([limit], H), 'waiting_upload_limit'); assert.equal(await run(['YOUTUBE_UPLOAD_START_400'], H), 'waiting_upload_limit');
  assert.equal(await run(Array(7).fill(limit), 4 * H), 'uploaded'); assert.equal(await run(Array(10).fill(limit), 4 * H), 'gave_up');
  assert.equal(await run(Array(6).fill('SOURCE_HTTP_404'), 4 * H), 'gave_up'); assert.equal(await run(['SOURCE_HTTP_404'], H), 'uploaded');
});
test('a refused upload keeps the provider reason', async () => {
  const { uploadYoutubeFromRangeSource } = await import('../channel-publish-hardening.js'); const s = rangeServer();
  const fetchImpl = async (u, i) => String(u).includes('uploadType=resumable') ? Response.json({ error:{ errors:[{ reason:'uploadLimitExceeded' }] } }, { status:400 }) : s.fetchImpl(u, i);
  await assert.rejects(uploadYoutubeFromRangeSource({ accessToken:'t', sourceUrl:'https://src', metadata:{}, fetchImpl, chunkBytes:4 }), { code:'YOUTUBE_UPLOAD_START_400_uploadLimitExceeded' });
});
