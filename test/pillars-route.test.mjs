import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PILLARS, isPillarsPath, routePillars, pillarsHtml, PILLARS_JS } from '../pillars-route.js';
import { PLATFORM_ROUTE_REGISTRY } from '../platform-route-registry.js';
import { ROOT_PATH_SITE_IDS } from '../traffic-intelligence.js';
const req=(p,m='GET')=>new Request('https://ekodi.kr'+p,{method:m});

test('four pillars in the governance order, each with registered footer-traffic sites',()=>{
  assert.deepEqual(PILLARS.map(p=>p.name),['에클레시아','코이노니아','디아스포라','희년']);
  for(const pillar of PILLARS){
    assert.ok(pillar.sites.length>=1&&pillar.planned.length>=1,pillar.id);
    for(const [path] of pillar.sites)assert.ok(ROOT_PATH_SITE_IDS[path],`${path} must be a registered traffic prefix`);
  }
});

test('route is registered, wired with the common shell and counted in footer stats',()=>{
  assert.ok(PLATFORM_ROUTE_REGISTRY.platformServices.includes('pillars'));
  assert.equal(ROOT_PATH_SITE_IDS.pillars,'pillars');
  assert.match(readFileSync(new URL('../shell/shell.js',import.meta.url),'utf8'),/ pillars/);
  assert.match(readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8'),/isPillarsPath\(url\.pathname\)\)\{const pillars=await routePillars\(request\);return injectEkodiShell\(pillars,'ekodi','public'\)/);
  assert.equal(isPillarsPath('/pillars'),true);assert.equal(isPillarsPath('/pillarsx'),false);
});

test('page lists every pillar and marks unconnected indicators honestly',async()=>{
  const res=await routePillars(req('/pillars'));
  assert.equal(res.status,200);assert.match(res.headers.get('content-security-policy'),/connect-src 'self'/);
  const html=await res.text();
  assert.match(html,/id="pillarsDashboard"/);
  for(const p of PILLARS)assert.ok(html.includes(`data-pillar="${p.id}"`));
  assert.match(html,/연결 예정/);assert.match(html,/5 미만은 개인 보호/);
  assert.doesNotMatch(html,/<script(?![^>]*\bsrc=)[^>]*>/);
});

test('client reads only the public anonymous summary and excludes suppressed counts from totals',()=>{
  assert.match(PILLARS_JS,/\/api\/telemetry\/public-summary\?site_path=/);
  assert.match(PILLARS_JS,/credentials:'omit'/);
  assert.match(PILLARS_JS,/c&&!c\.suppressed\?/);
  assert.doesNotMatch(PILLARS_JS,/innerHTML/);
  const others=[...PILLARS_JS.matchAll(/fetch\(([^,]+)/g)].map(m=>m[1]);
  assert.equal(others.length,1);
});

test('assets, HEAD, redirect and method guard',async()=>{
  assert.match((await routePillars(req('/pillars/app.js'))).headers.get('content-type'),/javascript/);
  assert.match((await routePillars(req('/pillars/app.css'))).headers.get('content-type'),/text\/css/);
  assert.equal(await (await routePillars(req('/pillars','HEAD'))).text(),'');
  assert.equal((await routePillars(req('/pillars/x'))).status,302);
  assert.equal((await routePillars(req('/pillars','POST'))).status,405);
  assert.equal(await routePillars(req('/other')),null);
  assert.ok(pillarsHtml().includes('에코디는 잘 가고 있는가'));
});
