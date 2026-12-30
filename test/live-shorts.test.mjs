import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { liveShortsSource, handleRealtimeControl } from '../realtime-control.js';
import { EKODI_LIVE_SHORTS_OIDC } from '../github-actions-oidc.js';
import { ingestShortsManifest, isLiveHighlight, runOwnedTenantAutopostCycle, shortsAssetAllowed } from '../owned-tenant-autopost-loop.js';

const API = 'https://ekodi.kr/api/realtime/live-shorts';
const rec = (id, room_id, byte_size) => ({ id, room_id, tenant_id:'ekodimission', storage_key:`k/${id}`, mime_type:'video/webm', byte_size, created_at:'2026-12-26T02:00:00.000Z', room_title:'토요모임' });
function env(rows) {
  const calls = [];
  return { calls, DB:{ prepare: sql => ({ bind: (...args) => { calls.push({ sql, args }); return { all: async () => ({ results: rows }), first: async () => rows.find(r => r.id === args.at(-1)) || null }; } }) },
    LIVE_RECORDINGS_BUCKET:{ get: async key => ({ body:`video:${key}`, size:9 }) } };
}
const get = (e, path = '', token = 't', verify = async () => ({ ok:true })) => { const url = new URL(API + path); return liveShortsSource(new Request(url, { headers: token ? { authorization:`Bearer ${token}` } : {} }), e, url, { verify }); };

test('recordings are handed only to the live shorts workflow', async () => {
  const e = env([rec('rec_aaaaaaaa', 'room_1', 5)]);
  assert.equal((await get(e, '', '')).status, 401);
  for (const path of ['', '/rec_aaaaaaaa/media']) assert.equal((await get(e, path, 'x', async () => ({ ok:false }))).status, 401);
  assert.equal(e.calls.length, 0);
  let asked; await get(e, '', 't', async (_, options) => { asked = options; return { ok:true }; });
  assert.equal(asked, EKODI_LIVE_SHORTS_OIDC);
  assert.match(asked.workflowRefPrefix, /ekodi-live-shorts\.yml@$/);
  assert.equal((await handleRealtimeControl(new Request(API), env([]))).status, 401);
});

test('only finished public mission broadcasts are listed, one recording per broadcast', async () => {
  const e = env([rec('rec_aaaaaaaa', 'room_1', 5), rec('rec_bbbbbbbb', 'room_1', 50), rec('rec_cccccccc', 'room_2', 7)]);
  const { items } = await (await get(e)).json();
  assert.deepEqual(items.map(i => i.id), ['rec_bbbbbbbb', 'rec_cccccccc']);
  assert.match(e.calls[0].sql, /anonymous_viewers_enabled=1/); assert.match(e.calls[0].sql, /m\.status='ended'/);
  assert.deepEqual(e.calls[0].args.slice(1, 4), ['ekodimission', 'ekodichurch', 'cgma']);
  assert.equal(await (await get(e, '/rec_cccccccc/media')).text(), 'video:k/rec_cccccccc');
  assert.equal((await get(e, '/rec_dddddddd/media')).status, 404);
});

test('a live clip is stored as a priority short', async () => {
  const assetUrl = 'https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/media/shorts/ekodimission/2026-12-26-110000.mp4';
  assert.equal(shortsAssetAllowed(assetUrl), true);
  const writes = [];
  const DB = { prepare: () => ({ bind: (...args) => ({ first: async () => null, all: async () => ({ results:[] }), run: async () => { writes.push(args); return {}; } }) }) };
  const now = Date.now(), item = { site:'ekodimission', title:'t', caption:'c', linkUrl:'https://ekodi.kr/ekodimission/', assetUrl, createdAt:new Date(now).toISOString() };
  const fetcher = async () => ({ ok:true, json: async () => ({ items:[{ ...item, key:'live-ekodimission-1', live:true }, { ...item, key:'ekodimission-2026-12-26' }] }) });
  assert.equal((await ingestShortsManifest({ DB }, { fetcher, now })).inserted, 2);
  assert.deepEqual(writes.map(w => isLiveHighlight({ content_json: w.find(v => String(v).startsWith('{')) })), [true, false]);
});

// 매일 쇼츠가 대기 중(pending)이어도 라이브 쇼츠만 새로 등록된다.
async function cycle({ pending, contents }) {
  const jobs = [];
  const DB = { prepare: sql => { const stmt = args => ({ bind: (...a) => stmt(a),
    first: async () => sql.includes('sqlite_master') ? { n:99, count:99 } : sql.includes('COUNT(*)') ? { n:pending } : null,
    all: async () => ({ results: sql.includes('sqlite_master') ? ['service_subscriptions','marketing_publish_policies','marketing_publish_channels','marketing_content_items','marketing_publication_jobs','marketing_publication_audit'].map(name => ({ name }))
      : args[1] !== 'ekodimission' ? [] : sql.includes("status='active'") ? [{ id:3, provider:'youtube', config_json:'{}' }] : sql.includes('FROM marketing_content_items') ? contents : [] }),
    run: async () => { if (sql.includes('INSERT INTO marketing_publication_jobs')) jobs.push(args[3]); return { meta:{ last_row_id:1 } }; } }); return stmt([]); } };
  const original = globalThis.fetch; globalThis.fetch = async () => ({ ok:false });
  try { await runOwnedTenantAutopostCycle({ DB }); } finally { globalThis.fetch = original; }
  return jobs;
}
const content = (id, extra = {}) => ({ id, content_type:'short_video', asset_url:'https://x.example/a.mp4', approval_state:'auto_approved', created_at:new Date().toISOString(), content_json:JSON.stringify({ autopostEligible:true, shortsKey:`k${id}`, providers:['youtube'], ...extra }) });
test('live clips go before the daily card and are not held back by a waiting daily card', async () => {
  const daily = content(1), live = content(2, { liveHighlight:true });
  assert.deepEqual(await cycle({ pending:0, contents:[daily, live] }), [2]);
  assert.deepEqual(await cycle({ pending:1, contents:[daily, live] }), [2]);
  assert.deepEqual(await cycle({ pending:1, contents:[daily] }), []);
  assert.deepEqual(await cycle({ pending:0, contents:[daily] }), [1]);
});

test('workflow keeps recordings private and skips rehearsals', () => {
  const wf = readFileSync(new URL('../.github/workflows/ekodi-live-shorts.yml', import.meta.url), 'utf8');
  const py = readFileSync(new URL('../scripts/ekodi-shorts/live_highlight.py', import.meta.url), 'utf8');
  assert.match(wf, /audience=ekodi-live-shorts/); assert.doesNotMatch(wf, /upload-artifact|CLOUDFLARE_API_TOKEN/);
  assert.match(py, /CLIP, RATE, STEP = 10,/); assert.match(py, /리허설/); assert.match(py, /os\.remove\(raw\)/);
});

test('church broadcasts join under the church autopost site, prefer speech and mute prayer meetings', async () => {
  const e = env([{ ...rec('rec_eeeeeeee', 'room_9', 9), tenant_id:'ekodichurch' }, rec('rec_ffffffff', 'room_8', 9)]);
  assert.deepEqual((await (await get(e)).json()).items.map(i => i.site), ['ekodi-church', 'ekodimission']);
  const py = readFileSync(new URL('../scripts/ekodi-shorts/live_highlight.py', import.meta.url), 'utf8');
  assert.match(py, /VOICE_SITES = \{'ekodi-church'\}/); assert.match(py, /PRAYER_TITLE\.search\(title\)/);
});

test('merchant association broadcasts become a core short of at most 30 seconds with logo, chair photo and homepage notice', async () => {
  const e = env([{ ...rec('rec_gggggggg', 'room_7', 9), tenant_id:'cgma' }]);
  assert.deepEqual((await (await get(e)).json()).items.map(i => i.site), ['cgma']);
  const py = readFileSync(new URL('../scripts/ekodi-shorts/live_core.py', import.meta.url), 'utf8');
  assert.match(py, /MAX_SECONDS = 2\.8, 3\.7, 30/); assert.match(py, /자세한 내용은\\n홈페이지에서 확인하세요/); assert.match(py, /'home': 'cgma\.or\.kr'/);
  assert.match(py, /PRIVATE\.search\(text\)/); assert.doesNotMatch(py, /print\([^)]*text/);
  const wf = readFileSync(new URL('../.github/workflows/ekodi-live-shorts.yml', import.meta.url), 'utf8');
  assert.match(wf, /--portrait education\/study\/live\/img\/instructor\.jpg/); assert.match(wf, /faster-whisper==/);
});

test('shorts follow the broadcast length, never exceed 30 seconds, and end with the homepage notice', () => {
  const story = readFileSync(new URL('../scripts/ekodi-shorts/live_story.py', import.meta.url), 'utf8');
  const py = readFileSync(new URL('../scripts/ekodi-shorts/live_highlight.py', import.meta.url), 'utf8');
  assert.match(story, /return 15 if total < 600 else 20 if total < 1800 else 25 if total < 3600 else 30/);
  assert.match(py, /min\(30\.0, at\)/); assert.match(py, /홈페이지에서 확인하세요/); assert.match(py, /church-logo\.png/);
  const wf = readFileSync(new URL('../.github/workflows/ekodi-live-shorts.yml', import.meta.url), 'utf8');
  assert.match(wf, /education\/study\/live\/img/); assert.match(wf, /sha256sum -c/); assert.match(wf, /timeout-minutes: 120/);
});

test('private circumstances are recognised even when speech recognition scatters the spacing', t => {
  const dir = new URL('../scripts/ekodi-shorts/', import.meta.url).pathname;
  const code = `import sys;sys.dont_write_bytecode=True;sys.path.insert(0,${JSON.stringify(dir)})
import live_story as l
core='진리 와 사랑 을 함께 붙들 고 걸어가 기를 하나님 이 원하 십니다.'
parts=[(100+i*8,105+i*8,x) for i,x in enumerate([core,'김 집사 님께서 병 원에 입 원하 셔서 수 술을 앞두 고 계십 니다.','마 이크 소리 가 잘 들리 시나 요 화 면은요.','교회 는 진리 를 지키 며 사랑 으로 이웃 을 품 습니다.'])]
print([a for a,b in l.pick(parts,900,'주일예배',22)])`;
  try { execFileSync('python3', ['-c', 'import numpy']); } catch { return t.skip('numpy 없음'); }
  assert.deepEqual(JSON.parse(execFileSync('python3', ['-c', code], { encoding:'utf8' })), [99.8, 123.8]);
});

test('older broadcasts are searched only on request and never beyond 14 days; output plays on phones', async () => {
  const span = async q => { const e = env([]); await get(e, q); return Math.round((Date.now() - Date.parse(e.calls[0].args.at(-1))) / 86400000); };
  assert.deepEqual([await span(''), await span('?days=10'), await span('?days=99')], [3, 10, 14]);
  for (const f of ['live_highlight.py', 'live_core.py']) assert.match(readFileSync(new URL(`../scripts/ekodi-shorts/${f}`, import.meta.url), 'utf8'), /'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium'/);
});
