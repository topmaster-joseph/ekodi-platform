// SITE-AI-FLEET-INSPECTION-001 (owner approval 2026-12-31): daily read-only self inspection for the EKODI sites.
//   grant  <site>                          -> job-scoped site_ai_auditor row for the system verifier (admin sites only)
//   revoke                                 -> removes every such row and proves zero remain
//   task   <site> <device> <id> <out.json> <admin|public> -> writes the browser task, or nothing when that scope is empty
//   merge  <out.json> <result.json...>     -> joins the receipts of both scopes for one device
// The verifier never receives an administrator role here. If the read-only role is missing the run stops.
import fs from 'node:fs/promises';
import { SITE_AI_SYSTEM_IDENTITY } from '../site-admin-layout.js';

const PROJECT_REF = 'renzehysxirjilvdxacv';
export const FLEET_GRANT_SOURCE = 'ekodi-site-ai-fleet-ephemeral';
export const FLEET_ROLE = 'site_ai_auditor';

export async function fleetConfig() {
  return JSON.parse(await fs.readFile(new URL('../config/site-ai-fleet-inspection.json', import.meta.url), 'utf8'));
}

export function fleetSite(config, id) {
  const site = Object.hasOwn(config.sites, id) ? config.sites[id] : null;
  if (!site) throw new Error('site is not in the approved fleet');
  if (site.admin.length && !/^[a-z0-9-]{2,60}$/.test(site.tenant)) throw new Error('admin inspection needs a tenant');
  return site;
}

// scope: 'admin' (signed in, read-only role) or 'public' (logged out). Kept apart so a busy public page never hides
// what the admin screens showed. Returns null when the site has no screen in that scope.
export function fleetTask(id, site, device, taskId, scope) {
  const actions = [];
  // ?direct=1: 마이페이지 탭으로 옮기지 않고 관리 화면 본체를 확인한다(SITE-CHROME-UNIFY-001).
  const adminPath = screen => `/${id}/admin/${screen}?direct=1`;
  const paths = scope === 'admin' ? site.admin.map(adminPath) : site.public;
  if (!paths.length) return null;
  paths.forEach((path, index) => {
    if (index) actions.push({ type: 'goto', path });
    if (scope === 'admin') {
      // The server-confirmed role is stamped on <html>; anything but the read-only role stops the run.
      actions.push({ type: 'waitFor', selector: `html[data-ekodi-tenant-role="${FLEET_ROLE}"]`, timeoutMs: 15000 });
      actions.push({ type: 'waitFor', selector: '#mainPanel > :not(.loading):not(.loading-shell)', timeoutMs: 15000 });
    }
    actions.push({ type: 'layoutAudit', label: scope === 'admin' ? site.admin[index] : `public-${index + 1}` });
  });
  return { taskId, deviceProfile: device, allowMutation: false, authenticated: scope === 'admin', timeoutMs: 120000, path: paths[0], actions };
}

export function grantSql(tenant) {
  if (!/^[a-z0-9-]{2,60}$/.test(tenant)) throw new Error('invalid tenant');
  return `insert into public.site_access_registry(email,site_key,tenant_id,role,status,source,note) select '${SITE_AI_SYSTEM_IDENTITY}',coalesce(nullif(t.settings->>'site_key',''),t.slug),t.id,'${FLEET_ROLE}'::public.app_role,'active','${FLEET_GRANT_SOURCE}','read-only site AI self inspection; auto-revoked' from public.tenants t where t.slug='${tenant}' and t.status='active' and t.settings->>'operating_model'='customer-site' on conflict (email,site_key,tenant_id,role) do update set status='active',source=excluded.source,note=excluded.note,updated_at=now() returning 1 as granted;`;
}
// Only the read-only role this lane created is removed; roles held for other checks are never touched.
export const REVOKE_SQL = `delete from public.site_access_registry where lower(email)='${SITE_AI_SYSTEM_IDENTITY}' and role::text='${FLEET_ROLE}'; select (select count(*) from public.site_access_registry where lower(email)='${SITE_AI_SYSTEM_IDENTITY}' and role::text='${FLEET_ROLE}')::int + (select count(*) from public.tenant_members m join auth.users u on u.id=m.user_id where lower(u.email)='${SITE_AI_SYSTEM_IDENTITY}' and m.role::text='${FLEET_ROLE}')::int as remaining;`;

async function query(sql) {
  const token = process.env.SUPABASE_MGMT_TOKEN;
  if (!token) throw new Error('protected Supabase credential unavailable');
  const r = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ query: sql }), signal: AbortSignal.timeout(30000) });
  if (r.status !== 201) throw new Error(`database query HTTP ${r.status}`);
  return r.json();
}

async function main() {
  const [cmd, id, device, taskId, out, scope] = process.argv.slice(2);
  if (cmd === 'merge') {
    const receipts = await Promise.all(process.argv.slice(4).map(async file => JSON.parse(await fs.readFile(file, 'utf8'))));
    await fs.writeFile(id, JSON.stringify({ results: receipts.flatMap(r => r.results || []) }));
    return;
  }
  if (cmd === 'revoke') {
    const rows = await query(REVOKE_SQL);
    if (rows?.[0]?.remaining !== 0) throw new Error('read-only role rows remain');
    console.log('Read-only site AI role revoked; 0 remain.');
    return;
  }
  const site = fleetSite(await fleetConfig(), id);
  if (cmd === 'grant') {
    if (!site.admin.length) { console.log(`${id}: public screens only, no role needed`); return; }
    const rows = await query(grantSql(site.tenant));
    if (rows.length !== 1) throw new Error(`read-only role matched ${rows.length} tenants`);
    console.log(`${id}: read-only ${FLEET_ROLE} granted for this job`);
    return;
  }
  if (cmd === 'task') { const task = fleetTask(id, site, device, taskId, scope); if (task) await fs.writeFile(out, JSON.stringify(task)); return; }
  throw new Error('usage: grant|revoke|task');
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });
