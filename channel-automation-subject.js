import siteLifecycleRegistry from './config/site-lifecycle-registry.json' with { type:'json' };

// CHANNEL-CENTER-UNIFIED-001 (2026-12-24 소유자 지시): 최고관리자는 등록된 모든 사이트의 채널관리를 같은 화면에서 관리한다.
// 고객 디렉터리(customer_tenants)에 행이 없는 등록 사이트(경영동문회 등)도 여기서 확인한다. 중지된 사이트는 열지 않는다.
const REGISTERED_SITES = new Map((siteLifecycleRegistry.existingWorkspaceSites || []).map(site => [String(site.id || '').toLowerCase(), site]));
const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
const DEFAULT_PUBLISHABLE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
// senior_pastor: owner-approved channel write for church tenants (2026-10-23).
const WRITE_ROLES = new Set(['tenant_admin','admin','workspace_admin','store_owner','hq_manager','client_admin','client_editor','marketing_manager','marketer','manager','owner','senior_pastor']);

function bearer(request) {
  const value = String(request.headers.get('authorization') || '');
  return value.toLowerCase().startsWith('bearer ') ? value.slice(7).trim() : '';
}

async function platformAdminActor(request, env, token) {
  if (!/^[a-f0-9]{64}$/i.test(String(token || '')) || !env?.CONTROL_API?.fetch) return null;
  try {
    const probe = new URL(request.url);
    probe.protocol = 'https:';
    probe.hostname = 'ekodi.kr';
    probe.pathname = '/api/session';
    probe.search = '';
    const response = await env.CONTROL_API.fetch(new Request(probe.toString(), {
      method:'GET',
      headers:{authorization:`Bearer ${token}`,accept:'application/json'},
      redirect:'manual',
    }));
    if (!response.ok) return null;
    const session = await response.json().catch(() => null);
    const email = String(session?.email || '').trim().toLowerCase();
    const role = String(session?.role || '').trim().toLowerCase();
    if (!session?.authenticated || !email || role !== 'super_admin') return null;
    return { id:`admin:${email}`, email, token, contexts:[], platformAdmin:true, adminRole:role };
  } catch {
    return null;
  }
}

function tenantKeyCandidates(value) {
  const key=clean(value,120).toLowerCase();
  const aliases={
    'ekodibiz':['ekodi-biz','ekodibiz'],
    'ekodi-biz':['ekodi-biz','ekodibiz'],
    'ekodichurch':['ekodi-church','ekodichurch'],
    'ekodi-church':['ekodi-church','ekodichurch'],
    'ekoditrade':['ekoditrade','ekodi-trade','ekodibiz-trade'],
    'ekodi-trade':['ekoditrade','ekodi-trade','ekodibiz-trade'],
    'ekodibiz-trade':['ekoditrade','ekodi-trade','ekodibiz-trade'],
    'ekodilab':['ekodi-lab','ekodilab'],
    'ekodi-lab':['ekodi-lab','ekodilab'],
    // 청계면상인회: 채널 subject 'cgma', 인증 문맥(Supabase) tenant slug 'cheonggye'. 역방향 별칭은 두지 않습니다(청계잇다와 구분).
    'cgma':['cgma','cheonggye'],
  };
  return [...new Set(aliases[key] || [key])].filter(Boolean);
}

function canonicalTenantKey(value) {
  return tenantKeyCandidates(value)[0] || clean(value,120).toLowerCase();
}

async function platformTenantSubject(env, key) {
  if (!env?.DB) return null;
  let known=false;
  for (const candidate of tenantKeyCandidates(key)) {
    const tenant=await env.DB.prepare('SELECT id,slug,name,status FROM customer_tenants WHERE slug=?').bind(candidate).first();
    if (tenant?.status === 'active') return tenant;
    if (tenant) known=true;
  }
  if (known) return null;
  const site=tenantKeyCandidates(key).map(candidate=>REGISTERED_SITES.get(candidate)).find(Boolean);
  return site ? { id:`site:${site.id}`, slug:String(site.id), name:String(site.name || site.label || site.id), status:'active' } : null;
}
async function supabaseJson(path, token, env, init = {}) {
  const key = String(env.SUPABASE_PUBLISHABLE_KEY || DEFAULT_PUBLISHABLE_KEY);
  const response = await fetch(`${SUPABASE_URL}${path}`, { ...init, headers:{apikey:key,authorization:`Bearer ${token}`,'content-type':'application/json',...(init.headers||{})}, cache:'no-store' });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(data?.message || data?.error || `SUPABASE_${response.status}`), { status:response.status });
  return data;
}

export async function channelAutomationActor(request, env) {
  const token = bearer(request);
  if (!token || token.length > 8192) return null;
  const platformAdmin=await platformAdminActor(request,env,token);
  if(platformAdmin)return platformAdmin;
  try {
    const [user, raw, central] = await Promise.all([
      supabaseJson('/auth/v1/user', token, env),
      supabaseJson('/rest/v1/rpc/current_site_activity_contexts', token, env, { method:'POST', body:'{}' }),
      supabaseJson('/rest/v1/rpc/is_platform_admin', token, env, { method:'POST', body:'{}' }).catch(() => false),
    ]);
    if (!user?.id || !user?.email || !user?.email_confirmed_at) return null;    const contexts = (Array.isArray(raw) ? raw : []).map(item => ({
      workspaceId:String(item?.tenant_id || ''),
      workspaceKey:String(item?.workspace_key || ''),
      workspaceSlug:String(item?.tenant || '').trim().toLowerCase(),
      workspaceName:String(item?.workspace_name || item?.tenant || ''),
      workspaceKind:String(item?.workspace_kind || 'organization'),
      authorizationRole:String(item?.authorization_role || ''),
      canManage:WRITE_ROLES.has(String(item?.authorization_role || '')),
    })).filter(item => item.workspaceId && item.workspaceSlug);
    return { id:String(user.id), email:String(user.email).trim().toLowerCase(), token, contexts, centralAdmin:central === true };
  } catch (error) {
    console.error('Channel Automation actor resolution', error?.message || error);
    return null;
  }
}

function clean(value, max = 100) { return String(value || '').trim().slice(0, max); }
function workspaceMatch(actor, key) {
  const value = clean(key, 120).toLowerCase();
  const candidates=new Set(tenantKeyCandidates(value));
  return actor.contexts.find(item => item.workspaceId.toLowerCase() === value || candidates.has(item.workspaceSlug) || item.workspaceKey.toLowerCase() === value) || null;
}

export async function resolveChannelAutomationSubject(env, actor, type, key) {
  const requested = String(type || 'person').trim().toLowerCase();
  if (requested === 'person') return { type:'person', key:actor.id, workspaceId:'', workspaceSlug:'', ownerType:'person', ownerKey:actor.id, role:actor.platformAdmin?'super_admin':'owner', writable:true };
  if (requested === 'workspace' || requested === 'tenant') {
    if(actor.platformAdmin&&actor.adminRole==='super_admin'){
      const tenant=await platformTenantSubject(env,key);
      if(!tenant)return null;
      const canonical=canonicalTenantKey(key||tenant.slug);
      return { type:'tenant', key:canonical, workspaceId:String(tenant.id), workspaceSlug:canonical, ownerType:'workspace', ownerKey:String(tenant.id), role:'super_admin', writable:true, workspaceKind:'organization', workspaceName:String(tenant.name||tenant.slug) };
    }
    const context = workspaceMatch(actor, key);
    // 사이트 마이페이지로 로그인한 최고관리자(is_platform_admin): 그 사이트 구성원이 아니어도 관리할 수 있다.
    if(actor.centralAdmin&&!context?.canManage){
      const tenant=await platformTenantSubject(env,key);
      if(!tenant)return null;
      const canonical=canonicalTenantKey(key||tenant.slug),workspaceId=context?.workspaceId||String(tenant.id);
      return { type:'tenant', key:canonical, workspaceId, workspaceSlug:canonical, ownerType:'workspace', ownerKey:workspaceId, role:'super_admin', writable:true, workspaceKind:'organization', workspaceName:String(tenant.name||tenant.slug) };
    }
    if (!context) return null;
    const canonical=canonicalTenantKey(key||context.workspaceSlug);
    return { type:'tenant', key:canonical, workspaceId:context.workspaceId, workspaceSlug:canonical, ownerType:'workspace', ownerKey:context.workspaceId, role:context.authorizationRole, writable:context.canManage, workspaceKind:context.workspaceKind, workspaceName:context.workspaceName };
  }
  if (requested !== 'store') return null;
  const storeId = clean(key, 100);
  if (!storeId || !env.DB) return null;
  const store = await env.DB.prepare('SELECT store_id,tenant_slug,status FROM marketing_store_workspaces WHERE store_id=?').bind(storeId).first();
  if (!store || store.status !== 'active' || !store.tenant_slug) return null;
  if(actor.platformAdmin&&actor.adminRole==='super_admin'){
    const tenant=await platformTenantSubject(env,store.tenant_slug);
    if(!tenant)return null;
    const canonical=canonicalTenantKey(store.tenant_slug||tenant.slug);
    return { type:'store', key:String(store.store_id), workspaceId:String(tenant.id), workspaceSlug:canonical, ownerType:'workspace', ownerKey:String(tenant.id), role:'super_admin', writable:true, workspaceKind:'organization', workspaceName:String(tenant.name||tenant.slug) };
  }
  const context = workspaceMatch(actor, store.tenant_slug);
  if (!context) return null;
  const canonical=canonicalTenantKey(store.tenant_slug||context.workspaceSlug);
  return { type:'store', key:String(store.store_id), workspaceId:context.workspaceId, workspaceSlug:canonical, ownerType:'workspace', ownerKey:context.workspaceId, role:context.authorizationRole, writable:context.canManage, workspaceKind:context.workspaceKind, workspaceName:context.workspaceName };
}
