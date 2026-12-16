// SITE-AI-LAYOUT-REPAIR-001 executor (stage 2 of the owner's site-AI autonomy instruction).
//   plan     <findings.json> <out.json>           -> writes {ops, central} (no network)
//   repair   <plan.json> <site> <out.json>        -> applies ops as the site AI system identity
//   rollback <repair.json> <site> <reason>        -> restores the version before the repair
//   judge    <before-findings.json> <after-findings.json> -> prints keep|rollback
//   mint                                          -> prints a fresh one-time browser login hash
// The site AI identity is the dedicated system verifier; its session is revoked after every call.
// Sensitive menus are refused by the server (PROTECTED_MENU_KEYS) and stay with the central AI.
import fs from 'node:fs/promises';
import { planLayoutRepair, SITE_AI_SYSTEM_IDENTITY } from '../site-admin-layout.js';

const PROJECT_REF = 'renzehysxirjilvdxacv';
const SUPABASE_URL = `https://${PROJECT_REF}.supabase.co`;
const API = 'https://ekodi.kr/workspace-api/v1/site-chrome/admin-layout';

const readJson = async f => JSON.parse(await fs.readFile(f, 'utf8'));
const mask = v => { if (process.env.GITHUB_ACTIONS && v) console.log(`::add-mask::${v}`); return v; };

async function serviceKey() {
  const mgmt = process.env.SUPABASE_MGMT_TOKEN;
  if (!mgmt) throw new Error('protected Supabase credential unavailable');
  const r = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/api-keys?reveal=true`, { headers: { authorization: `Bearer ${mgmt}` }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`service key lookup HTTP ${r.status}`);
  const keys = await r.json();
  const key = (keys.find(k => k.type === 'secret' || k.name === 'service_role') || {}).api_key;
  if (!key) throw new Error('service key unavailable');
  return mask(key);
}

async function mintHash(key) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/generate_link`, { method: 'POST', headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ type: 'magiclink', email: SITE_AI_SYSTEM_IDENTITY }), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`one-time login HTTP ${r.status}`);
  const d = await r.json();
  const hash = d.hashed_token || d.properties?.hashed_token;
  if (!/^[a-fA-F0-9]{20,128}$/.test(String(hash || ''))) throw new Error('one-time login was not issued');
  return mask(hash);
}

async function withSession(fn) {
  const key = await serviceKey();
  const hash = await mintHash(key);
  const v = await fetch(`${SUPABASE_URL}/auth/v1/verify`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify({ type: 'magiclink', token_hash: hash }), signal: AbortSignal.timeout(30000) });
  if (!v.ok) throw new Error(`session verify HTTP ${v.status}`);
  const session = await v.json();
  const token = mask(session.access_token);
  if (!token) throw new Error('no session');
  try { return await fn(token); }
  finally { await fetch(`${SUPABASE_URL}/auth/v1/logout?scope=global`, { method: 'POST', headers: { apikey: key, authorization: `Bearer ${token}` } }).catch(() => null); }
}

async function call(token, route, site, body) {
  const r = await fetch(`${API}/${route}?subject_key=${encodeURIComponent(site)}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok && r.status !== 409) throw new Error(`${route} HTTP ${r.status} ${data.error || ''}`);
  return data;
}

export function judge(before = [], after = []) {
  const kinds = list => new Set(list.map(f => `${f.kind}:${f.where}`));
  const b = kinds(before); const a = kinds(after);
  const introduced = [...a].filter(k => !b.has(k));
  if (introduced.length) return { verdict: 'rollback', reason: `new findings after repair: ${introduced.slice(0, 5).join(', ')}` };
  if (after.length >= before.length) return { verdict: 'rollback', reason: 'repair did not reduce findings' };
  return { verdict: 'keep', reason: `findings ${before.length} -> ${after.length}` };
}

async function main() {
  const [cmd, a, b, c] = process.argv.slice(2);
  if (cmd === 'plan') { const f = await readJson(a); const plan = planLayoutRepair(f.findings || []); await fs.writeFile(b, JSON.stringify(plan)); console.log(JSON.stringify({ ops: plan.ops.length, central: plan.central.length })); return; }
  if (cmd === 'mint') { process.stdout.write(await mintHash(await serviceKey())); return; }
  if (cmd === 'repair') {
    const plan = await readJson(a);
    if (!plan.ops?.length) { await fs.writeFile(c, JSON.stringify({ changed: false })); console.log('no site-local repair'); return; }
    const result = await withSession(t => call(t, 'repair', b, { ops: plan.ops.map(({ why, ...op }) => op), reason: 'site AI self inspection repair' }));
    await fs.writeFile(c, JSON.stringify(result));
    console.log(JSON.stringify({ changed: result.changed, version: result.version, applied: (result.applied || []).length, refused: (result.refused || []).length }));
    return;
  }
  if (cmd === 'rollback') {
    const repair = await readJson(a);
    if (!repair.changed) { console.log('nothing to roll back'); return; }
    const result = await withSession(t => call(t, 'rollback', b, { toVersion: repair.previousVersion, reason: String(c || 'automatic rollback').slice(0, 280) }));
    console.log(JSON.stringify({ rolledBackTo: result.rolledBackTo, version: result.version }));
    return;
  }
  if (cmd === 'judge') { const before = await readJson(a); const after = await readJson(b); console.log(JSON.stringify(judge(before.findings || [], after.findings || []))); return; }
  throw new Error('usage: plan|mint|repair|rollback|judge');
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });
