// EKODI AI 통계분석 도우미 — deterministic statistics engine (EKODI-AI-STATS-001, 2026-12-05)
// Numbers are computed here, never by a language model. Runs entirely in the browser: uploaded data
// never leaves the device. Results are cross-checked against SciPy in test/ai-stats-engine.test.mjs.
export const STATS_ENGINE_VERSION='2026-12-05.v2-unified';

// ---------- shared core (EKODI-STATS-UNIFY-001) ----------
// Every number on /ai/stats comes from the same engine as ekodi.kr/stats (stats-foundry/analysis-engine.mjs).
// ai-control/stats-core.mjs is a byte-identical copy served to the browser; test/stats-engine-unified.test.mjs
// fails the build if the two drift. This file only adapts shapes, guards and Korean wording.
import * as core from './stats-core.mjs';
export const STATS_CORE_VERSION=core.ENGINE_VERSION;
export const lgamma=core.lnGamma;
export const betaincReg=(a,b,x)=>core.regIncBeta(x,a,b);
export const gammaincReg=core.regGammaP;
export const tTwoSidedP=core.tTwoSidedP;
export const chi2Sf=core.chiUpperP;
export const fSf=core.fUpperP;

// ---------- helpers ----------
const fail=code=>{throw new Error(code)};
const finite=xs=>xs.filter(v=>typeof v==='number'&&Number.isFinite(v));
const sum=xs=>xs.reduce((s,x)=>s+x,0);
export const mean=xs=>sum(xs)/xs.length;
export function variance(xs){if(xs.length<2)return NaN;const m=mean(xs);return sum(xs.map(x=>(x-m)**2))/(xs.length-1)}

// ---------- CSV ----------
export function parseCsv(text,{maxRows=20000,maxCols=60}={}){
  const src=String(text??'').replace(/^﻿/,'');const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<src.length;i++){
    const ch=src[i];
    if(q){if(ch==='"'){if(src[i+1]==='"'){cell+='"';i++}else q=false}else cell+=ch;continue}
    if(ch==='"')q=true;else if(ch===','||ch==='\t'){row.push(cell);cell=''}
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&src[i+1]==='\n')i++;row.push(cell);cell='';if(row.some(v=>v.trim()!==''))rows.push(row);row=[];if(rows.length>maxRows+1)fail('csv_too_many_rows')}
    else cell+=ch;
  }
  row.push(cell);if(row.some(v=>v.trim()!==''))rows.push(row);
  if(rows.length<2)fail('csv_needs_header_and_rows');
  const header=rows[0].map((h,i)=>h.trim()||`열${i+1}`);
  if(header.length>maxCols)fail('csv_too_many_columns');
  const data=rows.slice(1).map(r=>header.map((_,i)=>String(r[i]??'').trim()));
  const columns=header.map((name,i)=>{
    const raw=data.map(r=>r[i]);const nonEmpty=raw.filter(v=>v!=='');
    const nums=nonEmpty.map(v=>Number(v.replace(/,/g,'')));
    const numeric=nonEmpty.length>0&&nums.every(Number.isFinite);
    return{name,numeric,values:numeric?raw.map(v=>v===''?null:Number(v.replace(/,/g,''))):raw.map(v=>v===''?null:v),missing:raw.length-nonEmpty.length};
  });
  return{header,rows:data.length,columns};
}

// ---------- analyses (adapters over the shared core) ----------
export function describe(values){
  const r=core.describe(values);if(!r.n)fail('no_numeric_values');
  return{n:r.n,missing:r.missing,mean:r.mean,sd:r.sd??NaN,median:r.median,q1:r.q1,q3:r.q3,min:r.min,max:r.max};
}

export function welchTTest(a,b){
  const x=finite(a),y=finite(b);if(x.length<2||y.length<2)fail('ttest_needs_two_per_group');
  if(!(variance(x)/x.length+variance(y)/y.length>0))fail('ttest_zero_variance');
  const r=core.tTestIndependent(x,y);
  return{test:'welch_t',nA:r.n1,nB:r.n2,meanA:r.mean1,meanB:r.mean2,diff:r.mean1-r.mean2,t:r.t,df:r.df,p:r.p,cohenD:Number.isFinite(r.cohensD)?r.cohensD:NaN};
}

export function crosstab(rowValues,colValues){
  const ct=core.crosstab(rowValues.map(v=>v??''),colValues.map(v=>v??''));
  if(ct.rows.length<2||ct.cols.length<2)fail('crosstab_needs_two_categories_each');
  if(ct.rows.length*ct.cols.length>400)fail('crosstab_too_many_cells');
  return{rows:ct.rows,cols:ct.cols,...chiSquare(ct.table)};
}
export function chiSquare(table){
  if(!Array.isArray(table)||!table.length||!(sum(table.map(sum))>0))fail('chi2_empty');
  const r=core.chiSquare(table),cells=r.expected.flat();
  return{test:'chi_square',table,n:r.n,chi2:r.chi2,df:r.df,p:r.p,cramersV:r.cramersV,minExpected:Math.min(...cells),lowExpectedShare:r.lowExpectedCells/cells.length};
}

export function pearson(xv,yv){
  const n=xv.filter((x,i)=>Number.isFinite(x)&&Number.isFinite(yv[i])).length;if(n<3)fail('correlation_needs_three_pairs');
  let r;try{r=core.pearson(xv,yv)}catch(e){fail(e.message==='zero_variance'?'correlation_zero_variance':e.message)}
  return{test:'pearson',n:r.n,r:r.r,t:r.t,df:r.df,p:r.p};
}

export function olsRegression(y,predictors,names=[]){
  const k=predictors.length;if(!k)fail('regression_needs_predictor');
  const labels=predictors.map((_,i)=>names[i]||`X${i+1}`);
  let r;try{r=core.olsRegression(y,predictors,labels)}catch(e){fail(e.message==='singular_matrix'?'regression_collinear':e.message==='need_more_observations'?'regression_needs_more_rows':e.message)}
  const coefs=r.coefficients.map((c,j)=>({name:j===0?'(절편)':c.name,b:c.estimate,se:c.se,t:c.t,p:c.p}));
  if(coefs.some(c=>!Number.isFinite(c.se)))fail('regression_collinear');
  return{test:'ols',n:r.n,k,coefs,r2:r.r2,adjR2:r.adjR2,F:r.F,dfModel:r.df1,dfResid:r.df2,pF:r.p};
}

export function cronbachAlpha(items){
  if(!Array.isArray(items)||items.length<2)fail('alpha_needs_two_items');
  let r;try{r=core.cronbachAlpha(items)}catch(e){fail(e.message==='need_3_complete_cases'?'alpha_needs_three_complete_rows':e.message)}
  if(!Number.isFinite(r.alpha))fail('alpha_zero_variance');
  return{test:'cronbach_alpha',k:r.k,n:r.n,alpha:r.alpha};
}

// ---------- ④ 통계근거 (growth) ----------
export function growth(series){
  const pts=(series||[]).filter(p=>Number.isFinite(p?.year)&&Number.isFinite(p?.value)).sort((a,b)=>a.year-b.year);
  if(pts.length<2)fail('growth_needs_two_points');
  const first=pts[0],last=pts[pts.length-1],years=last.year-first.year;
  if(!(years>0))fail('growth_needs_distinct_years');
  const change=last.value-first.value,pct=first.value!==0?change/first.value:NaN;
  const cagr=first.value>0&&last.value>0?(last.value/first.value)**(1/years)-1:NaN;
  return{first,last,years,change,pct,cagr};
}

// ---------- plain-language interpretation (template, not a model) ----------
const fmt=(v,d=2)=>Number.isFinite(v)?Number(v).toLocaleString('ko-KR',{maximumFractionDigits:d,minimumFractionDigits:0}):'계산 불가';
export const fmtP=p=>!Number.isFinite(p)?'계산 불가':p<0.001?'< .001':p.toFixed(3);
export const pText=p=>!Number.isFinite(p)?'p 계산 불가':p<0.001?'p < .001':`p = ${p.toFixed(3)}`;
// Korean particle after a word or number: josa('3,410명','으로','로'). ㄹ-final takes the vowel form for 로.
const DIGIT_FINAL={0:'ㅇ',1:'ㄹ',2:'',3:'ㅁ',4:'',5:'',6:'ㄱ',7:'ㄹ',8:'ㄹ',9:''};
export function josa(word,withBatchim,withoutBatchim){
  const w=String(word??'').trim();const ch=w[w.length-1]||'';let fin='';
  const code=ch.charCodeAt(0);
  if(code>=0xAC00&&code<=0xD7A3){const f=(code-0xAC00)%28;fin=f===0?'':f===8?'ㄹ':'x'}
  else if(/[0-9]/.test(ch))fin=DIGIT_FINAL[ch];
  const useBatchim=withoutBatchim==='로'?(fin!==''&&fin!=='ㄹ'):fin!=='';
  return w+(useBatchim?withBatchim:withoutBatchim);
}
export function interpret(result,{alpha=0.05}={}){
  const sig=p=>p<alpha;
  switch(result.test){
    case 'welch_t':{const d=Math.abs(result.cohenD),size=d<0.2?'매우 작은':d<0.5?'작은':d<0.8?'중간':'큰';
      return `두 집단 평균은 ${josa(fmt(result.meanA),'과','와')} ${josa(fmt(result.meanB),'으로','로')} ${fmt(Math.abs(result.diff))}만큼 차이 납니다. 웰치 t검정 결과 t(${fmt(result.df,1)}) = ${fmt(result.t)}, ${pText(result.p)}로 ${sig(result.p)?'통계적으로 유의한 차이입니다':'통계적으로 유의한 차이라고 보기 어렵습니다'}. 효과크기(Cohen's d)는 ${fmt(result.cohenD)}로 ${size} 편입니다.`;}
    case 'chi_square':return `두 범주 변수의 관련성을 카이제곱 검정으로 보았습니다. χ²(${result.df}) = ${fmt(result.chi2)}, ${pText(result.p)}로 ${sig(result.p)?'두 변수는 관련이 있다고 볼 수 있습니다':'관련이 있다고 보기 어렵습니다'}. 관련 강도(Cramér's V)는 ${fmt(result.cramersV)}입니다.${result.lowExpectedShare>0.2?' 다만 기대빈도 5 미만인 칸이 20%를 넘어 결과 해석에 주의가 필요합니다.':''}`;
    case 'pearson':{const r=Math.abs(result.r),s=r<0.1?'거의 없는':r<0.3?'약한':r<0.5?'중간 정도의':'강한';
      return `두 변수의 상관계수는 r = ${fmt(result.r)}(${result.n}쌍)로 ${s} ${result.r>=0?'양(+)의':'음(-)의'} 관계입니다. ${pText(result.p)}로 ${sig(result.p)?'통계적으로 유의합니다':'통계적으로 유의하지 않습니다'}. 상관은 인과를 뜻하지 않습니다.`;}
    case 'ols':{const sigs=result.coefs.slice(1).filter(c=>sig(c.p)).map(c=>`${c.name}(b = ${fmt(c.b)}, ${pText(c.p)})`);
      return `회귀모형의 설명력은 R² = ${fmt(result.r2,3)}(수정 R² = ${fmt(result.adjR2,3)})이며 모형 전체는 F(${result.dfModel}, ${result.dfResid}) = ${fmt(result.F)}, ${pText(result.pF)}입니다. ${sigs.length?`유의한 예측변수: ${sigs.join(', ')}.`:'유의수준 5%에서 유의한 예측변수는 없습니다.'}`;}
    case 'cronbach_alpha':{const a=result.alpha,lvl=a>=0.9?'매우 높은':a>=0.8?'높은':a>=0.7?'수용 가능한':a>=0.6?'다소 낮은':'낮은';
      return `${result.k}개 문항의 내적일관성 신뢰도(Cronbach α)는 ${fmt(a,3)}로 ${lvl} 수준입니다(응답 ${result.n}건).`;}
    default:return '';
  }
}
