// 홈페이지구독AI — 자료등록이 저장되면 홈페이지 글을 자동으로 고쳐 쓴다(HOMEPAGE-AI-AUTO-UPDATE-001, 2026-12-29 소유자 지시)
// 「자료등록이 되면 홈페이지구독AI가 자동으로 업데이트하도록」
//   POST https://ekodi.kr/hp-xxxxxxxx/ai-refresh   (고객 본인 로그인 토큰 필요)
//   1) 고객 토큰으로 homepage_materials_get — 권한 판단은 DB(homepage_can_manage)가 한다
//   2) 자료(원고·분위기·메뉴·주요 방문자·요청)와 현재 소개를 Workers AI(무료 한도)에 보내 한 줄 소개·소개 글·메뉴별 설명·자주 묻는 질문을 만든다
//   3) 고객 토큰으로 homepage_ai_apply — 정리·저장·하루 10회 제한·직전 내용 보관(되돌리기)
// 고객이 직접 쓴 제목·소개·연락처는 덮어쓰지 않는다. 사실(가격·시간·주소)은 자료에 있는 것만 쓰게 지시한다.

import { runWorkersAi } from './ekodi-workers-ai.js';

export const HOMEPAGE_AI_ROUTE = /^\/(hp-[a-z0-9]{8})\/ai-refresh$/;
export const HOMEPAGE_AI_MODELS = Object.freeze(['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct']);
const AUDIENCE_KO = { personal: '개인', business: '매장·기업', institution: '기관·학교', community: '단체·교회', organization: '조직', event: '행사' };

const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-ekodi-route': 'space-homepage-ai-refresh', ...extra },
});

async function rpc(env, token, fn, args, fetchImpl) {
  const r = await fetchImpl(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok) return { ok: false, error: r.status === 401 ? 'login_required' : 'db_error', status: r.status };
  return d || { ok: false, error: 'db_error' };
}

export function homepageAiPrompt(m) {
  const b = m?.brief || {}, s = m?.site || {};
  const facts = [
    `이름: ${m?.display_name || ''}`, `유형: ${AUDIENCE_KO[m?.audience] || m?.audience || ''}`,
    s.headline && `현재 제목: ${s.headline}`, s.intro && `현재 소개: ${s.intro}`,
    s.address && `주소: ${s.address}`, s.hours && `운영시간·일정: ${s.hours}`,
    b.target && `주요 방문자: ${b.target}`, b.mood && `원하는 분위기: ${b.mood}`,
    Array.isArray(b.menus) && b.menus.length && `꼭 들어갈 메뉴: ${b.menus.join(', ')}`,
    b.notes && `요청: ${b.notes}`, b.copy_text && `원고:\n${String(b.copy_text).slice(0, 5000)}`,
  ].filter(Boolean).join('\n');
  return [
    { role: 'system', content: '너는 한국의 작은 가게·교회·단체 홈페이지 글을 쓰는 편집자다. 반드시 JSON 하나만 출력한다. 자료에 없는 사실(가격, 시간, 연락처, 수상, 인원, 연혁)은 지어내지 않는다. 쉬운 한국어, 존댓말, 과장 없이 따뜻하게 쓴다. HTML이나 마크다운은 쓰지 않는다.' },
    { role: 'user', content: `아래 자료로 홈페이지 글을 만들어 줘.\n형식: {"tagline":"40자 이내 한 줄 소개","about":{"title":"20자 이내","body":"300~500자 소개 글"},"services":[{"title":"메뉴 이름","body":"120자 이내 설명"}],"faq":[{"q":"방문자가 물을 질문","a":"자료에 근거한 답"}]}\nservices는 '꼭 들어갈 메뉴'가 있으면 그 순서대로(최대 8개), 없으면 자료에서 3~5개. faq는 자료로 답할 수 있는 것만 최대 4개(없으면 빈 배열).\n\n${facts}` },
  ];
}

export function parseHomepageAiJson(text) {
  const raw = typeof text === 'string' ? text : (text && typeof text === 'object' ? JSON.stringify(text) : '');
  const start = raw.indexOf('{'), end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try { const v = JSON.parse(raw.slice(start, end + 1)); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}

async function generate(env, messages, waitUntil) {
  let lastError = 'no-ai-binding';
  if (!env?.AI || typeof env.AI.run !== 'function') return { error: lastError };
  for (const model of HOMEPAGE_AI_MODELS) {
    try {
      const out = await runWorkersAi(env, model, { messages, max_tokens: 1400, temperature: 0.4 }, { capability: 'documents', module: 'homepage-ai-update', waitUntil });
      const parsed = parseHomepageAiJson(out?.response ?? out);
      if (parsed) return { content: parsed, model };
      lastError = 'unparseable';
    } catch (e) { lastError = String(e?.message || e).slice(0, 120); }
  }
  return { error: lastError };
}

export async function serveHomepageAiRefresh(request, env, slug, { fetchImpl = fetch, waitUntil } = {}) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { allow: 'POST, OPTIONS' } });
  if (request.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405, { allow: 'POST, OPTIONS' });
  const origin = request.headers.get('origin');
  if (origin && origin !== 'https://ekodi.kr') return json({ ok: false, error: 'origin_not_allowed' }, 403);
  const token = (request.headers.get('authorization') || '').match(/^Bearer\s+([A-Za-z0-9._-]{20,})$/)?.[1];
  if (!token) return json({ ok: false, error: 'login_required' }, 401);
  if (!env?.SUPABASE_URL || !env?.SUPABASE_PUBLISHABLE_KEY) return json({ ok: false, error: 'not_configured' }, 503);
  if (String(env.HOMEPAGE_AI_UPDATE || 'on').toLowerCase() === 'off') return json({ ok: false, error: 'disabled' }, 503);
  const m = await rpc(env, token, 'homepage_materials_get', { p_slug: slug }, fetchImpl);
  if (!m?.ok) return json({ ok: false, error: m?.error || 'forbidden' }, m?.error === 'login_required' ? 401 : 403);
  const b = m.brief || {};
  if (!b.copy_text && !b.mood && !(b.menus || []).length && !b.target && !b.notes && !m.site?.intro) return json({ ok: false, error: 'materials_required' }, 400);
  const g = await generate(env, homepageAiPrompt(m), waitUntil);
  if (!g.content) return json({ ok: false, error: 'ai_unavailable', detail: g.error }, 502);
  const applied = await rpc(env, token, 'homepage_ai_apply', { p_slug: slug, p_content: g.content, p_model: g.model }, fetchImpl);
  if (!applied?.ok) return json({ ok: false, error: applied?.error || 'apply_failed', limit: applied?.limit }, applied?.error === 'ai_daily_limit' ? 429 : 400);
  return json({ ok: true, model: g.model, ai_content: applied.ai_content, applied_at: applied.applied_at });
}
