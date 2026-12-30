import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { checkDevotionDraft, pendingDevotionDates, runDevotionAutoAuthor, DEVOTION_AUTHOR_ACTOR } from '../devotion-auto-author.js';
import { commonScriptureSnapshot, registeredCommonScriptureMonths } from '../common-scripture-registry.js';
import { registeredActivityMonths, resolveDevotion, activityRegistrySnapshot } from '../devotional-activities.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
function d1() {
  const db = new DatabaseSync(':memory:'); db.exec(read('migrations/10001_devotion_activity_overrides.sql'));
  const wrap = (sql, args = []) => ({ bind: (...next) => wrap(sql, next), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }) });
  return { raw: db, prepare: sql => wrap(sql) };
}
const good = { theme: '듣는 마음을 구하다', keyLine: '가장 귀한 지혜는 많이 아는 머리가 아니라 듣는 마음입니다.', questions: ['하나님께 무엇을 구하고 있나요?', '끝까지 들어 주지 못한 사람은 누구인가요?', '오늘 먼저 들을 자리는 어디인가요?'],
  family: '하나님께 한 가지를 구한다면 무엇을 구할지 이야기해 보세요.', action: '한 사람의 이야기를 끝까지 들어 주기', prayer: '주님, 주의 음성과 이웃의 마음을 듣는 지혜를 주소서.' };

test('January 2027 is fully hand-written and fits a 30-second short', () => {
  assert.ok(registeredActivityMonths().includes('2027-01'));
  const month = activityRegistrySnapshot('2027-01'), registry = commonScriptureSnapshot('2027-01');
  assert.equal(month.days.length, 31);
  for (const reading of registry.readings) {
    const day = month.days[reading.day - 1];
    assert.equal(day.passage, reading.passage);
    assert.ok(day.poem.lines.length >= 6 && day.song.verse.length === 4 && day.questions.length === 3, reading.date);
    assert.ok(day.theme.length <= 24 && day.keyLine.length <= 60 && day.prayer.length <= 70 && day.questions[0].text.length <= 60, reading.date);
    assert.equal(resolveDevotion(reading.date).activitySource, 'curated');
  }
  assert.equal(new Set(month.days.map(d => d.theme)).size, 31);
});

test('draft checks reject anything that is not clean, complete Korean', () => {
  assert.ok(checkDevotionDraft(good).activities);
  assert.ok(checkDevotionDraft(`결과입니다 ${JSON.stringify(good)}`).activities);
  for (const [change, reason] of [[{ keyLine: '하나님의 智慧를 구하는 마음이 가장 귀한 선물입니다.' }, 'script_keyLine'], [{ prayer: '주님, wisdom을 우리에게 넉넉히 내려 주소서.' }, 'script_prayer'], [{ prayer: '오늘도 지혜롭게 살아가겠습니다 도와주세요.' }, 'prayer_form'],
    [{ questions: good.questions.slice(1) }, 'question_count'], [{ keyLine: '짧은 말' }, 'length_keyLine'], [{ questions: ['하나님께 구하는 것을 적으세요', ...good.questions.slice(1)] }, 'question_form']])
    assert.equal(checkDevotionDraft({ ...good, ...change }).error, reason);
  assert.equal(checkDevotionDraft('설명만 있습니다').error, 'unparseable');
});

test('registered days without a manuscript are written once; manual work is never touched', async () => {
  // 모든 등록 월에 원고가 있는 지금은 할 일이 없어야 하고 AI도 부르지 않는다.
  let calls = 0; const DB = d1(), AI = { run: async () => { calls += 1; return { response: JSON.stringify(good) }; } };
  const env = { DB, AI, DEVOTION_AUTO_AUTHOR: 'on' }, readScripture = async () => ({ ok: true, verses: [{ verse: 1, text: '본문' }] });
  assert.deepEqual(registeredCommonScriptureMonths().filter(m => m >= '2026-12' && !registeredActivityMonths().includes(m)), []);
  assert.equal((await runDevotionAutoAuthor(env, { now: new Date('2026-12-30T00:00:00Z'), readScripture })).state, 'idle');
  assert.equal(calls, 0);
  // 원고가 아직 없는 새 달을 흉내 낸다: 1월 원고에서 두 날을 비운다.
  const days = activityRegistrySnapshot('2027-01').days, removed = days.splice(3, 2);
  try {
    assert.deepEqual((await pendingDevotionDates(env, '2026-12-30')).map(d => d.date), ['2027-01-04', '2027-01-05']);
    DB.raw.prepare("INSERT INTO devotion_activity_overrides VALUES('2027-01-04','{}','draft',3,'pastor','x')").run();
    const result = await runDevotionAutoAuthor(env, { now: new Date('2026-12-30T00:00:00Z'), readScripture });
    assert.deepEqual([result.state, result.date], ['written', '2027-01-05']);
    const rows = DB.raw.prepare('SELECT date,status,updated_by FROM devotion_activity_overrides ORDER BY date').all();
    assert.deepEqual(rows.map(r => `${r.date}:${r.status}:${r.updated_by}`), ['2027-01-04:draft:pastor', `2027-01-05:published:${DEVOTION_AUTHOR_ACTOR}`]);
    assert.equal((await runDevotionAutoAuthor(env, { now: new Date('2026-12-30T03:00:00Z'), readScripture })).state, 'idle');
    assert.equal(calls, 1);
    assert.equal((await runDevotionAutoAuthor({ ...env, DEVOTION_AUTO_AUTHOR: 'off' })).state, 'off');
  } finally { days.splice(3, 0, ...removed); }
});

test('the worker runs the author on a schedule and narration stays off until the owner has listened', () => {
  assert.match(read('wrangler.bible.toml'), /crons = \["25 \*\/3 \* \* \*"\][\s\S]*\[ai\]\nbinding = "AI"/);
  assert.match(read('bible-worker.js'), /async scheduled\(controller, env, ctx\)[\s\S]{0,200}runDevotionAutoAuthor/);
  const voice = JSON.parse(read('config/devotion-shorts-voice.json')), source = read('scripts/ekodi-shorts/render_devotion.py');
  // 사진 성별과 음성 성별을 맞춘다: 쓰는 사진은 반드시 등록되어 있어야 한다.
  const portrait = read('.github/workflows/ekodi-shorts-factory.yml').match(/--portrait \S*\/(\S+\.jpg)/)[1];
  assert.equal(voice.portraits[portrait], 'male'); assert.equal(voice.voices.male.voice, 'M4'); assert.equal(voice.voices.female.voice, 'F5');
  assert.match(read('scripts/ekodi-shorts/narrate.py'), /config\['voices'\]\[config\['portraits'\]/);
  assert.equal(voice.speakerCloning, false); assert.ok(voice.disclosure.includes('AI'));
  if (voice.status === 'approved') assert.ok(voice.review.by && voice.review.at && voice.review.note); else assert.equal(voice.status, 'pending-owner-review');
  assert.match(source, /preview or config\['status'\] == 'approved'/);
  assert.doesNotMatch(read('.github/workflows/ekodi-shorts-factory.yml'), /voice-preview/);
});
