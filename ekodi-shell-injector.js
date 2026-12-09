import { EKODI_SERVICE_MANIFEST, serviceForId, serviceForHost as manifestServiceForHost } from './ekodi-service-manifest.js';
import { publishedLocalesForService } from './config/language-registry.js';
import { renderEkodiUserFooter } from './config/user-footer.js';
import { siteChromeDefaults } from './config/site-chrome-defaults.js';
import { resolveEkodiUiSurface } from './config/ui-surface-policy.js';

const SHELL_ORIGIN='https://ekodi.kr/shell';
const SHELL_CSP_ORIGIN='https://ekodi.kr';
const I18N_API_ORIGIN='https://ekodi.kr';
const SHELL_SCRIPT=`${SHELL_ORIGIN}/shell.js`;
const SHELL_WORKSPACE_STYLE=`${SHELL_ORIGIN}/workspace.css`;
const SHELL_USER_UI_STYLE=`${SHELL_ORIGIN}/user-ui-shell.css?v=${EKODI_SERVICE_MANIFEST.shellVersion}`;
const SHELL_CHARACTER_STYLE=`${SHELL_ORIGIN}/user-character.css?v=${EKODI_SERVICE_MANIFEST.shellVersion}`;
const PROGRESSIVE_HOME_SCRIPT=`${SHELL_ORIGIN}/progressive-home.js?v=${EKODI_SERVICE_MANIFEST.shellVersion}`;
const PROGRESSIVE_HOME_STYLE=`${SHELL_ORIGIN}/progressive-home.css?v=${EKODI_SERVICE_MANIFEST.shellVersion}`;
const INTERNAL_SURFACES=new Set(['workspace','admin','form','document','data']);
const USER_SURFACES=new Set(['public','workspace']);
const SERVICE_OWNED_FOOTER_SERVICES=new Set(['mission']);
const SHARED_FOOTER_REPLACES_LOCAL_FOOTER_SERVICES=new Set(['mall']);
const MY_SERVICE_ID='my';
const USER_UI_VERSION='v1';
const USER_LAYOUT_VERSION='centered-v1';
const USER_CHROME_HEADER='x-ekodi-user-chrome';
const TENANT_READABILITY_HEADER='x-ekodi-tenant-readability';
const TENANT_READABILITY_VERSION='v1';
const OPERATING_SPACE_LABEL_VERSION='v1';
const OPERATING_SPACE_LABEL_HEADER='x-ekodi-operating-space-label';
const SHELL_TENANT_READABILITY_STYLE=`${SHELL_ORIGIN}/user-ui-shell.css?tenant-readability=${TENANT_READABILITY_VERSION}`;
const SHELL_MOBILE_HEADER_SCRIPT=`${SHELL_ORIGIN}/mobile-fixed-header.js?tenant-readability=${TENANT_READABILITY_VERSION}`;
const ADMIN_BOOT_STYLE=`<style data-ekodi-admin-shell-boot>:where(.side-brand,.sidebar-brand,.admin-sidebar-brand,[data-ekodi-admin-sidebar-header],[data-ekodi-admin-brand]){display:none!important}</style>`;
const ADMIN_DIRECT_GOOGLE_SCRIPT=`${SHELL_CSP_ORIGIN}/admin-direct-google.js?v=20260924-v1`;
const SPECIAL_HOST_ALIASES=Object.freeze({
  'mall.ekodi.kr':'mall','mall.biz.ekodi.kr':'mall','trade.biz.ekodi.kr':'trade','pay.biz.ekodi.kr':'pay'
});
const ROOT_PATH_SERVICES=Object.freeze((EKODI_SERVICE_MANIFEST.services||[]).flatMap(service=>{
  try{
    const url=new URL(service.url);
    const path=url.pathname.replace(/\/+$/,'')||'/';
    if(url.hostname!=='ekodi.kr'||path==='/')return [];
    return [{path,serviceId:service.id}];
  }catch{return [];}
}).sort((a,b)=>b.path.length-a.path.length));

function extendDirective(csp,name,value){
  const parts=String(csp||'').split(';').map(v=>v.trim()).filter(Boolean);
  const index=parts.findIndex(part=>part===name||part.startsWith(`${name} `));
  if(index<0){parts.push(`${name} 'self' ${value}`);return parts.join('; ')}
  if(!parts[index].split(/\s+/).includes(value))parts[index]=`${parts[index]} ${value}`;
  return parts.join('; ');
}

function shellCsp(csp){
  let next=String(csp||'').trim();
  if(!next)next="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: https:; frame-ancestors 'none'; base-uri 'self'";
  next=extendDirective(next,'script-src',SHELL_CSP_ORIGIN);
  next=extendDirective(next,'style-src',SHELL_CSP_ORIGIN);
  next=extendDirective(next,'connect-src',SHELL_CSP_ORIGIN);
  next=extendDirective(next,'connect-src',I18N_API_ORIGIN);
  return next;
}

function visualLoadSeed(){try{const values=new Uint32Array(1);crypto.getRandomValues(values);return values[0].toString(36);}catch{return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;}}
function cleanSurface(value){const v=String(value||'').trim().toLowerCase();return /^[a-z-]{1,24}$/.test(v)?v:'';}
function cleanServiceId(value){return String(value||'').trim().toLowerCase().replace(/[^a-z0-9-]/g,'');}
function escapeHtml(value){return String(value||'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
function isMyEkodi(serviceId){return cleanServiceId(serviceId)===MY_SERVICE_ID;}
function serviceOwnsFooter(serviceId){return SERVICE_OWNED_FOOTER_SERVICES.has(cleanServiceId(serviceId));}
function sharedFooterReplacesLocalFooter(serviceId){return SHARED_FOOTER_REPLACES_LOCAL_FOOTER_SERVICES.has(cleanServiceId(serviceId));}
function defaultSurface(serviceId){return cleanSurface(serviceForId(serviceId)?.defaultSurface)||'public';}
function resolvedSurface(serviceId,surface=''){return cleanSurface(surface)||defaultSurface(serviceId);}
function userSurfaceForService(serviceId){return USER_SURFACES.has(defaultSurface(serviceId));}
function readyLocalesForService(serviceId){return publishedLocalesForService(cleanServiceId(serviceId)).join(' ');}
function serviceLabel(serviceId){const service=serviceForId(serviceId);return service?.shortName||service?.name||(serviceId==='ekodi'?'EKODI':'');}
function serviceHomeHref(serviceId){return serviceForId(cleanServiceId(serviceId))?.url||'https://ekodi.kr/';}
function userChromeAlreadyInjected(headers){return String(headers?.get?.(USER_CHROME_HEADER)||'').trim()===USER_UI_VERSION;}
function uiSurfaceFor(serviceId,surface,authorityScope='',contextKind=''){return resolveEkodiUiSurface({serviceId,shellSurface:surface,authorityScope,contextKind});}
function surfaceBootStyle(surface){
  if(surface==='admin')return ADMIN_BOOT_STYLE;
  return '';
}
function fallbackHeader(serviceId){
  const service=cleanServiceId(serviceId)||'ekodi';
  const label=escapeHtml(serviceLabel(service));
  const home=escapeHtml(serviceHomeHref(service));
  const platformRoot=service==='ekodi';
  const brand=platformRoot?'EKODI':label;
  const scope=platformRoot?'platform':'service-local';
  const context='<span class="ekodi-user-ui-fallback-header__context" data-ekodi-header-center aria-hidden="true"></span>';
  const account=platformRoot?'<a class="ekodi-user-ui-header-fallback__my" href="https://ekodi.kr/my/">My EKODI</a>':'';
  return `<header class="ekodi-user-ui-fallback-header" data-ekodi-user-header-root="${USER_UI_VERSION}" data-ekodi-user-header-fallback="${USER_UI_VERSION}" data-ekodi-header-scope="${scope}" role="banner"><div class="ekodi-user-ui-fallback-header__inner"><a class="ekodi-user-ui-fallback-header__brand" data-ekodi-header-home href="${home}" aria-label="${brand} 홈">${brand}</a>${context}<nav class="ekodi-user-ui-fallback-header__nav" data-ekodi-header-actions aria-label="${platformRoot?'사용자 계정':'사이트 도구'}">${account}</nav></div></header>`;
}

class ShellHtmlInjector{
  constructor(serviceId,uiSurface){this.serviceId=serviceId;this.uiSurface=uiSurface;}
  element(element){
    if(!isMyEkodi(this.serviceId))element.setAttribute('data-ekodi-global-nav','off');
    if(this.uiSurface)element.setAttribute('data-ekodi-ui-surface',this.uiSurface);
  }
}

class ShellHeadInjector{
  constructor(serviceId,surface,memberGate='shared'){this.serviceId=serviceId;this.surface=surface;this.memberGate=memberGate;}
  element(element){
    const service=cleanServiceId(this.serviceId);
    const surface=resolvedSurface(service,this.surface);
    const sharedStyle=INTERNAL_SURFACES.has(surface)?`<link rel="stylesheet" href="${SHELL_WORKSPACE_STYLE}" data-ekodi-workspace-style>`:'';
    const bootStyle=surfaceBootStyle(surface);
    const adminDirectGoogle=surface==='admin'?`<script src="${ADMIN_DIRECT_GOOGLE_SCRIPT}" defer data-ekodi-admin-direct-google="v1"></script>`:'';
    const visualShellMode=isMyEkodi(service)?'':` data-ekodi-shell="off"`;
    const memberGate=this.memberGate==='service-owned'?'service-owned':'shared';
    // Public pages already render usable content server-side; do not block
    // HTML parsing on the shared Shell bundle. Keep workspace/admin boot
    // timing unchanged until those authenticated surfaces are verified.
    const deferredPublicShell=surface==='public'?' defer':'';
    element.prepend(`${bootStyle}${sharedStyle}${adminDirectGoogle}<script src="${SHELL_SCRIPT}"${deferredPublicShell} data-ekodi-service="${service}" data-ekodi-surface="${surface}" data-ekodi-member-gate="${memberGate}"${visualShellMode}></script>`,{html:true});
  }
}

class UserUiHtmlInjector{
  constructor(serviceId,surface,uiSurface,progressiveHome=false){this.serviceId=serviceId;this.surface=surface;this.uiSurface=uiSurface;this.progressiveHome=progressiveHome;this.visualSeed=visualLoadSeed();}
  element(element){
    const service=cleanServiceId(this.serviceId)||'ekodi';
    element.setAttribute('data-ekodi-user-ui',USER_UI_VERSION);
    element.setAttribute('data-ekodi-service',service);
    element.setAttribute('data-ekodi-user-surface',resolvedSurface(this.serviceId,this.surface));
    element.setAttribute('data-ekodi-ui-surface',this.uiSurface||uiSurfaceFor(service,this.surface));
    if(this.progressiveHome)element.setAttribute('data-ekodi-home-focus-request','v1');
    element.setAttribute('data-ekodi-user-layout',USER_LAYOUT_VERSION);
    element.setAttribute('data-ekodi-visual-state','pending');
    element.setAttribute('data-ekodi-visual-seed',this.visualSeed);
    element.setAttribute('data-ekodi-ready-locales',readyLocalesForService(service));
    if(serviceOwnsFooter(service))element.setAttribute('data-ekodi-footer-mode','service');
  }
}
class UserUiHeadInjector{element(element){element.append(`<meta name="google" content="notranslate" data-ekodi-browser-translation="native-i18n"><link rel="stylesheet" href="${SHELL_USER_UI_STYLE}" data-ekodi-user-ui-style="${USER_UI_VERSION}"><link rel="stylesheet" href="${SHELL_CHARACTER_STYLE}" data-ekodi-user-character-style="v1">`,{html:true});}}
class UserHeaderAdopter{
  constructor(){this.seen=false;}
  element(element){
    if(this.seen)return;
    // EKODI-HEADER-OPTOUT-001: a page section marked up as <header> (e.g. a hero) can opt out
    // with data-ekodi-user-header="off"; the shared header then becomes the real top header.
    if(String(element.getAttribute('data-ekodi-user-header')||'').toLowerCase()==='off')return;
    this.seen=true;
    element.setAttribute('data-ekodi-user-header-root',USER_UI_VERSION);
    if(!element.getAttribute('role'))element.setAttribute('role','banner');
  }
}
class UserCanvasAdopter{
  constructor(){this.seen=false;}
  element(element){
    if(this.seen)return;
    this.seen=true;
    element.setAttribute('data-ekodi-user-canvas',USER_LAYOUT_VERSION);
  }
}
class UserFooterCanonicalizer{
  constructor(serviceId){this.serviceId=cleanServiceId(serviceId);this.hasNativeFooter=false;}
  element(element){
    const classes=String(element.getAttribute('class')||'').split(/\s+/).filter(Boolean);
    const shared=classes.includes('ekodi-user-ui-footer');
    if(shared&&!serviceOwnsFooter(this.serviceId)){element.remove();return;}
    if(sharedFooterReplacesLocalFooter(this.serviceId)){element.remove();return;}
    if(!shared){
      this.hasNativeFooter=true;
      element.setAttribute('data-ekodi-service-footer','true');
    }
  }
}
class UserChromeInjector{
  constructor(serviceId,addFallbackHeader=true,footerState=null){this.serviceId=serviceId;this.addFallbackHeader=addFallbackHeader;this.footerState=footerState;}
  element(element){
    if(this.addFallbackHeader)element.prepend(fallbackHeader(this.serviceId),{html:true});
    // Defer until </body> so native site footers can be detected first.
    element.onEndTag(tag=>{
      if(serviceOwnsFooter(this.serviceId)||this.footerState?.hasNativeFooter)return;
      const defaults=siteChromeDefaults(serviceLabel(this.serviceId),serviceHomeHref(this.serviceId));
      tag.before(renderEkodiUserFooter(defaults.footer),{html:true});
    });
  }
}


class TenantReadabilityHtmlInjector{
  element(element){element.setAttribute('data-ekodi-tenant-readability',TENANT_READABILITY_VERSION);}
}
class TenantReadabilityHeadInjector{
  element(element){element.append(`<link rel="stylesheet" href="${SHELL_TENANT_READABILITY_STYLE}" data-ekodi-tenant-readability-style="${TENANT_READABILITY_VERSION}"><script src="${SHELL_MOBILE_HEADER_SCRIPT}" defer data-ekodi-tenant-mobile-header="${TENANT_READABILITY_VERSION}"></script><script type="module" src="/points-presence-boot.js" data-ekodi-points-boot="v1"></script>`,{html:true});}
}
class TenantOperatingSpaceExistingMarkerRemover{
  element(element){element.remove();}
}
class TenantReadabilityHeaderAdopter{
  constructor(){this.seen=false;}
  element(element){
    if(this.seen)return;
    this.seen=true;
    element.setAttribute('data-ekodi-fixed-header',TENANT_READABILITY_VERSION);
    if(!element.getAttribute('role'))element.setAttribute('role','banner');
  }
}

export function injectEkodiTenantReadability(response,options={}){
  if(!response)return response;
  const contentType=String(response.headers.get('content-type')||'').toLowerCase();
  if(!contentType.includes('text/html'))return response;
  const operatingSpace=options?.operatingSpace!==false;
  const forceOperatingSpace=operatingSpace&&options?.forceOperatingSpace===true;
  const alreadyReadable=String(response.headers.get(TENANT_READABILITY_HEADER)||'').trim()===TENANT_READABILITY_VERSION;
  if(alreadyReadable&&!forceOperatingSpace)return response;
  const sharedUiAlreadyPresent=String(response.headers.get('x-ekodi-shell')||'').trim()==='v2'||String(response.headers.get('x-ekodi-user-ui')||'').trim()===USER_UI_VERSION;
  const headers=new Headers(response.headers);
  const csp=headers.get('content-security-policy');
  if(csp){
    let next=extendDirective(csp,'style-src',SHELL_CSP_ORIGIN);
    next=extendDirective(next,'script-src',SHELL_CSP_ORIGIN);
    headers.set('content-security-policy',next);
  }
  headers.set(TENANT_READABILITY_HEADER,TENANT_READABILITY_VERSION);
  if(operatingSpace)headers.set(OPERATING_SPACE_LABEL_HEADER,OPERATING_SPACE_LABEL_VERSION);
  if(typeof HTMLRewriter!=='function')return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  const headerAdopter=new TenantReadabilityHeaderAdopter();
  let rewriter=new HTMLRewriter()
    .on('html',new TenantReadabilityHtmlInjector());
  if(!sharedUiAlreadyPresent)rewriter=rewriter.on('head',new TenantReadabilityHeadInjector());
  rewriter=rewriter
    .on('header',headerAdopter)
    .on('.site-header',headerAdopter)
    .on('.topbar',headerAdopter)
    .on('.app-header',headerAdopter)
    .on('.main-header',headerAdopter)
    .on('[role="banner"]',headerAdopter)
    .on('.sf-header',headerAdopter)
    .on('.yp-top',headerAdopter)
    .on('.top',headerAdopter)
    .on('[data-ekodi-fixed-header]',headerAdopter);
  if(operatingSpace)rewriter=rewriter.on('[data-ekodi-operating-space-label]',new TenantOperatingSpaceExistingMarkerRemover());
  return rewriter.transform(new Response(response.body,{status:response.status,statusText:response.statusText,headers}));
}

class ProgressiveHomeHtmlInjector{element(element){element.setAttribute('data-ekodi-home-focus-request','v1');element.setAttribute('data-ekodi-progressive-home-engine','v1');}}
class ProgressiveHomeHeadInjector{element(element){element.append(`<link rel="stylesheet" href="${PROGRESSIVE_HOME_STYLE}" data-ekodi-progressive-home-style="v1"><script src="${PROGRESSIVE_HOME_SCRIPT}" defer data-ekodi-progressive-home-script="v1"></script>`,{html:true});}}

export function injectEkodiProgressiveHome(response){
  if(!response)return response;
  const contentType=String(response.headers.get('content-type')||'').toLowerCase();
  if(!contentType.includes('text/html'))return response;
  if(String(response.headers.get('x-ekodi-home-focus-request')||'')==='v1')return response;
  const headers=new Headers(response.headers);
  const csp=headers.get('content-security-policy');
  if(csp){headers.set('content-security-policy',extendDirective(extendDirective(csp,'script-src',SHELL_CSP_ORIGIN),'style-src',SHELL_CSP_ORIGIN));}
  headers.set('x-ekodi-home-focus-request','v1');
  headers.set('x-ekodi-progressive-home-engine','v1');
  return new HTMLRewriter()
    .on('html',new ProgressiveHomeHtmlInjector())
    .on('head',new ProgressiveHomeHeadInjector())
    .transform(new Response(response.body,{status:response.status,statusText:response.statusText,headers}));
}

export function injectEkodiUserUi(response,serviceId='ekodi',surface='public',options={}){
  if(!response)return response;
  const contentType=String(response.headers.get('content-type')||'').toLowerCase();
  const resolved=resolvedSurface(serviceId,surface);
  if(!contentType.includes('text/html')||!USER_SURFACES.has(resolved))return response;
  const alreadyHasChrome=userChromeAlreadyInjected(response.headers);
  const uiSurface=cleanSurface(options?.uiSurface)||uiSurfaceFor(serviceId,resolved,options?.authorityScope,options?.contextKind);
  const progressiveHome=Boolean(options?.progressiveHome)&&uiSurface!=='platform-public'&&cleanServiceId(serviceId)!=='church';
  const headers=new Headers(response.headers);
  const csp=headers.get('content-security-policy');
  if(csp)headers.set('content-security-policy',extendDirective(csp,'style-src',SHELL_ORIGIN));
  headers.set('x-ekodi-user-ui',USER_UI_VERSION);
  headers.set('x-ekodi-user-ui-surface',resolved);
  headers.set('x-ekodi-ui-surface',uiSurface);
  headers.set('x-ekodi-user-layout',USER_LAYOUT_VERSION);
  if(progressiveHome)headers.set('x-ekodi-home-focus-request','v1');else headers.delete('x-ekodi-home-focus-request');
  headers.set('x-ekodi-ready-locales',readyLocalesForService(serviceId));
  headers.set('x-ekodi-user-footer',serviceOwnsFooter(serviceId)?'service':'shared');
  headers.set(USER_CHROME_HEADER,USER_UI_VERSION);
  const headerAdopter=new UserHeaderAdopter();
  const canvasAdopter=new UserCanvasAdopter();
  let rewriter=new HTMLRewriter()
    .on('html',new UserUiHtmlInjector(serviceId,resolved,uiSurface,progressiveHome))
    .on('head',new UserUiHeadInjector())
    .on('main',canvasAdopter)
    .on('[role="main"]',canvasAdopter)
    .on('header',headerAdopter)
    .on('.site-header',headerAdopter)
    .on('.topbar',headerAdopter)
    .on('.app-header',headerAdopter)
    .on('.main-header',headerAdopter)
    .on('[data-ekodi-fixed-header]',headerAdopter);
  if(!alreadyHasChrome){
    const addFallbackHeader=options?.existingHeader!==true;
    const footerState=new UserFooterCanonicalizer(serviceId);
    rewriter=rewriter
      .on('footer',footerState)
      .on('body',new UserChromeInjector(serviceId,addFallbackHeader,footerState));
  }
  return rewriter.transform(new Response(response.body,{status:response.status,statusText:response.statusText,headers}));
}

export function injectEkodiShell(response,serviceId,surface='',options={}){
  if(!response||!serviceId)return response;
  // Defense in depth: no shared Shell rewriting of the independently routed
  // Control operating console, even if a caller accidentally requests it.
  const route=String(response.headers.get('x-ekodi-route')||'').toLowerCase();
  const canonical=String(response.headers.get('x-ekodi-canonical-surface')||'').toLowerCase();
  if(route==='control-surface'||canonical==='control')return response;
  const contentType=String(response.headers.get('content-type')||'').toLowerCase();
  if(!contentType.includes('text/html'))return response;
  const resolved=resolvedSurface(serviceId,surface);
  const memberGate=options?.memberGate==='service-owned'?'service-owned':'shared';
  const authorityScope=String(response.headers.get('x-ekodi-authority-scope')||options?.authorityScope||'');
  const uiSurface=uiSurfaceFor(serviceId,resolved,authorityScope,options?.contextKind||'');
  const headers=new Headers(response.headers);
  headers.set('content-security-policy',shellCsp(headers.get('content-security-policy')));
  headers.set('x-ekodi-shell','v2');
  headers.set('x-ekodi-surface',resolved);
  headers.set('x-ekodi-ui-surface',uiSurface);
  headers.set('x-ekodi-user-shortcuts',isMyEkodi(serviceId)?'my-only':'hidden');
  const transformed=new HTMLRewriter()
    .on('html',new ShellHtmlInjector(serviceId,uiSurface))
    .on('head',new ShellHeadInjector(serviceId,resolved,memberGate))
    .transform(new Response(response.body,{status:response.status,statusText:response.statusText,headers}));
  return injectEkodiUserUi(transformed,serviceId,resolved,{...options,uiSurface,authorityScope});
}

export function shellServiceForHost(hostname){
  const host=String(hostname||'').trim().toLowerCase();
  if(!host||host==='ekodi.kr'||host==='www.ekodi.kr'||host==='admin.ekodi.kr')return '';
  const alias=SPECIAL_HOST_ALIASES[host];
  if(alias&&userSurfaceForService(alias))return alias;
  const service=manifestServiceForHost(host);
  if(!service||!userSurfaceForService(service.id))return '';
  return service.id;
}

export function shellServiceForRootPath(pathname){
  const path=`/${String(pathname||'/').split('?')[0].split('#')[0].replace(/^\/+|\/+$/g,'')}`.replace(/\/$/,'')||'/';
  for(const entry of ROOT_PATH_SERVICES){
    if((path===entry.path||path.startsWith(`${entry.path}/`))&&userSurfaceForService(entry.serviceId))return entry.serviceId;
  }
  return '';
}

export { SHELL_ORIGIN, SHELL_SCRIPT, SHELL_WORKSPACE_STYLE, SHELL_USER_UI_STYLE, SHELL_CHARACTER_STYLE, SHELL_TENANT_READABILITY_STYLE, SHELL_MOBILE_HEADER_SCRIPT, USER_UI_VERSION, USER_LAYOUT_VERSION, USER_CHROME_HEADER, TENANT_READABILITY_HEADER, TENANT_READABILITY_VERSION, userChromeAlreadyInjected, shellCsp };
