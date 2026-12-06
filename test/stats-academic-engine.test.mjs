import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mediation, moderation, factorAnalysis, constructValidity, trendForecast, tQuantile, bootstrapCi, analyze } from '../stats-foundry/analysis-engine.mjs';

// Reference values computed independently with NumPy/SciPy 1.18.1 (2026-12-05), seed 7.
const F=JSON.parse(readFileSync(new URL('./fixtures/stats-academic-reference.json',import.meta.url),'utf8'));
const R=F.ref;
const close=(a,b,tol=1e-6,msg='')=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${msg} ${a} vs ${b}`);

test('mediation paths match NumPy OLS; bootstrap is reproducible for the same seed',()=>{
  const r=mediation(F.X,F.M,F.Y,{iterations:500,seed:11});
  close(r.a,R.a);close(r.b,R.b);close(r.direct,R.direct);close(r.indirect,R.a*R.b);
  close(r.total,r.direct+r.indirect,1e-9,'total = direct + indirect');
  const again=mediation(F.X,F.M,F.Y,{iterations:500,seed:11});
  assert.equal(again.bootstrap.lower,r.bootstrap.lower);assert.equal(again.bootstrap.upper,r.bootstrap.upper);
  assert.ok(r.bootstrap.lower<r.indirect&&r.indirect<r.bootstrap.upper);
  assert.notEqual(mediation(F.X,F.M,F.Y,{iterations:500,seed:12}).bootstrap.lower,r.bootstrap.lower);
});

test('moderation with mean-centring matches NumPy coefficients',()=>{
  const r=moderation(F.Ymod,F.X,F.W);
  R.mod.forEach((b,i)=>close(r.coefficients[i].estimate,b,1e-8));
  close(r.interaction,R.mod[3],1e-8);assert.ok(r.deltaR2>0);
});

test('factor analysis eigenvalues and KMO match NumPy; varimax keeps communalities',()=>{
  const names=['a1','a2','a3','b1','b2','b3'];
  const r=factorAnalysis(F.items,names);
  R.eig.forEach((v,i)=>close(r.eigenvalues[i],v,1e-8));close(r.kmo,R.kmo,1e-8);
  assert.equal(r.factors,2);assert.equal(r.rotation,'varimax');
  const un=factorAnalysis(F.items,names,{rotate:false});
  r.loadings.forEach((l,i)=>close(l.communality,un.loadings[i].communality,1e-8,'communality '+l.item));
  const main=r.loadings.map(l=>l.loadings.map(Math.abs).indexOf(Math.max(...l.loadings.map(Math.abs))));
  assert.equal(new Set(main.slice(0,3)).size,1);assert.equal(new Set(main.slice(3)).size,1);assert.notEqual(main[0],main[3]);
});

test('CR, AVE and HTMT match NumPy reference',()=>{
  const r=constructValidity({A:F.items.slice(0,3),B:F.items.slice(3)});
  close(r.constructs[0].cr,R.cr[0],1e-8);close(r.constructs[1].cr,R.cr[1],1e-8);
  close(r.constructs[0].ave,R.ave[0],1e-8);close(r.constructs[1].ave,R.ave[1],1e-8);
  close(r.htmt[0].htmt,R.htmt,1e-8);
});

test('trend forecast and t quantile match SciPy; bootstrap bounds the mean',()=>{
  close(tQuantile(0.95,12),R.tq,1e-7);
  const f=trendForecast(F.yrs,F.vals,{horizon:5}),y2028=f.forecast.find(p=>p.year===2028);
  close(y2028.value,R.fc2028[0],1e-8);close(y2028.lower,R.fc2028[1],1e-6);close(y2028.upper,R.fc2028[2],1e-6);
  assert.match(f.caution,/공식 전망이 아닙니다/);
  const ci=bootstrapCi(s=>s.reduce((a,b)=>a+b,0)/s.length,F.vals,{iterations:400,seed:3});
  assert.ok(ci.lower<ci.upper);assert.equal(ci.iterations,400);
});

test('analyze dispatcher exposes the new methods with validation',()=>{
  const head='x,m,y,w,'+['a1','a2','a3','b1','b2','b3'].join(',');
  const rows=F.X.map((_,i)=>[F.X[i],F.M[i],F.Y[i],F.W[i],...F.items.map(c=>c[i])].join(','));
  const csv=[head,...rows].join('\n');
  assert.equal(analyze({csv,method:'mediation',columns:['x','m','y'],options:{iterations:200}}).result.test,'mediation');
  assert.equal(analyze({csv,method:'moderation',columns:['y','x','w']}).result.test,'moderation');
  assert.equal(analyze({csv,method:'factor',columns:['a1','a2','a3','b1','b2','b3']}).result.factors,2);
  assert.equal(analyze({csv,method:'validity',options:{constructs:{A:['a1','a2','a3'],B:['b1','b2','b3']}}}).result.htmt.length,1);
  assert.throws(()=>analyze({csv,method:'validity',options:{constructs:{A:['nope','a2']}}}),/unknown_column/);
  assert.equal(analyze({csv,method:'bootstrap',columns:['x'],options:{iterations:200,seed:1}}).result.test,'bootstrap_mean');
  const ts='year,value\n'+F.yrs.map((y,i)=>y+','+F.vals[i]).join('\n');
  assert.equal(analyze({csv:ts,method:'forecast',columns:['year','value'],options:{horizon:3}}).result.forecast.length,3);
});
