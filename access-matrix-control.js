// EKODI-ACCESS-MATRIX-001: 최고관리자 「접근권한」 표 API (/api/control/access-matrix).
// 호출부(api-worker handleControl)가 세션을 확인하고, 여기서 최고관리자인지 다시 확인한다.
import { ACCESS_EVERYONE, ACCESS_ITEMS, ACCESS_MATRIX_POLICY, accessItemsForSite, canonicalAccessItem, canonicalAccessSite, normalizeAccessActions, readAccessRules } from './access-matrix-core.js';
import { tenantRoleCanManageAccess } from './tenant-access-authority.js';
import { siteAdminCatalog } from './site-chrome-runtime.js';

export const ACCESS_MATRIX_PREFIX = '/api/control/access-matrix';
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const MAX_RULES = 400;
const failure = (code, error, status = 400) => ({ status, body: { error, code } });
const parse = (value) => { try { const v = JSON.parse(value || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const keyOf = (r) => `${r.item}|${r.principal}`;
const sorted = (rules) => [...rules].sort((a, b) => keyOf(a).localeCompare(keyOf(b)));

export function cleanAccessRules(site, input) {
  if (!Array.isArray(input) || input.length > MAX_RULES) return null;
  const allowed = new Set(accessItemsForSite(site));
  const out = new Map();
  for (const raw of input) {
    const item = canonicalAccessItem(raw?.item);
    const principal = String(raw?.principal ?? '').trim().toLowerCase();
    if (!allowed.has(item) || !Array.isArray(raw?.actions)) return null;
    if (principal !== ACCESS_EVERYONE && !EMAIL.test(principal)) return null;
    if (raw.actions.some((a) => !ACCESS_ITEMS[item].actions.includes(a))) return null;
    const rule = { item, principal, actions: normalizeAccessActions(item, raw.actions) };
    if (out.has(keyOf(rule))) return null;
    // 관리자 전체에게 모두 허용 = 기본값이므로 저장하지 않는다.
    if (principal === ACCESS_EVERYONE && rule.actions.length === ACCESS_ITEMS[item].actions.length) continue;
    out.set(keyOf(rule), rule);
  }
  return sorted([...out.values()]);
}

async function activeTenants(env) {
  const rows = await env.DB.prepare("SELECT id,slug,name,status FROM customer_tenants WHERE status='active' ORDER BY id").all();
  return rows?.results || [];
}
function siteList(tenants) {
  const seen = new Set();
  return siteAdminCatalog({ tenants }).sites.flatMap((s) => {
    const site = canonicalAccessSite(s.subject);
    if (seen.has(site)) return [];
    seen.add(site);
    const menus = new Map();
    for (const g of s.groups) for (const i of g.items || []) if (!canonicalAccessItem(i.key) && !menus.has(i.key)) menus.set(i.key, { key: i.key, label: i.label });
    // 서버가 확인하는 메뉴는 작업공간 사이트에만 있다. 그 밖의 사이트는 현황만 보인다.
    const editable = s.kind === 'workspace' ? accessItemsForSite(site).map((key) => ({ key, label: ACCESS_ITEMS[key].label, note: ACCESS_ITEMS[key].note, actions: ACCESS_ITEMS[key].actions })) : [];
    return [{ site, label: s.label, kind: s.kind, items: editable, locked: [...menus.values()] }];
  });
}
async function revisionOf(env, site) {
  const row = await env.DB.prepare('SELECT MAX(id) AS id FROM access_matrix_audit WHERE site=?').bind(site).first();
  return Number(row?.id || 0);
}
async function siteDetail(env, site, tenants) {
  const ids = tenants.filter((t) => canonicalAccessSite(t.slug) === site).map((t) => t.id);
  const people = new Map();
  for (const id of ids) {
    const rows = await env.DB.prepare('SELECT email, role FROM customer_access_grants WHERE tenant_id=? AND enabled=1 ORDER BY email').bind(id).all();
    for (const r of rows?.results || []) if (tenantRoleCanManageAccess(r.role)) people.set(String(r.email).trim().toLowerCase(), String(r.role));
  }
  const history = await env.DB.prepare('SELECT id, action, actor, created_at FROM access_matrix_audit WHERE site=? ORDER BY id DESC LIMIT 10').bind(site).all();
  return { site, revision: await revisionOf(env, site), rules: sorted(await readAccessRules(env, site)), people: [...people].map(([email, role]) => ({ email, role })), history: history?.results || [] };
}
async function replaceRules(env, { site, rules, before, actor, action, revision }) {
  const now = new Date().toISOString();
  // 감사기록 id 가 개정번호다. 그 사이 다른 저장이 있었으면 기록이 들어가지 않고, 규칙 변경도 함께 무효가 된다.
  const token = crypto.randomUUID();
  const guard = 'EXISTS (SELECT 1 FROM access_matrix_audit WHERE site=? AND action=?)';
  const marker = `${action}:${token}`;
  const results = await env.DB.batch([
    env.DB.prepare('INSERT INTO access_matrix_audit (site,action,before_json,after_json,actor,created_at) SELECT ?,?,?,?,?,? WHERE COALESCE((SELECT MAX(id) FROM access_matrix_audit WHERE site=?),0)=?')
      .bind(site, marker, JSON.stringify(before), JSON.stringify(rules), actor, now, site, revision),
    env.DB.prepare(`DELETE FROM access_matrix_rules WHERE site=? AND ${guard}`).bind(site, site, marker),
    ...rules.map((r) => env.DB.prepare(`INSERT INTO access_matrix_rules (site,item,principal,actions,updated_by,updated_at) SELECT ?,?,?,?,?,? WHERE ${guard}`)
      .bind(site, r.item, r.principal, r.actions.join(','), actor, now, site, marker)),
    env.DB.prepare('UPDATE access_matrix_audit SET action=? WHERE site=? AND action=?').bind(action, site, marker),
  ]);
  return Number(results?.[0]?.meta?.changes || 0) === 1;
}

export async function handleAccessMatrix(request, env, session) {
  const url = new URL(request.url);
  if (url.pathname !== ACCESS_MATRIX_PREFIX && !url.pathname.startsWith(`${ACCESS_MATRIX_PREFIX}/`)) return null;
  if (String(session?.role || '') !== 'super_admin') return failure('SUPER_ADMIN_REQUIRED', '최고관리자 권한이 필요합니다.', 403);
  const parts = url.pathname.slice(ACCESS_MATRIX_PREFIX.length).split('/').filter(Boolean);
  const method = request.method;
  const tenants = await activeTenants(env);
  const sites = siteList(tenants);
  if (!parts.length) return method === 'GET' ? { status: 200, body: { policy: ACCESS_MATRIX_POLICY, sites } } : failure('METHOD_NOT_ALLOWED', '허용되지 않은 요청입니다.', 405);
  const target = sites.find((s) => s.site === canonicalAccessSite(parts[0]));
  if (!target) return failure('SITE_NOT_FOUND', '등록된 사이트가 아닙니다.', 404);
  const site = target.site;
  if (parts.length === 1 && method === 'GET') return { status: 200, body: await siteDetail(env, site, tenants) };
  const revert = parts.length === 2 && parts[1] === 'revert' && method === 'POST';
  if (!revert && !(parts.length === 1 && method === 'PUT')) return failure('NOT_FOUND', '요청한 기능이 없습니다.', 404);
  if (request.headers.get('origin') !== 'https://ekodi.kr') return failure('ORIGIN_FORBIDDEN', '허용되지 않은 요청 출처입니다.', 403);
  if (!target.items.length) return failure('SITE_NOT_ENFORCED', '이 사이트는 아직 표에서 바꿀 수 있는 메뉴가 없습니다.', 409);
  const body = await request.json().catch(() => null);
  if (!body || !Number.isInteger(body.revision)) return failure('BAD_REQUEST', '요청 형식을 확인해 주세요.');
  let rules;
  if (revert) {
    const last = await env.DB.prepare('SELECT id, before_json FROM access_matrix_audit WHERE site=? ORDER BY id DESC LIMIT 1').bind(site).first();
    if (!last) return failure('NOTHING_TO_REVERT', '되돌릴 변경이 없습니다.', 409);
    if (Number(last.id) !== body.revision) return failure('REVISION_CONFLICT', '다른 변경이 먼저 저장되었습니다. 새로고침 후 다시 해 주세요.', 409);
    rules = cleanAccessRules(site, parse(last.before_json));
  } else rules = cleanAccessRules(site, body.rules);
  if (!rules) return failure('INVALID_RULES', '권한 값이 올바르지 않습니다.');
  const saved = await replaceRules(env, { site, rules, before: sorted(await readAccessRules(env, site)), actor: String(session.email || '').toLowerCase(), action: revert ? 'revert' : 'save', revision: body.revision });
  if (!saved) return failure('REVISION_CONFLICT', '다른 변경이 먼저 저장되었습니다. 새로고침 후 다시 해 주세요.', 409);
  return { status: 200, body: { ok: true, ...(await siteDetail(env, site, tenants)) } };
}
