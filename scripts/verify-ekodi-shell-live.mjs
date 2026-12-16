import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { isQuotaCircuitBreak } from './cloudflare-quota-guard-lib.mjs';

const quotaConfig=JSON.parse(await readFile(fileURLToPath(new URL('../config/cloudflare-production-quota-guard.json',import.meta.url)),'utf8'));

const base=String(process.env.EKODI_SHELL_VERIFY_BASE||'https://ekodi.kr/shell').replace(/\/$/,'');
const release=String(process.env.GITHUB_SHA||Date.now()).slice(0,40);
const attempts=Math.max(1,Number(process.env.EKODI_SHELL_VERIFY_ATTEMPTS||18));
const delayMs=Math.max(0,Number(process.env.EKODI_SHELL_VERIFY_DELAY_MS||5000));
const allowAccessGate=String(process.env.EKODI_SHELL_ALLOW_ACCESS_GATE||'')==='1';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function read(path,attempt){
  const url=new URL(String(path).replace(/^\/+/,''),`${base}/`);
  url.searchParams.set('release',release);
  url.searchParams.set('attempt',String(attempt));
  try{
    const response=await fetch(url,{headers:{'cache-control':'no-cache','pragma':'no-cache'}});
    return {ok:response.ok,status:response.status,text:await response.text(),url:String(url),finalUrl:String(response.url||url),headers:response.headers};
  }catch(error){
    return {ok:false,status:0,text:'',url:String(url),finalUrl:String(url),error:String(error?.message||error),headers:new Headers()};
  }
}

function isCloudflareAccessGate(result){
  const target=String(result?.finalUrl||'').toLowerCase();
  const text=String(result?.text||'').toLowerCase();
  return target.includes('cloudflareaccess.com')||text.includes('cloudflare access')||text.includes('/cdn-cgi/access/login')||text.includes('cf-access-');
}

function parseJson(result,label,failures){
  if(!result.ok){failures.push(`${label}:http-${result.status||'network'}`);return null;}
  try{return JSON.parse(result.text);}catch{failures.push(`${label}:invalid-json`);return null;}
}

function includesAll(text,label,needles,failures){
  for(const needle of needles)if(!text.includes(needle))failures.push(`${label}:missing:${needle}`);
}

for(let attempt=1;attempt<=attempts;attempt++){
  // One essential probe owns the quota decision. Never fan out or retry after 429/1027.
  const healthResult=await read('/health',attempt);
  if(isQuotaCircuitBreak({status:healthResult.status,body:healthResult.text,config:quotaConfig.circuitBreaker})){
    console.error(`CF-QUOTA-001 circuit open at ${base}: health HTTP ${healthResult.status||'network'}; stopping live verification without retries or fan-out.`);
    process.exit(75);
  }
  const [manifestResult,footerConfigResult,languageRegistryResult,shellResult,userLanguageResult,characterRegistryResult,identityRegistryResult,founderAssetResult,themeResult,styleResult,userUiStyleResult]=await Promise.all([
    read('/manifest.json',attempt),read('/user-footer.json',attempt),read('/language-registry.json',attempt),read('/shell.js',attempt),read('/user-language.js',attempt),read('/character-registry.js',attempt),read('/character-identity-registry.js',attempt),read('/assets/ekodian/founder-face.webp',attempt),read('/theme.json',attempt),read('/workspace.css',attempt),read('/user-ui-shell.css',attempt),
  ]);
  const results=[healthResult,manifestResult,footerConfigResult,languageRegistryResult,shellResult,userLanguageResult,characterRegistryResult,identityRegistryResult,founderAssetResult,themeResult,styleResult,userUiStyleResult];
  const quotaBlocked=results.find(result=>isQuotaCircuitBreak({status:result.status,body:result.text,config:quotaConfig.circuitBreaker}));
  if(quotaBlocked){
    console.error(`CF-QUOTA-001 circuit opened during ${base} verification: HTTP ${quotaBlocked.status||'network'}; stopping immediately without retry.`);
    process.exit(75);
  }
  if(allowAccessGate&&results.every(result=>result.ok&&isCloudflareAccessGate(result))){
    console.log(`✅ EKODI Shell staging deployed at ${base}; endpoint is intentionally protected by Cloudflare Access, so content verification remains covered by the Shell contract test suite. release=${release}.`);
    process.exit(0);
  }

  const failures=[];
  const health=parseJson(healthResult,'health',failures);
  const manifest=parseJson(manifestResult,'manifest',failures);
  const footerConfig=parseJson(footerConfigResult,'user-footer',failures);
  const languageRegistry=parseJson(languageRegistryResult,'language-registry',failures);
  const theme=parseJson(themeResult,'theme',failures);
  if(!shellResult.ok)failures.push(`shell:http-${shellResult.status||'network'}`);
  if(!userLanguageResult.ok)failures.push(`user-language:http-${userLanguageResult.status||'network'}`);
  if(!characterRegistryResult.ok)failures.push(`character-registry:http-${characterRegistryResult.status||'network'}`);
  if(!identityRegistryResult.ok)failures.push(`character-identity:http-${identityRegistryResult.status||'network'}`);
  if(!founderAssetResult.ok)failures.push(`founder-asset:http-${founderAssetResult.status||'network'}`);
  else if(!String(founderAssetResult.headers?.get?.('content-type')||'').includes('image/webp'))failures.push('founder-asset:content-type');
  if(!styleResult.ok)failures.push(`workspace:http-${styleResult.status||'network'}`);
  if(!userUiStyleResult.ok)failures.push(`user-ui-style:http-${userUiStyleResult.status||'network'}`);

  if(health){
    if(health.identityModel!=='person-space-role')failures.push(`health:identityModel:${health.identityModel||'missing'}`);
    // Version 8 is the first bundle key after the 2026-11-27 strict-CSP
    // externalization. A still-running v7 worker is not a completed release.
    if(Number(health.shellVersion)<8)failures.push(`health:shellVersion:${health.shellVersion||'missing'}:requires-v8`);
    if(Number(health.userUIHeaderVersion)<1)failures.push(`health:userUIHeaderVersion:${health.userUIHeaderVersion||'missing'}`);
    if(Number(health.userUIFooterVersion)<2)failures.push(`health:userUIFooterVersion:${health.userUIFooterVersion||'missing'}`);
    if(Number(health.userAIEntryVersion)<1)failures.push(`health:userAIEntryVersion:${health.userAIEntryVersion||'missing'}`);
    if(Number(health.userLanguageVersion)<8)failures.push(`health:userLanguageVersion:${health.userLanguageVersion||'missing'}`);
    if(Number(health.mediaMeetingAdapterVersion)<2)failures.push(`health:mediaMeetingAdapterVersion:${health.mediaMeetingAdapterVersion||'missing'}`);
    if(Number(health.characterRegistryVersion)<3)failures.push(`health:characterRegistryVersion:${health.characterRegistryVersion||'missing'}`);
    if(Number(health.characterIdentityRegistryVersion)<2)failures.push(`health:characterIdentityRegistryVersion:${health.characterIdentityRegistryVersion||'missing'}`);
    if(Number(health.userCharacterVersion)<6)failures.push(`health:userCharacterVersion:${health.userCharacterVersion||'missing'}`);
    if(Number(health.adminUIShellVersion)<2)failures.push(`health:adminUIShellVersion:${health.adminUIShellVersion||'missing'}`);
    if(Number(health.publicSurfaceAdminVersion)<2)failures.push(`health:publicSurfaceAdminVersion:${health.publicSurfaceAdminVersion||'missing'}`);
    if(Number(health.messageUIVersion)<1)failures.push(`health:messageUIVersion:${health.messageUIVersion||'missing'}`);
    if(Number(health.illustrationSystemVersion)<1)failures.push(`health:illustrationSystemVersion:${health.illustrationSystemVersion||'missing'}`);
    if(Number(health.serviceDesignVersion)<1)failures.push(`health:serviceDesignVersion:${health.serviceDesignVersion||'missing'}`);
    if(Number(health.linkCompatVersion)<1)failures.push(`health:linkCompatVersion:${health.linkCompatVersion||'missing'}`);
  }
  if(manifest){
    if(manifest.shellPolicy!=='required-for-user-facing-services')failures.push(`manifest:shellPolicy:${manifest.shellPolicy||'missing'}`);
    if(!Array.isArray(manifest.services)||manifest.services.length<1)failures.push('manifest:services:missing');
    if(manifest.services?.some(service=>service.shellIntegration==='pending'))failures.push('manifest:pending-shell-integration');
    if(!manifest.services?.some(service=>service.defaultSurface==='workspace'))failures.push('manifest:no-workspace-surface');
    if(!manifest.services?.some(service=>service.defaultSurface==='public'))failures.push('manifest:no-public-surface');
    const biz=manifest.services?.find(service=>service.id==='biz');
    if(biz?.url!=='https://ekodi.kr/ekodibiz')failures.push(`manifest:biz-url:${biz?.url||'missing'}`);
  }
  if(footerConfig){
    if(Number(footerConfig.version)<2)failures.push(`user-footer:version:${footerConfig.version||'missing'}`);
    if(footerConfig.operator?.businessRegistrationNumber!=='213-13-01959')failures.push(`user-footer:brn:${footerConfig.operator?.businessRegistrationNumber||'missing'}`);
    if(footerConfig.contact?.email!=='ekodibiz@gmail.com')failures.push(`user-footer:email:${footerConfig.contact?.email||'missing'}`);
    const links=new Map((footerConfig.legalLinks||[]).map(item=>[item.label,item.href]));
    if(links.get('개인정보처리방침')!=='https://ekodi.kr/privacy')failures.push('user-footer:privacy-link');
    if(links.get('이용약관')!=='https://ekodi.kr/terms')failures.push('user-footer:terms-link');
    if(!String(footerConfig.precedenceNotice||'').includes('해당 정책이 우선 적용됩니다'))failures.push('user-footer:precedence-notice');
  }
  if(languageRegistry){
    if(Number(languageRegistry.version)<1)failures.push(`language-registry:version:${languageRegistry.version||'missing'}`);
    if(!Array.isArray(languageRegistry.languages)||languageRegistry.languages.length<6)failures.push('language-registry:languages');
    if(languageRegistry.policy?.visibility!=='published-only')failures.push(`language-registry:visibility:${languageRegistry.policy?.visibility||'missing'}`);
    if(languageRegistry.policy?.selectorVisibility!=='published-count-gte-2')failures.push(`language-registry:selectorVisibility:${languageRegistry.policy?.selectorVisibility||'missing'}`);
    if(languageRegistry.policy?.selectorFirstPaint!=='hidden-until-readiness-resolved')failures.push(`language-registry:selectorFirstPaint:${languageRegistry.policy?.selectorFirstPaint||'missing'}`);
  }
  if(theme){
    if(theme.publicExperience?.rotation!=='weekly-deterministic')failures.push(`theme:rotation:${theme.publicExperience?.rotation||'missing'}`);
    if(theme.publicExperience?.timezone!=='Asia/Seoul')failures.push(`theme:timezone:${theme.publicExperience?.timezone||'missing'}`);
  }
  // Real canonical bundled shell must contain both first-party external-style
  // adopters. A stale per-colo bundle=7 must never be accepted as v8.
  for(const signature of ["ekodiUserUiStyle='external-csp-v1'","ekodiUserCharacterStyle='external-csp-v1'"]){
    if(!shellResult.text.includes(signature))failures.push('shell:csp-external-style-source-missing:'+signature.split('=')[0]);
  }
  includesAll(shellResult.text,'shell',[
    'window.EKODIShell','내 공간 · My EKODI','EKODI 다음 행동','suggestedServices','모든 서비스 보기','ekodi:public-experience',
    'window.EKODIUserUIHeader','window.EKODIUserUIFooter','__EKODI_USER_AI_ENTRY_RETIRED__','window.EKODIMediaMeetingAdapter','https://ekodi.kr/social/api/media/youtube/status','window.__EKODI_USER_FOOTER_CONFIG__','user-footer.json','window.EKODICharacterRegistry','window.EKODICharacterIdentityRegistry','ekodi.ekodian-identity.v1','window.EKODIUserCharacter',
    'window.EKODIAdminUIShell','ekodi-admin-ui-shell-style','.side-brand','ekodi:admin-shell-ready',
    'window.EKODIPublicSurfaceAdmin','cross_origin_admin_target_forbidden','ekodi:public-admin-ready','window.open',"presentation:mode",
    'ekodi-mobile-fixed-header-style','data-ekodi-mobile-header-spacer','ResizeObserver','position:fixed!important',
    'window.EKODIMessage','window.EKODIIllustration','ekodiIllustrationSystem','window.EKODIServiceDesign','ekodiDesignInheritance','--ekodi-service-accent',
    '__EKODI_ECOSYSTEM_LINK_COMPAT',"'ekodibiz.kr':'biz'",'window.__EKODI_LANGUAGE_REGISTRY__','https://ekodi.kr/api/i18n/v1','visibleLanguages','removeFooterLanguageControls','TRAFFIC_TELEMETRY','globalPrivacyControl','sendTrafficBeacon'
  ],failures);
  const legacyI18nOrigins=['api','i18n'].map(label=>`https://${label}.${'ekodi.kr'}/api/i18n/v1`);
  if(legacyI18nOrigins.some(origin=>shellResult.text.includes(origin)))failures.push('shell:legacy-i18n-origin-present');
  if(shellResult.text.includes('https://social.ekodi.kr/api/media/youtube/status'))failures.push('shell:legacy-social-origin-present');
  if(shellResult.headers?.get?.('x-ekodi-media-meeting')!=='v2')failures.push(`shell:media-meeting:${shellResult.headers?.get?.('x-ekodi-media-meeting')||'missing'}`);
  if(shellResult.headers?.get?.('x-ekodi-character-registry')!=='v3')failures.push(`shell:character-registry:${shellResult.headers?.get?.('x-ekodi-character-registry')||'missing'}`);
  if(shellResult.headers?.get?.('x-ekodi-character-identity')!=='v2')failures.push(`shell:character-identity:${shellResult.headers?.get?.('x-ekodi-character-identity')||'missing'}`);
  if(shellResult.headers?.get?.('x-ekodi-user-character')!=='retired')failures.push(`shell:user-character:${shellResult.headers?.get?.('x-ekodi-user-character')||'missing'}`);
  if(shellResult.headers?.get?.('x-ekodi-user-ui-header')!=='v3')failures.push(`shell:user-ui-header:${shellResult.headers?.get?.('x-ekodi-user-ui-header')||'missing'}`);
  if(shellResult.headers?.get?.('x-ekodi-user-ai-entry')!=='retired')failures.push(`shell:user-ai-entry:${shellResult.headers?.get?.('x-ekodi-user-ai-entry')||'missing'}`);
  const expectedFooterHeader=footerConfig?.version?`v${Number(footerConfig.version)}`:'';
  if(expectedFooterHeader&&shellResult.headers?.get?.('x-ekodi-user-ui-footer')!==expectedFooterHeader)failures.push(`shell:user-ui-footer:${shellResult.headers?.get?.('x-ekodi-user-ui-footer')||'missing'}`);
  if(shellResult.headers?.get?.('x-ekodi-admin-ui-shell')!=='v2')failures.push(`shell:admin-ui-shell:${shellResult.headers?.get?.('x-ekodi-admin-ui-shell')||'missing'}`);
  if(shellResult.headers?.get?.('x-ekodi-public-surface-admin')!=='v2')failures.push(`shell:public-surface-admin:${shellResult.headers?.get?.('x-ekodi-public-surface-admin')||'missing'}`);
  if(shellResult.headers?.get?.('x-ekodi-message-ui')!=='v1')failures.push(`shell:message-ui-header:${shellResult.headers?.get?.('x-ekodi-message-ui')||'missing'}`);
  if(shellResult.headers?.get?.('x-ekodi-illustration-system')!=='v1')failures.push(`shell:illustration-header:${shellResult.headers?.get?.('x-ekodi-illustration-system')||'missing'}`);
  if(shellResult.headers?.get?.('x-ekodi-service-design')!=='v1')failures.push(`shell:service-design-header:${shellResult.headers?.get?.('x-ekodi-service-design')||'missing'}`);
  if(shellResult.headers?.get?.('x-ekodi-link-compat')!=='v1')failures.push(`shell:link-compat-header:${shellResult.headers?.get?.('x-ekodi-link-compat')||'missing'}`);
  includesAll(userLanguageResult.text,'user-language',['const VERSION=8','removeFooterLanguageControls','LEGACY_LANGUAGE_WIDGET_SELECTOR','data-ekodi-language-placement="header"','function languageChoiceAvailable(){return readinessResolved&&visibleLanguages().length>1;}','language_readiness_http_error','let readinessResolved=false;','readinessResolved=true;','language_readiness_invalid','setReadyLocales([FALLBACK_LOCALE])','if(!languageChoiceAvailable()){document.querySelector(\'[data-ekodi-language-placement="header"]\')?.remove();return;}'],failures);
  if(userLanguageResult.text.includes('function placeFooterControl'))failures.push('user-language:footer-selector-renderer-present');
  if(userLanguageResult.text.includes('data-ekodi-language-placement="footer"'))failures.push('user-language:footer-placement-present');
  if(userUiStyleResult.text.includes('data-ekodi-language-placement="footer"'))failures.push('user-ui-style:footer-language-placement-present');
  includesAll(styleResult.text,'workspace',['data-ekodi-shell-surface="workspace"','data-ekodi-document-surface'],failures);
  includesAll(userUiStyleResult.text,'user-ui-style',[
    '.ekodi-user-ui-header','.ekodi-user-ui-footer','.ekodi-user-ui-footer__copy','--ekodi-user-footer-background','[data-ekodi-user-header-spacer]',
    '--ekodi-user-canvas-max: 1240px','--ekodi-user-content-inline-size','--ekodi-user-content-left','[data-ekodi-user-layout="centered-v1"]','margin-inline: auto;'
  ],failures);

  const statuses=results.map(item=>item.status).join('/');
  if(!failures.length){
    console.log(`✅ EKODI Shell live verified at ${base}: statuses=${statuses}, services=${manifest.services.length}, userUI=header-v3/footer-${expectedFooterHeader||'current'}+ai-entry-v1+main-aligned-centered-v1+csp-safe-css, centralFooter=ok, language=header-only-v8, userCharacter=v6+identity-v2, adminUI=v2, publicAdmin=v2, messageUI=v1, illustrations=v1, serviceDesign=v1, linkCompat=v1, release=${release}.`);
    process.exit(0);
  }
  console.log(`Shell live verify ${attempt}/${attempts}: statuses=${statuses}; ${failures.join(' | ')}`);
  if(attempt<attempts)await sleep(delayMs);
}
console.error(`❌ EKODI Shell live verification failed at ${base} after ${attempts} attempts.`);
process.exit(1);
