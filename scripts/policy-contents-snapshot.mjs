#!/usr/bin/env node
// EKODI POLICY (#12258) 정책 내용 정기 수집기 — GitHub 실행기에서 하루 2회 실행.
// 1) ekodi.kr/cabinet API(기존 국무회의 어댑터: 정책브리핑 원문 파싱·캐시)에서 최근 회차 브리핑 상세를 천천히 읽고
// 2) ekodi-policy-route.js의 projectContents로 분야·종류 분류
// 3) 집·교회 PC 중계기가 고정 IP로 조회해 올린 법제처 법령 정보(공개)를 법령 안건에 붙인다.
// 모든 회차를 다 읽은 경우에만 status=source_loaded; 워크플로는 그때만 R2(policy/contents-snapshot.json)에 올린다.
// 사용: node scripts/policy-contents-snapshot.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { projectContents, roundIds, lawName, CONTENTS_SNAPSHOT_SCHEMA } from '../ekodi-policy-route.js';

const ORIGIN = process.env.EKODI_ORIGIN || 'https://ekodi.kr';
const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function getJson(url, { fetchImpl = fetch, tries = 3, pace = 1500, timeoutMs = 20000 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetchImpl(url, { headers: { accept: 'application/json', 'user-agent': 'EKODI-Policy-Snapshot/1 (+https://ekodi.kr/policy)' }, signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return await res.json();
      last = 'http_' + res.status;
    } catch (e) { last = e?.name || 'error'; }
    await sleep(pace * (i + 1));
  }
  throw new Error(last || 'failed');
}

// 법제처 Open API 응답(JSON) 정규화. 필드명은 공식 가이드 기준이며 다르면 null로 남겨 표시하지 않는다.
export function normalizeLawSearch(json, wanted) {
  const list = json?.LawSearch?.law;
  const rows = Array.isArray(list) ? list : list ? [list] : [];
  const pick = rows.find(r => String(r?.['법령명한글'] || '').trim() === wanted) || null;
  if (!pick) return null;
  const d = v => /^\d{8}$/.test(String(v || '')) ? `${String(v).slice(0, 4)}-${String(v).slice(4, 6)}-${String(v).slice(6, 8)}` : null;
  // The API's own detail link carries the OC credential, so the public law page (법령명 주소) is linked instead.
  const detailUrl = 'https://www.law.go.kr/' + encodeURIComponent('법령') + '/' + encodeURIComponent(wanted);
  return { name: wanted, kind: pick['법령구분명'] || null, ministry: pick['소관부처명'] || null, promulgatedDate: d(pick['공포일자']), effectiveDate: d(pick['시행일자']), detailUrl };
}

// 법제처 Open API는 고정 IP에서만 응답한다(2026-12-15 확인). 그래서 GitHub 실행기는 직접 호출하지 않고,
// 집·교회 PC 중계기가 올려 보낸 공개 법령 정보(ekodi.kr/api/control/policy/law-facts)를 읽어 붙인다.
export function attachLawFacts(items, factsJson, now = () => new Date()) {
  const latest = factsJson?.latest;
  const last = factsJson?.lastAttempt || null;
  if (!latest || !Array.isArray(latest.laws)) return { status: last ? 'relay_' + last.status : 'relay_none', matched: 0, message: last?.message || null, collectedAt: null };
  const byName = new Map(latest.laws.map(l => [l.name, l]));
  let matched = 0;
  for (const it of items) {
    const name = it.lawName || (it.lawSearchUrl ? lawName(it.title) : null);
    const f = name && byName.get(name);
    if (f) { matched++; it.law = { name, kind: f.kind || null, ministry: f.ministry || null, promulgatedDate: f.promulgatedDate || null, effectiveDate: f.effectiveDate || null, detailUrl: 'https://www.law.go.kr/' + encodeURIComponent('법령') + '/' + encodeURIComponent(name), checkedAt: latest.collectedAt || null }; }
  }
  return { status: 'relay_ok', matched, collectedAt: latest.collectedAt || null, lastAttempt: last ? { status: last.status, message: last.message || null, receivedAt: last.receivedAt || null } : null };
}

export async function buildSnapshot({ fetchImpl = fetch, now = () => new Date(), pace = 1500 } = {}) {
  const raw = await getJson(`${ORIGIN}/cabinet/api/list`, { fetchImpl, pace });
  const ids = roundIds(raw);
  const details = [];
  const failed = [];
  for (const id of ids) {
    try { const d = await getJson(`${ORIGIN}/cabinet/api/item?id=${id}`, { fetchImpl, pace }); if (d?.ok) details.push(d); else failed.push(id); }
    catch { failed.push(id); }
    await sleep(pace);
  }
  const items = projectContents(details);
  let lawApi;
  try { lawApi = attachLawFacts(items, await getJson(`${ORIGIN}/api/control/policy/law-facts`, { fetchImpl, pace, tries: 2 }), now); }
  catch { lawApi = { status: 'relay_unavailable', matched: 0 }; }
  return {
    schema: CONTENTS_SNAPSHOT_SCHEMA, generatedAt: now().toISOString(), source: 'korea.kr stateCouncil briefing via ekodi.kr/cabinet',
    ids, rounds: details.length, failedRounds: failed, status: ids.length && !failed.length ? 'source_loaded' : details.length ? 'partial' : 'unavailable',
    classification: 'keyword_rule_on_agenda_title', items, lawApi
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] || 'policy-contents-snapshot.json';
  const snap = await buildSnapshot();
  writeFileSync(out, JSON.stringify(snap));
  console.log(JSON.stringify({ status: snap.status, rounds: snap.rounds, ids: snap.ids.length, failed: snap.failedRounds, items: snap.items.length, lawApi: snap.lawApi }));
}
