// EKODI-EXPERT-COUNCIL-001 — 분야별 전문가 AI 회의 고리(첫 적용: 홈페이지 구독).
//
// 관측 → 병목 판단 → 전문가 3명 의견 → 보안 검토(거부권) → 최고관리자 승인 → 실행 → 14일 뒤 측정 → 전문가 성적 반영.
//   · 매일 09시(KST) 한 번(무료 AI 사용량이 UTC 0시 = 09시에 새로 채워진다). 진행 중인 안이 있으면 AI 를 부르지 않고 숫자만 본다.
//   · 무료 AI 만 쓴다. 선불 크레딧·유료 공급자는 후보에서 뺀다. 회의 한 번에 호출 상한이 있다.
//   · 의견이 2명 미만이거나 보안 검토가 없으면 아무것도 하지 않는다.
//   · 고객 이름·연락처는 읽지도 보내지도 않는다. 건수만 다룬다.
import governance from './config/ai-mission-governance.json' with { type: 'json' };
import { isZeroMarginalCostClass } from './ai-cost-policy.js';
import { createEkodiAiProviderRegistry } from './ekodi-ai-provider-registry.js';
import { homepageFollowupStage } from './homepage-followup-alert.js';
import { EXPERT_COUNCIL_POLICY, HOMEPAGE_CHOICES, HOMEPAGE_LANE, homepageChoice } from './expert-council-catalog.js';

const DAY = 86400_000;
export const COUNCIL_LIMITS = Object.freeze({ meetingHourKst: 9, maxAiCalls: 8, maxTriesPerDay: 3, retryAfterMs: 30 * 60_000, quorum: 2, measureDays: 14, retryDays: 60, minVisits14: 100, callTimeoutMs: 45_000 });
export const COUNCIL_EXPERTS = Object.freeze([
  { id: 'marketing', focus: '노출: 어느 대상에게 먼저 알려야 방문이 늘어나는가' },
  { id: 'commerce', focus: '영업: 어느 대상이 실제 상담 신청으로 이어지기 쉬운가' },
  { id: 'finance', focus: '수익: 비용과 손이 가장 적게 들면서 반복 수입이 되는 안은 무엇인가' },
]);
const REVIEWER = 'security';
const NAME_KO = Object.freeze({ marketing: '마케팅 AI', commerce: '영업 AI', finance: '재정 AI', security: '보안 AI' });
const PII = /(01[016789][-\s.]?\d{3,4}[-\s.]?\d{4})|([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/;
const clean = (value, max = 200) => String(value ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const n = value => Math.max(0, Number(value) || 0);
const iso = now => new Date(Number(now)).toISOString();
const parse = (value, fallback = {}) => { try { return JSON.parse(value) ?? fallback; } catch { return fallback; } };
export const kst = now => { const d = new Date(Number(now) + 9 * 3600_000); return { date: d.toISOString().slice(0, 10), hour: d.getUTCHours() }; };

export async function ensureCouncilSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS expert_council_state (lane TEXT PRIMARY KEY, phase TEXT NOT NULL DEFAULT 'idle', meeting_id TEXT, choice TEXT,
      baseline INTEGER, started_at TEXT, due_at TEXT, paused INTEGER NOT NULL DEFAULT 0, decided_by TEXT, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS expert_council_meetings (id TEXT PRIMARY KEY, lane TEXT NOT NULL, held_on TEXT NOT NULL, kind TEXT NOT NULL,
      bottleneck TEXT NOT NULL DEFAULT '', observation_json TEXT NOT NULL DEFAULT '{}', choice TEXT NOT NULL DEFAULT '', outcome TEXT NOT NULL DEFAULT '',
      ai_calls INTEGER NOT NULL DEFAULT 0, summary TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS expert_council_votes (meeting_id TEXT NOT NULL, agent TEXT NOT NULL, provider TEXT NOT NULL DEFAULT '', choice TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '', valid INTEGER NOT NULL DEFAULT 0, veto INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, PRIMARY KEY (meeting_id, agent))`),
  ]);
}

// ── 관측 ────────────────────────────────────────────────────────────────
async function visitsSince(db, now, days) {
  const from = new Date(Number(now) - (days - 1) * DAY).toISOString().slice(0, 10);
  const row = await db.prepare('SELECT COUNT(*) AS c FROM traffic_human_sessions WHERE site_id=? AND day>=?').bind('homepage', from).first();
  return n(row?.c);
}
export async function observeHomepage(env, { now, transport = fetch }) {
  const base = env.MY_SUPABASE_URL, key = env.MY_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) throw new Error('OBSERVE_NOT_CONFIGURED');
  const rpc = async (name, body) => {
    const response = await transport(`${base}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    if (!response.ok) throw new Error(`OBSERVE_${name}_${response.status}`.toUpperCase());
    return response.json();
  };
  const [insights, queue, visits14, visits30] = await Promise.all([
    rpc('homepage_insights', { p_days: 30 }), rpc('homepage_followup_queue', {}), visitsSince(env.DB, now, 14), visitsSince(env.DB, now, 30)]);
  if (!insights || typeof insights !== 'object' || !Array.isArray(queue)) throw new Error('OBSERVE_INVALID');
  return { visits14, visits30, requests30: n(insights.requests), consult30: n(insights.consult), published: n(insights.published_total),
    waitingPublish: n(insights.waiting_publish), openRequests: queue.length, overdue: queue.filter(item => homepageFollowupStage(item, now)).length };
}
export const BOTTLENECK_KO = Object.freeze({ exposure: '방문이 적습니다', message: '방문은 있으나 신청이 적습니다', healthy: '뚜렷한 병목이 없습니다' });
/** 방문이 적으면 문구를 바꿔도 결과를 알 수 없으므로 노출부터 푼다. */
export function diagnose(o) {
  if (o.visits14 < COUNCIL_LIMITS.minVisits14) return 'exposure';
  return o.requests30 / Math.max(1, o.visits30) < 0.02 ? 'message' : 'healthy';
}

// ── 성적 ────────────────────────────────────────────────────────────────
/** 채택된 안의 실제 결과로만 점수를 매긴다. 회의에서 고른 안과 다른 의견은 결과를 알 수 없으므로 세지 않는다. */
export async function expertScores(db, lane = HOMEPAGE_LANE) {
  const rows = (await db.prepare(`SELECT v.agent,v.choice,m.choice AS decided,m.outcome FROM expert_council_votes v
    JOIN expert_council_meetings m ON m.id=v.meeting_id WHERE m.lane=? AND v.valid=1 AND m.kind='council'`).bind(lane).all()).results || [];
  return COUNCIL_EXPERTS.map(({ id }) => {
    const mine = rows.filter(r => r.agent === id), adopted = mine.filter(r => r.decided && r.decided === r.choice);
    const improved = adopted.filter(r => r.outcome === 'improved').length, flat = adopted.filter(r => r.outcome === 'not_improved').length;
    return { agent: id, name: NAME_KO[id], proposals: mine.length, adopted: adopted.length, improved, notImproved: flat,
      weight: Math.min(2, Math.max(0.5, 1 + 0.25 * (improved - flat))) };
  });
}

// ── 협의 ────────────────────────────────────────────────────────────────
export function freeProviders(env, registry = createEkodiAiProviderRegistry) {
  const order = ['gemini', 'groq-free', 'openrouter-free', 'huggingface-free-credit', 'cloudflare-workers-ai'];
  return registry(env).filter(p => p.available !== false && p.automationAllowed !== false && order.includes(p.id) && isZeroMarginalCostClass(p.costClass))
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}
export function parseOpinion(text, allowed) {
  const source = String(text || ''), start = source.indexOf('{'), end = source.lastIndexOf('}');
  const data = start >= 0 && end > start ? parse(source.slice(start, end + 1), null) : null;
  if (!data || typeof data !== 'object') return null;
  const reason = clean(data.reason, 160);
  if (!reason || PII.test(reason)) return null;
  if (!allowed) {
    const veto = { true: true, false: false }[String(data.veto).trim().toLowerCase()];
    return typeof veto === 'boolean' ? { veto, reason } : null;
  }
  // 작은 무료 모델은 id 대신 "- id: 이름" 전체를 돌려주기도 한다. 목록의 안 하나만 가리킬 때만 받는다.
  const raw = clean(data.choice, 200), hits = allowed.filter(id => raw === id || raw.includes(id) || raw === homepageChoice(id)?.label);
  return hits.length === 1 ? { choice: hits[0], reason } : null;
}
function withTimeout(promise, ms) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('AI_TIMEOUT')), ms); })]).finally(() => clearTimeout(timer));
}
async function ask(env, providers, offset, prompt, allowed, budget, seen) {
  for (let i = 0; i < providers.length; i += 1) {
    const provider = providers[(offset + i) % providers.length];
    if (seen[provider.id]?.down) continue; // 이번 회의에서 이미 응답하지 못한 곳은 다시 부르지 않는다
    if (budget.left <= 0) return null;
    budget.left -= 1;
    const record = seen[provider.id] ||= { ok: 0, unusable: 0, down: '' };
    try {
      const result = await withTimeout(provider.invoke({ taskName: 'ekodi-expert-council', prompt, context: { message: prompt }, maxOutputTokens: 600 }), COUNCIL_LIMITS.callTimeoutMs);
      const opinion = parseOpinion(result?.text, allowed);
      if (opinion) { record.ok += 1; return { ...opinion, provider: provider.id }; }
      record.unusable += 1;
    } catch (error) { record.down = clean(error?.message || 'failed', 80); console.warn('expert council provider failed', provider.id, clean(error?.message || error, 80)); }
  }
  return null;
}
const numbers = o => `최근 14일 방문 ${o.visits14}, 30일 방문 ${o.visits30}, 30일 신청 ${o.requests30}(상담 ${o.consult30}), 운영 중 홈페이지 ${o.published}, 공개 대기 ${o.waitingPublish}, 기한 지난 후속 ${o.overdue}`;
const list = choices => choices.map(c => `- ${c.id}: ${c.label} / 대상 ${c.audience} / 문구 "${c.title} — ${clean(c.caption, 200)}"`).join('\n');

export async function deliberate(env, { observation, choices, scores, providers }) {
  const seen = {}, ids = choices.map(c => c.id);
  const weight = Object.fromEntries(scores.map(s => [s.agent, s.weight]));
  if (!providers.length) return { ok: false, code: 'no_free_provider', votes: [], calls: 0, seen };
  // 마지막 2회는 보안 검토 몫으로 남긴다.
  const expertBudget = { left: COUNCIL_LIMITS.maxAiCalls - 2 };
  const opinions = await Promise.all(COUNCIL_EXPERTS.map((expert, index) => ask(env, providers, index, [
    `당신은 에코디의 ${governance.agents[expert.id].name}입니다. 사명: ${governance.agents[expert.id].mission}`,
    `맡은 관점: ${expert.focus}`, `홈페이지 구독의 실제 숫자: ${numbers(observation)}`, `고를 수 있는 안:\n${list(choices)}`,
    '숫자를 지어내지 말고, 위 안에서 하나만 고르세요. 한국어 한 문장으로 이유를 쓰세요.',
    'JSON만 답하세요: {"choice":"안의 id","reason":"이유"}'].join('\n'), ids, expertBudget, seen)));
  const votes = opinions.map((o, i) => ({ agent: COUNCIL_EXPERTS[i].id, provider: o?.provider || '', choice: o?.choice || '', reason: o?.reason || '', valid: Boolean(o), veto: false }));
  const valid = votes.filter(v => v.valid), used = () => COUNCIL_LIMITS.maxAiCalls - 2 - expertBudget.left;
  if (valid.length < COUNCIL_LIMITS.quorum) return { ok: false, code: 'no_quorum', votes, calls: used(), seen };
  const tally = ids.map(id => ({ id, score: valid.filter(v => v.choice === id).reduce((sum, v) => sum + (weight[v.agent] || 1), 0) })).sort((a, b) => b.score - a.score || ids.indexOf(a.id) - ids.indexOf(b.id));
  const choice = tally[0].id, picked = choices.find(c => c.id === choice), reviewBudget = { left: 2 };
  // 결정된 안에 투표한 공급자와 다른 곳이 먼저 검토한다.
  const voters = new Set(valid.filter(v => v.choice === choice).map(v => v.provider));
  // 응답이 확인된 곳 가운데 다른 공급자를 먼저 쓰고, 없으면 같은 공급자에게 반대 입장으로 다시 묻는다.
  const rank = p => (seen[p.id]?.ok ? 0 : 1) * 2 + (voters.has(p.id) ? 1 : 0);
  const reviewers = [...providers].sort((a, b) => rank(a) - rank(b));
  const review = await ask(env, reviewers, 0, [
    `당신은 에코디의 ${governance.agents[REVIEWER].name}입니다. 사명: ${governance.agents[REVIEWER].mission}`,
    `다른 전문가들이 고른 안을 반대 입장에서 검토하세요: ${list([picked])}`,
    '사실과 다른 과장, 개인정보 수집, 수신 동의 없는 연락, 특정인을 겨냥한 압박 가운데 하나라도 있으면 veto를 true로 하세요. 없으면 false로 하고 가장 큰 우려 한 가지를 쓰세요.',
    'JSON만 답하세요: {"veto":false,"reason":"우려 또는 거부 이유"}'].join('\n'), null, reviewBudget, seen);
  votes.push({ agent: REVIEWER, provider: review?.provider || '', choice, reason: review?.reason || '', valid: Boolean(review), veto: review?.veto === true });
  const calls = used() + (2 - reviewBudget.left);
  if (!review) return { ok: false, code: 'no_review', votes, calls, seen };
  return review.veto ? { ok: false, code: 'vetoed', choice, votes, calls, seen } : { ok: true, choice, votes, calls, seen };
}

// ── 실행 기록 ───────────────────────────────────────────────────────────
const state = async (db, lane) => (await db.prepare('SELECT * FROM expert_council_state WHERE lane=?').bind(lane).first());
async function setState(db, lane, values, now) {
  const keys = Object.keys(values);
  await db.prepare(`UPDATE expert_council_state SET ${keys.map(k => `${k}=?`).join(',')},updated_at=? WHERE lane=?`).bind(...keys.map(k => values[k]), iso(now), lane).run();
}
const finish = (db, id, values, now) => {
  const keys = Object.keys(values);
  return db.prepare(`UPDATE expert_council_meetings SET ${keys.map(k => `${k}=?`).join(',')},updated_at=? WHERE id=?`).bind(...keys.map(k => values[k]), iso(now), id).run();
};
async function executed(db, choice, startedAt) {
  if (choice.kind !== 'social') return true;
  const row = await db.prepare("SELECT COUNT(*) AS c FROM mall_direct_promotion_runs WHERE share_code=? AND status='published' AND published_at>=?").bind(choice.shareCode, startedAt).first();
  return n(row?.c) > 0;
}
export const judge = (before, after) => (after - before >= 10 && after >= before * 1.3 ? 'improved' : 'not_improved');
const LINK = 'https://ekodi.kr/admin#ai-ops';
const UNFINISHED = new Set(['observe_failed', 'no_quorum', 'no_review', 'no_free_provider']);

export async function runExpertCouncil(env = {}, { now = Date.now(), transport = fetch, notify, providers } = {}) {
  if (String(env.EXPERT_COUNCIL_ENABLED ?? 'true').toLowerCase() === 'false') return { ok: true, skipped: 'disabled' };
  if (!env.DB?.prepare) return { ok: false, code: 'NOT_CONFIGURED' };
  const db = env.DB, lane = HOMEPAGE_LANE, { date, hour } = kst(now);
  await ensureCouncilSchema(db);
  await db.prepare('INSERT OR IGNORE INTO expert_council_state(lane,updated_at) VALUES(?,?)').bind(lane, iso(now)).run();
  // 첫 회의는 배포 직후, 그 뒤로는 09시. 외부 AI·자료 장애로 결론을 못 낸 날만 30분 뒤 다시 열되 하루 3번까지.
  const last = await db.prepare('SELECT held_on,outcome,updated_at FROM expert_council_meetings WHERE lane=? ORDER BY created_at DESC LIMIT 1').bind(lane).first();
  const today = n((await db.prepare('SELECT COUNT(*) AS c FROM expert_council_meetings WHERE lane=? AND held_on=?').bind(lane, date).first())?.c);
  const retry = last?.held_on === date && UNFINISHED.has(last.outcome) && today < COUNCIL_LIMITS.maxTriesPerDay && Number(now) - Date.parse(last.updated_at) >= COUNCIL_LIMITS.retryAfterMs;
  if (!retry && today > 0) return { ok: true, skipped: 'already-held' };
  if (!retry && last && hour !== COUNCIL_LIMITS.meetingHourKst) return { ok: true, skipped: 'not-meeting-hour' };
  const id = retry ? `${lane}:${date}:${today + 1}` : `${lane}:${date}`;
  const current = await state(db, lane);
  if (Number(current?.paused) === 1) return { ok: true, skipped: 'paused' };
  const claim = await db.prepare("INSERT OR IGNORE INTO expert_council_meetings(id,lane,held_on,kind,outcome,created_at,updated_at) VALUES(?,?,?,'observe','started',?,?)").bind(id, lane, date, iso(now), iso(now)).run();
  if (n(claim?.meta?.changes) < 1) return { ok: true, skipped: 'already-held' };
  const tell = (subject, lines) => (typeof notify === 'function' ? notify(env, { source: 'homepage', subject, lines, link: LINK }) : Promise.resolve(null))
    .then(r => { if (!r?.ok) console.warn('expert council notice not delivered', clean(r?.code, 60)); }).catch(() => {});

  let observation;
  try { observation = await observeHomepage(env, { now, transport }); }
  catch (error) { await finish(db, id, { outcome: 'observe_failed', summary: clean(error?.message, 120) }, now); return { ok: false, code: 'OBSERVE_FAILED' }; }
  const bottleneck = diagnose(observation);
  await finish(db, id, { bottleneck, observation_json: JSON.stringify(observation), outcome: 'observed', summary: `${BOTTLENECK_KO[bottleneck]} · ${numbers(observation)}` }, now);

  if (current.phase === 'running' || current.phase === 'proposed') {
    if (Date.parse(current.due_at) > Number(now)) return { ok: true, phase: current.phase };
    const choice = homepageChoice(current.choice);
    let outcome = 'expired', line = '승인을 기다리던 안을 기한이 지나 닫았습니다.';
    if (current.phase === 'running') {
      const done = choice && await executed(db, choice, current.started_at).catch(() => false);
      outcome = done ? judge(n(current.baseline), observation.visits14) : 'not_executed';
      line = done ? `14일 방문 ${n(current.baseline)} → ${observation.visits14} · ${outcome === 'improved' ? '효과가 있었습니다' : '뚜렷한 효과가 없었습니다'}` : '기간 안에 게시가 이루어지지 않아 성적에 넣지 않았습니다.';
    }
    await finish(db, current.meeting_id, { outcome }, now);
    await setState(db, lane, { phase: 'idle', meeting_id: null, choice: null, baseline: null, started_at: null, due_at: null }, now);
    await finish(db, id, { summary: clean(`${choice?.label || ''} 평가: ${line}`, 400) }, now);
    await tell('전문가 회의 결과', [`${choice?.label || '안'} · ${line}`]);
    return { ok: true, phase: 'idle', evaluated: outcome };
  }
  if (bottleneck !== 'exposure') return { ok: true, phase: 'idle', bottleneck }; // 지금 목록은 노출 병목용이다
  const since = new Date(Number(now) - COUNCIL_LIMITS.retryDays * DAY).toISOString().slice(0, 10);
  const tried = new Set(((await db.prepare("SELECT choice FROM expert_council_meetings WHERE lane=? AND held_on>=? AND choice<>'' AND outcome IN ('not_improved','declined','vetoed','expired')").bind(lane, since).all()).results || []).map(r => r.choice));
  const choices = HOMEPAGE_CHOICES.filter(c => !tried.has(c.id));
  if (!choices.length) return { ok: true, phase: 'idle', exhausted: true };

  const result = await deliberate(env, { observation, choices, scores: await expertScores(db, lane), providers: providers || freeProviders(env) });
  if (result.votes.length) await db.batch(result.votes.map(v => db.prepare('INSERT OR REPLACE INTO expert_council_votes(meeting_id,agent,provider,choice,reason,valid,veto,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .bind(id, v.agent, v.provider, v.choice, v.reason, v.valid ? 1 : 0, v.veto ? 1 : 0, iso(now))));
  await finish(db, id, { kind: 'council', ai_calls: result.calls, choice: result.choice || '', outcome: result.ok ? 'proposed' : result.code, observation_json: JSON.stringify({ ...observation, providers: result.seen }) }, now);
  if (!result.ok) return { ok: result.code === 'vetoed', code: result.code, calls: result.calls };
  const choice = homepageChoice(result.choice);
  await setState(db, lane, { phase: 'proposed', meeting_id: id, choice: choice.id, baseline: null, started_at: null, due_at: iso(Number(now) + COUNCIL_LIMITS.measureDays * DAY) }, now);
  await tell('전문가 회의 승인 요청', [`${BOTTLENECK_KO[bottleneck]} (14일 ${observation.visits14}회)`, `제안: ${choice.label}`, '문구를 확인하고 승인해 주세요']);
  return { ok: true, phase: 'proposed', choice: choice.id, calls: result.calls };
}

// ── 최고관리자 결정 ─────────────────────────────────────────────────────
export async function decideCouncil(env, input = {}, actor = '', now = Date.now()) {
  const db = env.DB, lane = HOMEPAGE_LANE, action = String(input.action || '');
  await ensureCouncilSchema(db);
  const current = await state(db, lane);
  if (!current) return { ok: false, code: 'COUNCIL_NOT_STARTED' };
  const by = clean(actor, 120);
  if (action === 'pause' || action === 'resume') { await setState(db, lane, { paused: action === 'pause' ? 1 : 0, decided_by: by }, now); return { ok: true, paused: action === 'pause' }; }
  if (!current.meeting_id || input.meetingId !== current.meeting_id) return { ok: false, code: 'COUNCIL_PROPOSAL_CHANGED' };
  if (action === 'approve') {
    if (current.phase !== 'proposed') return { ok: false, code: 'COUNCIL_NOT_PROPOSED' };
    const baseline = await visitsSince(db, now, 14);
    const r = await db.prepare("UPDATE expert_council_state SET phase='running',baseline=?,started_at=?,due_at=?,decided_by=?,updated_at=? WHERE lane=? AND phase='proposed' AND meeting_id=?")
      .bind(baseline, iso(now), iso(Number(now) + COUNCIL_LIMITS.measureDays * DAY), by, iso(now), lane, current.meeting_id).run();
    if (n(r?.meta?.changes) < 1) return { ok: false, code: 'COUNCIL_PROPOSAL_CHANGED' };
    await finish(db, current.meeting_id, { outcome: 'running' }, now);
    return { ok: true, phase: 'running' };
  }
  if (action === 'decline' || action === 'stop') {
    if (current.phase !== (action === 'decline' ? 'proposed' : 'running')) return { ok: false, code: 'COUNCIL_PHASE_MISMATCH' };
    await finish(db, current.meeting_id, { outcome: action === 'decline' ? 'declined' : 'stopped' }, now);
    await setState(db, lane, { phase: 'idle', meeting_id: null, choice: null, baseline: null, started_at: null, due_at: null, decided_by: by }, now);
    return { ok: true, phase: 'idle' };
  }
  return { ok: false, code: 'COUNCIL_ACTION_INVALID' };
}

export async function readCouncil(env) {
  const db = env.DB, lane = HOMEPAGE_LANE;
  await ensureCouncilSchema(db);
  const current = await state(db, lane);
  const meetings = (await db.prepare('SELECT id,held_on,kind,bottleneck,choice,outcome,ai_calls,summary,observation_json FROM expert_council_meetings WHERE lane=? ORDER BY created_at DESC LIMIT 14').bind(lane).all()).results || [];
  const votes = current?.meeting_id ? (await db.prepare('SELECT agent,provider,choice,reason,valid,veto FROM expert_council_votes WHERE meeting_id=?').bind(current.meeting_id).all()).results || [] : [];
  const choice = homepageChoice(current?.choice);
  const label = id => homepageChoice(id)?.label || '';
  return { ok: true, policyId: EXPERT_COUNCIL_POLICY, lane, phase: current?.phase || 'not_started', paused: Number(current?.paused) === 1, meetingId: current?.meeting_id || null,
    dueAt: current?.due_at || null, baseline: current?.baseline ?? null,
    proposal: choice ? { id: choice.id, kind: choice.kind, label: choice.label, audience: choice.audience, title: choice.title, caption: choice.caption } : null,
    votes: votes.map(v => ({ ...v, name: NAME_KO[v.agent] || v.agent, label: label(v.choice) })),
    scores: await expertScores(db, lane), meetings: meetings.map(({ observation_json: raw, ...m }) => ({ ...m, label: label(m.choice), providers: parse(raw).providers || null })) };
}

/** 공급자 오류를 정해진 낱말로만 줄인다. 원문·주소·키 이름은 밖으로 내보내지 않는다. */
export function failureClass(message = '') {
  const m = String(message).toLowerCase(), http = (m.match(/(?:^|[^0-9])([45][0-9]{2})(?![0-9])/) || [])[1];
  if (/timeout|timed out|aborted/.test(m)) return 'timeout';
  if (/location|region|country|not supported|not allowed/.test(m)) return 'region';
  if (/quota|limit|budget|exhausted|throttl|locked/.test(m) || http === '429') return 'quota';
  if (/not_configured|unavailable/.test(m) && !http) return 'not_ready';
  return http ? `http_${http}` : /empty/.test(m) ? 'empty' : 'other';
}
/** 로그인 없이 보이는 가동 확인. 숫자·문구·의견은 넣지 않는다. */
export async function handleCouncilHeartbeat(request, env = {}) {
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' } });
  if (request.method !== 'GET') return reply({ ok: false }, 405);
  try {
    const row = await env.DB.prepare(`SELECT m.held_on,m.outcome,m.ai_calls,m.observation_json,(SELECT COUNT(*) FROM expert_council_votes v WHERE v.meeting_id=m.id AND v.valid=1) AS opinions
      FROM expert_council_meetings m WHERE m.lane=? ORDER BY m.created_at DESC LIMIT 1`).bind(HOMEPAGE_LANE).first();
    const seen = Object.values(parse(row?.observation_json).providers || {});
    return reply(row ? { ok: true, lastMeetingOn: row.held_on, outcome: row.outcome, aiCalls: n(row.ai_calls), opinions: n(row.opinions), aiDown: seen.filter(p => p.down).length, aiDownWhy: seen.filter(p => p.down).map(p => failureClass(p.down)).sort(), aiUnusable: seen.reduce((sum, p) => sum + n(p.unusable), 0) } : { ok: true, lastMeetingOn: null });
  } catch { return reply({ ok: true, lastMeetingOn: null }); }
}
