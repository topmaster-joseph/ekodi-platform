import test from 'node:test';
import assert from 'node:assert/strict';
import { describe, tTestIndependent, tTestPaired, chiSquare, anovaOneWay, pearson, olsRegression, cronbachAlpha, parseCsv, toNumber, reverseCode, analyze, runStatisticsSample, frequency, outliersIqr } from '../stats-foundry/analysis-engine.mjs';

// Reference values computed independently with SciPy 1.18.1 / NumPy (2026-12-05).
// Datasets: R `sleep` (Student 1908), R `PlantGrowth` (Dobson 1983), small synthetic regression/scale.
const close=(a,b,tol=1e-6,msg)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${msg||''} ${a} vs ${b}`);
const sleep1=[0.7,-1.6,-0.2,-1.2,-0.1,3.4,3.7,0.8,0.0,2.0], sleep2=[1.9,0.8,1.1,0.1,-0.1,4.4,5.5,1.6,4.6,3.4];
const ctrl=[4.17,5.58,5.18,6.11,4.50,4.61,5.17,4.53,5.33,5.14], trt1=[4.81,4.17,4.41,3.59,5.87,3.83,6.03,4.89,4.32,4.69], trt2=[6.31,5.12,5.54,5.50,5.37,5.29,4.92,6.15,5.80,5.26];

test('reference run 1 (R sleep): Welch, Student and paired t match SciPy',()=>{
  const w=tTestIndependent(sleep1,sleep2);close(w.t,-1.8608134674868526);close(w.p,0.0793941401873583);
  const s=tTestIndependent(sleep1,sleep2,{equalVariance:true});close(s.t,-1.8608134674868524);close(s.p,0.07918671421593822);assert.equal(s.df,18);
  const p=tTestPaired(sleep1,sleep2);close(p.t,-4.062127683382037);close(p.p,0.002832890197384273);
});

test('reference run 2 (R PlantGrowth + contingency): ANOVA, chi-square, descriptives match SciPy',()=>{
  const a=anovaOneWay([ctrl,trt1,trt2]);close(a.F,4.846087862380136);close(a.p,0.015909958325622912);assert.equal(a.df1,2);assert.equal(a.df2,27);
  const c=chiSquare([[12,5,9],[7,14,8]]);close(c.chi2,5.49046981629452);close(c.p,0.06423321026769449);assert.equal(c.df,2);
  const d=describe(ctrl);close(d.mean,5.032);close(d.sd,0.5830913783924057);close(d.q1,4.55);close(d.median,5.155);close(d.q3,5.2925);close(d.skewness,0.3209749750374664);
});

test('reference run 3 (synthetic): OLS, Pearson and Cronbach alpha match NumPy/SciPy',()=>{
  const x1=[1,2,3,4,5,6,7,8,9,10],x2=[2,1,4,3,6,5,8,7,10,9],y=[3.1,4.2,6.8,7.1,9.9,10.2,13.8,13.5,17.9,18.4];
  const r=olsRegression(y,[x1,x2],['x1','x2']);
  [0.6725,1.0825,0.7025].forEach((b,i)=>close(r.coefficients[i].estimate,b,1e-9));
  [0.36495474279109463,0.1694924144952468,0.1694924144952468].forEach((b,i)=>close(r.coefficients[i].se,b));
  [0.10791764292296668,0.00037195656770509734,0.004323508155116346].forEach((b,i)=>close(r.coefficients[i].p,b,1e-5));
  close(r.r2,0.9924186167669095);close(r.F,458.1571794871802);close(r.p,3.79419438124032e-08,1e-4);
  const pr=pearson(x1,y);close(pr.r,0.9868196723959907);close(pr.p,1.299562765757034e-07,1e-4);
  const items=[[4,5,4,3],[3,4,3,3],[5,5,4,5],[2,3,2,2],[4,4,5,4],[3,3,3,4],[5,4,5,5],[2,2,3,2]];
  close(cronbachAlpha([0,1,2,3].map(j=>items.map(r=>r[j]))).alpha,0.9191364800585436);
});

test('data intake: CSV quoting, missing values, reverse coding, outliers, frequency',()=>{
  const t=parseCsv('﻿name,score\n"Kim, A",5\nLee,NA\nPark,"1,200"\n');
  assert.deepEqual(t.columns,['name','score']);assert.equal(t.rows[0][0],'Kim, A');
  assert.equal(toNumber('NA'),null);assert.equal(toNumber(''),null);assert.equal(toNumber('1,200'),1200);assert.equal(toNumber('0'),0);
  assert.deepEqual(reverseCode([1,5,null,9],1,5),[5,1,null,null]);
  assert.deepEqual(outliersIqr([1,2,3,4,5,100]).indexes,[5]);
  const f=frequency(['A','B','A','',null]);assert.equal(f.valid,3);assert.equal(f.missing,2);assert.equal(f.rows[0].value,'A');
  assert.throws(()=>parseCsv('a,a\n1,2'),/duplicate_column_names/);
  assert.throws(()=>parseCsv('only-header'),/csv_needs_header_and_rows/);
});

test('analyze dispatcher validates input and never returns AI-made numbers',()=>{
  const csv='group,score,hours\nA,72,3\nA,75,4\nA,70,2\nB,81,6\nB,79,5\nB,85,7';
  const out=analyze({csv,method:'ttest',columns:['group','score']});
  assert.deepEqual(out.result.groups,['A','B']);assert.equal(out.interpretation,null);assert.match(out.engine,/ekodi-stats-engine/);
  assert.throws(()=>analyze({csv,method:'eval',columns:['score']}),/unsupported_method/);
  assert.throws(()=>analyze({csv,method:'describe',columns:['nope']}),/unknown_column/);
  assert.equal(analyze({csv,method:'chisquare',columns:['group','hours']}).result.warning,'expected_count_below_5');
  const s=runStatisticsSample({synthetic:true});assert.equal(s.ok,true);assert.equal(s.externalNetwork,false);assert.equal(s.persisted,false);
});
