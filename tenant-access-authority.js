import authWorker from './auth-worker.js';
import { principalFromSupabaseRequest } from './ekodi-principal.js';
import { accessGrantExpired, accessGrantIsActive, accessRolePreset, effectiveAccessCapabilities, parseCapabilityList } from './access-governance.js';
import { accessActionForMethod, accessMatrixDecision } from './access-matrix-core.js';
import { TENANT_ADMIN_CAPABILITIES, TENANT_ADMIN_ROLE_CAPABILITIES, tenantAdminCapabilitiesForRole } from './tenant-admin-policy.js';

const normalize=value=>String(value||'').trim().toLowerCase();

export const SITE_RESPONSIBILITY_ROLES=Object.freeze([
  'super_admin','platform_admin','owner','store_owner','tenant_admin','workspace_admin','client_admin','senior_pastor',
]);

export const SITE_ASSIGNABLE_ROLES=Object.freeze([
  'admin','manager','marketer','accountant','staff','member','viewer',
  'marketing_manager','accounting_manager','hq_manager','client_editor','client_viewer',
  'external_vendor','external_developer','pastor','care_staff',
  'church_media','church_education','church_mission',
]);

const HIERARCHICAL_ADMIN_TENANTS=new Set(['cgma','cheonggye-local','cheonggye-pass']);
const ROLE_MANAGEMENT_RANK=Object.freeze({
  super_admin:1000,platform_admin:950,
  owner:900,store_owner:900,tenant_admin:900,workspace_admin:900,client_admin:900,senior_pastor:900,
  admin:800,
  hq_manager:700,manager:700,
  marketing_manager:600,accounting_manager:600,pastor:600,
  marketer:500,accountant:500,staff:500,care_staff:500,client_editor:500,
  church_media:500,church_education:500,church_mission:500,
  external_vendor:400,external_developer:400,
  viewer:300,client_viewer:300,
  member:200,
});
const roleManagementRank=role=>ROLE_MANAGEMENT_RANK[normalize(role)]||0;
const usesHierarchicalAdminPolicy=authority=>HIERARCHICAL_ADMIN_TENANTS.has(normalize(authority?.tenantSlug));

export function accessGrantAssignableRoles(authority,target={}){
  if(!authority?.ok)return Object.freeze([]);
  if(authority.scope==='platform')return Object.freeze(['owner',...SITE_ASSIGNABLE_ROLES]);
  if(!usesHierarchicalAdminPolicy(authority))return Object.freeze([...SITE_ASSIGNABLE_ROLES]);
  const targetEmail=normalize(target.email);
  const targetRole=normalize(target.role);
  if(targetEmail&&targetEmail===normalize(authority.email))return Object.freeze([]);
  if(targetRole&&SITE_RESPONSIBILITY_ROLES.includes(targetRole))return Object.freeze([]);
  const actorRank=roleManagementRank(authority.role);
  if(targetRole&&actorRank<=roleManagementRank(targetRole))return Object.freeze([]);
  return Object.freeze(SITE_ASSIGNABLE_ROLES.filter(role=>actorRank>roleManagementRank(role)));
}

export function tenantRoleCanManageAccess(role){
  const allowed=TENANT_ADMIN_ROLE_CAPABILITIES[normalize(role)]||[];
  return allowed.includes('*')||allowed.includes(TENANT_ADMIN_CAPABILITIES.access);
}

export function tenantGrantCapabilityProjection(grant={}){
  const roleCapabilities=tenantAdminCapabilitiesForRole(grant?.role);
  const explicitCapabilities=effectiveAccessCapabilities(grant);
  const denied=new Set([
    ...(accessRolePreset(grant?.role)?.denied||[]),
    ...parseCapabilityList(grant?.denied_capabilities_json??grant?.deniedCapabilities),
  ]);
  const wildcard=roleCapabilities.includes('*');
  const combined=[...new Set([...roleCapabilities.filter(item=>item!=='*'),...explicitCapabilities])];
  return Object.freeze({
    mode:wildcard?'all_except_denied':'listed',
    effectiveCapabilities:wildcard?Object.freeze(['*']):Object.freeze(combined.filter(capability=>!denied.has(capability)).sort()),
    deniedCapabilities:Object.freeze([...denied].sort()),
  });
}

export function tenantGrantCapabilityDecision(grant={},capability='',now=new Date()){
  const target=normalize(capability);
  if(!target)return Object.freeze({allowed:false,capability:'',reason:'CAPABILITY_REQUIRED'});
  if(!grant)return Object.freeze({allowed:false,capability:target,reason:'GRANT_NOT_FOUND'});
  if(Number(grant.enabled)!==1)return Object.freeze({allowed:false,capability:target,reason:'GRANT_DISABLED'});
  if(accessGrantExpired(grant,now))return Object.freeze({allowed:false,capability:target,reason:'GRANT_EXPIRED'});
  if(!accessGrantIsActive(grant,now))return Object.freeze({allowed:false,capability:target,reason:'GRANT_INACTIVE'});

  const projection=tenantGrantCapabilityProjection(grant);
  if(projection.deniedCapabilities.includes(target)){
    return Object.freeze({allowed:false,capability:target,reason:'EXPLICIT_DENY'});
  }
  if(projection.mode==='all_except_denied'){
    return Object.freeze({allowed:true,capability:target,reason:'ROLE_WILDCARD'});
  }
  const roleCapabilities=tenantAdminCapabilitiesForRole(grant?.role);
  if(roleCapabilities.includes(target)){
    return Object.freeze({allowed:true,capability:target,reason:'ROLE_ALLOW'});
  }
  if(effectiveAccessCapabilities(grant).includes(target)){
    return Object.freeze({allowed:true,capability:target,reason:'EXPLICIT_ALLOW'});
  }
  return Object.freeze({allowed:false,capability:target,reason:'NOT_GRANTED'});
}

// SITE-ADMIN-AUTHORITY-UNIFY-001 (owner approval 2026-12-09): site administrators are registered in the
// central login server (Supabase site_access_registry, the list the admin screens use) and, for some sites,
// in this D1 customer_access_grants table. A person registered only centrally could open the admin screens
// but was refused by 문서함·전자문서·행사 관리 ("권한이 없습니다"). When D1 has no managing grant, the
// central registry now also counts — read with the person's own login token through the same allowlisted
// read the admin screens use (current_site_activity_contexts), never with a service key.
const CENTRAL_SITE_URL='https://renzehysxirjilvdxacv.supabase.co';
const CENTRAL_SITE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
export const CENTRAL_SITE_ADMIN_ROLES=Object.freeze(['tenant_admin','owner','store_owner','workspace_admin','client_admin','senior_pastor']);
// workspace path slug → central site key, where the two names differ
export const WORKSPACE_CENTRAL_SITE=Object.freeze({ekodichurch:'church',ekodimission:'mission',cgma:'cgma',cheonggye:'cgma'});
export function centralSiteAdminRole(contexts,slug){
  const target=normalize(slug);
  if(!target||!Array.isArray(contexts))return '';
  const siteKey=WORKSPACE_CENTRAL_SITE[target]||target;
  for(const ctx of contexts){
    if(!ctx||typeof ctx!=='object')continue;
    const sameSite=normalize(ctx.site)===siteKey||normalize(ctx.tenant)===target;
    const role=normalize(ctx.authorization_role);
    if(sameSite&&CENTRAL_SITE_ADMIN_ROLES.includes(role))return role;
  }
  return '';
}
// COMMON-SITE-DOC-ACCESS-001 (owner approval 2026-12-31): 에코디 동행·투자는 고객 테넌트(D1) 없이 중앙 명단으로만
// 관리자를 등록한다. 이 두 사이트의 전자문서·문서함에 한해 중앙 명단의 관리자 역할을 인정한다. 다른 사이트·다른 기능은 그대로 거절한다.
export const CENTRAL_ONLY_DOCUMENT_SITES=Object.freeze(['singles','invest']);
export const CENTRAL_ONLY_DOCUMENT_ITEMS=Object.freeze(['edocs','documents']);
async function centralSiteContexts(request,fetcher=fetch){
  const auth=String(request.headers.get('authorization')||'');
  const token=auth.toLowerCase().startsWith('bearer ')?auth.slice(7).trim():'';
  if(!token||token.length>8192)return [];
  const response=await fetcher(`${CENTRAL_SITE_URL}/rest/v1/rpc/current_site_activity_contexts`,{
    method:'POST',headers:{apikey:CENTRAL_SITE_KEY,authorization:`Bearer ${token}`,'content-type':'application/json'},
    body:'{}',signal:AbortSignal.timeout(8000),
  }).catch(()=>null);
  if(!response?.ok)return [];
  const data=await response.json().catch(()=>null);
  return Array.isArray(data)?data:[];
}

async function adminSession(request,env){
  const url=new URL(request.url);
  url.pathname='/api/session';
  url.search='';
  const response=await authWorker.fetch(new Request(url.toString(),{method:'GET',headers:request.headers}),env);
  if(!response.ok)return null;
  const session=await response.json().catch(()=>null);
  return session?.authenticated&&session?.email?session:null;
}

async function platformSuperAdminRow(env,email){
  const target=normalize(email);
  if(!env?.DB?.prepare||!target)return null;
  // A legacy admins.role alone is not authority: the same email must still hold an
  // active super_admin row on the Google administrator allowlist. Disabling or
  // removing that row therefore revokes platform scope here too (fail closed).
  const row=await env.DB.prepare("SELECT a.role FROM admins a JOIN admin_google_accounts g ON lower(trim(g.email))=lower(trim(a.email)) WHERE lower(trim(a.email))=? AND a.role='super_admin' AND g.role='super_admin' AND g.status='active' LIMIT 1")
    .bind(target).first().catch(()=>null);
  return normalize(row?.role)==='super_admin'?row:null;
}

async function tenantRow(env,slug){
  if(!env?.DB||!slug)return null;
  return env.DB.prepare('SELECT id, slug, name, domain, status FROM customer_tenants WHERE slug = ?')
    .bind(slug).first();
}

// EKODI-ACCESS-MATRIX-001: 호출부가 accessItem(문서함·전자문서 등)을 넘기면 접근권한 표를 이어서 확인한다.
// 최고관리자(scope platform)는 언제나 통과한다.
export async function resolveTenantAccessAuthority(request,env,options={}){
  const authority=await resolveRoleAuthority(request,env,options);
  if(!options.accessItem||!authority.ok||authority.scope==='platform')return authority;
  const decision=await accessMatrixDecision(env,{site:options.tenantSlug,item:options.accessItem,
    action:options.accessAction||accessActionForMethod(request.method),email:authority.email});
  return decision.allowed?authority:Object.freeze({ok:false,status:decision.status,code:decision.code});
}

async function resolveRoleAuthority(request,env,{tenantSlug='',accessItem='',fetchCentral=centralSiteContexts}={}){
  const session=await adminSession(request,env);
  if(session?.role==='super_admin'){
    return Object.freeze({
      ok:true,scope:'platform',email:normalize(session.email),role:'super_admin',
      tenantSlug:normalize(tenantSlug),tenantId:null,canManageAllTenants:true,
    });
  }

  const principal=await principalFromSupabaseRequest(request);
  if(!principal?.email)return Object.freeze({ok:false,status:401,code:'ACCESS_AUTH_REQUIRED'});

  // A verified Google principal registered as platform super_admin keeps platform authority
  // on site-local admin pages that authenticate through the central Supabase session.
  const platformAdmin=await platformSuperAdminRow(env,principal.email);
  if(platformAdmin){
    return Object.freeze({
      ok:true,scope:'platform',email:normalize(principal.email),role:'super_admin',
      tenantSlug:normalize(tenantSlug),tenantId:null,canManageAllTenants:true,
    });
  }

  const slug=normalize(tenantSlug);
  if(!slug)return Object.freeze({ok:false,status:403,code:'TENANT_CONTEXT_REQUIRED'});

  const tenant=await tenantRow(env,slug);
  if(!tenant&&CENTRAL_ONLY_DOCUMENT_SITES.includes(slug)&&CENTRAL_ONLY_DOCUMENT_ITEMS.includes(accessItem)){
    const centralRole=centralSiteAdminRole(await fetchCentral(request),slug);
    if(!centralRole)return Object.freeze({ok:false,status:403,code:'TENANT_ACCESS_MANAGE_FORBIDDEN'});
    return Object.freeze({
      ok:true,scope:'tenant',email:normalize(principal.email),role:centralRole,
      tenantSlug:slug,tenantId:null,canManageAllTenants:false,source:'central-site-access',
    });
  }
  if(!tenant||tenant.status!=='active')return Object.freeze({ok:false,status:404,code:'TENANT_NOT_FOUND'});

  const parentSlug=slug==='cheonggye-pass'?'cheonggye-local':'';
  if(parentSlug){
    const parent=await tenantRow(env,parentSlug);
    if(parent?.status==='active'){
      const parentGrant=await env.DB.prepare(`SELECT role, enabled, principal_type, github_username,
          capabilities_json, denied_capabilities_json, expires_at
        FROM customer_access_grants
        WHERE tenant_id = ? AND lower(trim(email)) = ?`)
        .bind(parent.id,normalize(principal.email)).first();
      if(accessGrantIsActive(parentGrant)&&tenantRoleCanManageAccess(parentGrant.role)){
        return Object.freeze({
          ok:true,scope:'tenant-delegated',email:normalize(principal.email),role:normalize(parentGrant.role),
          tenantSlug:tenant.slug,tenantId:Number(tenant.id),canManageAllTenants:false,parentTenantSlug:parent.slug,
        });
      }
    }
  }

  const grant=await env.DB.prepare(`SELECT role, enabled, principal_type, github_username,
      capabilities_json, denied_capabilities_json, expires_at, last_verified_at
    FROM customer_access_grants
    WHERE tenant_id = ? AND lower(trim(email)) = ?`)
    .bind(tenant.id,normalize(principal.email)).first();

  if(!accessGrantIsActive(grant)||!tenantRoleCanManageAccess(grant.role)){
    // An explicitly disabled or expired D1 grant stays a refusal; only a missing/non-managing one may
    // fall back to the central registry.
    const explicitlyBlocked=grant&&(Number(grant.enabled)===0||accessGrantExpired(grant));
    if(!explicitlyBlocked){
      const centralRole=centralSiteAdminRole(await fetchCentral(request),slug);
      if(centralRole){
        return Object.freeze({
          ok:true,scope:'tenant',email:normalize(principal.email),role:centralRole,
          tenantSlug:tenant.slug,tenantId:Number(tenant.id),canManageAllTenants:false,source:'central-site-access',
        });
      }
    }
    return Object.freeze({ok:false,status:403,code:'TENANT_ACCESS_MANAGE_FORBIDDEN'});
  }

  // 통합로그인으로 확인된 첫 사용을 기록한다. 이 값이 비어 있으면 명단에 계속 「인증 대기」로 보인다(2026-12-28).
  if(grant.last_verified_at===null){
    try{await env.DB.prepare('UPDATE customer_access_grants SET last_verified_at=? WHERE tenant_id=? AND lower(trim(email))=? AND last_verified_at IS NULL')
      .bind(new Date().toISOString(),tenant.id,normalize(principal.email)).run();}catch{/* 표시용 기록이므로 권한 판정을 막지 않는다 */}
  }

  return Object.freeze({
    ok:true,scope:'tenant',email:normalize(principal.email),role:normalize(grant.role),
    tenantSlug:tenant.slug,tenantId:Number(tenant.id),canManageAllTenants:false,
  });
}

export function accessGrantManagementDecision(authority,target={},next={}){
  if(!authority?.ok)return Object.freeze({ok:false,code:'ACCESS_AUTH_REQUIRED'});
  if(authority.scope==='platform')return Object.freeze({ok:true});

  const targetEmail=normalize(target.email);
  const targetRole=normalize(target.role);
  const nextRole=normalize(next.role||targetRole);

  if(targetEmail&&targetEmail===normalize(authority.email)){
    return Object.freeze({ok:false,code:'ACCESS_SELF_MUTATION_FORBIDDEN'});
  }
  if(targetRole&&SITE_RESPONSIBILITY_ROLES.includes(targetRole)){
    return Object.freeze({ok:false,code:'ACCESS_RESPONSIBILITY_ROLE_PROTECTED'});
  }
  if(nextRole&&SITE_RESPONSIBILITY_ROLES.includes(nextRole)){
    return Object.freeze({ok:false,code:'ACCESS_RESPONSIBILITY_ROLE_ASSIGN_FORBIDDEN'});
  }
  if(nextRole&&!SITE_ASSIGNABLE_ROLES.includes(nextRole)){
    return Object.freeze({ok:false,code:'ACCESS_ROLE_ASSIGN_FORBIDDEN'});
  }
  if(usesHierarchicalAdminPolicy(authority)){
    const actorRank=roleManagementRank(authority.role);
    if(targetRole&&actorRank<=roleManagementRank(targetRole)){
      return Object.freeze({ok:false,code:'ACCESS_PEER_OR_HIGHER_ROLE_PROTECTED'});
    }
    if(nextRole&&actorRank<=roleManagementRank(nextRole)){
      return Object.freeze({ok:false,code:'ACCESS_ROLE_LEVEL_TOO_HIGH'});
    }
  }
  return Object.freeze({ok:true});
}

export function accessGrantManageable(authority,target={}){
  return accessGrantManagementDecision(authority,target,{role:target.role}).ok;
}
