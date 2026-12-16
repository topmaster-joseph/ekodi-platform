import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as foundry from '../stats-foundry/analysis-engine.mjs';
import { welchTTest, chiSquare, pearson, olsRegression, cronbachAlpha, STATS_CORE_VERSION } from '../ai-control/stats-engine.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ref=JSON.parse(read('test/fixtures/ai-stats-scipy-reference.json'));
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${a} vs ${b}`);

test('EKODI-STATS-UNIFY-001: the browser core is byte-identical to stats-foundry',()=>{
  assert.equal(read('ai-control/stats-core.mjs'),read('stats-foundry/analysis-engine.mjs'),'run: cp stats-foundry/analysis-engine.mjs ai-control/stats-core.mjs');
  assert.equal(STATS_CORE_VERSION,foundry.ENGINE_VERSION);
});

test('the browser engine has no private math left — it imports the shared core',()=>{
  const src=read('ai-control/stats-engine.js');
  assert.match(src,/import \* as core from '\.\/stats-core\.mjs';/);
  for(const fn of ['function betacf','LANCZOS','function invert'])assert.ok(!src.includes(fn),`${fn} must live only in the shared core`);
});

test('/ai/stats and ekodi.kr/stats give the same numbers on the SciPy reference data',()=>{
  const w=welchTTest(ref.a,ref.b),f=foundry.tTestIndependent(ref.a,ref.b);close(w.t,f.t);close(w.p,f.p);close(w.p,ref.tp,1e-6);
  const c=chiSquare(ref.tab),fc=foundry.chiSquare(ref.tab);close(c.chi2,fc.chi2);close(c.p,fc.p);
  const r=pearson(ref.x,ref.y),fr=foundry.pearson(ref.x,ref.y);close(r.r,fr.r);close(r.p,fr.p);
  const o=olsRegression(ref.Y,[ref.x,ref.x2],['x','x2']),fo=foundry.olsRegression(ref.Y,[ref.x,ref.x2],['x','x2']);
  o.coefs.forEach((cf,i)=>{close(cf.b,fo.coefficients[i].estimate);close(cf.p,fo.coefficients[i].p)});close(o.pF,fo.p);
  close(cronbachAlpha(ref.items).alpha,foundry.cronbachAlpha(ref.items).alpha);
});

test('the AI worker serves the shared core next to the engine',()=>{
  assert.match(read('ai-control-worker.js'),/url\.pathname==='\/api\/stats\/stats-core\.mjs'\)return statsAsset\(request,env,'stats-core\.mjs'/);
});
