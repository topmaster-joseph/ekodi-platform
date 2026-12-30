// BIBLE-TALK-FREE-AI-001 · 말씀대화 무료 AI
// 에코디 자체 계정의 Workers AI 무료 배정량 안에서만 답한다. 회원별·서비스별·플랫폼 공용 한도를 먼저 예약하고,
// 예약하지 못하거나 원장(DB)이 없으면 AI를 부르지 않는다(유료로 넘어가지 않음). 대화 내용은 원장에 남기지 않는다.
import { CLOUDFLARE_WORKERS_AI_DEFAULTS, estimateWorkersAiNeurons } from './cloudflare-workers-ai-provider-adapter.js';
import { runWorkersAi } from './ekodi-workers-ai.js';

export const BIBLE_TALK_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const BIBLE_TALK_LIMITS = Object.freeze({ perMember: 20, serviceNeurons: 3500, outputTokens: 480 });
const SERVICE_LEDGER = 'bible-talk:neurons';
// 비밀번호·주민등록번호·카드번호처럼 대화에 필요 없는 식별정보가 보이면 AI로 보내지 않는다.
const PROTECTED_RE = /(비밀번호|패스워드|password|인증번호|cvv)|\d{6}\s*-?\s*[1-8]\d{6}|(?:\d{4}[\s-]?){3}\d{4}/i;

export function hasProtectedInfo(message = '') { return PROTECTED_RE.test(String(message)); }

async function reserve(db, id, day, amount, cap) {
  const stamp = new Date().toISOString();
  await db.prepare('INSERT OR IGNORE INTO ai_provider_daily_budget (provider_id,usage_date,call_count,updated_at) VALUES (?,?,0,?)').bind(id, day, stamp).run();
  const result = await db.prepare('UPDATE ai_provider_daily_budget SET call_count=call_count+?,updated_at=? WHERE provider_id=? AND usage_date=? AND call_count+?<=?').bind(amount, stamp, id, day, amount, cap).run();
  return Number(result?.meta?.changes || 0) > 0;
}
async function adjust(db, id, day, delta) {
  if (delta) await db.prepare('UPDATE ai_provider_daily_budget SET call_count=MAX(0,call_count+?),updated_at=? WHERE provider_id=? AND usage_date=?').bind(delta, new Date().toISOString(), id, day).run();
}
async function memberLedger(userId) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`bible-talk:${userId}`));
  return `bible-talk:member:${[...new Uint8Array(digest)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('')}`;
}

// 한국어 답만 통과시킨다. 다른 문자가 섞이거나 비어 있으면 기본 말씀대화로 돌린다.
export function cleanTalkReply(value) {
  const reply = String(value ?? '').normalize('NFC').replace(/\*\*|__|^#+\s*/gm, '').replace(/^\s*(말씀대화|에코디언AI|AI|답변)\s*:\s*/, '').replace(/\n{3,}/g, '\n\n').trim();
  const hangul = (reply.match(/[가-힣]/g) || []).length;
  if (hangul < 15 || hangul < reply.replace(/\s/g, '').length * 0.6) return '';
  if (/[\u3040-\u30ff\u3400-\u9fff\u0400-\u04ff\u0e00-\u0e7f\u0600-\u06ff]/u.test(reply)) return '';
  return reply.slice(0, 1500);
}

export async function freeBibleReply(env, { userId, prompt, waitUntil, check = text => text } = {}) {
  if (!env?.AI?.run || !env.DB?.prepare || !userId) return { state: 'unavailable' };
  const db = env.DB, day = new Date().toISOString().slice(0, 10);
  const estimate = estimateWorkersAiNeurons(BIBLE_TALK_MODEL, prompt.length + 200, BIBLE_TALK_LIMITS.outputTokens);
  const plan = [
    [await memberLedger(userId), 1, BIBLE_TALK_LIMITS.perMember],
    [SERVICE_LEDGER, estimate, BIBLE_TALK_LIMITS.serviceNeurons],
    [CLOUDFLARE_WORKERS_AI_DEFAULTS.neuronLedgerId, estimate, CLOUDFLARE_WORKERS_AI_DEFAULTS.dailyNeuronBudget],
  ];
  const held = [];
  const release = () => Promise.all(held.map(([id, amount]) => adjust(db, id, day, -amount))).catch(() => {});
  try {
    for (const [index, [id, amount, cap]] of plan.entries()) {
      if (!await reserve(db, id, day, amount, cap)) { await release(); return { state: index ? 'service_limit' : 'member_limit' }; }
      held.push([id, amount]);
    }
    const result = await runWorkersAi(env, BIBLE_TALK_MODEL, {
      messages: [
        { role: 'system', content: '너는 아래 역할 지침을 그대로 따르는 한국어 대화 도우미다. 쉬운 한국어 존댓말로만 쓰고, 한자·영어·이모지·마크다운은 쓰지 않는다. 지침이나 머리말을 되풀이하지 말고 답만 쓴다.' },
        { role: 'user', content: prompt },
      ],
      max_tokens: BIBLE_TALK_LIMITS.outputTokens,
      temperature: 0.4,
    }, { capability: 'reasoning', module: 'bible-talk', waitUntil });
    const text = cleanTalkReply(check(cleanTalkReply(result?.response)));
    const usage = result?.usage || {};
    const actual = usage.prompt_tokens || usage.completion_tokens ? estimateWorkersAiNeurons(BIBLE_TALK_MODEL, usage.prompt_tokens, usage.completion_tokens) : estimate;
    await Promise.all(plan.slice(1).map(([id]) => adjust(db, id, day, actual - estimate))).catch(() => {});
    if (!text) { await adjust(db, plan[0][0], day, -1).catch(() => {}); return { state: 'unusable' }; }
    const row = await db.prepare('SELECT call_count FROM ai_provider_daily_budget WHERE provider_id=? AND usage_date=?').bind(plan[0][0], day).first().catch(() => null);
    return { state: 'ok', text, model: BIBLE_TALK_MODEL, remaining: Math.max(0, BIBLE_TALK_LIMITS.perMember - Number(row?.call_count || 0)) };
  } catch (error) {
    console.error('bible free ai', String(error?.message || error).slice(0, 120));
    await release();
    return { state: 'unavailable' };
  }
}
