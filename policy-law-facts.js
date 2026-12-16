// EKODI POLICY (#12258) POLICY-LAW-RELAY-001: 법제처 Open API 조회 결과를 집·교회 PC 중계기로부터 받는다.
// 법제처는 등록된 고정 IP에서만 호출을 허용(2026-12-15 운영 확인: GitHub 실행기·도메인 Referer 모두 '사용자 정보 검증 실패').
// PC는 토스 조회 중계기와 같은 서명 비밀(TOSS_RELAY_SHARED_SECRET)·같은 검증(시각·1회용 nonce·본문 해시)을 쓴다.
// 저장하는 것은 공개 법령 정보뿐이며, 공개 GET으로 정책 내용 정기 수집기가 읽어 간다.
import { verifySignedPost } from './invest-toss-snapshot.js';

export const LAW_FACTS_PATH = '/api/control/policy/law-facts';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUS = new Set(['ok', 'rejected', 'failed', 'not_configured']);
const clean = (v, n) => { const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n) : ''; return s || null; };
const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': status === 200 ? 'public, max-age=300' : 'no-store' } });

export function reduceLawFacts(body) {
  if (!body || body.schema !== 'ekodi.policy.law-facts-push.v1' || !Array.isArray(body.laws) || body.laws.length > 80) return { ok: false, code: 'LAW_FACTS_INVALID' };
  const collected = Date.parse(body.collectedAt || '');
  if (!Number.isFinite(collected)) return { ok: false, code: 'LAW_FACTS_INVALID' };
  const status = STATUS.has(body.status) ? body.status : 'failed';
  const laws = [];
  const seen = new Set();
  for (const l of body.laws) {
    const name = clean(l?.name, 80);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    laws.push({ name, kind: clean(l.kind, 20), ministry: clean(l.ministry, 40),
      promulgatedDate: DATE_RE.test(String(l.promulgatedDate || '')) ? l.promulgatedDate : null,
      effectiveDate: DATE_RE.test(String(l.effectiveDate || '')) ? l.effectiveDate : null });
  }
  return { ok: true, facts: { schema: 'ekodi.policy.law-facts.v1', collectedAt: new Date(collected).toISOString(), status, message: clean(body.message, 80), looked: Number.isInteger(body.looked) ? Math.min(body.looked, 200) : null, laws } };
}

export async function handlePolicyLawFacts(request, env, { now = Date.now() } = {}) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  if (path !== LAW_FACTS_PATH) return null;
  if (request.method === 'GET' || request.method === 'HEAD') {
    if (!env.DB) return json(503, { ok: false, code: 'DATABASE_UNAVAILABLE' });
    try {
      const latest = await env.DB.prepare(`SELECT received_at, facts_json FROM policy_law_facts WHERE status='ok' AND laws>0 ORDER BY id DESC LIMIT 1`).first();
      const attempt = await env.DB.prepare(`SELECT received_at, collected_at, status, message, laws FROM policy_law_facts ORDER BY id DESC LIMIT 1`).first();
      return json(200, { ok: true, latest: latest ? { receivedAt: latest.received_at, ...JSON.parse(latest.facts_json) } : null,
        lastAttempt: attempt ? { receivedAt: attempt.received_at, collectedAt: attempt.collected_at, status: attempt.status, message: attempt.message, laws: attempt.laws } : null });
    } catch { return json(503, { ok: false, code: 'SCHEMA_NOT_READY' }); }
  }
  if (request.method !== 'POST') return json(405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
  const v = await verifySignedPost(request, env, now, LAW_FACTS_PATH);
  if (v.response) return v.response;
  let body; try { body = JSON.parse(v.text); } catch { return json(400, { ok: false, code: 'LAW_FACTS_INVALID' }); }
  const red = reduceLawFacts(body);
  if (!red.ok) return json(400, { ok: false, code: red.code });
  const f = red.facts;
  try {
    await env.DB.prepare(`INSERT INTO policy_law_facts(received_at,collected_at,status,message,laws,facts_json) VALUES(?,?,?,?,?,?)`).bind(v.iso, f.collectedAt, f.status, f.message, f.laws.length, JSON.stringify(f)).run();
    await env.DB.prepare(`DELETE FROM policy_law_facts WHERE id NOT IN (SELECT id FROM policy_law_facts ORDER BY id DESC LIMIT 60)`).run();
  } catch { return json(503, { ok: false, code: 'SCHEMA_NOT_READY' }); }
  return new Response(JSON.stringify({ ok: true, status: f.status, laws: f.laws.length }), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
