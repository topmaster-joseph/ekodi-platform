import { COMMON_SITE_ADMIN_PATHS, COMMON_SITE_LABELS } from './common-site-admin.js';
import { handleSiteAdminLayout } from './site-admin-layout.js';
import { withAiHistoryMenu } from './site-ai-history-page.js';
import { ensureSiteAiGovernanceSchema, recordSiteAiActivity } from './site-ai-change-governance.js';
import { siteChromeDefaults } from './config/site-chrome-defaults.js';
import { tenantAdminCan, TENANT_ADMIN_CAPABILITIES } from './tenant-admin-policy.js';
import { applyAccessToMenu, readAccessRules } from './access-matrix-core.js';
import { minutesEnabledSites, minutesSite, withMinutesMenu } from './workspace-minutes-core.js';
import { withLiveMenu, withGrowthMenu } from './site-live-menu.js';
import { layoutSiteAdminHub } from './site-admin-hub-layout.js';
import { siteMemberMenu, siteMemberSubject, siteAdminHubMenu, siteAdminHubPath, siteMyPageUrl, siteRoleLabel, siteAdminHubMenuForSite, platformAdminMyMenu, siteHasMyPage, siteParticipation, siteMemberSpace, SITE_MEMBER_MENUS, SITE_MYPAGE_VERSION, praiseService, withPraiseMenu } from './site-member-menu.js';

const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const SUPABASE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const MANAGE_ROLES=new Set(['store_owner','hq_manager','client_admin','manager','owner','tenant_admin','workspace_admin','senior_pastor']);
// 사이트 관리 권한은 플랫폼 공통 정책(tenant-admin-policy: tenant.site.manage)을 따릅니다. 예: 'admin' 역할은 전체 권한.
export function roleCanManageSite(role){const key=String(role||'').trim().toLowerCase();return MANAGE_ROLES.has(key)||tenantAdminCan(key,TENANT_ADMIN_CAPABILITIES.site);}
const SUBJECT_ALIASES=Object.freeze({
  ekodibiz:'ekodi-biz',
  ekodichurch:'ekodi-church',
  ekodilab:'ekodi-lab',
  cheonggye:'cgma',
  'cheonggye-merchants':'cgma',
  'cheonggye-merchant-association':'cgma',
  yogurtpurple:'yogurt',
});
const CANONICAL_PATHS=Object.freeze({
  'ekodi-biz':'/ekodibiz',
  'ekodi-church':'/ekodichurch',
  'ekodi-lab':'/ekodilab',
  'ekodi-trade':'/ekodibiz/trade',
  'ekodi-cafe':'/cafe',
  cgma:'/cgma',
});
// SITE-CHROME-UNIFY-002: 카페의 공개 주소는 /cafe, 관리 화면은 /ekodicafe/admin 이다. 공개 주소에 /admin 을 붙이면 열리지 않던 문제.
const tenantAdminRoot=slug=>canonicalSiteSubject(slug)==='ekodi-cafe'?'/ekodicafe/admin':`${canonicalPath(slug)}/admin`;
// ADMIN-SITE-SCOPED-001 (owner 2026-12-12): every site is managed inside that site at /{site}/admin.
// Service sites that are not workspace tenants still have their own site admin; the shared header
// must offer 사이트관리 there too. Paths verified live on 2026-12-12 (200 site-admin pages, or the
// site's own staff desk). SITE-ADMIN-SERVICE-PAGES-001 (2026-12-25): invest, ekodipay, books and edu
// now serve their own /{site}/admin page (service-site-admin.js) instead of redirecting to the platform /admin.
export const SERVICE_SITE_ADMIN_PATHS=Object.freeze({
  gongbang:'/gongbang/admin',insurance:'/insurance/admin',singles:'/singles/admin',seonammedi:'/seonammedi/admin',
  live:'/live/admin',work:'/work/admin',mail:'/mail/admin',volunteer:'/volunteer/admin',cgpass:'/cgpass/admin',
  cheonggyepass:'/cgpass/admin','ai-agency':'/ai-agency/admin',ekodimall:'/ekodimall/admin',mall:'/ekodimall/admin',
  funding:'/funding/admin',homepage:'/homepage/admin',hammu:'/hammu/admin',sosik:'/sosik/admin',qtin:'/qtin/admin',
  publishing:'/publishing/admin',ekodimission:'/ekodimission/admin',mission:'/mission/admin','business-coop':'/business-coop/admin',
  bnslove:'/bnslove/admin',guro:'/guro/admin',print:'/print/admin','cheonggye-local':'/cgconnect/admin',mnubiz:'/mnubiz/admin',jubilee:'/jubilee/admin',open:'/open/admin',cmpmyi:'/cmpmyi/admin',
  bbqcg:'/bbqcg/admin',jadam:'/jadam/admin',pizzamaru:'/pizzamaru/admin',yogurt:'/yogurt/admin',
  invest:'/invest/admin',ekodipay:'/ekodipay/admin',books:'/books/admin',edu:'/edu/admin',
  ...COMMON_SITE_ADMIN_PATHS,
});
const clean=(value,max=240)=>String(value??'').trim().slice(0,max);
const nowIso=()=>new Date().toISOString();
function parse(value,fallback={}){try{return JSON.parse(value||'')}catch{return fallback}}
export function canonicalSiteSubject(value=''){
  const raw=clean(value,80).toLowerCase();
  return SUBJECT_ALIASES[raw]||raw;
}
function canonicalPath(slug=''){
  const key=canonicalSiteSubject(slug);
  return CANONICAL_PATHS[key]||`/${key}`;
}
function canonicalUrl(slug=''){return `https://ekodi.kr${canonicalPath(slug)}`}
function siteName(tenant){return canonicalSiteSubject(tenant?.slug)==='cgma'?'청계면상인회':clean(tenant?.name,160)||canonicalSiteSubject(tenant?.slug)}
function siteAbbreviation(tenant){return canonicalSiteSubject(tenant?.slug)==='cgma'?'CGMA':''}
function safeHref(value,{mail=false}={}){
  const raw=clean(value,2048);if(!raw)return'';
  if(raw.startsWith('/')&&!raw.startsWith('//'))return raw;
  try{const url=new URL(raw);if(['https:','http:'].includes(url.protocol))return url.href;if(mail&&url.protocol==='mailto:')return raw}catch{}
  return'';
}
// 체크박스는 'true'/'false' 문자열로도, JSON은 불리언으로도 온다. 둘만 받고
// 나머지는 기본값으로 떨어뜨린다 — 빈 문자열이나 null 이 조용히 '끔'이 되면
// 설정을 저장할 때마다 메뉴가 사라진다.
function bool(value,fallback){
  if(value===true||value==='true'||value===1||value==='1')return true;
  if(value===false||value==='false'||value===0||value==='0')return false;
  return fallback;
}
function normalizeHeader(value,tenant){
  const defaults=siteChromeDefaults(siteName(tenant),canonicalUrl(tenant.slug)).header;
  const input=value&&typeof value==='object'?value:{};
  return {
    siteName:clean(input.siteName,120)||defaults.siteName,
    tagline:clean(input.tagline,180),
    homeLabel:clean(input.homeLabel,40)||defaults.homeLabel,
    homeUrl:safeHref(input.homeUrl)||defaults.homeUrl,
    accountingNotice:bool(input.accountingNotice,defaults.accountingNotice),
  };
}
function normalizeFooter(value,tenant){
  const defaults=siteChromeDefaults(siteName(tenant),canonicalUrl(tenant.slug)).footer;
  const input=value&&typeof value==='object'?value:{};
  const operator=input.operator&&typeof input.operator==='object'?input.operator:{};
  const contact=input.contact&&typeof input.contact==='object'?input.contact:{};
  const links=Array.isArray(input.legalLinks)?input.legalLinks:defaults.legalLinks;
  const legalLinks=links.slice(0,8).map(item=>({
    label:clean(item?.label,60),
    href:safeHref(item?.href,{mail:true}),
    i18n:clean(item?.i18n,40),
  })).filter(item=>item.label&&item.href);
  const email=clean(contact.email,160)||defaults.contact.email;
  return {
    brand:clean(input.brand,120)||defaults.brand,
    operator:{
      name:clean(operator.name,120)||defaults.operator.name,
      representativeLabel:clean(operator.representativeLabel,40)||defaults.operator.representativeLabel,
      representative:clean(operator.representative,80)||defaults.operator.representative,
      registrationLabel:clean(operator.registrationLabel,60)||defaults.operator.registrationLabel,
      businessRegistrationNumber:clean(operator.businessRegistrationNumber,40)||defaults.operator.businessRegistrationNumber,
    },
    contact:{
      address:clean(contact.address,240)||defaults.contact.address,
      email,
      emailHref:safeHref(contact.emailHref,{mail:true})||`mailto:${email}`,
    },
    legalLinks:legalLinks.length?legalLinks:defaults.legalLinks.map(item=>({...item})),
    // Copyright attribution is platform-owned and not editable per tenant.
    copyright:defaults.copyright,
    precedenceNotice:clean(input.precedenceNotice,300)||defaults.precedenceNotice,
    ariaLabel:clean(input.ariaLabel,100)||defaults.ariaLabel,
  };
}
function normalizeChrome(input,tenant){
  const value=input&&typeof input==='object'?input:{};
  return {version:1,header:normalizeHeader(value.header,tenant),footer:normalizeFooter(value.footer,tenant)};
}
function responseHeaders(cache='no-store'){return {'content-type':'application/json; charset=utf-8','cache-control':cache,'access-control-allow-origin':'*','access-control-allow-methods':'GET,PUT,OPTIONS','access-control-allow-headers':'content-type,authorization','x-content-type-options':'nosniff'}}
function json(data,status=200,cache='no-store'){return new Response(JSON.stringify(data),{status,headers:responseHeaders(cache)})}
async function tenantForSubject(env,subjectKey){
  const key=canonicalSiteSubject(subjectKey);if(!key)return null;
  return env.DB.prepare('SELECT id,slug,name,domain,status FROM customer_tenants WHERE slug=? LIMIT 1').bind(key).first();
}
async function settingRow(env,tenantId){return env.DB.prepare('SELECT header_json,footer_json,version,updated_by,updated_at FROM site_chrome_settings WHERE tenant_id=?').bind(tenantId).first()}
function projection(tenant,row){
  const saved={header:parse(row?.header_json,{}),footer:parse(row?.footer_json,{})};
  const chrome=normalizeChrome(saved,tenant);
  return {
    version:Number(row?.version||chrome.version||1),
    subjectKey:canonicalSiteSubject(tenant.slug),
    siteName:siteName(tenant),
    abbreviation:siteAbbreviation(tenant),
    canonicalPath:canonicalPath(tenant.slug),
    canonicalUrl:canonicalUrl(tenant.slug),
    publicDomain:clean(tenant.domain,255),
    header:chrome.header,
    footer:chrome.footer,
    source:row?'site':'default',
    updatedAt:row?.updated_at||null,
    updatedBy:row?.updated_by||null,
  };
}
export async function readSiteChromeSettings(env,subjectKey){
  const tenant=await tenantForSubject(env,subjectKey);if(!tenant||tenant.status!=='active')return null;
  return projection(tenant,await settingRow(env,tenant.id));
}
export async function listSiteChromeSettings(env){
  const rows=await env.DB.prepare(`SELECT t.id,t.slug,t.name,t.domain,t.status,s.header_json,s.footer_json,s.version,s.updated_by,s.updated_at
    FROM customer_tenants t LEFT JOIN site_chrome_settings s ON s.tenant_id=t.id
    WHERE t.status='active' ORDER BY t.name,t.slug`).all();
  const unique=new Map();
  for(const row of rows.results||[]){
    const key=canonicalSiteSubject(row.slug);if(!key||unique.has(key))continue;
    unique.set(key,projection(row,row.header_json!==null||row.footer_json!==null?row:null));
  }
  return [...unique.values()];
}
export async function putSiteChromeSettings(env,subjectKey,input,updatedBy=''){
  const tenant=await tenantForSubject(env,subjectKey);if(!tenant||tenant.status!=='active')return null;
  const next=normalizeChrome(input,tenant);const now=nowIso();const key=canonicalSiteSubject(tenant.slug);
  await env.DB.prepare(`INSERT INTO site_chrome_settings(tenant_id,subject_key,header_json,footer_json,version,updated_by,updated_at)
    VALUES(?,?,?,?,1,?,?) ON CONFLICT(tenant_id) DO UPDATE SET subject_key=excluded.subject_key,header_json=excluded.header_json,footer_json=excluded.footer_json,version=site_chrome_settings.version+1,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
    .bind(tenant.id,key,JSON.stringify(next.header),JSON.stringify(next.footer),clean(updatedBy,240),now).run();
  return projection(tenant,await settingRow(env,tenant.id));
}
function bearer(request){const auth=clean(request.headers.get('authorization'),8192);return auth.toLowerCase().startsWith('bearer ')?auth.slice(7).trim():''}
async function identity(request){
  const token=bearer(request);if(!token)return null;
  const response=await fetch(`${SUPABASE_URL}/auth/v1/user`,{headers:{apikey:SUPABASE_KEY,authorization:`Bearer ${token}`},signal:AbortSignal.timeout(10000)}).catch(()=>null);
  if(!response?.ok)return null;const user=await response.json().catch(()=>null);
  return user?.id&&user?.email_confirmed_at?{id:String(user.id),email:clean(user.email,240).toLowerCase(),token,system:clean(user.app_metadata?.ekodi_system||user.user_metadata?.ekodi_system||'',60),name:clean(user.user_metadata?.display_name||user.user_metadata?.full_name||user.user_metadata?.name||user.user_metadata?.nickname||'',80)}:null;
}
async function canManageViaD1(env,who,tenant){
  const grant=await env.DB.prepare('SELECT role,enabled FROM customer_access_grants WHERE tenant_id=? AND email=?').bind(tenant.id,who.email).first();
  return Boolean(grant&&Number(grant.enabled)===1&&roleCanManageSite(grant.role));
}
async function canManageViaContexts(who,tenant){
  const response=await fetch(`${SUPABASE_URL}/rest/v1/rpc/current_site_activity_contexts`,{method:'POST',headers:{apikey:SUPABASE_KEY,authorization:`Bearer ${who.token}`,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)}).catch(()=>null);
  if(!response?.ok)return false;const rows=await response.json().catch(()=>[]);const key=canonicalSiteSubject(tenant.slug);
  return (Array.isArray(rows)?rows:[]).some(row=>canonicalSiteSubject(row?.tenant)===key&&roleCanManageSite(row?.authorization_role));
}
async function canManageStoreViaSupabase(who,tenant){
  const key=canonicalSiteSubject(tenant.slug);if(!['jadam','pizzamaru','yogurt',...STORE_ONLY_SITES].includes(key))return false;
  for(const fn of ['store_user_site_admin_snapshot_v3','store_user_site_admin_snapshot']){
    const response=await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`,{method:'POST',headers:{apikey:SUPABASE_KEY,authorization:`Bearer ${who.token}`,'content-type':'application/json'},body:JSON.stringify({p_slug:key}),signal:AbortSignal.timeout(10000)}).catch(()=>null);
    if(response?.ok)return true;
  }
  return false;
}
// 매장 사이트 중 고객 테넌트(D1) 없이 매장 운영 데이터(Supabase)로만 관리되는 곳.
// 헤더의 '사이트관리' 메뉴가 이 매장들에서도 권한 있는 계정에게 보이도록 한다(2026-12-12 소유자 요청).
const STORE_ONLY_SITES=Object.freeze(['bbqcg']);
async function isPlatformAdmin(who){
  const response=await fetch(`${SUPABASE_URL}/functions/v1/access-api/platform-authority`,{headers:{apikey:SUPABASE_KEY,authorization:`Bearer ${who.token}`,origin:'https://ekodi.kr','cache-control':'no-store'},signal:AbortSignal.timeout(10000)}).catch(()=>null);
  if(!response?.ok)return false;const data=await response.json().catch(()=>null);return data?.platformAdmin===true;
}
async function canManage(env,who,tenant){return await canManageViaD1(env,who,tenant)||await canManageViaContexts(who,tenant)||await canManageStoreViaSupabase(who,tenant)}
// SITE-MY-DEDICATED-MENU-001: 마이페이지 전용메뉴용 '이 사이트에서의 내 역할'(화면 표시용, fail-closed).
// 역할 원천 순서: 사이트 권한 원장(D1) → 활동 맥락(Supabase) → 교회 담당자 확인(church-pastor-api).
async function churchStaffRole(who){
  const response=await fetch(`${SUPABASE_URL}/functions/v1/church-pastor-api?scope=staff-access`,{headers:{apikey:SUPABASE_KEY,authorization:`Bearer ${who.token}`,accept:'application/json'},signal:AbortSignal.timeout(10000)}).catch(()=>null);
  if(!response?.ok)return'';const data=await response.json().catch(()=>null);
  return data?.ok===true?clean(data.role,60).toLowerCase():'';
}
export async function siteRoleFor(env,who,tenant){
  try{const grant=await env.DB.prepare('SELECT role,enabled FROM customer_access_grants WHERE tenant_id=? AND email=?').bind(tenant.id,who.email).first();if(grant&&Number(grant.enabled)===1&&grant.role)return clean(grant.role,60).toLowerCase();}catch{}
  const key=canonicalSiteSubject(tenant.slug);
  try{
    const response=await fetch(`${SUPABASE_URL}/rest/v1/rpc/current_site_activity_contexts`,{method:'POST',headers:{apikey:SUPABASE_KEY,authorization:`Bearer ${who.token}`,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)}).catch(()=>null);
    if(response?.ok){const rows=await response.json().catch(()=>[]);const row=(Array.isArray(rows)?rows:[]).find(r=>canonicalSiteSubject(r?.tenant)===key&&r?.authorization_role);if(row)return clean(row.authorization_role,60).toLowerCase();}
  }catch{}
  if(key==='ekodi-church')return churchStaffRole(who);
  return'';
}
// 최고관리자(플랫폼 관리자) 여부. 사이트 AI처럼 '최고관리자는 모든 사이트에서 모든 권한'(2026-11-29 원칙)을
// 따르는 기능이 명시적으로 쓰도록 공개한다. 판정은 Supabase access-api가 한다(fail-closed).
export async function isPlatformAdminIdentity(who){if(!who?.token)return false;try{return await isPlatformAdmin(who)}catch{return false}}
// 디자인 프로필 등 다른 사이트 설정 API가 같은 판정을 쓰도록 공개합니다(who: {email, token}).
export async function canManageSiteSubject(env,who,subjectKey){
  const tenant=await tenantForSubject(env,subjectKey);
  if(!tenant||tenant.status!=='active')return false;
  return canManage(env,who,tenant);
}


// SITE-AI-WORK-HISTORY-001: 「사이트관리」 탭이 보이는 계정(site-chrome access 의 canManage)과 같은 판정.
export async function canOpenSiteManagement(env,who,subjectKey){
  const key=canonicalSiteSubject(subjectKey);
  if(!key||!who?.token)return false;
  if(await isPlatformAdminIdentity(who))return true;
  const tenant=await tenantForSubject(env,key);
  if(tenant)return tenant.status==='active'&&await canManage(env,who,tenant);
  if(STORE_ONLY_SITES.includes(key))return canManageStoreViaSupabase(who,{slug:key});
  return Object.hasOwn(SERVICE_SITE_ADMIN_PATHS,key)&&await canManageViaContexts(who,{slug:key});
}

// SITE-MYPAGE-TABS-001: 마이페이지 탭(?view=my 요청)에만 붙는 정보 — 등급, 사이트관리 탭 메뉴, 전체관리 탭 메뉴.
// 헤더 확인(view 없음)은 지금처럼 가볍게 두고, 역할 조회는 마이페이지를 열 때만 한다. 화면 표시용이며 권한은 목적지가 다시 확인한다.
// SITE-MYPAGE-PERSONAL-001: enabled(허브·모듈 사이트는 false), participation(참여 모듈 사이트: 첫 화면에 내 참여 기록),
// workspaceAdmin(공통 사이트 관리자 화면을 쓰는 활성 테넌트: 사이트관리 탭에 메뉴별 탭).
// Navigation targets the site's My page. The embedded tools retain their own URLs.
export function siteManagementEntry(myUrl, adminUrl) {
  if (!adminUrl) return null;
  if (myUrl && myUrl !== '/my/' && /^\/[a-z0-9][a-z0-9/-]*(?:\?view=my)?$/i.test(myUrl)) {
    return myUrl + (myUrl.includes('?') ? '&' : '?') + 'tab=site';
  }
  const match = /^\/([a-z0-9][a-z0-9-]*)\/admin\/?$/i.exec(adminUrl);
  if (!match || !Object.values(SERVICE_SITE_ADMIN_PATHS).includes(adminUrl)) return adminUrl;
  return '/' + match[1] + '/?view=my&tab=site';
}
// EKODI-MINUTES-MODULE-001: 최고관리자가 회의록을 켠 사이트의 사이트관리에만 「회의록」을 붙인다(조회 실패 시 숨김).
// SITE-PRAISE-TAB-001 (2026-12-27 소유자 지시): 교회·선교회 마이페이지 「사이트관리」의 「찬양설정」. 사이트마다 따로 등록된
// 찬양 담당자(다른 관리 권한 없음)와 그 사이트 운영관리자에게만 보인다. 판단은 데이터베이스가 하고, 조회 실패 시 숨긴다.
async function canEditPraise(who, service) {
  if (!service || !who?.token) return false;
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/worship_praise_dates`, { method: 'POST', headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${who.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ p_service_type: service }), signal: AbortSignal.timeout(5000) }).catch(() => null);
  if (!response?.ok) return false;
  return (await response.json().catch(() => null))?.allowed === true;
}
// STORE-PEER-LINK-001 (2026-12-29 소유자 지시): 비비큐 무안청계점과 피자마루 목포대점을 모두 관리하는 계정에는
// 마이페이지에 상대 매장 「사이트관리」로 바로 가는 링크를 보인다. 상대 매장 관리 권한을 확인하지 못하면 숨긴다.
const STORE_PEERS = Object.freeze({ bbqcg: ['pizzamaru', '피자마루'], pizzamaru: ['bbqcg', '비비큐'] });
export async function storePeerLink(subjectKey, who, platformAdmin, canManageStore = canManageStoreViaSupabase) {
  const key = canonicalSiteSubject(subjectKey), peer = Object.hasOwn(STORE_PEERS, key) ? STORE_PEERS[key] : null;
  if (!peer || !(platformAdmin === true || await canManageStore(who, { slug: peer[0] }))) return null;
  return { label: `${peer[1]} 관리`, href: `/${peer[0]}/?view=my&tab=site` };
}
async function siteAccessWithModules(env, body, who = {}) {
  if (body.myPage && body.canManage) { const peer = await storePeerLink(body.subjectKey, who, body.platformAdmin); if (peer) body.peerSite = peer; }
  const email = who.email || '';
  const role = String(body.adminHub?.role || '');
  if (body.canManage && body.adminHub && (body.platformAdmin || tenantAdminCan(role, TENANT_ADMIN_CAPABILITIES.access))) {
    const site = minutesSite(body.subjectKey);
    if (site && (await minutesEnabledSites(env)).has(site)) body.adminHub = withMinutesMenu(body.adminHub, site);
    body.adminHub = withLiveMenu(body.adminHub, body.subjectKey);
  }
  // EKODI-ACCESS-MATRIX-001: 접근권한 표에서 읽기를 끈 메뉴는 숨긴다. 차단 자체는 각 API가 한다.
  if (!body.platformAdmin && (body.adminHub || body.memberMenu)) {
    const rules = await readAccessRules(env, body.subjectKey).catch(() => []);
    body.adminHub = applyAccessToMenu(body.adminHub, rules, email);
    body.memberMenu = applyAccessToMenu(body.memberMenu, rules, email);
  }
  // SITE-ADMIN-HUB-SPLIT-001: 권한을 모두 거른 뒤 마지막에 화면 배치(1차 기능 · 2차 세부)만 나눈다.
  body.adminHub = withGrowthMenu(layoutSiteAdminHub(body.adminHub, body.subjectKey), body.subjectKey);
  // SITE-AI-WORK-HISTORY-001: 모든 사이트 「사이트관리」 마지막에 「AI 작업이력」(사이트 관리자·최고관리자만).
  if (body.canManage) body.adminHub = withAiHistoryMenu(body.adminHub, body.subjectKey);
  if (body.myPage && await canEditPraise(who, praiseService(body.subjectKey))) body.adminHub = withPraiseMenu(body.adminHub, body.subjectKey);
  return siteAccessResponse(body);
}
function siteAccessResponse(body) {
  if (body.canManage) body.adminUrl = siteManagementEntry(body.myUrl, body.adminUrl);
  return json(body,200,'private, no-store');
}

export function siteMyPageProjection({subjectKey,label='',role='',platformAdmin=false,canManage=false,adminRoot='',myUrl='',displayName='',workspaceAdmin=false}={}){
  const registeredLabel=SITE_MEMBER_MENUS[siteMemberSubject(subjectKey)]?.label||'';
  const siteLabel=clean(registeredLabel||label,120);
  return {
    myPage:{version:SITE_MYPAGE_VERSION,label:siteLabel,displayName:clean(displayName,80),role:platformAdmin?'super_admin':clean(role,60).toLowerCase(),roleLabel:siteRoleLabel(role,{platformAdmin}),myUrl,enabled:siteHasMyPage(subjectKey),canManage:Boolean(platformAdmin||canManage),participation:siteParticipation(subjectKey),memberSpace:siteMemberSpace(subjectKey)},
    adminHub:siteAdminHubMenuForSite(subjectKey,{role,platformAdmin,canManage,adminRoot,label:siteLabel,workspaceAdmin}),
    platformMenu:platformAdminMyMenu({platformAdmin}),
  };
}

// ADMIN-SITE-FUNCTION-HUB-001 (2026-12-21 소유자 지시): 최고관리자 「사이트별 기능」 메뉴가 쓰는 사이트관리 메뉴 목록.
// 각 사이트 마이페이지 「사이트관리」 탭이 /v1/site-chrome/access?view=my 로 받는 adminHub 와 같은 계산
// (siteMyPageProjection, 최고관리자 기준)을 사이트마다 한 번에 돌려준다. 읽기 전용이며 권한은 각 화면·API가 다시 확인한다.
export const SITE_ADMIN_CATALOG_VERSION='2026-12-21.v1';
// 서비스 사이트 이름(작업공간 테넌트가 아닌 사이트). 모르는 사이트는 경로로 표시한다(이름을 지어내지 않는다).
const SERVICE_SITE_LABELS=Object.freeze({
  ...COMMON_SITE_LABELS,
  gongbang:'에코디공방',insurance:'에코디보험',singles:'에코디 동행',seonammedi:'서남권국립의대',live:'에코디라이브',work:'에코디워크',
  mail:'에코디메일',ekodimall:'에코디몰',homepage:'에코디 홈페이지',publishing:'에코디출판',ekodimission:'에코디선교회',print:'에코디인쇄',
  guro:'구로마을 연명부',mnubiz:'경영동문회',jubilee:'희년세상협동조합',open:'열린유통협동조합',bbqcg:'BBQ 무안청계점',
  pizzamaru:'피자마루 목포대점',yogurt:'요거트퍼플 목포대점','cheonggye-local':'청계잇다',qtin:'큐티인 공동구매',funding:'에코디펀딩',
  cgpass:'청계패스',sosik:'에코디 소식',cmpmyi:'CMPMYI 통합매장',hammu:'함무시찰회',
  invest:'EKODI Invest',ekodipay:'에코디페이',books:'에코디서점',edu:'에코디교육',
});
const CATALOG_RETIRED=new Set(['jadam']);
export function siteAdminCatalog({tenants=[],minutesSites=new Set()}={}){
  const active=new Map();
  for(const t of Array.isArray(tenants)?tenants:[]){const key=canonicalSiteSubject(t?.slug);if(key&&t?.status==='active'&&!active.has(key))active.set(key,t);}
  const candidates=[...active.keys(),...STORE_ONLY_SITES,...Object.keys(SERVICE_SITE_ADMIN_PATHS)];
  const seenSubject=new Set(),seenAdmin=new Set(),sites=[];
  for(const raw of candidates){
    const subjectKey=canonicalSiteSubject(raw);
    const identityKey=siteMemberSubject(subjectKey)||subjectKey;
    if(!subjectKey||CATALOG_RETIRED.has(subjectKey)||seenSubject.has(identityKey))continue;
    const tenant=active.get(subjectKey);
    let adminRoot='',label='',myUrl='',workspaceAdmin=false,role='super_admin';
    if(!tenant&&STORE_ONLY_SITES.includes(subjectKey)){adminRoot=`/${subjectKey}/admin`;myUrl=siteMyPageUrl(subjectKey,`/${subjectKey}`);label=SERVICE_SITE_LABELS[subjectKey]||'';}
    else if(tenant){adminRoot=tenantAdminRoot(tenant.slug);myUrl=siteMyPageUrl(subjectKey,canonicalPath(tenant.slug));label=siteName(tenant);workspaceAdmin=true;}
    else if(Object.hasOwn(SERVICE_SITE_ADMIN_PATHS,raw)||Object.hasOwn(SERVICE_SITE_ADMIN_PATHS,subjectKey)){
      adminRoot=SERVICE_SITE_ADMIN_PATHS[raw]||SERVICE_SITE_ADMIN_PATHS[subjectKey];
      myUrl=siteMyPageUrl(subjectKey,adminRoot.replace(/\/admin\/?$/,''));label=SERVICE_SITE_LABELS[subjectKey]||SERVICE_SITE_LABELS[identityKey]||'';
    }else continue;
    if(seenAdmin.has(adminRoot))continue;
    seenSubject.add(identityKey);seenAdmin.add(adminRoot);
    const projection=siteMyPageProjection({subjectKey,label,role,platformAdmin:true,canManage:true,adminRoot,myUrl,workspaceAdmin});
    const hubPath=siteAdminHubPath(subjectKey);
    // SITE-ADMIN-SAME-DESIGN-001: 사이트관리 탭과 같은 배치(1차 기능 · 2차 세부)로 돌려준다.
    const withModules=minutesSites.has(minutesSite(subjectKey))?withMinutesMenu(projection.adminHub,subjectKey):projection.adminHub;
    const hub=withAiHistoryMenu(withGrowthMenu(layoutSiteAdminHub(withLiveMenu(withModules,subjectKey),subjectKey),subjectKey),subjectKey);
    const groups=Array.isArray(hub?.groups)?hub.groups:[];
    sites.push({subject:subjectKey,label:projection.myPage.label||label||`/${subjectKey}`,myUrl,adminRoot,hasMyPage:projection.myPage.enabled===true,
      siteEntry:siteManagementEntry(myUrl,hubPath||adminRoot),kind:tenant?'workspace':STORE_ONLY_SITES.includes(subjectKey)?'store':'service',groups,aliases:hub?.aliases||{}});
  }
  sites.sort((a,b)=>String(a.label).localeCompare(String(b.label),'ko'));
  return {version:SITE_ADMIN_CATALOG_VERSION,policy:'ADMIN-SITE-FUNCTION-HUB-001',sites};
}

export async function handleSiteChromeApi(request,env){
  const url=new URL(request.url);const path=url.pathname.replace(/\/+$/,'');if(!path.startsWith('/v1/site-chrome'))return null;
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:responseHeaders()});
  if(!env?.DB)return json({error:'DATABASE_UNAVAILABLE'},503);
  if(path==='/v1/site-chrome/admin-catalog'){
    if(request.method!=='GET')return json({error:'METHOD_NOT_ALLOWED'},405);
    const who=await identity(request);if(!who)return json({error:'AUTH_REQUIRED'},401);
    if(!(await isPlatformAdmin(who)))return json({error:'PLATFORM_ADMIN_REQUIRED'},403);
    const rows=await env.DB.prepare("SELECT slug,name,status FROM customer_tenants WHERE status='active'").all().catch(()=>({results:[]}));
    return json(siteAdminCatalog({tenants:rows?.results||[],minutesSites:await minutesEnabledSites(env)}),200,'private, no-store');
  }
  const subjectKey=canonicalSiteSubject(url.searchParams.get('subject_key'));
  if(!subjectKey)return json({error:'SUBJECT_REQUIRED'},400);
  if(path==='/v1/site-chrome/public'&&request.method==='GET'){
    const current=await readSiteChromeSettings(env,subjectKey);
    if(!current)return json({error:'SITE_NOT_FOUND'},404,'public, max-age=30');
    const {updatedBy,publicDomain,...publicCurrent}=current;
    return json(publicCurrent,200,'public, max-age=60, stale-while-revalidate=300');
  }
  // SITE-AI-LAYOUT-REPAIR-001: site-local admin layout (menu hide/label/align) — public read, site AI repair.
  if(path==='/v1/site-chrome/admin-layout'||path.startsWith('/v1/site-chrome/admin-layout/')){
    const tenant=await tenantForSubject(env,subjectKey);if(!tenant||tenant.status!=='active')return json({error:'SITE_NOT_FOUND'},404);
    return handleSiteAdminLayout(request,env,{path,subjectKey:canonicalSiteSubject(tenant.slug),identity,
      canManage:who=>canManage(env,who,tenant),isPlatformAdmin:who=>isPlatformAdminIdentity(who),
      recordActivity:async entry=>{try{await ensureSiteAiGovernanceSchema(env.DB);}catch{}return recordSiteAiActivity(env.DB,entry);}});
  }
  const who=await identity(request);if(!who)return json({error:'AUTH_REQUIRED'},401);
  // 공통 헤더가 '관리' 메뉴를 권한 있는 계정에게만 보이도록 묻는 읽기 전용 확인.
  // 최고관리자(플랫폼 관리자)는 모든 사이트를 관리할 수 있다. 실제 관리 화면·API는 각자 다시 서버에서 확인한다.
  if(path==='/v1/site-chrome/access'&&request.method==='GET'){
    const tenant=await tenantForSubject(env,subjectKey);
    const platformAdmin=await isPlatformAdmin(who);
    const storeKey=canonicalSiteSubject(subjectKey);
    const myView=url.searchParams.get('view')==='my';
    if(!tenant&&STORE_ONLY_SITES.includes(storeKey)){
      const storeManage=platformAdmin||await canManageStoreViaSupabase(who,{slug:storeKey});
      const myUrl=siteMyPageUrl(storeKey,`/${storeKey}`);
      const body={subjectKey,canManage:storeManage,platformAdmin,adminUrl:storeManage?`/${storeKey}/admin`:null,myUrl};
      if(myView)Object.assign(body,siteMyPageProjection({subjectKey:storeKey,role:platformAdmin?'super_admin':storeManage?'store_owner':'',platformAdmin,canManage:storeManage,adminRoot:`/${storeKey}/admin`,myUrl,displayName:who.name}));
      return siteAccessWithModules(env,body,who);
    }
    const active=Boolean(tenant&&tenant.status==='active');
    if(active){
      const manage=platformAdmin||await canManage(env,who,tenant);
      // 마이페이지 전용메뉴(권한별). 등록된 사이트만 역할을 조회한다 — 다른 사이트의 헤더 확인 비용은 그대로.
      let memberMenu=null,adminHub=null,role='';
      if(siteMemberSubject(subjectKey)||myView)role=platformAdmin?'super_admin':await siteRoleFor(env,who,tenant).catch(()=>'');
      // STORE-PEER-LINK-001: 매장 점주는 매장 원장(Supabase)에만 등록될 수 있다. 그때도 매장 메뉴가 그대로 보이게 한다.
      if(myView&&!role&&manage&&Object.hasOwn(STORE_PEERS,storeKey)&&await canManageStoreViaSupabase(who,{slug:storeKey}))role='store_owner';
      if(siteMemberSubject(subjectKey)){
        memberMenu=siteMemberMenu(subjectKey,{role,platformAdmin});
        adminHub=siteAdminHubMenu(subjectKey,{role,platformAdmin});
      }
      // SITE-ADMIN-HUB-001: 마이페이지 관리 탭이 있는 사이트는 「사이트관리」가 그 탭(사이트 머리글·바닥글 유지)으로 간다.
      const hubPath=siteAdminHubPath(subjectKey);
      const adminUrl=manage?(hubPath||tenantAdminRoot(tenant.slug)):null;
      const myUrl=siteMyPageUrl(subjectKey,canonicalPath(tenant.slug));
      const body={subjectKey,canManage:manage,platformAdmin,adminUrl,memberMenu,adminHub,myUrl};
      if(myView)Object.assign(body,siteMyPageProjection({subjectKey,label:siteName(tenant),role,platformAdmin,canManage:manage,adminRoot:tenantAdminRoot(tenant.slug),myUrl,displayName:who.name,workspaceAdmin:true}));
      return siteAccessWithModules(env,body,who);
    }
    // Service site without a workspace tenant: super admins and that site's own managers (site activity contexts).
    const servicePath=Object.hasOwn(SERVICE_SITE_ADMIN_PATHS,subjectKey)?SERVICE_SITE_ADMIN_PATHS[subjectKey]:'';
    const manage=Boolean(servicePath)&&(platformAdmin||await canManageViaContexts(who,{slug:subjectKey}));
    // SITE-ADMIN-HUB-001: 관리 탭이 있는 서비스 사이트(에코디선교회)는 마이페이지 관리 탭으로, 메뉴는 권한별로.
    const hubPath=siteAdminHubPath(subjectKey);
    const siteRoot=servicePath?servicePath.replace(/\/admin\/?$/,''):`/${subjectKey}`;
    const myUrl=siteMyPageUrl(subjectKey,siteRoot);
    if(hubPath){
      const role=platformAdmin?'super_admin':manage?'tenant_admin':await siteRoleFor(env,who,{id:'',slug:subjectKey}).catch(()=>'');
      const body={subjectKey,canManage:manage,platformAdmin,adminUrl:manage?hubPath:null,memberMenu:siteMemberMenu(subjectKey,{role,platformAdmin}),adminHub:siteAdminHubMenu(subjectKey,{role,platformAdmin}),myUrl};
      if(myView)Object.assign(body,siteMyPageProjection({subjectKey,role,platformAdmin,canManage:manage,adminRoot:servicePath,myUrl,displayName:who.name}));
      return siteAccessWithModules(env,body,who);
    }
    const body={subjectKey,canManage:manage,platformAdmin,adminUrl:manage?servicePath:null,myUrl};
    if(myView){
      const role=platformAdmin?'super_admin':manage?'tenant_admin':await siteRoleFor(env,who,{id:'',slug:subjectKey}).catch(()=>'');
      Object.assign(body,siteMyPageProjection({subjectKey,label:SERVICE_SITE_LABELS[subjectKey]||'',role,platformAdmin,canManage:manage,adminRoot:servicePath,myUrl,displayName:who.name}));
    }
    return siteAccessWithModules(env,body,who);
  }
  const tenant=await tenantForSubject(env,subjectKey);if(!tenant||tenant.status!=='active')return json({error:'SITE_NOT_FOUND'},404);
  if(!(await canManage(env,who,tenant)))return json({error:'SUBJECT_FORBIDDEN'},403);
  if(path==='/v1/site-chrome'&&request.method==='GET')return json(await readSiteChromeSettings(env,subjectKey));
  if(path==='/v1/site-chrome'&&request.method==='PUT'){
    if(String(env.ALLOW_MUTATIONS)!=='true')return json({error:'MUTATIONS_DISABLED'},503);
    const data=await request.json().catch(()=>null);if(!data||typeof data!=='object')return json({error:'INVALID_JSON'},400);
    return json(await putSiteChromeSettings(env,subjectKey,data,who.email));
  }
  return json({error:'NOT_FOUND'},404);
}
