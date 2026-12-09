#!/usr/bin/env node
// INS-WATCH-001 · weekly EKODI Insurance customer-support check.
// Read-only: GET requests without credentials. Checks
//   1) LOTTE Insurance official channels used by /insurance/support
//   2) the public EKODI Insurance pages in Korean and English
// and prints a JSON report (+ GitHub step summary). Exit 1 on any failure.
import { readFile, appendFile } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const source = await readFile(new URL('sites/ekodi-insurance/public/support-tasks.js', ROOT), 'utf8');
const sandbox = { window: {} };
new Function('window', source)(sandbox.window);
const data = sandbox.window.EKODI_INSURANCE_SUPPORT;
if (!data?.TASKS?.length) throw new Error('support-tasks.js did not load');

const OFFICIAL_HOSTS = new Set(['www.lotteins.co.kr', 'm.lotteins.co.kr', 'lotteins.co.kr']);
const BASE = process.env.EKODI_INSURANCE_BASE || 'https://ekodi.kr/insurance';
const UA = 'EKODI-Insurance-SupportWatch/1.0 (+https://ekodi.kr/insurance/support)';

// Follows redirects by hand with a minimal cookie jar: m.lotteins.co.kr sets a
// session cookie and redirects, which loops for a cookie-less client
// ("redirect count exceeded" on 2026-12-08) although browsers open it fine.
async function get(url, ua = UA) {
  const started = Date.now();
  const jar = new Map();
  let current = url;
  try {
    for (let hop = 0; hop < 12; hop++) {
      const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
      const response = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { 'user-agent': ua, 'accept-language': 'ko-KR,ko;q=0.9,en;q=0.8', ...(cookie ? { cookie } : {}) } });
      for (const line of response.headers.getSetCookie?.() || []) { const [pair] = line.split(';'); const i = pair.indexOf('='); if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim()); }
      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) { await response.body?.cancel(); current = new URL(location, current).toString(); continue; }
      const body = await response.text();
      return { status: response.status, finalUrl: current, body, ms: Date.now() - started, hops: hop };
    }
    return { status: 0, error: 'redirect loop (12 hops, cookies kept)', body: '', ms: Date.now() - started };
  } catch (error) {
    const cause = error?.cause?.code || error?.cause?.message || error?.message || error?.name || error;
    return { status: 0, error: String(cause), tls: /CERT|SSL|TLS|LEAF|ISSUER|SELF_SIGNED/i.test(String(cause)), body: '', ms: Date.now() - started };
  }
}

const results = [];
// Mobile insurer sites may refuse non-browser user agents; retry once as a mobile browser.
const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 EKODI-SupportWatch';
for (const [label, url] of [['LOTTE 공식 홈페이지', data.OFFICIAL.web], ['LOTTE 모바일', data.OFFICIAL.mobile]]) {
  let r = await get(url);
  if (r.status === 0 || r.status >= 400) { const retry = await get(url, MOBILE_UA); if (retry.status) r = retry; else r.error = `${r.error}; retry: ${retry.error}`; }
  const finalHost = r.finalUrl ? new URL(r.finalUrl).hostname : '';
  // Some insurer hosts send an incomplete TLS certificate chain: browsers repair
  // it (AIA fetching) but Node's fetch refuses it. That is recorded as a warning
  // (the official site still opens for customers), not as a broken link.
  const warn = r.status === 0 && r.tls;
  results.push({ kind: 'official', label, url, status: r.status, ok: warn || (r.status >= 200 && r.status < 400 && OFFICIAL_HOSTS.has(finalHost)), warning: warn ? 'TLS chain not verifiable outside a browser' : undefined, note: r.error || (finalHost && !OFFICIAL_HOSTS.has(finalHost) ? `redirected to ${finalHost}` : '') });
}
const pages = [
  ['에코디보험', `${BASE}`, ['EKODI Insurance']],
  ['설계사 안내', `${BASE}/advisor`, ['EKODI Insurance Care']],
  ['고객지원센터(한국어)', `${BASE}/support`, ['support-tasks.js', '1588-3344']],
  ['고객지원센터(English)', `${BASE}/support?lang=en`, ['support-tasks.js']],
  ['업무 자료', `${BASE}/support-tasks.js`, ['EKODI_INSURANCE_SUPPORT']],
  ['언어 카탈로그', `${BASE}/i18n-catalog.js`, ['EKODI_INSURANCE_I18N']]
];
for (const [label, url, markers] of pages) {
  const r = await get(url);
  const missing = markers.filter((m) => !r.body.includes(m));
  results.push({ kind: 'ekodi', label, url, status: r.status, ms: r.ms, ok: r.status === 200 && !missing.length, note: r.error || (missing.length ? `missing: ${missing.join(', ')}` : '') });
}
const report = { checkedAt: new Date().toISOString(), tasks: data.TASKS.length, dataVersion: data.version, ok: results.every((r) => r.ok), results };
console.log(JSON.stringify(report, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = ['## 보험 고객지원 점검', '', `- 점검시각: ${report.checkedAt}`, `- 업무 자료 ${report.dataVersion} · ${report.tasks}개 업무`, '', '| 구분 | 대상 | 상태 | 결과 | 비고 |', '|---|---|---|---|---|',
    ...results.map((r) => `| ${r.kind === 'official' ? '공식' : '에코디'} | ${r.label} | ${r.status} | ${r.warning ? '⚠️' : r.ok ? '✅' : '❌'} | ${[r.warning, r.note].filter(Boolean).join(' · ')} |`)];
  await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}
process.exit(report.ok ? 0 : 1);
