#!/usr/bin/env node
// Builds governance/registry/amendment-index.json: a bounded, read-only summary of every
// approved amendment record so the administrator policy view can show the full
// revision history inside the admin workspace (no GitHub hop required).
// Usage: node scripts/build-governance-amendment-index.mjs [--check]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'governance', 'amendments');
const out = join(root, 'governance', 'registry', 'amendment-index.json');
// Historical records may name retired legacy hosts; the index neutralizes them ("journal[.]ekodi.kr")
// so a derived summary never introduces a live subdomain reference (zero-subdomain guard).
const neutralize = s => s.replace(/\*\.ekodi\.kr/gi, '*[.]ekodi.kr').replace(/\b((?:[a-z0-9-]+\.)*[a-z0-9-]+)\.ekodi\.kr\b/gi, '$1[.]ekodi.kr');
const clip = (v, n = 600) => (typeof v === 'string' ? neutralize(v.length > n ? v.slice(0, n) + '…' : v) : undefined);

export function buildAmendmentIndex() {
  const files = readdirSync(dir).filter(f => f.endsWith('.json') && true).sort();
  const entries = files.map(file => {
    const buf = readFileSync(join(dir, file));
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch { return { file, defect: 'invalid-utf8' }; }
    let d;
    try { d = JSON.parse(text); } catch { return { file, defect: 'invalid-json' }; }
    return {
      file,
      id: d.amendmentId || d.id || file.replace(/\.json$/, ''),
      version: d.constitutionVersion || null,
      date: d.approvedAt || d.date || file.slice(0, 10),
      status: d.status || null,
      changeClass: d.changeClass || d.class || null,
      approvedBy: d.approvedBy || null,
      taskId: d.taskId != null ? String(d.taskId) : null,
      summary: clip(d.summary) || null,
      approvalBasis: clip(d.approvalBasis, 400) || null,
      rollback: clip(typeof d.rollback === 'string' ? d.rollback : d.rollbackPlan, 300) || null,
    };
  });
  return { schemaVersion: 1, generatedFrom: 'governance/amendments/*.json', count: entries.length, defects: entries.filter(e => e.defect).length, entries };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const next = JSON.stringify(buildAmendmentIndex(), null, 2) + '\n';
  if (process.argv.includes('--check')) {
    let cur = '';
    try { cur = readFileSync(out, 'utf8'); } catch {}
    if (cur !== next) { console.error('governance/registry/amendment-index.json is stale. Run: node scripts/build-governance-amendment-index.mjs'); process.exit(1); }
    console.log('amendment index up to date');
  } else { writeFileSync(out, next); console.log('wrote', out); }
}
