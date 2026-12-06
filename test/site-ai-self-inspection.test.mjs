import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeTask, LAYOUT_AUDIT_MARKERS } from '../scripts/ekodi-background-browser-worker.mjs';
import { findingsFromAudits, issueBody } from '../scripts/site-ai-inspection-report.mjs';

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');

test('layoutAudit is a read-only action and markers are ids, not page text', () => {
  const t = normalizeTask({ path: '/ekodichurch/admin/overview', authenticated: true, actions: [{ type: 'layoutAudit', label: 'overview', text: 'ignored' }] });
  assert.deepEqual(t.actions[0], { type: 'layoutAudit', label: 'overview' });
  assert.ok(LAYOUT_AUDIT_MARKERS.some(([id]) => id === 'managed_site_not_found'));
  assert.ok(LAYOUT_AUDIT_MARKERS.some(([id]) => id === 'frame_blocked'));
});

test('findings cover the 2026-12-06 issue types and stay structure-only', () => {
  const f = findingsFromAudits([{ path: '/ekodichurch/admin/languages', markers: ['managed_site_not_found'], centered: true, offsetLeft: 96, offsetRight: 98, duplicateNavLabels: ['사용자 · 권한'], duplicateControlLabels: ['YouTube 최초 연결'], iframes: 1, horizontalOverflow: false, panelVisible: true }]);
  assert.deepEqual(f.map(x => x.kind).sort(), ['centered_layout', 'duplicate_control', 'duplicate_menu', 'embedded_frame', 'error_marker']);
  assert.equal(findingsFromAudits([{ path: '/x', markers: [], centered: false, duplicateNavLabels: [], duplicateControlLabels: [], iframes: 0, panelVisible: true }]).length, 0);
  assert.match(issueBody({ site: 'ekodichurch', device: 'desktop', runUrl: 'https://example.test/run', findings: f }), /SITE-AI-SELF-INSPECTION-001/);
});

test('self inspection workflow: main only, viewer verifier, redacted, no artifacts, files repair issue', async () => {
  const wf = await read('.github/workflows/ekodi-site-ai-self-inspection.yml');
  assert.doesNotMatch(wf, /^\s*pull_request(_target)?:/m);
  assert.doesNotMatch(wf, /upload-artifact/);
  assert.match(wf, /github\.ref == 'refs\/heads\/main'/);
  assert.match(wf, /environment: production/);
  assert.match(wf, /::add-mask::\$hash/);
  assert.match(wf, /'viewer',true from public\.tenants t join auth\.users u/);
  assert.match(wf, /do update set role='viewer',active=true/);
  assert.doesNotMatch(wf, /'(senior_pastor|pastor|care_staff|staff)',true/);
  assert.match(wf, /bodyText != "\[authenticated-redacted\]"/);
  assert.match(wf, /site-ai-repair/);
  assert.match(wf, /rm -rf artifacts/);
  assert.match(wf, /issues: write/);
});
