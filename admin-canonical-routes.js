(()=>{
'use strict';
// ADMIN-IA-V3 canonical groups. V2_SECTION_GROUP keeps every previously
// canonical /admin/{group}/{section} address resolvable; the entry handoff then
// rewrites it to the v3 canonical path.
const SECTION_GROUP=Object.freeze({
  'governance-policy':'home','platform-overview':'home','growth-os':'ai','search-visibility':'ai','promotion-autopost':'ai','promotion-channels':'ai',
  'engine-all':'services','engine-core':'services','engine-common':'services','engine-operations':'services','engine-professional':'services','engine-ai':'services','engine-integration':'services','engine-preview':'services',
  'site-fn-all':'sites','site-fn-settings':'sites','site-fn-members':'sites','site-fn-events':'sites','site-fn-channels':'sites','site-fn-ai':'sites','site-fn-finance':'sites','site-fn-commerce':'sites','site-fn-etc':'sites','site-fn-compare':'sites',
  'sites-all':'sites','menu-templates':'sites','sites-core':'sites','sites-business':'sites','sites-community':'sites','sites-clients':'sites','sites-knowledge':'sites','sites-communication':'sites','sites-worklife':'sites','sites-other':'sites','sites-preparing':'sites','sites-internal':'sites','sites-user':'sites','sites-customer-partner':'sites','sites-independent':'sites',
  campus:'sites',clients:'sites','site-chrome':'sites',organization:'sites',workspace:'sites','cheonggye-members':'sites',
  'common-services':'services','service-modules':'services',points:'services','homepage-subscriptions':'services',participation:'services',confirmations:'services','life-ai':'services','personal-finance':'services',invest:'services','marketing-ai':'services',affiliates:'services','supply-network':'services',insurance:'services',capabilities:'services',openai:'services',
  'users-access':'accounts','access-matrix':'accounts',security:'accounts',admins:'accounts','social-accounts':'accounts','ai-membership':'ai',
  work:'services',communication:'sites',community:'sites',books:'services','common-scripture':'services',devotional:'services',social:'services',finance:'finance',tax:'finance',
  health:'ops','site-health':'ops',deployments:'ops',aiops:'ai',devices:'ops','pos-agent':'ops','api-cost':'finance','infra-costs':'finance',architecture:'ops',maturity:'ops','domain-control':'ops',services:'ops',
  'public-site-controls':'settings','language-status':'settings','ai-module-spec':'settings',storage:'settings','ai-settings':'ai','audit-records':'accounts',policies:'accounts',
});
const GROUP_DEFAULT=Object.freeze({
  home:'platform-overview',sites:'sites-all',ai:'aiops',services:'engine-all',finance:'finance',ops:'deployments',settings:'public-site-controls',accounts:'users-access',
});
// Stage-1 v3 addresses of sections that moved in stage 2 stay resolvable.
const V3_STAGE1_SECTION_GROUP=Object.freeze({work:'sites',books:'sites','common-scripture':'sites',devotional:'sites',social:'sites','ai-membership':'sites'});
const V2_SECTION_GROUP=Object.freeze({
  'platform-overview':'summary',
  'engine-all':'services','engine-core':'services','engine-common':'services','engine-operations':'services','engine-professional':'services','engine-ai':'services','engine-integration':'services','engine-preview':'services',
  'sites-all':'sites','sites-core':'sites','sites-business':'sites','sites-community':'sites','sites-clients':'sites','sites-knowledge':'sites','sites-communication':'sites','sites-worklife':'sites','sites-other':'sites','sites-preparing':'sites','sites-internal':'sites','sites-user':'sites','sites-customer-partner':'sites','sites-independent':'sites',
  campus:'sites',clients:'sites','site-chrome':'sites',organization:'sites',workspace:'sites','cheonggye-members':'sites',
  'common-services':'services','service-modules':'services',confirmations:'services','life-ai':'services','personal-finance':'services',invest:'services','marketing-ai':'services',affiliates:'services','supply-network':'services',insurance:'services',capabilities:'services',openai:'services',
  'users-access':'people',security:'security-audit',admins:'people','ai-membership':'people',
  work:'content',communication:'content',community:'content',books:'content','common-scripture':'content',devotional:'content',social:'content',finance:'finance',tax:'content',
  health:'status','site-health':'status',deployments:'releases',aiops:'releases',devices:'devices-agent','pos-agent':'devices-agent','api-cost':'finance',architecture:'status',maturity:'status',services:'status',
  'search-visibility':'settings','public-site-controls':'settings-records','language-status':'settings-records','ai-module-spec':'settings-records',storage:'settings-records','ai-settings':'settings-records','audit-records':'security-audit',policies:'settings-records',
});
const V2_GROUP_DEFAULT=Object.freeze({
  summary:'platform-overview',services:'engine-all',sites:'sites-all',people:'users-access',content:'work',finance:'finance',status:'health',releases:'deployments','devices-agent':'devices','settings-records':'public-site-controls','security-audit':'security',
});
const PREVIOUS_NAV_GROUP=Object.freeze({security:'people',finance:'content','api-cost':'status',deployments:'status',aiops:'status',devices:'status','pos-agent':'status','audit-records':'settings-records'});
const LEGACY_GROUP_DEFAULT=Object.freeze({
  home:'command-home',operations:'work',workspaces:'clients',community:'community',publishing:'books',system:'health',
  common:'common-services',professional:'life-ai',space:'clients',spaces:'clients',
});
const LEGACY_SECTION_GROUP=Object.freeze({
  campus:'home',
  work:'operations',communication:'operations',finance:'operations',tax:'operations',
  clients:'workspaces','site-chrome':'workspaces',organization:'workspaces',workspace:'workspaces','cheonggye-members':'workspaces',
  community:'community','ai-membership':'community',
  books:'publishing','common-scripture':'publishing',devotional:'publishing',
  'public-site-controls':'system','language-status':'system',architecture:'system',maturity:'system',security:'system',admins:'system','ai-module-spec':'system',storage:'system',capabilities:'system',aiops:'system','ai-settings':'system',openai:'system',devices:'system',health:'system','api-cost':'system',services:'system',deployments:'system',policies:'system',
  'common-services':'common','service-modules':'common','life-ai':'professional','personal-finance':'professional',invest:'professional',social:'professional','marketing-ai':'professional',affiliates:'professional','supply-network':'professional',insurance:'professional',
});
const ALIASES=Object.freeze({
  'ai-ops':'aiops',storige:'storage',release:'deployments','mall-ai-sales':'affiliates',
});
// ADMIN-LAYOUT-3L-001 duplicate merge: a merged section keeps every previous
// address resolvable and is rewritten to the single remaining canonical section.
const MERGED_SECTIONS=Object.freeze({health:'platform-overview'});
const canonicalSection=section=>MERGED_SECTIONS[section]||section;
const COMMAND_HOME='command-home';
const SECTION_SET=new Set([COMMAND_HOME,...Object.keys(SECTION_GROUP)]);
function normalizeSection(value){
  const raw=String(value||'').replace(/^#/,'').trim().toLowerCase();
  if(!raw||raw.includes('=')||raw.includes('&'))return'';
  const section=ALIASES[raw]||raw;
  return SECTION_SET.has(section)?section:'';
}
function normalizeDetailSegments(value){
  const source=Array.isArray(value)?value:(value==null||value===''?[]:[value]);
  const result=[];
  for(const raw of source){
    let decoded=String(raw??'').trim();
    try{decoded=decodeURIComponent(decoded)}catch{}
    if(!decoded||decoded==='.'||decoded==='..'||/[\\/]/.test(decoded))continue;
    result.push(decoded);
  }
  return result;
}
function pathFor(section,detailSegments=[]){
  const normalized=canonicalSection(normalizeSection(section));
  if(!normalized||normalized===COMMAND_HOME)return'/admin/';
  if(normalized==='work'){
    const detail=normalizeDetailSegments(detailSegments);
    const base='/work/admin';
    return detail.length?`${base}/${detail.map(encodeURIComponent).join('/')}`:base;
  }
  const base=`/admin/${SECTION_GROUP[normalized]}/${normalized}`;
  const detail=normalizeDetailSegments(detailSegments);
  return detail.length?`${base}/${detail.map(encodeURIComponent).join('/')}`:base;
}
function routeFromPath(pathname){
  const parts=String(pathname||'').split('/').filter(Boolean);
  if(parts[0]==='work'&&parts[1]==='admin'){
    const detailSegments=normalizeDetailSegments(parts.slice(2));
    return Object.freeze({section:'work',group:'content',detailSegments:Object.freeze(detailSegments)});
  }
  // Compatible friendly Growth OS alias for specialist Search Visibility.
  if(parts[0]==='admin'&&parts[1]==='growth'&&parts[2]==='search')return Object.freeze({section:'search-visibility',group:'ai',detailSegments:Object.freeze(normalizeDetailSegments(parts.slice(3)))});
  if(parts[0]!=='admin')return null;
  if(parts[1]==='journal'&&parts.length===2)return Object.freeze({section:'engine-professional',group:'services',detailSegments:Object.freeze([])});
  if(parts.length===1)return Object.freeze({section:COMMAND_HOME,group:'home',detailSegments:Object.freeze([])});
  const group=String(parts[1]||'').toLowerCase();
  if(parts.length===2){
    if(group==='growth-os')return Object.freeze({section:'growth-os',group:'ai',detailSegments:Object.freeze([])});
    const section=group==='home'?COMMAND_HOME:(GROUP_DEFAULT[group]||V2_GROUP_DEFAULT[group]||LEGACY_GROUP_DEFAULT[group]||'');
    return section?Object.freeze({section,group,detailSegments:Object.freeze([])}):null;
  }
  const section=normalizeSection(parts[2]);
  if(!section)return null;
  const valid=SECTION_GROUP[section]===group
    ||V2_SECTION_GROUP[section]===group
    ||V3_STAGE1_SECTION_GROUP[section]===group
    ||PREVIOUS_NAV_GROUP[section]===group
    ||LEGACY_SECTION_GROUP[section]===group
    ||(section==='campus'&&['home','system'].includes(group))
    ||(group==='services'&&['community','ai-membership','books','common-scripture','devotional'].includes(section))
    ||((group==='space'||group==='spaces')&&LEGACY_SECTION_GROUP[section]==='workspaces');
  if(!valid)return null;
  const detailSegments=normalizeDetailSegments(parts.slice(3));
  return Object.freeze({section:canonicalSection(section),group,detailSegments:Object.freeze(detailSegments)});
}
function sectionFromPath(pathname){
  return routeFromPath(pathname)?.section||'';
}
function sectionFromLocation(loc=window.location){
  const pathSection=sectionFromPath(loc.pathname);
  if(pathSection&&pathSection!==COMMAND_HOME)return pathSection;
  const params=new URLSearchParams(loc.search);
  const query=canonicalSection(normalizeSection(params.get('route')));
  if(query)return query;
  if(pathSection===COMMAND_HOME&&String(params.get('service')||'').trim())return'engine-all';
  const hash=canonicalSection(normalizeSection(loc.hash));
  if(hash)return hash;
  if(pathSection===COMMAND_HOME&&/^\/admin\/?$/.test(String(loc.pathname||''))&&loc===window.location&&window.matchMedia?.('(max-width:760px)').matches)return'platform-overview';
  return pathSection;
}
function legacyHashFor(section){
  const normalized=normalizeSection(section);
  if(!normalized||normalized===COMMAND_HOME)return'';
  if(normalized==='aiops')return'#ai-ops';
  if(normalized==='affiliates')return'#mall-ai-sales';
  return `#${normalized}`;
}
function canonicalUrl(section,loc=window.location,detailSegments=[]){
  const url=new URL(loc.href);
  url.pathname=pathFor(section,detailSegments);
  url.searchParams.delete('route');
  url.hash='';
  return `${url.pathname}${url.search}${url.hash}`;
}
function isCanonicalHost(loc=window.location){return String(loc.hostname||'').toLowerCase()==='ekodi.kr'}
function navigationTarget(section,loc=window.location,detailSegments=null){
  if(!isCanonicalHost(loc))return legacyHashFor(section);
  const normalized=canonicalSection(normalizeSection(section));
  if(normalized==='engine-professional'&&/^\/admin\/journal\/?$/.test(loc.pathname))return loc.pathname+loc.search;
  const current=detailSegments==null?routeFromPath(loc.pathname):null;
  const detail=detailSegments==null&&current?.section===normalized?current.detailSegments:detailSegments;
  return canonicalUrl(section,loc,detail||[]);
}
window.EKODIAdminRoutes=Object.freeze({
  version:'2.1.0',
  mergedSections:MERGED_SECTIONS,
  groups:Object.freeze({...GROUP_DEFAULT}),
  normalizeSection,
  normalizeDetailSegments,
  routeFromPath,
  sectionFromPath,
  sectionFromLocation,
  pathFor,
  canonicalUrl,
  legacyHashFor,
  isCanonicalHost,
  navigationTarget,
});
})();
