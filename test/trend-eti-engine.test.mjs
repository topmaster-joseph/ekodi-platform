// Synthetic TEST fixtures only — never production data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeEti, resolveWeights, changeRates, forecast, classifyLifecycle, interestScore, strategyFor, DEFAULT_WEIGHTS, DIMENSIONS } from '../trend-foundry/eti-engine.mjs';

const NOW=new Date('2026-12-05T00:00:00Z');
const series=(days,f)=>Array.from({length:days},(_,i)=>({date:new Date(Date.UTC(2025,9,1)+i*86400000).toISOString().slice(0,10),value:f(i,days)}));
const flat=v=>series(420,()=>v);
const rising=series(420,(i,n)=>i<n-56?1000:i<n-28?1200:2000);

test('weights: defaults sum to 1, invalid admin weights fall back, valid ones apply',()=>{
  assert.equal(Math.round(Object.values(DEFAULT_WEIGHTS).reduce((a,b)=>a+b,0)*1e6),1e6);
  assert.equal(resolveWeights('{bad').source,'default');
  assert.equal(resolveWeights({...DEFAULT_WEIGHTS,interest:0.5}).error,'weights_must_sum_to_1');
  const eq=Object.fromEntries(DIMENSIONS.map(d=>[d.id,1/7]));eq.social=1-6/7;
  assert.equal(resolveWeights(JSON.stringify(eq)).source,'admin');
});

test('no data → no score (never invents an index)',()=>{
  const r=computeEti({},{now:NOW});
  assert.equal(r.eti,null);assert.equal(r.status,'insufficient_data');assert.equal(r.lifecycle,'unknown');
  const short=computeEti({attention:{ko:series(40,()=>100)}},{now:NOW});assert.equal(short.eti,null);
});

test('reproducible: same input gives same ETI, bounded 0..100, contributions sum to ETI',()=>{
  const a=computeEti({attention:{ko:rising,en:flat(500)}},{now:NOW}),b=computeEti({attention:{ko:rising,en:flat(500)}},{now:NOW});
  assert.deepEqual(a,b);assert.ok(a.eti>=0&&a.eti<=100);
  const sum=a.dimensions.reduce((s,d)=>s+(d.contribution||0),0);assert.ok(Math.abs(sum-a.eti)<0.5);
  assert.ok(a.reliability>=0&&a.reliability<=100);assert.ok(a.explanation.length>=2);
});

test('velocity/acceleration reflect observed change; flat topic scores 50 on velocity',()=>{
  const r=changeRates(rising);assert.ok(Math.abs(r.velocity-(2000/1200-1))<1e-9);
  const up=computeEti({attention:{ko:rising}},{now:NOW}),fl=computeEti({attention:{ko:flat(1500)}},{now:NOW});
  assert.ok(up.dimensions.find(d=>d.id==='velocity').score>70);assert.equal(fl.dimensions.find(d=>d.id==='velocity').score,50);
  assert.equal(fl.lifecycle,'mature');
});

test('news and research enter as separate dimensions; spread counts rising sources',()=>{
  const news=series(90,(i,n)=>i<n-28?5:10);
  const r=computeEti({attention:{ko:rising,en:rising},news,research:{2023:100,2024:150,2025:300,2026:120}},{now:NOW});
  assert.ok(r.dimensions.find(d=>d.id==='social').score>60);
  assert.ok(r.dimensions.find(d=>d.id==='industrial').score>70);
  assert.equal(r.dimensions.find(d=>d.id==='spread').score,100);
  const few=computeEti({attention:{ko:rising},research:{2024:5,2025:9}},{now:NOW});assert.equal(few.dimensions.find(d=>d.id==='industrial').score,null);
});

test('interest scale and lifecycle rules',()=>{
  assert.equal(interestScore(5),0);assert.equal(Math.round(interestScore(100000)),100);assert.equal(interestScore(null),null);
  assert.equal(classifyLifecycle({interest:20,velocity:80}),'signal');
  assert.equal(classifyLifecycle({interest:40,velocity:80,acceleration:70}),'emerging');
  assert.equal(classifyLifecycle({interest:70,velocity:80}),'growth');
  assert.equal(classifyLifecycle({interest:70,velocity:20}),'decline');
  assert.equal(classifyLifecycle({interest:70,velocity:80},{slump:{first:100,trough:50,recent:90}}),'resurgence');
  assert.equal(classifyLifecycle({interest:70,velocity:80},{slump:{first:100,trough:75,recent:110}}),'growth'); // seasonal dip is not a resurgence
  assert.equal(classifyLifecycle({interest:null,velocity:80}),'unknown');
});

test('forecast: needs history, gives interval and holdout backtest',()=>{
  assert.equal(forecast(series(100,()=>10)).status,'insufficient_data');
  const f=forecast(series(420,i=>100+i));assert.equal(f.status,'ok');
  assert.equal(f.horizons.length,2);for(const h of f.horizons)assert.ok(h.lo80<=h.mid&&h.mid<=h.hi80);
  assert.ok(f.backtest.mape!=null&&f.backtest.mape<0.1);assert.ok(f.weeklySlopePct>0);
});

test('strategy is labelled rule-based and covers what/why/when/how per audience',()=>{
  const s=strategyFor('growth');assert.equal(s.basis,'rule_based');assert.match(s.label,/AI 해석 아님/);
  assert.ok(s.actions.length>=6);for(const a of s.actions)for(const k of ['what','why','when','how'])assert.ok(a[k]);
  assert.equal(strategyFor('nope').actions[0].what,'자료가 부족 — 원출처 확인 후 판단 보류');
});

test('eti-0.2: Naver relative search averages into velocity; research sources averaged; no Naver-only score',()=>{
  const naver=series(420,(i,n)=>i<n-28?40:80);
  const r=computeEti({attention:{ko:flat(1000)},search:{naver},research:{2024:100,2025:200},preprints:{2024:50,2025:50},repos:{2024:40,2025:20}},{now:NOW});
  const v=r.dimensions.find(d=>d.id==='velocity');assert.ok(v.score>50&&v.score<100);assert.equal(v.basis.change28dVsPrev28d,0);
  const ind=r.dimensions.find(d=>d.id==='industrial');assert.equal(ind.basis.sources.length,3);assert.ok(ind.score>40&&ind.score<70);
  assert.equal(computeEti({search:{naver}},{now:NOW}).eti,null);
});

test('eti-0.2.1: a seasonal 25% dip and recovery stays growth; a deep slump and recovery is resurgence',()=>{
  const seasonal=series(420,(i,n)=>i>=n-28?1500:(i%365>180&&i%365<270?750:1000));
  assert.notEqual(computeEti({attention:{ko:seasonal}},{now:NOW}).lifecycle,'resurgence');
  const slump=series(420,(i,n)=>i<90?2000:i<n-28?600:1500);
  assert.equal(computeEti({attention:{ko:slump}},{now:NOW}).lifecycle,'resurgence');
});
