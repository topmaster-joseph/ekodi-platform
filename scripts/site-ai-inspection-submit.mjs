// SITE-AI-WORK-HISTORY-001: sends redacted inspection findings (screen paths and finding kinds only, never page text)
// to the site's AI 작업이력. The job proves itself with a short-lived GitHub Actions OIDC token; there is no stored secret.
import fs from 'node:fs/promises';

const AUDIENCE = 'ekodi-site-ai-inspection';
export function inspectionPayload(report) {
  return { site: report.site, device: report.device, audits: report.audits,
    findings: (report.findings || []).map(({ kind, where, marker, repairClass }) => ({ kind, where, repairClass, ...(marker ? { marker } : {}) })) };
}
async function main() {
  const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: bearer } = process.env;
  if (!url || !bearer) throw new Error('signed job identity unavailable');
  const files = [];
  for (const file of process.argv.slice(2)) { try { files.push(JSON.parse(await fs.readFile(file, 'utf8'))); } catch { console.log(`${file}: no findings file, skipped`); } }
  if (!files.length) throw new Error('no inspection result to record');
  const issued = await fetch(`${url}&audience=${AUDIENCE}`, { headers: { authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(20000) });
  if (!issued.ok) throw new Error(`job identity HTTP ${issued.status}`);
  const token = (await issued.json()).value;
  for (const report of files) {
    const r = await fetch('https://ekodi.kr/api/site-ai/inspections', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'EKODIVerifier/1 site-ai-inspection' }, body: JSON.stringify(inspectionPayload(report)), signal: AbortSignal.timeout(30000) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`work history HTTP ${r.status} ${data.code || ''} ${data.reason || ''}`);
    console.log(JSON.stringify({ recorded: true, site: data.siteKey, device: report.device, findings: data.findings, stages: data.stages }));
  }
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });
