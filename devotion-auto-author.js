// DEVOTION-AUTO-AUTHOR-001 · 매일묵상 원고 자동 작성 (최고관리자 지시 2026-12-30)
// 공통본문(config/common-scripture)이 등록된 날짜 중 손으로 쓴 원고도, 관리자 편집본도 없는 날을 골라
// 무료 AI로 주제·핵심문장·질문·가정·실천·기도를 써서 devotion_activity_overrides에 저장한다.
// 성경 본문은 쓰지 않는다(본문은 언제나 개역한글 원문을 따로 표시). 저장해도 그날이 오기 전에는 일반 이용자가 볼 수 없고,
// 관리자는 묵상 관리 화면에서 미리 고칠 수 있다. 이미 있는 원고는 절대 덮어쓰지 않는다.
import { runWorkersAi } from './ekodi-workers-ai.js';
import { registeredCommonScriptureMonths, commonScriptureSnapshot } from './common-scripture-registry.js';
import { activityRegistrySnapshot, passageParts, seoulToday } from './devotional-activities.js';
import { validateDevotionActivities } from './devotional-admin-api.js';
import { readBibleReference } from './bible-core.js';

export const DEVOTION_AUTHOR_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const DEVOTION_AUTHOR_ACTOR = 'ekodi-devotion-ai';
// 30초 영상에서 읽을 수 있는 길이. [최소, 최대] 글자 수.
const LIMITS = { theme: [4, 24], keyLine: [18, 60], family: [15, 120], action: [6, 60], prayer: [20, 70], question: [10, 60] };
const KINDS = ['마음', '관계', '삶'];

export async function pendingDevotionDates(env, today = seoulToday()) {
  const rows = await env.DB.prepare('SELECT date FROM devotion_activity_overrides WHERE date>=?').bind(today).all();
  const taken = new Set((rows.results || []).map(row => row.date)), pending = [];
  for (const month of registeredCommonScriptureMonths()) {
    if (month < today.slice(0, 7)) continue;
    const registry = commonScriptureSnapshot(month), curated = activityRegistrySnapshot(month);
    if (registry?.status !== 'approved') continue;
    registry.readings.forEach((reading, index) => {
      if (reading.date < today || taken.has(reading.date)) return;
      if (curated?.days?.some(day => day.day === reading.day && day.passage === reading.passage)) return;
      pending.push({ date: reading.date, passage: reading.passage, title: registry.titles?.[index] || '' });
    });
  }
  return pending.sort((a, b) => a.date.localeCompare(b.date));
}

export function devotionAuthorMessages({ passage, title, scripture }) {
  return [
    { role: 'system', content: '너는 한국 장로교회 목회자를 돕는 묵상 자료 편집자다. 반드시 JSON 하나만 출력한다. 주어진 성경 본문에 있는 내용만 근거로 쓴다. 본문에 없는 사건·숫자·인물·교리를 덧붙이지 않는다. 성경 구절을 지어내거나 하나님이 독자에게 직접 말씀하셨다고 쓰지 않는다. 정치·의료·재정 조언, 특정 집단 비난, 겁주는 말은 쓰지 않는다. 쉬운 한국어 존댓말로 따뜻하고 간결하게 쓴다. 한글과 문장부호만 쓰고 한자·영어·이모지·마크다운은 쓰지 않는다.' },
    { role: 'user', content: `본문: ${passage}${title ? `\n제목: ${title}` : ''}\n\n${scripture}\n\n위 본문으로 30초 묵상 영상과 가정 나눔에 쓸 글을 만들어 줘.\n형식: {"theme":"소망이나 다짐을 담은 묵상 주제 (4~20자, 문장부호 없이, 죄나 사람을 가리키는 말로 끝내지 않음)","keyLine":"본문의 핵심을 한 문장으로 (20~50자)","questions":["나의 마음을 돌아보는 질문 (15~50자)","이웃·공동체와의 관계를 묻는 질문","오늘 실천을 묻는 질문"],"family":"아이와 함께할 나눔 한 문장 (20~90자)","action":"오늘 실천할 한 가지 (10~45자, ‘~하기’로 끝맺음)","prayer":"‘주님,’으로 시작해 ‘~하소서.’로 끝나는 한 문장 기도 (25~60자)"}` },
  ];
}

function parse(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  const raw = String(value || ''), start = raw.indexOf('{'), end = raw.lastIndexOf('}');
  try { return start >= 0 && end > start ? JSON.parse(raw.slice(start, end + 1)) : null; } catch { return null; }
}
const tidy = value => (typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : '');

// 검사를 하나라도 통과하지 못하면 저장하지 않는다(다음 차례에 다시 쓰고, 끝내 없으면 공용 문구가 나간다).
export function checkDevotionDraft(raw) {
  const draft = parse(raw);
  if (!draft) return { error: 'unparseable' };
  const questions = (Array.isArray(draft.questions) ? draft.questions : []).map(q => tidy(typeof q === 'string' ? q : q?.text));
  const fields = { theme: tidy(draft.theme).replace(/[.。]$/, ''), keyLine: tidy(draft.keyLine), family: tidy(draft.family), action: tidy(draft.action), prayer: tidy(draft.prayer) };
  if (questions.length !== 3) return { error: 'question_count' };
  const all = [...Object.entries(fields), ...questions.map(text => ['question', text])];
  for (const [name, text] of all) {
    const [min, max] = LIMITS[name];
    if (text.length < min || text.length > max) return { error: `length_${name}` };
    if (/[^가-힣0-9 .,!?~·…:;'"‘’“”()\-]/u.test(text)) return { error: `script_${name}` };
  }
  if (!/^주님/.test(fields.prayer) || !/(소서|아멘)\.?$/.test(fields.prayer)) return { error: 'prayer_form' };
  if (questions.some(text => !/[?]$/.test(text))) return { error: 'question_form' };
  if (new Set(all.map(([, text]) => text)).size !== all.length) return { error: 'duplicate' };
  if (/(말씀하셨습니다: |예언|헌금하|투표|후보|완치|저주)/.test(all.map(([, text]) => text).join(' '))) return { error: 'unsafe_phrase' };
  const activities = validateDevotionActivities({ ...fields, poem: null, song: null, questions: questions.map((text, i) => ({ kind: KINDS[i], text })) });
  return activities ? { activities } : { error: 'invalid_activities' };
}

export async function runDevotionAutoAuthor(env, { now = new Date(), waitUntil, readScripture } = {}) {
  if (String(env.DEVOTION_AUTO_AUTHOR || 'off') !== 'on') return { state: 'off' };
  if (!env.DB || !env.AI) return { state: 'not_configured' };
  const pending = await pendingDevotionDates(env, seoulToday(now));
  if (!pending.length) return { state: 'idle' };
  // 가까운 날부터. 한 날이 계속 검사에 걸려도 막히지 않도록 가장 가까운 세 날을 번갈아 고른다.
  const target = pending[Math.floor(now.getTime() / 10800000) % Math.min(3, pending.length)];
  const read = readScripture || (part => readBibleReference(new Request('https://ekodi.kr/bible/'), env, part, 'KRV1961'));
  const verses = (await Promise.all(passageParts(target.passage).map(read))).flatMap(part => (part?.ok ? part.verses || [] : []));
  if (!verses.length) return { state: 'scripture_unavailable', date: target.date };
  const scripture = verses.map(verse => `${verse.verse} ${verse.text}`).join('\n').slice(0, 6000);
  const output = await runWorkersAi(env, DEVOTION_AUTHOR_MODEL, { messages: devotionAuthorMessages({ ...target, scripture }), max_tokens: 900, temperature: 0.5 }, { capability: 'documents', module: 'devotion-auto-author', waitUntil });
  const checked = checkDevotionDraft(output?.response ?? output);
  if (!checked.activities) return { state: 'rejected', date: target.date, reason: checked.error, pending: pending.length };
  const saved = await env.DB.prepare(`INSERT OR IGNORE INTO devotion_activity_overrides
    (date,activities_json,status,revision,updated_by,updated_at) VALUES (?,?,'published',1,?,?)`)
    .bind(target.date, JSON.stringify(checked.activities), DEVOTION_AUTHOR_ACTOR, now.toISOString()).run();
  return { state: saved?.meta?.changes ? 'written' : 'already_written', date: target.date, pending: pending.length - 1 };
}
