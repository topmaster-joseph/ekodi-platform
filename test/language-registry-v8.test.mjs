import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { EKODI_SERVICE_MANIFEST } from '../ekodi-service-manifest.js';
import { LANGUAGE_ADMIN_AUTHORITIES, MANAGED_LANGUAGE_SITES } from '../config/managed-language-sites.js';
import {
  EKODI_LANGUAGE_REGISTRY,
  languageStatesForService,
  languageStatusSnapshot,
  normalizePlatformLocale,
  publishedLocalesForService,
  renderLanguageRegistryBootstrap
} from '../config/language-registry.js';

const read=path=>readFile(new URL(`../${path}`,import.meta.url),'utf8');

test('one central language registry owns platform language definitions',()=>{
  assert.equal(EKODI_LANGUAGE_REGISTRY.version,2);
  assert.equal(EKODI_LANGUAGE_REGISTRY.sourceLocale,'ko-KR');
  assert.equal(new Set(EKODI_LANGUAGE_REGISTRY.languages.map(item=>item.locale)).size,EKODI_LANGUAGE_REGISTRY.languages.length);
  assert.ok(EKODI_LANGUAGE_REGISTRY.languages.length>=9);
  assert.equal(normalizePlatformLocale('KO'),'ko-KR');
  assert.equal(normalizePlatformLocale('zh-Hans'),'zh-CN');
  assert.equal(normalizePlatformLocale('mya'),'my');
  assert.equal(EKODI_LANGUAGE_REGISTRY.policy.visibility,'published-only');
  assert.equal(EKODI_LANGUAGE_REGISTRY.policy.selectorVisibility,'published-count-gte-2');
  assert.equal(EKODI_LANGUAGE_REGISTRY.policy.selectorFirstPaint,'hidden-until-readiness-resolved');
  assert.match(renderLanguageRegistryBootstrap(),/__EKODI_LANGUAGE_REGISTRY__/);
});
test('public selectors expose only published locales and default new site languages to queued',()=>{
  assert.deepEqual(publishedLocalesForService('biz'),['ko-KR','en','zh-CN','ja','vi','ne']);
  assert.deepEqual(publishedLocalesForService('community'),['ko-KR']);
  const states=languageStatesForService('community');
  assert.equal(states.find(item=>item.locale==='ko-KR')?.status,'source');
  assert.equal(states.find(item=>item.locale==='en')?.status,'queued');
  assert.equal(states.find(item=>item.locale==='en')?.public,false);
  const biz=languageStatesForService('biz');
  assert.equal(biz.find(item=>item.locale==='en')?.status,'published');
  assert.equal(biz.find(item=>item.locale==='en')?.public,true);
});

test('status snapshot is read-only reporting for root plus every registered service',()=>{
  const snapshot=languageStatusSnapshot(EKODI_SERVICE_MANIFEST.services);
  assert.equal(snapshot.sites.length,EKODI_SERVICE_MANIFEST.services.length+1);
  assert.equal(snapshot.policy.visibility,'published-only');
  assert.equal(snapshot.policy.admin,'site-scoped-and-platform-aggregate-publication-control');
  assert.equal(snapshot.registryVersion,2);
  assert.ok(snapshot.publicationStates.published.public);
  assert.equal(snapshot.sites.find(site=>site.id==='community')?.multilingual,false);
  assert.equal(snapshot.sites.find(site=>site.id==='biz')?.multilingual,true);
  assert.equal(snapshot.sites.find(site=>site.id==='ekodi')?.publishedLocales.length,4);
});

test('every registered service has a site-scoped language admin authority',()=>{
  const missing=EKODI_SERVICE_MANIFEST.services.map(service=>service.id).filter(id=>!LANGUAGE_ADMIN_AUTHORITIES[id]);
  assert.deepEqual(missing,[]);
  assert.equal(LANGUAGE_ADMIN_AUTHORITIES['local-commerce']?.siteKey,'local-commerce');
  assert.equal(LANGUAGE_ADMIN_AUTHORITIES.cgma?.tenantSlug,'cheonggye');
});

test('shell and injector consume the registry instead of per-service language arrays',async()=>{
  const [manifest,injector,worker,runtime]=await Promise.all([
    read('ekodi-service-manifest.js'),read('ekodi-shell-injector.js'),read('ekodi-shell-worker.js'),read('shell/user-language.js')
  ]);
  assert.match(manifest,/readyLocales:/); // legacy metadata may remain during independent service migrations
  assert.match(injector,/publishedLocalesForService/);
  assert.doesNotMatch(injector,/serviceForId\(id\)\?\.readyLocales/);
  assert.match(worker,/LANGUAGE_REGISTRY_BOOTSTRAP/);
  assert.match(worker,/\/language-registry\.json/);
  assert.match(runtime,/const VERSION=8/);
  assert.match(runtime,/let readinessResolved=false;/);
  assert.match(runtime,/readinessResolved=true;/);
  assert.match(runtime,/visibleLanguages/);
  assert.match(runtime,/function languageChoiceAvailable\(\)\{return readinessResolved&&visibleLanguages\(\)\.length>1;\}/);
  assert.match(runtime,/if\(!languageChoiceAvailable\(\)\)\{document\.querySelector\('\[data-ekodi-language-placement="header"\]'\)\?\.remove\(\);return;\}/);
  // LANG-KO-EN-001 (2026-12-19): 언어 전환은 KO·EN 두 버튼 — 게시된 언어 중 한국어·영어만 보인다.
  assert.match(runtime,/const KO_EN=new Set\(\['ko-KR','en'\]\);/);
  assert.match(runtime,/SUPPORTED\.filter\(item=>KO_EN\.has\(item\.locale\)&&ready\.has\(item\.locale\)\)/);
  assert.match(runtime,/control\.replaceChildren\(\.\.\.visible\.map\(languageButton\)\)/);
  assert.match(runtime,/border-radius:999px/);
  assert.doesNotMatch(runtime,/createElement\('select'\)/);
  assert.doesNotMatch(runtime,/icon\.textContent='🌐'/);
  assert.doesNotMatch(runtime,/function placeFooterControl/);
  assert.match(runtime,/removeFooterLanguageControls/);
  assert.match(runtime,/LEGACY_LANGUAGE_WIDGET_SELECTOR/);
});

test('admin language page manages publication while keeping translation readiness guarded',async()=>{
  const [admin,api,menu,demand,build,siteWorker]=await Promise.all([
    read('admin-language-status.js'),read('api-worker.js'),read('admin-menu-registry.js'),read('admin-demand-loader.js'),read('scripts/build.mjs'),read('site-worker.js')
  ]);
  assert.match(admin,/api\/control\/language-status/);
  assert.match(admin,/method:'PUT'/);
  assert.match(admin,/data-language-action/);
  assert.match(api,/languagePublicationMatch/);
  assert.match(api,/setLanguagePublication/);
  assert.match(menu,/id: 'language-status'/);
  assert.match(demand,/admin-language-status\.js/);
  assert.match(build,/admin-language-status\.js/);
  assert.match(siteWorker,/\/admin-language-status\.js/);
});
