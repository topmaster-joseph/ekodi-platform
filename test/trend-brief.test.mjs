// Synthetic TEST fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { briefFromEti, evaluateForecasts } from '../trend-foundry/brief.mjs';
import { computeEti } from '../trend-foundry/eti-engine.mjs';

const NOW=new Date('2026-12-08T00:00:00Z');
const series=f=>Array.from({length:420},(_,i)=>({date:new Date(Date.UTC(2025,9,1)+i*86400000).toISOString().slice(0,10),value:f(i)}));

test('briefFromEti keeps index, lifecycle, 28d change and 4-week forecast',()=>{
  const b=briefFromEti(computeEti({attention:{ko:series(i=>100+i)}},{now:NOW}),{articles:{ko:'A'},sources:['wikipedia-ko']});
  assert.ok(b.eti>0);assert.ok(b.forecast4.lo80<=b.forecast4.mid&&b.forecast4.mid<=b.forecast4.hi80);assert.ok(b.change28d>0);
  assert.deepEqual(b.sources,['wikipedia-ko']);assert.equal(b.articles.ko,'A');
  const none=briefFromEti(computeEti({},{now:NOW}));assert.equal(none.eti,null);assert.equal(none.forecast4,null);
});

test('evaluateForecasts judges only 21–35-day-old predictions and reports MAPE and interval hits',()=>{
  const prev={generatedAt:'2026-11-10T00:00:00Z',briefs:{a:{forecast4:{mid:100,lo80:80,hi80:120}},b:{forecast4:{mid:50,lo80:45,hi80:55}},c:{forecast4:null}}};
  const cur={a:{lastWeekly:110},b:{lastWeekly:60},c:{lastWeekly:5}};
  const r=evaluateForecasts(prev,cur,NOW);
  assert.equal(r.status,'ok');assert.equal(r.topics,2);assert.equal(r.intervalHitRate,0.5);
  assert.ok(Math.abs(r.mape-((10/110+10/60)/2))<1e-4);
  assert.equal(evaluateForecasts({...prev,generatedAt:'2026-12-01T00:00:00Z'},cur,NOW).status,'no_prior_forecast');
  assert.equal(evaluateForecasts(null,cur,NOW).status,'no_prior_forecast');
});
