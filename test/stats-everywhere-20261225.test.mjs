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

test('shared strip: loaded by the footer, on for 에코디/EKODI names or data-ekodi-stats="on", off switch, strict CSP',async()=>{
  const [strip,css,footer,agents]=await Promise.all([read('shell/stats-strip.js'),read('shell/stats-strip.css'),read('shell/user-ui-footer.js'),read('AGENTS.md')]);
  assert.match(footer,/function loadStatsStrip\(\)/);assert.match(footer,/shell\/stats-strip\.js\?v=2/);assert.match(footer,/ekodiStatsStripLoader/);assert.doesNotMatch(footer,/dataset\.ekodiStatsStrip=/);
  assert.match(strip,/document\.querySelector\('section\['\+ATTR\+'\]'\)/);
  assert.match(strip,/\/\^\(에코디\|ekodi\)\/i/);assert.match(strip,/f==='off'\)return false/);assert.match(strip,/f==='on'\)return true/);
  assert.match(strip,/credentials:'omit'/);assert.doesNotMatch(strip,/innerHTML|\.style\.|cssText|eval\(/);
  for(const seg of ['admin','my','stats','pay'])assert.match(strip,new RegExp(`'${seg}'`));
  assert.match(css,/\.ekodi-stats-strip__grid\{/);
  assert.match(agents,/EKODI-STATS-001/);
});
