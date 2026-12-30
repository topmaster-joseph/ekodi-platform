import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { ingestShortsManifest } from '../owned-tenant-autopost-loop.js';

const dir = new URL('../scripts/ekodi-shorts', import.meta.url).pathname;
const py = (code, data) => JSON.parse(execFileSync('python3', ['-I', '-c', `import sys,json,re,datetime\nsys.path.insert(0,${JSON.stringify(dir)})\nimport worship_shorts as w\nD=json.loads(sys.argv[1])\n${code}`, JSON.stringify(data)], { encoding:'utf8' }));
const post = (title, id) => ({ title, url:`https://www.youtube.com/watch?v=${id}`, publishedAt:'2026-12-20T03:00:00Z' });
const feed = { posts:[post('세상도 그 정욕도 지나가되 | 주일모임 261220', 'aaaaaaaaaaa'), post('진리 | 에코디 매일묵상 | 261227', 'bbbbbbbbbbb'), post('토요모임 261219', 'ccccccccccc'), post('2026년 10월 18일(일) 주일모임', 'ddddddddddd')] };
const weekly = { services:['2026-12-20', '2026-12-27', '2027-01-03'].map(date => ({ date, status:date > '2027' ? 'draft' : 'archived' })) };
const run = (now, extra = {}) => py("print(json.dumps([[d.isoformat(),u] for d,u in w.targets(D['feed'],D['weekly'],D['manifest'],datetime.datetime.fromisoformat(D['now']),D['want'])]))", { feed, weekly, manifest:{}, want:'', now, ...extra });

test('a Sunday video is matched to its sermon by the date in its title', () => {
  assert.deepEqual(run('2026-12-20T14:00:00+09:00'), [['2026-12-20', 'https://www.youtube.com/watch?v=aaaaaaaaaaa']]);
  assert.deepEqual(run('2026-12-30T22:00:00+09:00', { want:'https://youtu.be/aaaaaaaaaaa' }), [['2026-12-20', 'https://www.youtube.com/watch?v=aaaaaaaaaaa']]);
});

test('without a video it waits until Monday noon, then links the published sermon', () => {
  assert.deepEqual(run('2026-12-27T20:00:00+09:00'), []);
  assert.deepEqual(run('2026-12-28T12:00:00+09:00'), [['2026-12-27', '']]);
});

test('one short per Sunday, and a real broadcast highlight wins', () => {
  for (const key of ['ekodi-church-worship-2026-12-27', 'live-ekodi-church-x']) assert.deepEqual(run('2026-12-30T12:00:00+09:00', { manifest:{ items:[{ key, date:'2026-12-27' }] } }), []);
  assert.throws(() => run('2026-12-30T12:00:00+09:00', { want:'https://youtu.be/zzzzzzzzzzz' }));
});

test('on-screen sentences are copied from the published sermon, never invented', () => {
  const page = '<p>공통본문: 요한일서 5:1–5(개역개정) · x</p><p>말씀 제목: 세상을 이기는 믿음</p><p>말씀나눔: 정찬균 목사</p><h2>첫째 | 가</h2><p>그 일은 우리가 한 일이 아니라 은혜로 받은 것입니다. 우리의 의지나 성취가 아니라 오직 붙드는 믿음입니다. 믿음은 혼자 붙드는 것이 아니라 함께 살아내는 것입니다.</p><h2>마치는 말 | 나</h2><p>세상을 이기신 주님을 믿는 믿음으로 새해를 맞이합시다.</p><h2>함께 나눌 세 가지 질문</h2><p>1. 나는 확신합니까?<br>2. 내가 이겨야 할 것은 무엇입니까?</p>';
  const out = py("print(json.dumps(w.script(D,re.compile('계좌'))))", page);
  assert.equal(out.key, '믿음은 혼자 붙드는 것이 아니라 함께 살아내는 것입니다.');
  for (const text of [out.key, out.close, out.ask]) assert.ok(text && page.includes(text));
  assert.equal(out.passage, '요한일서 5:1–5');
  assert.equal(py("print(json.dumps(w.script(D,re.compile('계좌'))))", '<html></html>'), null);
});

test('worship videos are never downloaded', () => {
  const src = readFileSync(`${dir}/worship_shorts.py`, 'utf8') + readFileSync(new URL('../.github/workflows/ekodi-live-shorts.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /yt-dlp|youtube-dl|googlevideo/);
});

test('naming a Sunday remakes its short; the hourly run never does', () => {
  const manifest = { items:[{ key:'ekodi-church-worship-2026-12-27', date:'2026-12-27' }] };
  assert.deepEqual(run('2026-12-30T23:00:00+09:00', { manifest, want:'2026-12-27' }), [['2026-12-27', '']]);
});

test('worship narration uses only the approved, disclosed AI voice', () => {
  const voice = JSON.parse(readFileSync(new URL('../config/devotion-shorts-voice.json', import.meta.url), 'utf8'));
  assert.equal(voice.status, 'approved'); assert.ok(voice.uses.includes('worship')); assert.equal(voice.portraits['instructor.jpg'], 'male'); assert.equal(voice.speakerCloning, false);
  const src = readFileSync(`${dir}/worship_shorts.py`, 'utf8');
  assert.match(src, /config\.get\('status'\) == 'approved' and 'worship' in/); assert.match(src, /목사님의 목소리가 아닙니다/);
});

test('a remade short refreshes its caption until it is uploaded', async () => {
  const now = Date.parse('2026-12-30T14:30:00Z');
  const entry = { site:'ekodi-church', key:'ekodi-church-worship-2026-12-27', live:true, title:'새 제목', caption:'낭독: 에코디 AI 음성', linkUrl:'https://ekodi.kr/x', createdAt:'2026-12-30T14:20:00Z',
    assetUrl:'https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/media/shorts/ekodi-church/2026-12-27-110001.mp4' };
  const cycle = async ({ content = '{}', state = 'auto_approved', used = null, updated = '2026-12-30T13:30:00Z' }) => {
    const writes = [];
    const DB = { prepare: sql => ({ bind: (...args) => ({ first: async () => /marketing_publication_jobs/.test(sql) ? used : /marketing_content_items/.test(sql) ? { id:7, title:'옛 제목', caption:'옛 설명', link_url:'', content_json:content, approval_state:state, updated_at:updated } : { id:1 },
      run: async () => { writes.push({ sql, args }); return { meta:{} }; }, all: async () => ({ results:[] }) }) }) };
    await ingestShortsManifest({ DB }, { fetcher: async () => new Response(JSON.stringify({ items:[entry] })), now }); return writes;
  };
  const [write, ...rest] = await cycle({}); assert.equal(rest.length, 0); assert.match(write.sql, /^UPDATE marketing_content_items/); assert.ok(write.args.includes(entry.caption));
  for (const kept of [{ used:{ id:3 } }, { content:'{"edited":true}' }, { state:'rejected' }, { updated:'2026-12-30T14:25:00Z' }]) assert.equal((await cycle(kept)).length, 0);
});
