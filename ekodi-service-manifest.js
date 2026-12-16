import { operatingModelForService, ownedCustomerSiteFor } from './ekodi-site-policy.js';
const COMMON_USER_ACCESS_POLICY = Object.freeze({
  scope:'user-pages',
  guestMode:'guide-only',
  minimumTier:'free',
  identityProvider:'google',
  mandatoryUnifiedAuthOnUserPages:true,
  publicViewingRequiresLogin:false,
  exactInitiatingPageReturn:true,
  memberAndAdminRolesServerVerified:true,
  authHub:'https://ekodi.kr/auth/',
  enforcedBy:'shared-shell',
});
const COMMON_PUBLIC_ACCESS_POLICY = Object.freeze({
  ...COMMON_USER_ACCESS_POLICY,
  guestMode:'public-guide',
  enforcedBy:'service-ui-and-protected-api',
});

const SERVICES = [
  {id:'my',name:'My EKODI',shortName:'My',url:'https://ekodi.kr/my/',group:'personal',defaultSurface:'workspace',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['identity','spaces','activity','account'],sso:true,targetable:false,order:10,shellIntegration:'worker-injected'},
  {id:'space',name:'운영공간',shortName:'Space',url:'https://ekodi.kr/space',group:'work',defaultSurface:'workspace',selectorHidden:true,workspaceKinds:['person','business','organization','church','community','project'],capabilities:['operating-space','workspace-identity','roles','capabilities','membership'],sso:true,targetable:true,openSso:true,order:12,state:'live',shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1},
  {id:'management',name:'경영플랫폼',shortName:'경영AI',url:'https://ekodi.kr/management/',group:'business',defaultSurface:'public',workspaceKinds:['person','business','organization','community','project'],capabilities:['management','orchestration','module-selection','menu','orders','reviews'],sso:true,targetable:true,openSso:true,order:15,state:'preparing',shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1},
  {id:'marketing',name:'Marketing AI',shortName:'Marketing',url:'https://ekodi.kr/ekodibiz/marketing-ai',engineUrl:'https://marketing.ekodi.kr/',group:'business',defaultSurface:'public',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['marketing','content','publishing','analytics'],sso:true,targetable:true,order:20,shellIntegration:'static-script'},
  {id:'community',name:'커뮤니티',shortName:'Community',url:'https://ekodi.kr/community',group:'community',defaultSurface:'public',workspaceKinds:['person','community','church','organization','project'],capabilities:['community','groups','messages','events','prayer'],sso:true,targetable:true,order:30,shellIntegration:'worker-injected'},
  {id:'church',name:'에코디교회',shortName:'Church',url:'https://ekodi.kr/ekodichurch',group:'ministry',defaultSurface:'public',workspaceKinds:['church','organization','person'],capabilities:['church','worship','groups','pastoral','events'],sso:true,targetable:true,order:40,shellIntegration:'shared-proxy'},
  {id:'mission',name:'에코디선교회',shortName:'Mission',url:'https://ekodi.kr/ekodimission',group:'ministry',defaultSurface:'public',workspaceKinds:['organization','church','community','person','project'],capabilities:['mission','hospitality','activities','partnerships','giving-information','prayer','realtime','transparency','contact'],sso:true,targetable:false,order:42,state:'preparing',shellIntegration:'external-build',onboardingVersion:1},
  {id:'bible',name:'에코디 말씀대화',shortName:'말씀대화',url:'https://ekodi.kr/bible',group:'ministry',defaultSurface:'public',workspaceKinds:['person','church','community','organization'],capabilities:['scripture','scripture-reader','scripture-search','conversation','reflection','journey','practice','groups'],sso:true,targetable:true,openSso:true,order:45,state:'live',shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1},
  {id:'life',name:'오늘의 질문',shortName:'인생AI',url:'https://ekodi.kr/life',group:'life',defaultSurface:'public',workspaceKinds:['person','church','community','organization'],capabilities:['life-questions','reflection','scripture-bridge','practice','journey','community-handoff'],sso:true,targetable:true,openSso:true,order:47,state:'live',shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1},
  {id:'business',name:'Business OS',shortName:'Business',url:'https://ekodi.kr/business',group:'business',defaultSurface:'workspace',workspaceKinds:['business','organization'],capabilities:['business','operations','dashboard'],sso:true,targetable:false,order:50,shellIntegration:'worker-injected'},
  {id:'biz',name:'에코디비즈',shortName:'Biz',url:'https://ekodi.kr/ekodibiz',group:'business',defaultSurface:'public',workspaceKinds:['business','organization'],capabilities:['business','trade','commerce'],sso:true,targetable:true,order:60,readyLocales:['ko-KR','en','zh-CN','ja','ne','vi'],shellIntegration:'shared-proxy'},
  {id:'work',name:'EKODI Work',shortName:'Work',url:'https://ekodi.kr/work',group:'work',defaultSurface:'public',workspaceKinds:['person','business','organization'],capabilities:['jobs','talent','recruiting'],sso:true,targetable:false,order:70,shellIntegration:'worker-injected'},
  {id:'author',name:'Creator AI',shortName:'Creator',url:'https://ekodi.kr/author',group:'creator',defaultSurface:'workspace',workspaceKinds:['person','organization'],capabilities:['creator','writing','media'],sso:true,targetable:false,order:80,shellIntegration:'worker-injected'},
  {id:'books',name:'에코디서점',shortName:'Bookstore',url:'https://ekodi.kr/books',group:'knowledge',defaultSurface:'public',workspaceKinds:['person','business','organization'],capabilities:['books','catalog','storefront','commerce'],sso:true,targetable:true,order:90,shellIntegration:'worker-injected'},
  {id:'publishing',name:'출판',shortName:'Publishing',url:'https://ekodi.kr/publishing',group:'knowledge',defaultSurface:'public',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['publishing','consultation','production','publishing-agency','distribution','studio'],sso:true,targetable:true,openSso:true,order:95,state:'live',shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1},
  {id:'journal',name:'에코디 저널',shortName:'Journal',url:'https://ekodi.kr/journal',group:'knowledge',defaultSurface:'public',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['journal','editorial','publishing','archive','feed'],sso:true,targetable:true,openSso:true,order:97,state:'live',readyLocales:['ko-KR','en','zh-CN','ja','vi'],shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1},
  {id:'lab',name:'에코디연구소',shortName:'Lab',url:'https://ekodi.kr/ekodilab',group:'knowledge',defaultSurface:'public',workspaceKinds:['person','organization','project'],capabilities:['research','projects','knowledge'],sso:true,targetable:true,order:100,shellIntegration:'shared-proxy'},
  {id:'social',name:'EKODI Social',shortName:'Social',url:'https://ekodi.kr/social',group:'community',defaultSurface:'workspace',workspaceKinds:['person','business','organization','church','community'],capabilities:['social','channels'],sso:true,targetable:true,openSso:true,order:110,shellIntegration:'worker-injected'},
  {id:'messenger',name:'EKODI Messenger',shortName:'Messenger',url:'https://ekodi.kr/messenger',group:'communication',defaultSurface:'workspace',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['messaging','ai-assist','handoff','notifications','commands'],sso:true,targetable:true,openSso:true,order:115,shellIntegration:'shared-proxy',authMode:'client',onboardingVersion:1},
  {id:'energy',name:'Energy AI',shortName:'Energy',url:'https://ekodi.kr/energy',group:'life',defaultSurface:'workspace',workspaceKinds:['person','business','organization'],capabilities:['energy','solar','electricity'],sso:true,targetable:true,openSso:true,order:120,shellIntegration:'worker-injected'},
  {id:'cafe',name:'에코디 카페',shortName:'Cafe',url:'https://ekodi.kr/cafe/',group:'community',defaultSurface:'public',workspaceKinds:['person','community','church','organization','project'],capabilities:['place','community','culture','local','imagination'],sso:true,targetable:true,order:125,state:'preparing',shellIntegration:'static-script',onboardingVersion:1},
  {id:'mall',name:'에코디몰',shortName:'Mall',url:'https://ekodi.kr/ekodimall',group:'business',defaultSurface:'public',workspaceKinds:['person','business','organization'],capabilities:['commerce','affiliate-curation','products'],sso:true,targetable:true,order:130,shellIntegration:'shared-proxy'},
  {id:'shop',name:'쇼핑플랫폼',shortName:'Shop',url:'https://ekodi.kr/shop/',group:'business',defaultSurface:'public',workspaceKinds:['person','business','organization','church','community'],capabilities:['commerce-platform','store-creation','multi-tenant'],sso:true,targetable:true,order:135,state:'planned',shellIntegration:'planned',onboardingVersion:1},
  {id:'delivery',name:'배달허브 AI',shortName:'배달허브',url:'https://ekodi.kr/delivery',group:'business',defaultSurface:'public',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['delivery-orchestration','delivery-request','dispatch-recommendation','settlement-preview','operations-ai'],sso:true,targetable:true,openSso:true,order:137,state:'live',shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1},
  {id:'local-commerce',name:'지역상권 상품권',shortName:'상권상품권',url:'https://ekodi.kr/local-commerce',group:'business',defaultSurface:'workspace',workspaceKinds:['person','business','organization','community','project'],capabilities:['local-commerce-wallet','voucher','coupon','points','merchant-redemption','settlement-review'],sso:true,targetable:true,openSso:true,order:138,state:'preparing',shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1,transactionMode:'promotional-value-only-external-settlement-recording'},
  {id:'trade',name:'EKODI Global Trading',shortName:'Trade',url:'https://ekodi.kr/ekodibiz/trade',group:'business',defaultSurface:'public',workspaceKinds:['business','organization'],capabilities:['trade','buyers','suppliers'],sso:true,targetable:true,order:140,shellIntegration:'worker-injected'},
  {id:'invest',name:'EKODI Investment',shortName:'Investment',url:'https://ekodi.kr/invest',group:'finance',defaultSurface:'workspace',workspaceKinds:['person','business','organization','project'],capabilities:['investment','research','due-diligence','ir','opportunities','portfolio-analysis','multi-broker-simulation'],sso:true,targetable:true,order:145,shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1,transactionMode:'analysis-and-connection-only'},
  {id:'money',name:'EKODI Money',shortName:'Money',url:'https://ekodi.kr/money/',group:'finance',defaultSurface:'workspace',workspaceKinds:['person','business','organization','church','community'],capabilities:['financial-cleanup','accounts','autopay','financial-relationships','decision-support','official-handoff'],sso:true,targetable:true,openSso:true,order:147,shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1,transactionMode:'human-confirmed-official-handoff'},
  {id:'pay',name:'EKODI Pay',shortName:'Pay',url:'https://ekodi.kr/ekodipay/',group:'finance',defaultSurface:'public',workspaceKinds:['person','business','organization'],capabilities:['payments','billing'],sso:true,targetable:true,order:150,shellIntegration:'worker-injected'},
  {id:'edu',name:'EKODI Education',shortName:'Education',url:'https://ekodi.kr/edu/',group:'knowledge',defaultSurface:'public',workspaceKinds:['person','church','community','organization'],capabilities:['education','courses','learning','admission','study','official-sources','planning'],sso:true,targetable:true,openSso:true,order:160,shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1},
  {id:'learn',name:'EKODI Learning Fabric',shortName:'Learning',url:'https://ekodi.kr/learn',group:'knowledge',defaultSurface:'public',workspaceKinds:['person','church','community','organization','project'],capabilities:['learning-fabric','skills','progress','practice','assessment','evidence','ai-coach'],sso:true,targetable:true,openSso:true,order:162,state:'live',shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1},
  {id:'support',name:'Support Opportunity AI',shortName:'Support',url:'https://ekodi.kr/support/',group:'business',defaultSurface:'workspace',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['government-support','opportunities','grants','official-sources','forms','project-lifecycle'],sso:true,targetable:true,openSso:true,order:165,shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1},
  {id:'media',name:'에코디미디어',shortName:'Media',url:'https://ekodi.kr/media/',group:'creator',defaultSurface:'public',workspaceKinds:['person','church','community','organization'],capabilities:['media','video','live'],sso:true,targetable:true,order:170,state:'planned',shellIntegration:'planned'},
  {id:'insurance',name:'에코디보험',shortName:'Insurance',url:'https://ekodi.kr/insurance',group:'life',defaultSurface:'public',workspaceKinds:['person','business','organization'],capabilities:['insurance','coverage','claims'],sso:true,targetable:true,order:180,state:'live',shellIntegration:'worker-injected'},
  {id:'mail',name:'EKODI Mail',shortName:'Mail',url:'https://ekodi.kr/mail/',group:'communication',defaultSurface:'workspace',workspaceKinds:['person','business','organization','church','community'],capabilities:['mail','communication'],sso:true,targetable:true,order:190,state:'planned',shellIntegration:'planned'},
  {id:'live',name:'EKODI Live',shortName:'Live',url:'https://ekodi.kr/live',group:'communication',defaultSurface:'public',workspaceKinds:['person','business','organization','church','community'],capabilities:['live','broadcast','site-visibility','recording-admin'],sso:true,targetable:true,order:200,state:'live',shellIntegration:'worker-injected',authMode:'client',onboardingVersion:1},
  {id:'cloud',name:'EKODI Cloud',shortName:'Cloud',url:'https://ekodi.kr/cloud/',group:'communication',defaultSurface:'workspace',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['files','collaboration','cloud'],sso:true,targetable:true,order:210,state:'planned',shellIntegration:'planned'},
  {id:'print',name:'에코디인쇄',shortName:'Print',url:'https://ekodi.kr/print',group:'business',defaultSurface:'public',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['print','design','orders','quotes'],sso:true,targetable:true,openSso:true,order:300,state:'live',shellIntegration:'worker-injected',onboardingVersion:1},
  {id:'homepage',name:'에코디 홈페이지',shortName:'Homepage',url:'https://ekodi.kr/homepage',group:'business',defaultSurface:'public',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['public-site','subscription','site-builder'],sso:true,targetable:true,openSso:true,order:305,state:'live',shellIntegration:'worker-injected',onboardingVersion:1},
  {id:'singles',name:'에코디 동행',shortName:'Together',url:'https://ekodi.kr/singles',group:'community',defaultSurface:'public',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['community','events','membership','matching-requests'],sso:true,targetable:true,openSso:true,order:310,state:'live',shellIntegration:'worker-injected',onboardingVersion:1},
  {id:'ai',name:'에코디 모두의 AI',shortName:'AI',url:'https://ekodi.kr/ai',group:'knowledge',defaultSurface:'public',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['assistant','interpreter','support-finder'],sso:true,targetable:true,openSso:true,order:315,state:'live',shellIntegration:'worker-injected',onboardingVersion:1},
  {id:'gongbang',name:'에코디공방',shortName:'Gongbang',url:'https://ekodi.kr/gongbang',group:'knowledge',defaultSurface:'public',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['making','learning','marketplace','commissions'],sso:true,targetable:true,openSso:true,order:320,state:'live',shellIntegration:'worker-injected',onboardingVersion:1},
  {id:'policy',name:'에코디정책',shortName:'Policy',url:'https://ekodi.kr/policy',group:'knowledge',defaultSurface:'public',workspaceKinds:['person','business','organization','church','community','project'],capabilities:['policy-intelligence','source-provenance','policy-stage-check','proposal-handoff'],sso:true,targetable:false,openSso:true,order:325,state:'live',shellIntegration:'worker-injected',onboardingVersion:1},
].map(service=>{
  const ownedSite=ownedCustomerSiteFor(service.id);
  const operatingModel=operatingModelForService(service.id);
  const userAccessPolicy=operatingModel==='customer-site'?null:(service.defaultSurface==='public'?COMMON_PUBLIC_ACCESS_POLICY:COMMON_USER_ACCESS_POLICY);
  const unifiedAuth=Object.freeze({requiredForUserPages:true,entry:'https://ekodi.kr/auth/',showCompactName:true,maxVisibleNameCharacters:12,publicViewingRequiresLogin:false,servicePermissionsServerVerified:true});
  return Object.freeze({...service,operatingModel,userAccessPolicy,unifiedAuth,tenantSlug:ownedSite?.slug||null,defaultActivityRole:ownedSite?.defaultActivityRole||null,defaultActivityRoleLabel:ownedSite?.defaultActivityRoleLabel||null});
});

const canonicalPath=value=>{
  const path=String(value||'/').replace(/\/+$/,'');
  return path||'/';
};
const canonicalKey=value=>{
  const url=value instanceof URL?value:new URL(value);
  return `${url.origin}${canonicalPath(url.pathname)}`;
};

export const EKODI_SERVICE_MANIFEST = Object.freeze({
  version: 22,
  updatedAt: '2026-09-24',
  identityModel: 'person-space-role',
  authorityModel: 'platform-admin-is-separate-from-tenant-activity',
  // v9 invalidates per-colo bundle=8 caches after externalizing five additional Shell CSS modules.
  // v8 invalidated per-colo /shell.js?bundle=7 caches after CSP-safe
  // external CSS migration; never reuse legacy inline-style bundle.
  shellVersion: 13,
  shellPolicy: 'required-for-user-facing-services',
  onboardingPolicyVersion: 1,
  userAccessPolicy: 'public-guide-workspace-member-content',
  services: Object.freeze(SERVICES)
});
export const EKODI_SERVICE_BY_ID = new Map(EKODI_SERVICE_MANIFEST.services.map(service=>[service.id,service]));
export const EKODI_SERVICE_BY_URL = new Map(EKODI_SERVICE_MANIFEST.services.map(service=>[canonicalKey(service.url),service]));
export const EKODI_SERVICES_BY_HOST = new Map();
for(const service of EKODI_SERVICE_MANIFEST.services){
  const host=new URL(service.url).hostname;
  const list=EKODI_SERVICES_BY_HOST.get(host)||[];
  list.push(service);
  EKODI_SERVICES_BY_HOST.set(host,list);
}
for(const list of EKODI_SERVICES_BY_HOST.values())list.sort((a,b)=>canonicalPath(new URL(b.url).pathname).length-canonicalPath(new URL(a.url).pathname).length);
export function serviceForHost(hostname){
  const list=EKODI_SERVICES_BY_HOST.get(String(hostname||'').toLowerCase())||[];
  if(list.length===1)return list[0];
  return list.find(service=>canonicalPath(new URL(service.url).pathname)==='/')||null;
}
export function serviceForUrl(value){
  let url;
  try{url=value instanceof URL?value:new URL(String(value||''));}catch{return null;}
  const path=canonicalPath(url.pathname);
  const list=EKODI_SERVICES_BY_HOST.get(url.hostname.toLowerCase())||[];
  return list.find(service=>{
    const base=canonicalPath(new URL(service.url).pathname);
    return base==='/'?path==='/':path===base||path.startsWith(`${base}/`);
  })||null;
}
export function serviceForId(id){return EKODI_SERVICE_BY_ID.get(String(id||'').toLowerCase())||null;}
