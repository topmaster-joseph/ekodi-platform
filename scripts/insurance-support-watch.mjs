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

async function get(url) {
  const started = Date.now();
  try {
    const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'user-agent': UA, 'accept-language': 'ko-KR,ko;q=0.9,en;q=0.8' } });
    const body = await response.text();
    return { status: response.status, finalUrl: response.url, body, ms: Date.now() - started };
  } catch (error) {
    return { status: 0, error: String(error?.name || error), body: '', ms: Date.now() - started };
  }
}

const results = [];
for (const [label, url] of [['LOTTE 공식 홈페이지', data.OFFICIAL.web], ['LOTTE 모바일', data.OFFICIAL.mobile]]) {
  const r = await get(url);
  const finalHost = r.finalUrl ? new URL(r.finalUrl).hostname : '';
  results.push({ kind: 'official', label, url, status: r.status, ok: r.status >= 200 && r.status < 400 && OFFICIAL_HOSTS.has(finalHost), note: r.error || (finalHost && !OFFICIAL_HOSTS.has(finalHost) ? `redirected to ${finalHost}` : '') });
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
    ...results.map((r) => `| ${r.kind === 'official' ? '공식' : '에코디'} | ${r.label} | ${r.status} | ${r.ok ? '✅' : '❌'} | ${r.note || ''} |`)];
  await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}
process.exit(report.ok ? 0 : 1);
