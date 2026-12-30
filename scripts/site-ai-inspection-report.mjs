// SITE-AI-SELF-INSPECTION-001 (owner instruction 2026-12-06, stage 1):
// "이런 소소한 문제들의 수정은 각각의 사이트AI가 자체적으로 자율로 진행하면 좋겠다."
// The site AI inspects its own admin screens and files repair tasks. This module turns a
// redacted browser receipt into structure-only findings. It never reads page text.
import fs from 'node:fs/promises';

export const SITE_AI_INSPECTION_POLICY = 'SITE-AI-SELF-INSPECTION-001';
export const SITE_AI_REPAIR_LABEL = 'site-ai-repair';
// SITE-AI-AUDITOR-001 (2026-12-07): findings on 교적·돌봄·재정·권한 screens are sensitive. The site AI
// does not repair them alone: it hands them to the central AI first (label central-review), and the
// central AI asks the super administrator when money·permission·personal data are involved.
export const SITE_AI_CENTRAL_LABEL = 'central-review';
export const SENSITIVE_SCREENS = Object.freeze(['people', 'attendance', 'care', 'offerings', 'banking', 'accounting', 'receipts', 'access', 'members']);
export function screenKey(where = '') {
  const m = String(where).match(/\/admin\/([a-z-]+)/);
  return m ? m[1] : String(where).replace(/[^a-z-]/g, '');
}
export function isSensitiveScreen(where = '') { return SENSITIVE_SCREENS.includes(screenKey(where)); }

const MARKER_KO = Object.freeze({
  managed_site_not_found: '설정 대상 사이트를 찾지 못함(managed_site_not_found)',
  frame_blocked: '미리보기 창이 차단됨(ERR_BLOCKED_BY_RESPONSE)',
  raw_undefined: '화면에 undefined 노출',
  raw_object: '화면에 [object Object] 노출',
  raw_nan: '화면에 NaN 노출',
  load_failed: '데이터를 불러오지 못함',
  schema_missing: '데이터 구조(스키마) 미적용',
  auth_wall: '점검 계정이 권한 없음·로그인 화면을 봄',
  still_loading: '화면이 로딩 상태에서 멈춤',
});

export function findingsFromAudits(audits = []) {
  const findings = [];
  for (const a of audits) {
    const where = String(a.path || a.label || '').slice(0, 120);
    // Public pages have no admin panel and may legitimately invite a visitor to log in.
    const publicPage = String(a.label || '').startsWith('public-');
    for (const m of (a.markers || []).filter(id => !(publicPage && id === 'auth_wall'))) findings.push({ kind: 'error_marker', marker: m, where, detail: MARKER_KO[m] || m, repairClass: 'site_or_engine' });
    if (a.centered) findings.push({ kind: 'centered_layout', where, detail: `본문이 가운데로 몰림(왼쪽 ${a.offsetLeft}px / 오른쪽 ${a.offsetRight}px)`, repairClass: 'site_layout' });
    const dupKeys = [...(a.duplicateNavKeys || [])];
    for (const label of a.duplicateNavLabels || []) findings.push({ kind: 'duplicate_menu', where, key: dupKeys.shift() || '', detail: `왼쪽 메뉴 중복: ${label}`, repairClass: 'site_menu' });
    for (const label of a.duplicateControlLabels || []) findings.push({ kind: 'duplicate_control', where, detail: `같은 버튼 반복: ${label}`, repairClass: 'site_layout' });
    if (a.iframes > 0) findings.push({ kind: 'embedded_frame', where, detail: `본문 안 iframe ${a.iframes}개(관리자 CSP에서 차단될 수 있음)`, repairClass: 'site_or_engine' });
    if (a.horizontalOverflow) findings.push({ kind: 'horizontal_overflow', where, detail: '가로 넘침', repairClass: 'site_layout' });
    if (publicPage) continue;
    if (a.panelVisible === false) findings.push({ kind: 'panel_hidden', where, detail: '본문 영역이 보이지 않음', repairClass: 'site_or_engine' });
    else if (Number.isFinite(a.panelTextLength) && a.panelTextLength < 25) findings.push({ kind: 'panel_empty', where, detail: `본문이 거의 비어 있음(${a.panelTextLength}자)`, repairClass: 'site_or_engine' });
  }
  return findings.map(f => (isSensitiveScreen(f.where) ? { ...f, repairClass: 'sensitive_central' } : f));
}

export function needsCentral(findings = []) {
  return findings.some(f => f.repairClass === 'sensitive_central' || f.repairClass === 'site_or_engine');
}

export function issueBody({ site, device, runUrl, findings }) {
  const rows = findings.map(f => `| ${f.where} | ${f.detail} | ${f.repairClass} |`).join('\n');
  return [
    `<!-- ${SITE_AI_INSPECTION_POLICY} site=${site} -->`,
    `## 사이트AI 자가점검 수리작업 · ${site}`,
    '',
    `점검: ${device} · [실행 기록](${runUrl})`,
    '',
    '| 화면 | 발견 | 수리 구분 |',
    '|---|---|---|',
    rows,
    '',
    '수리 구분: `site_menu`·`site_layout`은 사이트 전용 수리, `site_or_engine`은 공통 엔진일 수 있어 총괄(에코디)이 판단합니다. `sensitive_central`(교적·돌봄·재정·권한 화면)은 중앙 AI가 먼저 검토하고, 돈·권한·개인정보가 걸리면 최고관리자 승인을 받습니다.',
    '이 작업은 구조 정보만 담습니다. 화면의 글·개인정보는 기록하지 않습니다.',
  ].join('\n');
}

async function main() {
  const [file, site = 'ekodichurch', device = 'desktop', runUrl = ''] = process.argv.slice(2);
  const receipt = JSON.parse(await fs.readFile(file, 'utf8'));
  const audits = (receipt.results || []).filter(r => r.type === 'layoutAudit');
  if (!audits.length) throw new Error('no layoutAudit results; inspection did not run');
  const findings = findingsFromAudits(audits);
  process.stdout.write(JSON.stringify({ policy: SITE_AI_INSPECTION_POLICY, site, device, audits: audits.length, findings, central: needsCentral(findings), body: findings.length ? issueBody({ site, device, runUrl, findings }) : '' }));
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });
