import { isReservedPlatformRoot, platformRouteRegistrySnapshot } from './platform-route-registry.js';
import { isForbiddenAdminAggregationPath } from './admin-address-policy.js';
import { isCommonSiteAdminPath } from './common-site-admin.js';

const WORKSPACE_SLUG=/^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/;
const SITE_OWNED_ADMIN_ROOTS=new Set(['ekodimall','ekodimission','mission']);
export const RESERVED_WORKSPACE_SLUGS=new Set(platformRouteRegistrySnapshot().reserved);

export const PUBLIC_USER_ACCESS_CONTRACT=Object.freeze({
  policyId:'PUBLIC-USER-SURFACE-001',
  interactionPolicyId:'PUBLIC-INTERACTION-001',
  publicSurfaceDefault:'guest-open',
  safePublicActionClasses:Object.freeze([
    'event-application',
    'public-reservation-request',
    'public-inquiry',
    'public-feedback',
    'public-opinion',
    'public-interest-registration',
  ]),
  protectedActionClasses:Object.freeze([
    'private-write',
    'restricted-application',
    'payment',
    'upload',
    'operator',
    'admin',
    'privilege-changing-action',
    'account-security',
  ]),
  serviceLocalOverrideAllowed:false,
});

const SAFE_PUBLIC_ACTIONS=new Set(PUBLIC_USER_ACCESS_CONTRACT.safePublicActionClasses);
const PROTECTED_ACTIONS=new Set(PUBLIC_USER_ACCESS_CONTRACT.protectedActionClasses);

export function publicUserAccessDecision({
  surface='public',
  actionClass='read',
  explicitlyPublic=false,
  explicitPrivate=false,
}={}){
  const normalizedSurface=String(surface||'public').trim().toLowerCase();
  const normalizedAction=String(actionClass||'read').trim().toLowerCase();
  if(explicitPrivate||normalizedSurface==='admin'||normalizedSurface==='operator'||normalizedSurface==='private')return 'auth-required';
  if(normalizedAction==='read')return 'guest-open';
  if(PROTECTED_ACTIONS.has(normalizedAction))return 'auth-required';
  if(explicitlyPublic&&SAFE_PUBLIC_ACTIONS.has(normalizedAction))return 'guest-open';
  return 'auth-required';
}


export function normalizeWorkspaceSlug(value){
  return String(value||'').trim().toLowerCase();
}

export function isWorkspaceSlug(value){
  const slug=normalizeWorkspaceSlug(value);
  return WORKSPACE_SLUG.test(slug)&&!isReservedPlatformRoot(slug);
}

function publicPathSegments(pathname){
  const path=String(pathname||'');
  if(!path.startsWith('/')||path.includes('//'))return null;
  const trimmed=path.replace(/^\/+|\/+$/g,'');
  if(!trimmed)return [];
  const segments=trimmed.split('/');
  if(segments.some(part=>!part||part==='.'||part==='..'))return null;
  return segments;
}
export function workspaceRouteFromPublicPath(pathname){
  const segments=publicPathSegments(pathname);
  if(!segments?.length||!isWorkspaceSlug(segments[0]))return null;
  // 청계잇다의 공개 주소는 /cgconnect 이고 작업공간 식별자는 cheonggye 그대로다(2026-12-29).
  const slug=({cgconnect:'cheonggye'})[normalizeWorkspaceSlug(segments[0])]||normalizeWorkspaceSlug(segments[0]);
  const serviceSegments=segments.slice(1);
  const legacyAdmin=serviceSegments.some(part=>part.toLowerCase()==='admin');
  return Object.freeze({
    routeKind:legacyAdmin?'legacy-admin':'workspace',
    slug,
    service:serviceSegments[0]||null,
    servicePath:serviceSegments.join('/'),
    serviceSegments:Object.freeze([...serviceSegments]),
    public:!legacyAdmin,
    locatorOnly:true,
  });
}

export function workspaceSlugFromPublicPath(pathname){
  return workspaceRouteFromPublicPath(pathname)?.slug||null;
}

export function workspaceServiceFromPublicPath(pathname){
  const route=workspaceRouteFromPublicPath(pathname);
  return route?.public?route.service:null;
}
export function isPublicWorkspacePath(pathname){
  if(String(pathname||'')==='/deployment-probe')return true;
  return workspaceRouteFromPublicPath(pathname)?.public===true;
}

export function isPublicWorkspaceRootPath(pathname){
  const route=workspaceRouteFromPublicPath(pathname);
  return Boolean(route?.public&&!route.service);
}

export async function resolveWorkspaceRoute(pathname,resolveBySlug){
  const locator=workspaceRouteFromPublicPath(pathname);
  if(!locator?.public)return locator;
  if(typeof resolveBySlug!=='function')return Object.freeze({...locator,routeKind:'unresolved',workspaceId:null,identityResolved:false});
  const resolved=await resolveBySlug(locator.slug);
  const workspaceId=String(resolved?.workspace_id||resolved?.workspaceId||'').trim();
  if(!workspaceId)return Object.freeze({...locator,routeKind:'unresolved',workspaceId:null,identityResolved:false});
  return Object.freeze({...locator,routeKind:'workspace',workspaceId,identityResolved:true});
}

export function isWorkspaceAdminPathShape(pathname){
  const path=String(pathname||'');
  if(isForbiddenAdminAggregationPath(path))return false;
  if(isCommonSiteAdminPath(path))return true;
  const match=/^\/([^/]+)\/(?:admin(?:\/[^/]+)*|[^/]+\/admin(?:\/[^/]+)*)\/?$/i.exec(path);
  if(match){const root=normalizeWorkspaceSlug(match[1]);if(isWorkspaceSlug(root)||SITE_OWNED_ADMIN_ROOTS.has(root))return true;}
  return false;
}
