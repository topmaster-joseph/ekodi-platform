import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { ingestShortsManifest, isLiveHighlight, shortsAssetAllowed } from '../owned-tenant-autopost-loop.js';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const dir = new URL('../scripts/ekodi-shorts/', import.meta.url).pathname;

test('live shorts are ingested once as live highlights; daily shorts are not', async () => {
  const now = Date.now(), writes = [];
  const DB = { prepare: sql => ({ bind: (...args) => ({ first: async () => null, all: async () => ({ results:[] }), run: async () => { writes.push(args); return { meta:{} }; } }) }) };
  const base = { site:'ekodi-church', title:'t', caption:'c', linkUrl:'https://ekodi.kr/', createdAt:new Date(now).toISOString() };
  const live = 'https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/media/shorts/ekodi-church/2026-12-27-110512.mp4';
  assert.equal(shortsAssetAllowed(live), true);
  const items = [{ ...base, key:'a', kind:'live', assetUrl:live }, { ...base, key:'b', assetUrl:live }];
  await ingestShortsManifest({ DB }, { now, fetcher: async () => ({ ok:true, json: async () => ({ items }) }) });
  const json = writes.map(args => args.find(a => String(a).startsWith('{')));
  assert.deepEqual(json.map(content_json => isLiveHighlight({ content_json })), [true, false]);
});

test('live shorts bypass only the channel limit and spacing; the site daily limit still applies first', () => {
  const s = read('marketing-publishing-worker.js');
  assert.match(s, /if\(!live&&control\.maxPostsPerDay>0\)/);
  assert.match(s, /if\(!live&&control\.minHoursBetweenPosts>0\)/);
  assert.ok(s.indexOf("'DAILY_LIMIT'") < s.indexOf('if(!live&&control.maxPostsPerDay'));
});

test('only public church broadcasts are selected; tests, handled and unsafe rows are left out', () => {
  const py = `
import sys; sys.path.insert(0, ${JSON.stringify(dir)})
sys.dont_write_bytecode=True; import json, pending_live as p
row=lambda id,title='주일예배',key='live-recordings/ekodichurch/2026/12/r/x.webm',tenant='ekodichurch': dict(id=id,title=title,storageKey=key,tenant=tenant)
rows=[row('rec_ok1'),row('rec_test',title='방송 테스트'),row('rec_done'),row('rec_skip'),row('rec_path',key='live-recordings/../secret.webm'),row('rec_other',tenant='cgma'),row('rec_event',title='성탄 행사')]
print(json.dumps([r['id'] for r in p.pending(rows,{'items':[{'key':'ekodi-church-live-rec_done'}],'liveSkipped':[{'id':'rec_skip'}]})])); print(p.SQL)`;
  const [ids, ...sql] = execFileSync('python3', ['-c', py], { encoding:'utf8' }).split('\n');
  assert.deepEqual(JSON.parse(ids), ['rec_ok1', 'rec_event']);
  assert.match(sql.join(' '), /anonymous_viewers_enabled=1/);
  assert.match(sql.join(' '), /^SELECT /);
});

test('workflow keeps recordings private: read-only fetch, raw files removed, short clips only', () => {
  const wf = read('.github/workflows/ekodi-live-shorts.yml');
  assert.doesNotMatch(wf, /r2 object put|upload-artifact|DELETE|UPDATE/);
  assert.match(wf, /rm -rf "\$RUNNER_TEMP\/media"/);
  const py = read('scripts/ekodi-shorts/live_highlight.py');
  assert.match(py, /SEC = 1080, 1920, 10/);
  assert.match(py, /기도회/);
});
