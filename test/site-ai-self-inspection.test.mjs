import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeTask, LAYOUT_AUDIT_MARKERS } from '../scripts/ekodi-background-browser-worker.mjs';
import { findingsFromAudits, issueBody } from '../scripts/site-ai-inspection-report.mjs';

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');
const CHURCH_API = ['supabase', 'functions', 'church-pastor-api', 'index.ts'].join('/');

test('SITE-AI-AUDITOR-001: auditor reads sensitive screens but never writes; sensitive findings go central', async () => {
  const { TENANT_ADMIN_ROLE_CAPABILITIES, TENANT_ADMIN_CAPABILITIES: C } = await import('../tenant-admin-policy.js');
  const caps = TENANT_ADMIN_ROLE_CAPABILITIES.site_ai_auditor;
  for (const c of [C.people, C.offerings, C.finance, C.receipts, C.care]) assert.ok(caps.includes(c), c);
  for (const c of [C.financeManage, C.site, C.access, C.language]) assert.ok(!caps.includes(c), c);
  const api = await read(CHURCH_API);
  const start = api.indexOf('const WRITE_ROLES=');
  const writeBlock = api.slice(start, api.indexOf('};', start));
  assert.doesNotMatch(writeBlock, /SITE_AI_AUDITOR|site_ai_auditor/);
  assert.match(api, /church_registry:\['senior_pastor','pastor','care_staff','staff',SITE_AI_AUDITOR\]/);
  const mig = await read('supabase/migrations/20261207010000_church_site_ai_auditor_role.sql');
  assert.match(mig, /'viewer','site_ai_auditor'\)/);
  const f = findingsFromAudits([{ path: '/ekodichurch/admin/offerings', markers: ['load_failed'] }, { path: '/ekodichurch/admin/worship', centered: true, offsetLeft: 90, offsetRight: 90 }]);
  assert.equal(f.find(x => x.where.includes('offerings')).repairClass, 'sensitive_central');
  assert.equal(f.find(x => x.where.includes('worship')).repairClass, 'site_layout');
  const wf = await read('.github/workflows/ekodi-site-ai-self-inspection.yml');
  assert.match(wf, /role=site_ai_auditor/);
  assert.match(wf, /--add-label central-review/);
});

test('logged-out smoke no longer navigates the login-only mission board', async () => {
  const reg = JSON.parse(await read('config/board-surface-verification.json'));
  assert.equal(reg.surfaces.find(s => s.id === 'ekodimission.board').enabled, false);
});

test('layoutAudit is a read-only action and markers are ids, not page text', () => {
  const t = normalizeTask({ path: '/ekodichurch/admin/overview', authenticated: true, actions: [{ type: 'layoutAudit', label: 'overview', text: 'ignored' }] });
  assert.deepEqual(t.actions[0], { type: 'layoutAudit', label: 'overview' });
  assert.ok(LAYOUT_AUDIT_MARKERS.some(([id]) => id === 'managed_site_not_found'));
  assert.ok(LAYOUT_AUDIT_MARKERS.some(([id]) => id === 'frame_blocked'));
});

test('findings cover the 2026-12-06 issue types and stay structure-only', () => {
  const f = findingsFromAudits([{ path: '/ekodichurch/admin/languages', markers: ['managed_site_not_found'], centered: true, offsetLeft: 96, offsetRight: 98, duplicateNavLabels: ['사용자 · 권한'], duplicateControlLabels: ['YouTube 최초 연결'], iframes: 1, horizontalOverflow: false, panelVisible: true }]);
  assert.deepEqual(f.map(x => x.kind).sort(), ['centered_layout', 'duplicate_control', 'duplicate_menu', 'embedded_frame', 'error_marker']);
  assert.equal(findingsFromAudits([{ path: '/x', markers: [], centered: false, duplicateNavLabels: [], duplicateControlLabels: [], iframes: 0, panelVisible: true, panelTextLength: 400 }]).length, 0);
  assert.equal(findingsFromAudits([{ path: '/x', markers: [], panelVisible: true, panelTextLength: 19 }])[0].kind, 'panel_empty');
  assert.ok(LAYOUT_AUDIT_MARKERS.some(([id]) => id === 'auth_wall'));
  assert.match(issueBody({ site: 'ekodichurch', device: 'desktop', runUrl: 'https://example.test/run', findings: f }), /SITE-AI-SELF-INSPECTION-001/);
});

test('self inspection workflow: main only, viewer verifier, redacted, no artifacts, files repair issue', async () => {
  const wf = await read('.github/workflows/ekodi-site-ai-self-inspection.yml');
  assert.doesNotMatch(wf, /^\s*pull_request(_target)?:/m);
  assert.doesNotMatch(wf, /upload-artifact/);
  assert.match(wf, /github\.ref == 'refs\/heads\/main'/);
  assert.match(wf, /environment: production/);
  assert.match(wf, /::add-mask::\$hash/);
  assert.match(wf, /grant site_ai_auditor/);
  assert.match(wf, /do update set role='\$role',active=true/);
  assert.doesNotMatch(wf, /grant (senior_pastor|pastor|care_staff|staff|church_treasurer|church_finance)\b/);
  assert.match(wf, /bodyText != "\[authenticated-redacted\]"/);
  assert.match(wf, /site-ai-repair/);
  assert.match(wf, /rm -rf artifacts/);
  assert.match(wf, /issues: write/);
});

test('SITE-AI-INSPECTION-SCREENS-001: every inspected church screen still exists and does not redirect away', async () => {
  // 2026-12-20 the registry screen was removed but stayed in this list, so every daily run stopped there.
  const { isChurchPastorAdminPath, churchWorshipEditorRedirect } = await import('../church-pastor-admin-page.js');
  const page = await read('church-pastor-admin-page.js');
  const wf = await read('.github/workflows/ekodi-site-ai-self-inspection.yml');
  const lists = [...wf.matchAll(/^\s*pages='([^']+)'/gm)].map(m => m[1].split(/\s+/));
  assert.equal(lists.length, 2);
  const moved = [...page.matchAll(/async function (\w+)\(\)\{state\('이동'\);location\.replace/g)].map(m => m[1]);
  assert.ok(moved.includes('care'));
  for (const screen of lists.flat()) {
    const path = '/ekodichurch/admin/' + screen;
    assert.equal(isChurchPastorAdminPath(path), true, path);
    assert.equal(churchWorshipEditorRedirect(path), null, path);
    assert.ok(!moved.includes(screen), path);
  }
});
