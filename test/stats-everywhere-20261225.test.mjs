import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { routeStats, resetUpstreamStateForTest, resetSgisTokenForTest, statsHtml, STATS_JS } from '../stats-route.js';

const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const req=p=>new Request('https://ekodi.kr'+p);

test('brief: public, cross-origin readable, omits unconnected sources instead of inventing values',async()=>{
  resetUpstreamStateForTest();resetSgisTokenForTest();
  const r=await routeStats(req('/stats/api/brief'),{},null,{fetchImpl:async()=>{throw Error('no upstream')}});
  assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),'*');
  const j=await r.json();assert.equal(j.ok,true);assert.deepEqual(j.items,[]);assert.equal(j.link,'https://ekodi.kr/stats');
});

test('brief: ECOS connected → base rate and KRW/USD with source and period',async()=>{
  resetUpstreamStateForTest();
  const fetchImpl=async url=>{const parts=new URL(url).pathname.split('/');const stat=parts[8];
    return {ok:true,status:200,json:async()=>({StatisticSearch:{row:[{TIME:'202611',DATA_VALUE:stat==='722Y001'?'3.25':stat==='731Y004'?'1340.6':'120.4',UNIT_NAME:'x'}]}})}};
  const j=await (await routeStats(req('/stats/api/brief'),{ECOS_API_KEY:'ECOSTESTKEY12345'},null,{fetchImpl})).json();
  assert.deepEqual(j.items.map(x=>[x.id,x.value,x.source,x.basis]),[['base_rate',3.25,'한국은행 ECOS','2026.11'],['usdkrw',1340.6,'한국은행 ECOS','2026.11']]);
});

test('stats page shows the 오늘의 지표 row above the menu',()=>{
  const html=statsHtml();
  if(html)assert.ok(html.indexOf('id="stBrief"')<html.indexOf('class="st-tabs"'));
  assert.match(STATS_JS,/async function loadBriefRow\(\)/);assert.match(STATS_JS,/void loadBriefRow\(\)/);
});

test('shared strip v3: footer link only, card opens on click, off switch, strict CSP',async()=>{
  const [strip,css,footer,agents]=await Promise.all([read('shell/stats-strip.js'),read('shell/stats-strip.css'),read('shell/user-ui-footer.js'),read('AGENTS.md')]);
  assert.match(footer,/function loadStatsStrip\(\)/);assert.match(footer,/shell\/stats-strip\.js\?v=3/);assert.match(footer,/ekodiStatsStripLoader='v3'/);assert.doesNotMatch(footer,/dataset\.ekodiStatsStrip=/);
  // never inserted on its own: the only fetch lives inside the click toggle
  assert.equal((strip.match(/fetch\(API/g)||[]).length,1);
  assert.ok(strip.indexOf('fetch(API')>strip.indexOf('function toggle('),'fetch happens only in toggle');
  assert.ok(strip.indexOf('fetch(API')<strip.indexOf('function addLink('),'fetch is not part of boot');
  assert.match(strip,/addEventListener\('click',event=>\{event\.preventDefault\(\);toggle\(a\);\}\)/);
  assert.match(strip,/a\.href=PAGE/);assert.match(strip,/aria-expanded/);
  assert.match(strip,/flag\(\)==='off'\)return false/);assert.doesNotMatch(strip,/\/\^\(에코디\|ekodi\)\/i/);
  assert.match(strip,/credentials:'omit'/);assert.doesNotMatch(strip,/innerHTML|\.style\.|cssText|eval\(/);
  for(const seg of ['admin','my','stats','pay'])assert.match(strip,new RegExp(`'${seg}'`));
  assert.match(css,/\.ekodi-stats-strip__grid\{/);
  assert.match(agents,/EKODI-STATS-001/);assert.match(agents,/never inserted automatically/);
});

test('customer homepage sites: no stats link and no Space workspace shell',async()=>{
  const [site,router]=await Promise.all([read('homepage-subscription-site.js'),read('platform-router-entry-worker.js')]);
  assert.match(site,/<body data-ekodi-stats="off" data-ekodi-customer-site="homepage-subscription"/);
  const i=router.indexOf("==='space-homepage-subscription'");assert.ok(i>0);
  assert.ok(i<router.indexOf("return finalize(injectEkodiShell(rewriteWorkspaceShellAssets(routed),'space','workspace'"),'customer sites return before the workspace shell');
  assert.match(router.slice(i,i+200),/customer-homepage-site'\);return routed;/);
});
