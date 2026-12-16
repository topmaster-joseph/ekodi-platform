import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('AI 통계분석 도우미 is a registered direct-launch AI service',()=>{
  const service=JSON.parse(read('config/ai-execution-services.json')).services.find(item=>item.id==='ai-stats');
  assert.equal(service?.launchUrl,'https://ekodi.kr/ai/stats/');
  assert.equal(service?.deliveryMode,'direct');
  const capability=JSON.parse(read('config/capability-registry.json')).capabilities.find(item=>item.id==='core.stats');
  assert.equal(capability?.provider?.computation,'browser-deterministic');
  assert.equal(capability?.provider?.storage,'none');
  assert.ok(JSON.parse(read('config/workspace-packs.json')).packs.find(item=>item.id==='personal-starter')?.capabilities.includes('core.stats'));
});

test('stats page uses canonical relative assets and has no inline script',()=>{
  const html=read('ai-control/stats.html');
  assert.match(html,/href="\.\.\/api\/stats\/style/);
  assert.match(html,/src="\.\.\/api\/stats\/client/);
  assert.match(html,/href="\.\.\/">← 모두의 AI/);
  assert.doesNotMatch(html,/<script(?![^>]*\bsrc=)[^>]*>/);
  assert.match(html,/서버로 전송·저장되지 않습니다/);
});

test('client never calls the network and imports the deterministic engine',()=>{
  const client=read('ai-control/stats.js');
  assert.match(client,/from '\.\/engine\?v=/);
  assert.doesNotMatch(client,/fetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
  assert.match(client,/<th scope="col">\$\{esc\(h\)\}<\/th>/);
  assert.match(client,/<td>\$\{esc\(v\)\}<\/td>/);
});

test('worker serves page and assets with the AI CSP and surface headers',()=>{
  const worker=read('ai-control-worker.js');
  assert.match(worker,/url\.pathname==='\/stats'\)return new Response\(null,\{status:301,headers:\{location:'stats\/'/);
  for(const [path,asset] of [['/stats/',"'stats'"],['/api/stats/client',"'stats.js'"],['/api/stats/engine',"'stats-engine.js'"],['/api/stats/style',"'stats.css'"]])
    assert.ok(worker.includes(`url.pathname==='${path}')return statsAsset(request,env,${asset}`),path);
  const probe=JSON.parse(read('deploy/manifests/ai-control.worker.json')).worker.requests.find(item=>item.url==='https://ekodi.kr/ai/stats/');
  assert.ok(probe?.headerExpect.includes('x-ekodi-ai-surface: stats'));
});

test('stats helper points to 에코디통계 for official statistics and advanced methods',()=>{
  const html=read('ai-control/stats.html');
  assert.match(html,/<a href="\/stats" class="st-tab st-tab-out">공식 통계·고급 분석 → 에코디통계<\/a>/);
  assert.match(html,/<a href="\/stats">에코디통계<\/a>/);
});
