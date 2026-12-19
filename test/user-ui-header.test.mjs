import test from 'node:test';
// Execute non-tenant BBQ and Education fetch-boundary tests in the protected Shell CI lane.
import './education-non-tenant-chrome.test.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { shellCsp } from '../ekodi-shell-injector.js';
import { EKODI_USER_FOOTER, renderEkodiUserFooter } from '../config/user-footer.js';
import { EKODI_USER_EXPERIENCE_PROFILES } from '../config/user-ui-experience-profiles.js';
import { EKODI_LANGUAGE_REGISTRY } from '../config/language-registry.js';

const read=path=>readFile(new URL(`../${path}`,import.meta.url),'utf8');

test('user UI header/footer/language are shared user-surface-only modules',async()=>{
  const [header,footerClient,userLanguage,mediaMeeting,ccmPlayer,legacyMobileHeader,worker,principles,sharedCss,injector,shellPolicy]=await Promise.all([
    read('shell/user-ui-header.js'),
    read('shell/user-ui-footer.js'),
    read('shell/user-language.js'),
    read('shell/media-meeting-adapter.js'),
    read('shell/ccm-mr-player.js'),
    read('shell/mobile-fixed-header.js'),
    read('ekodi-shell-worker.js'),
    read('docs/user-ui-module-principles.md'),
    read('shell/user-ui-shell.css'),
    read('ekodi-shell-injector.js'),
    read('config/user-ui-shell.json')
  ]);

  // 회계공지 메뉴가 site-chrome 설정을 따르게 되어 공용 헤더 모듈이 8로 올랐다.
  // 푸터 모듈은 바뀌지 않았으므로 아래 핀은 7 그대로다.
  assert.match(header,/const VERSION=8/);
  assert.match(header,/https:\/\/ekodi\.kr\/workspace-api\/v1\/site-chrome\/public/);
  assert.match(header,/async function siteChrome\(\)/);
  assert.match(header,/USER_SURFACES=new Set\(\['public','workspace'\]\)/);
  assert.match(header,/DISABLED_MODES=new Set\(\['off','hidden','immersive'\]\)/);
  assert.match(sharedCss,/position:fixed!important/);
  assert.match(sharedCss,/left:50%!important/);
  assert.match(sharedCss,/text-align:center!important/);
  assert.match(header,/data-ekodi-user-header-spacer/);
  assert.match(header,/--ekodi-user-header-height/);
  assert.match(header,/window\.EKODIUserUIHeader/);
  assert.match(header,/ekodi:shell-theme/);
  assert.match(header,/data-ekodi-header-title/);
  assert.match(header,/findContentCanvas/);
  assert.match(header,/ResizeObserver\(updateContentFrame\)/);
  assert.match(header,/--ekodi-user-content-inline-size/);
  assert.match(header,/main-aligned-v1/);
  assert.doesNotMatch(header,/body\s*\{[^}]*text-align\s*:\s*center/is);
  // Read-only CSP guarantees: Shell shared chrome styles are external and
  // retain the previous responsive layout without runtime <style> injection.
  for(const runtime of [header,footerClient]){
    assert.match(runtime,/link\.rel='stylesheet'/);
    assert.match(runtime,/link\.href='\/shell\/user-ui-shell\.css'/);
    assert.match(runtime,/data-ekodi-user-ui-style/);
    assert.doesNotMatch(runtime,/document\.createElement\(['"]style['"]\)/);
    assert.doesNotMatch(runtime,/style\.textContent\s*=/);
  }
  assert.match(sharedCss,/EKODI-STRICT-CSP-CHROME-001/);
  assert.match(sharedCss,/footer\.foot \.foot-inner > \.ekodi-footer-traffic/);


  assert.equal(EKODI_USER_FOOTER.version,3);
  assert.equal(EKODI_USER_FOOTER.operator.businessRegistrationNumber,'213-13-01959');
  assert.equal(EKODI_USER_FOOTER.contact.email,'ekodibiz@gmail.com');
  assert.match(EKODI_USER_FOOTER.precedenceNotice,/별도 정책이 표시된 경우 해당 정책이 우선 적용됩니다/);
  const renderedFooter=renderEkodiUserFooter();
  assert.match(renderedFooter,/data-ekodi-user-footer="v3"/);
  assert.match(renderedFooter,/data-ekodi-legal-footer="user-shell-v2"/);
  assert.match(renderedFooter,/ekodi-user-ui-footer__copy/);
  assert.match(renderedFooter,/data-ekodi-i18n="privacy"/);
  assert.match(renderedFooter,/data-ekodi-i18n="terms"/);
  assert.match(renderedFooter,/data-ekodi-i18n="contact"/);
  assert.doesNotMatch(renderedFooter,/운영주체|사업장 소재지/);

  assert.match(worker,/userHeaderUrl\.pathname='\/user-ui-header\.js'/);
  assert.match(worker,/userFooterUrl\.pathname='\/user-ui-footer\.js'/);
  assert.match(worker,/userLanguageUrl\.pathname='\/user-language\.js'/);
  assert.match(worker,/mediaMeetingUrl\.pathname='\/media-meeting-adapter\.js'/);
  assert.match(worker,/USER_FOOTER_BOOTSTRAP/);
  assert.match(worker,/\/user-footer\.json/);
  assert.match(worker,/x-ekodi-user-ui-footer/);
  assert.match(worker,/x-ekodi-user-language/);
  assert.match(legacyMobileHeader,/if\(window\.__EKODI_USER_UI_HEADER_BOOTED\)return/);
  assert.match(legacyMobileHeader,/function isAdminSurface\(\)/);
  assert.match(legacyMobileHeader,/isAdminSurface\(\)\)\{detach\(\);return;\}/);
  assert.match(legacyMobileHeader,/attributeFilter:\['data-ekodi-shell-surface'\]/);

  assert.match(footerClient,/const VERSION=7/);
  assert.match(footerClient,/https:\/\/ekodi\.kr\/workspace-api\/v1\/site-chrome\/public/);
  assert.match(footerClient,/siteConfigPromise/);
  assert.match(sharedCss,/--ekodi-user-content-inline-size/);
  assert.match(sharedCss,/--ekodi-user-canvas-max,1240px/);
  assert.doesNotMatch(footerClient,/min\(1040px/);
  assert.match(footerClient,/__EKODI_USER_FOOTER_CONFIG__/);
  assert.match(footerClient,/user-footer\.json/);
  assert.match(footerClient,/ekodi-user-ui-footer__copy/);
  assert.match(footerClient,/data-ekodi-i18n/);
  assert.match(footerClient,/applyReadableFooter/);
  assert.match(footerClient,/--ekodi-user-footer-safe-text/);
  assert.match(footerClient,/dataset\.ekodiFooterContrast/);
  assert.doesNotMatch(footerClient,/213-13-01959/);
  assert.doesNotMatch(footerClient,/백련동1길 17-4/);
  assert.doesNotMatch(footerClient,/© 2026 EKODI · EKODIBIZ/);

  assert.match(userLanguage,/const VERSION=8/);
  assert.match(userLanguage,/const COOKIE_KEY='ekodi_locale'/);
  assert.match(userLanguage,/data-ekodi-language-control/);
  assert.match(userLanguage,/document\.documentElement\.lang=next/);
  assert.match(userLanguage,/ekodi:locale-change/);
  assert.match(userLanguage,/ko-KR/);
  assert.match(userLanguage,/zh-CN/);
  assert.match(userLanguage,/window\.EKODIUserLanguage/);
  assert.match(userLanguage,/FALLBACK_LOCALE='ko-KR'/);
  assert.doesNotMatch(userLanguage,/function placeFooterControl/);
  assert.match(userLanguage,/removeFooterLanguageControls/);
  assert.doesNotMatch(userLanguage,/icon\.textContent='🌐'/);
  assert.match(userLanguage,/border-radius:999px/);
  assert.match(userLanguage,/data-ekodi-language-notice/);
  assert.match(userLanguage,/isLocaleReady/);
  assert.match(injector,/data-ekodi-ready-locales/);
  assert.match(injector,/x-ekodi-ready-locales/);
  assert.match(userLanguage,/\.ekodi-user-language__option\[aria-pressed="true"\]\{background:#20362b!important;color:#fff!important\}/);
  assert.match(header,/data-ekodi-header-home/);
  assert.match(header,/serviceHomeUrl/);
  assert.match(header,/isIndividualSite/);
  assert.match(header,/isGlobalPlatformHeaderLink/);
  assert.match(header,/pruneIndividualSiteGlobalLinks/);
  assert.match(header,/isIndividualSite\(\)\?serviceHomeUrl\(\)\.toString\(\):String\(cfg\.homeUrl\)/);
  assert.match(header,/dataset\.ekodiHeaderScope='service-local'/);
  assert.match(header,/data-ekodi-operating-space-label/);
  assert.match(header,/function shouldShowOperatingSpaceLabel\(\)/);
  assert.match(header,/function canonicalPublicUserSurface\(\)/);
  assert.match(header,/host!=='ekodi\.kr'/);
  assert.match(header,/surface\(\)==='workspace'&&isIndividualSite\(\)&&!canonicalPublicUserSurface\(\)/);
  assert.match(header,/ensureOperatingSpaceLabel/);
  assert.match(header,/const existing=header\.querySelector/);
  assert.match(header,/badge\.textContent='운영공간'/);
  assert.match(header,/ensureOperatingSpaceLabel\(header\)/);
  assert.match(header,/ensureOperatingSpaceLabel\(header,siteNode\|\|operatingSpaceTarget\(header\)\)/);
  assert.match(header,/ekodi-user-ui-header-scope/);

  assert.match(header,/bindHomeAnchor\(header\)/);
  assert.match(header,/serviceHomeAnchor/);
  assert.match(header,/dataset\.ekodiHomeAnchor/);
  assert.match(header,/anchor\.setAttribute\('href',localAnchor\)/);
  assert.match(header,/if\(serviceHomeAnchor\(\)\)return/);
  assert.match(userLanguage,/notranslate/);
  assert.match(injector,/name=\"google\" content=\"notranslate\"/);
  assert.match(userLanguage,/__EKODI_LANGUAGE_REGISTRY__/);
  assert.match(userLanguage,/visibleLanguages/);
  assert.match(userLanguage,/languageChoiceAvailable/);
  assert.match(userLanguage,/replaceChildren/);
  assert.match(worker,/LANGUAGE_REGISTRY_BOOTSTRAP/);
  assert.match(worker,/language-registry[.]json/);

  assert.match(mediaMeeting,/const VERSION=3/);
  assert.match(mediaMeeting,/dataset\.ekodiLocale\|\|window\.EKODIUserLanguage/);
  assert.match(mediaMeeting,/window\.EKODIMediaMeetingAdapter/);
  assert.match(mediaMeeting,/https:\/\/ekodi\.kr\/social\/api\/media\/youtube\/status/); // SOCIAL-CANONICAL-001
  assert.doesNotMatch(mediaMeeting,/social\.ekodi\.kr/);
  assert.match(mediaMeeting,/POLL_MS=60_000/);
  assert.match(mediaMeeting,/data-ekodi-meeting-provider=\"jitsi\"/);
  assert.match(mediaMeeting,/data-ekodi-media-provider=\"youtube\"/);
  assert.match(mediaMeeting,/config\.defaultLanguage/);
  assert.match(mediaMeeting,/Preparing the next broadcast/);

  assert.match(ccmPlayer,/dataset\.ekodiCcmMr='v2'/);
  assert.match(ccmPlayer,/background:#fbfcfa!important/);
  assert.match(ccmPlayer,/aria-pressed="true"/);

  assert.match(sharedCss,/\.ekodi-user-ui-header\s*\{/);
  assert.match(sharedCss,/position:\s*fixed\s*!important/);
  assert.match(sharedCss,/\.ekodi-user-ui-footer\s*\{/);
  assert.match(sharedCss,/text-align:\s*center/);
  assert.match(sharedCss,/justify-content:\s*center/);
  assert.match(sharedCss,/\.ekodi-user-language\s*\{/);
  assert.match(sharedCss,/--ekodi-user-header-inline-gutter/);
  assert.match(sharedCss,/--ekodi-user-content-inline-size/);
  assert.match(sharedCss,/--ekodi-user-content-left/);
  assert.match(sharedCss,/Main-aligned Chrome Contract/);
  assert.match(sharedCss,/Selective geometry principle/);
  assert.match(sharedCss,/consumer-commerce/);
  assert.match(sharedCss,/body > \[data-ekodi-user-footer\] ~ \[data-ekodi-user-footer\]/);
  assert.match(footerClient,/dedupeSharedFooters/);
  assert.match(footerClient,/observeFooterChanges/);
  assert.match(sharedCss,/z-index:\s*2147483400/);
  assert.match(sharedCss,/overflow:\s*visible/);
  assert.match(userLanguage,/z-index:2147483400!important/);
  assert.match(sharedCss,/background:\s*var\(--ekodi-user-footer-background/);
  assert.match(sharedCss,/color:\s*var\(--ekodi-user-footer-text,\s*inherit\)/);
  assert.match(sharedCss,/font-family:\s*inherit/);
  assert.match(sharedCss,/\.ekodi-user-ui-footer__scope/);
  assert.match(sharedCss,/\[data-ekodi-legal-footer\]:not\(\.ekodi-user-ui-footer\):not\(\[data-ekodi-service-footer\]\)/);
  assert.doesNotMatch(sharedCss,/\.ekodi-user-ui-footer\s*\{[^}]*rgba\(250,\s*250,\s*247/is);
  assert.doesNotMatch(sharedCss,/\.ekodi-user-ui-footer\s*\{[^}]*rgba\(16,\s*21,\s*18/is);

  assert.match(injector,/SHELL_USER_UI_STYLE=`\$\{SHELL_ORIGIN\}\/user-ui-shell\.css\?v=\$\{EKODI_SERVICE_MANIFEST\.shellVersion\}`/);
  assert.match(injector,/renderEkodiUserFooter/);
  assert.match(injector,/options\?\.existingHeader!==true/);
  assert.match(injector,/new UserChromeInjector\(serviceId,addFallbackHeader,footerState\)/);
  assert.match(injector,/data-ekodi-user-ui-style/);
  assert.match(injector,/platformRoot\?'platform':'service-local'/);
  assert.match(injector,/platformRoot\?'[^']*사용자 계정':'사이트 도구'/);
  assert.match(injector,/platformRoot\?'<a class="ekodi-user-ui-header-fallback__my"/);
  assert.doesNotMatch(injector,/213-13-01959/);
  assert.doesNotMatch(injector,/백련동1길 17-4/);
  assert.doesNotMatch(injector,/data-ekodi-user-ui-shell-style/);

  const parsedPolicy=JSON.parse(shellPolicy);
  assert.match(parsedPolicy.footer.contentSource,/site chrome per operator/);
  assert.equal(parsedPolicy.footer.alignment,'center');
  assert.equal(parsedPolicy.footer.dedupe,'exactly-one-footer-per-site');
  assert.equal(parsedPolicy.footer.languageChoice,'forbidden');
  assert.equal(parsedPolicy.language.placement,'header-only');
  assert.equal(parsedPolicy.language.controlGeometry,'pill');
  assert.equal(parsedPolicy.language.visibleIcon,false);
  assert.equal(parsedPolicy.language.visibleLabel,false);
  assert.equal(parsedPolicy.principles.languageChoiceInHeaderOnly,true);
  assert.equal(parsedPolicy.principles.footerLanguageChoiceForbidden,true);
  assert.equal(parsedPolicy.principles.individualSiteHeaderStaysLocal,true);
  assert.equal(parsedPolicy.principles.publicSiteOperationalRoleLabelsForbidden,true);
  assert.ok(parsedPolicy.header.forbidden.includes('internal operating-space or administrator role labels on public surfaces'));
  assert.equal(parsedPolicy.header.surfaceMeaning.public,'brand and service identity only; do not expose internal operating-space or administrator terminology');
  assert.equal(parsedPolicy.header.surfaceMeaning.workspace,'operating context may be shown when it helps distinguish an authenticated workspace');
  assert.deepEqual(parsedPolicy.header.requiredMeaning,['current site identity','current service context','language choice']);
  assert.ok(parsedPolicy.header.forbidden.includes('global EKODI root or My EKODI links in individual-site headers'));
  assert.equal(parsedPolicy.header.alignment,'centered-canvas');
  assert.equal(parsedPolicy.principles.mainAlignedChrome,true);
  assert.equal(parsedPolicy.header.contentWidth,'match-adopted-main-canvas');
  assert.equal(parsedPolicy.footer.contentWidth,'match-adopted-main-canvas');
  assert.equal(parsedPolicy.contentFrame.alignment,'header-main-footer-content-edges-match');
  assert.equal(parsedPolicy.principles.selectiveRoundedInteraction,true);
  assert.equal(parsedPolicy.experienceProfiles.source,'config/user-ui-experience-profiles.js');
  assert.equal(parsedPolicy.experienceProfiles.strategy,'service-opt-in');
  assert.equal(EKODI_USER_EXPERIENCE_PROFILES.serviceProfiles.mall,'consumer-commerce');
  assert.equal(EKODI_USER_EXPERIENCE_PROFILES.profiles['consumer-commerce'].geometry.controlRadius,'999px');
  assert.match(worker,/USER_EXPERIENCE_PROFILES_BOOTSTRAP/);
  assert.match(worker,/x-ekodi-user-experience-profiles/);
  assert.match(parsedPolicy.footer.layout,/centered/);
  assert.match(parsedPolicy.footer.themePolicy,/inherit each service/);
  assert.equal(parsedPolicy.language.owner,'shared-shell');
  assert.equal(parsedPolicy.language.adminExcluded,true);
  assert.deepEqual(parsedPolicy.language.supported,EKODI_LANGUAGE_REGISTRY.languages.map(language=>language.locale));

  assert.match(principles,/consumer-commerce/);

  const strictCsp=shellCsp("default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'");
  assert.match(strictCsp,/style-src 'self' https:\/\/ekodi\.kr/);
  assert.doesNotMatch(strictCsp,/style-src[^;]*'unsafe-inline'/);

  assert.match(principles,/관리자 화면\(`admin`\)/);
  assert.match(principles,/각 사이트의 브랜드, 목적, 사용자 흐름/);
});


test('site-owned chrome takes precedence over shell-generated layout',async()=>{
  const [header,footer]=await Promise.all([read('shell/user-ui-header.js'),read('shell/user-ui-footer.js')]);
  assert.match(header,/isIndividualSite\(\)&&!header\.hasAttribute\(FALLBACK_ATTR\)/);
  assert.match(header,/native:true,fallback:false/);
  assert.match(footer,/function nativeFooter\(\)/);
  assert.match(footer,/function creditNativeFooter\(\)/);
  assert.match(footer,/EKODI \(에코디\)\. All rights reserved/);
  assert.match(footer,/if\(config\.operator\?\.businessRegistrationNumber\)/);
});

test('BBQ native footer keeps mandatory copyright and visit metrics inside its centered grid',async()=>{
 const footer=await read('shell/user-ui-footer.js');
 const css=await read('shell/user-ui-shell.css');
 assert.match(footer,/function bbqCenteredFooterHost\(footer\)/);
 assert.match(footer,/location\.pathname/);
 assert.match(footer,/footer\.matches\('\.foot,\.promise-footer'\)/);
 assert.match(footer,/footer\.querySelector\('\.foot-inner,\.promise-footer-inner'\)/);
 assert.match(footer,/host\?\.querySelector\('\.foot-copy,\.footer-copy'\)\|\|footer/);
 assert.match(footer,/appendText\(bbqCenteredFooterHost\(footer\)\|\|footer\.querySelector/);
 assert.match(css,/footer\.foot \.foot-inner > \.ekodi-footer-traffic/);
 assert.match(css,/footer\.promise-footer \.promise-footer-inner > \.ekodi-footer-traffic/);
 assert.match(css,/grid-column:1\/-1!important/);
 assert.match(css,/footer\.foot \.foot-copy > \[data-ekodi-copyright-credit\]/);
 assert.match(footer,/EKODI \(에코디\)\. All rights reserved/);
 // No blanket service exception or removal of the licensed copyright.
 assert.match(footer,/SERVICE_OWNED_FOOTER_SERVICES=new Set\(\)/);
 assert.doesNotMatch(footer,/SITE_COPYRIGHT_ATTR=null/);
});

test('EKODI platform history page keeps links to the ekodi.kr home in its header', async () => {
  const { readFile } = await import('node:fs/promises');
  const header = await readFile(new URL('../shell/user-ui-header.js', import.meta.url), 'utf8');
  assert.match(header, /new Set\(\['my','auth','admin','privacy','terms','api','shell','history'\]\)/);
});
