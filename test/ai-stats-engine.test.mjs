import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv, describe, welchTTest, chiSquare, crosstab, pearson, olsRegression, cronbachAlpha, growth, interpret, tTwoSidedP, chi2Sf } from '../ai-control/stats-engine.js';

// Reference values generated once with SciPy 1.18.1 (test/fixtures/ai-stats-scipy-reference.json).
const ref=JSON.parse(readFileSync(new URL('./fixtures/ai-stats-scipy-reference.json',import.meta.url),'utf8'));
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${a} vs ${b}`);

test('Welch t-test matches SciPy',()=>{const r=welchTTest(ref.a,ref.b);close(r.t,ref.t);close(r.p,ref.tp)});
test('chi-square (no Yates) matches SciPy',()=>{const r=chiSquare(ref.tab);close(r.chi2,ref.chi2);close(r.p,ref.cp)});
test('Pearson r matches SciPy',()=>{const r=pearson(ref.x,ref.y);close(r.r,ref.r);close(r.p,ref.rp)});
test('OLS with two predictors matches NumPy/SciPy',()=>{
  const r=olsRegression(ref.Y,[ref.x,ref.x2],['x','x2']);
  ref.beta.forEach((b,i)=>close(r.coefs[i].b,b));ref.se.forEach((s,i)=>close(r.coefs[i].se,s));ref.pv.forEach((p,i)=>close(r.coefs[i].p,p,1e-5));
  close(r.r2,ref.r2);close(r.F,ref.F);close(r.pF,ref.pF,1e-5);
});
test('Cronbach alpha matches the textbook formula',()=>close(cronbachAlpha(ref.items).alpha,ref.alpha));
test('tails stay accurate for extreme values',()=>{close(tTwoSidedP(8.5,3),ref.t_extreme,1e-5);close(chi2Sf(150,4),ref.chi_big,1e-4)});

test('CSV parsing handles quotes, commas, BOM and missing values',()=>{
  const d=parseCsv('﻿이름,"매출, 원",지역\n가,"1,200",청계\n나,,무안\n"다, 라",900,청계\n');
  assert.deepEqual(d.header,['이름','매출, 원','지역']);
  assert.equal(d.rows,3);
  assert.equal(d.columns[1].numeric,true);assert.deepEqual(d.columns[1].values,[1200,null,900]);assert.equal(d.columns[1].missing,1);
  assert.equal(d.columns[2].numeric,false);assert.equal(d.columns[0].values[2],'다, 라');
  assert.throws(()=>parseCsv('only-header'),/csv_needs_header_and_rows/);
});

test('describe, crosstab and growth',()=>{
  const s=describe([1,2,3,4,null,100]);assert.equal(s.n,5);assert.equal(s.missing,1);assert.equal(s.median,3);
  const c=crosstab(['남','여','남','여','남','여'],['예','예','아니오','아니오','예','예']);assert.deepEqual(c.rows,['남','여']);assert.equal(c.n,6);
  const g=growth([{year:2020,value:100},{year:2025,value:161.051}]);close(g.cagr,0.1);close(g.pct,0.61051);
  assert.throws(()=>growth([{year:2020,value:1}]),/growth_needs_two_points/);
});

test('guards refuse unusable input instead of returning a number',()=>{
  assert.throws(()=>welchTTest([1],[2,3]),/ttest_needs_two_per_group/);
  assert.throws(()=>pearson([1,1,1],[2,3,4]),/zero_variance/);
  assert.throws(()=>olsRegression([1,2,3,4,5],[[1,2,3,4,5],[2,4,6,8,10]]),/collinear/);
  assert.throws(()=>cronbachAlpha([[1,2,3]]),/two_items/);
});

test('interpretation is plain Korean and reports the computed numbers',()=>{
  const r=welchTTest(ref.a,ref.b);const text=interpret(r);
  assert.match(text,/웰치 t검정/);assert.match(text,/Cohen's d/);
  assert.match(interpret(chiSquare([[1,2],[3,1]])),/기대빈도 5 미만/);
  assert.match(interpret(cronbachAlpha(ref.items)),/Cronbach α/);
});

test('Korean particles and p-value wording read naturally',async()=>{
  const { josa, pText } = await import('../ai-control/stats-engine.js');
  assert.equal(josa('3,410명','으로','로'),'3,410명으로');
  assert.equal(josa('3,120','으로','로'),'3,120으로');
  assert.equal(josa('서울','으로','로'),'서울로');
  assert.equal(josa('4.33','으로','로'),'4.33으로');
  assert.equal(josa('3.5','과','와'),'3.5와');
  assert.equal(josa('남','과','와'),'남과');
  assert.equal(josa('65세 이상 인구','은','는'),'65세 이상 인구는');
  assert.equal(pText(0.0004),'p < .001');assert.equal(pText(0.157),'p = 0.157');
  assert.doesNotMatch(interpret(pearson(ref.x,ref.y)),/p = </);
});
