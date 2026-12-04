// EKODI AI 통계분석 도우미 — deterministic statistics engine (EKODI-AI-STATS-001, 2026-12-05)
// Numbers are computed here, never by a language model. Runs entirely in the browser: uploaded data
// never leaves the device. Results are cross-checked against SciPy in test/ai-stats-engine.test.mjs.
export const STATS_ENGINE_VERSION='2026-12-05.v1';

// ---------- special functions ----------
const LANCZOS=[676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
export function lgamma(x){
  if(x<0.5)return Math.log(Math.PI/Math.abs(Math.sin(Math.PI*x)))-lgamma(1-x);
  x-=1;let a=0.99999999999980993;const t=x+7.5;
  for(let i=0;i<8;i++)a+=LANCZOS[i]/(x+i+1);
  return 0.5*Math.log(2*Math.PI)+(x+0.5)*Math.log(t)-t+Math.log(a);
}
function betacf(a,b,x){
  const MAXIT=300,EPS=3e-16,FPMIN=1e-300;let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;
  if(Math.abs(d)<FPMIN)d=FPMIN;d=1/d;let h=d;
  for(let m=1;m<=MAXIT;m++){
    const m2=2*m;let aa=m*(b-m)*x/((qam+m2)*(a+m2));
    d=1+aa*d;if(Math.abs(d)<FPMIN)d=FPMIN;c=1+aa/c;if(Math.abs(c)<FPMIN)c=FPMIN;d=1/d;h*=d*c;
    aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));
    d=1+aa*d;if(Math.abs(d)<FPMIN)d=FPMIN;c=1+aa/c;if(Math.abs(c)<FPMIN)c=FPMIN;d=1/d;const del=d*c;h*=del;
    if(Math.abs(del-1)<EPS)break;
  }
  return h;
}
export function betaincReg(a,b,x){
  if(x<=0)return 0;if(x>=1)return 1;
  const bt=Math.exp(lgamma(a+b)-lgamma(a)-lgamma(b)+a*Math.log(x)+b*Math.log(1-x));
  return x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b;
}
export function gammaincReg(a,x){ // lower regularized P(a,x)
  if(x<=0)return 0;
  if(x<a+1){let sum=1/a,del=sum,ap=a;for(let n=0;n<500;n++){ap+=1;del*=x/ap;sum+=del;if(Math.abs(del)<Math.abs(sum)*1e-16)break}return sum*Math.exp(-x+a*Math.log(x)-lgamma(a))}
  let b=x+1-a,c=1/1e-300,d=1/b,h=d;
  for(let i=1;i<500;i++){const an=-i*(i-a);b+=2;d=an*d+b;if(Math.abs(d)<1e-300)d=1e-300;c=b+an/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<1e-16)break}
  return 1-Math.exp(-x+a*Math.log(x)-lgamma(a))*h;
}
export const tTwoSidedP=(t,df)=>betaincReg(df/2,0.5,df/(df+t*t));
export const chi2Sf=(x,df)=>x<=0?1:1-gammaincReg(df/2,x/2);
export const fSf=(f,d1,d2)=>f<=0?1:betaincReg(d2/2,d1/2,d2/(d2+d1*f));

// ---------- helpers ----------
const fail=code=>{throw new Error(code)};
const finite=xs=>xs.filter(v=>typeof v==='number'&&Number.isFinite(v));
const sum=xs=>xs.reduce((s,x)=>s+x,0);
export const mean=xs=>sum(xs)/xs.length;
export function variance(xs){if(xs.length<2)return NaN;const m=mean(xs);return sum(xs.map(x=>(x-m)**2))/(xs.length-1)}
function quantile(sorted,p){const pos=(sorted.length-1)*p,lo=Math.floor(pos),hi=Math.ceil(pos);return sorted[lo]+(sorted[hi]-sorted[lo])*(pos-lo)}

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

// ---------- analyses ----------
export function describe(values){
  const xs=finite(values);if(!xs.length)fail('no_numeric_values');
  const s=[...xs].sort((a,b)=>a-b),sd=Math.sqrt(variance(xs));
  return{n:xs.length,missing:values.length-xs.length,mean:mean(xs),sd,median:quantile(s,0.5),q1:quantile(s,0.25),q3:quantile(s,0.75),min:s[0],max:s[s.length-1]};
}

export function welchTTest(a,b){
  const x=finite(a),y=finite(b);if(x.length<2||y.length<2)fail('ttest_needs_two_per_group');
  const vx=variance(x),vy=variance(y),se=Math.sqrt(vx/x.length+vy/y.length);if(!(se>0))fail('ttest_zero_variance');
  const diff=mean(x)-mean(y),t=diff/se;
  const df=(vx/x.length+vy/y.length)**2/((vx/x.length)**2/(x.length-1)+(vy/y.length)**2/(y.length-1));
  const pooled=Math.sqrt(((x.length-1)*vx+(y.length-1)*vy)/(x.length+y.length-2));
  return{test:'welch_t',nA:x.length,nB:y.length,meanA:mean(x),meanB:mean(y),diff,t,df,p:tTwoSidedP(t,df),cohenD:pooled>0?diff/pooled:NaN};
}

export function crosstab(rowValues,colValues){
  const pairs=rowValues.map((r,i)=>[r,colValues[i]]).filter(([r,c])=>r!==null&&r!==''&&c!==null&&c!=='');
  const rows=[...new Set(pairs.map(p=>String(p[0])))].sort(),cols=[...new Set(pairs.map(p=>String(p[1])))].sort();
  if(rows.length<2||cols.length<2)fail('crosstab_needs_two_categories_each');
  if(rows.length*cols.length>400)fail('crosstab_too_many_cells');
  const table=rows.map(r=>cols.map(c=>pairs.filter(p=>String(p[0])===r&&String(p[1])===c).length));
  return{rows,cols,...chiSquare(table)};
}
export function chiSquare(table){
  const R=table.length,C=table[0].length,n=sum(table.map(sum));if(!(n>0))fail('chi2_empty');
  const rs=table.map(sum),cs=table[0].map((_,j)=>sum(table.map(r=>r[j])));
  let chi2=0,minExpected=Infinity,lowCells=0;
  for(let i=0;i<R;i++)for(let j=0;j<C;j++){const e=rs[i]*cs[j]/n;minExpected=Math.min(minExpected,e);if(e<5)lowCells++;chi2+=e>0?(table[i][j]-e)**2/e:0}
  const df=(R-1)*(C-1);
  return{test:'chi_square',table,n,chi2,df,p:chi2Sf(chi2,df),cramersV:Math.sqrt(chi2/(n*Math.min(R-1,C-1))),minExpected,lowExpectedShare:lowCells/(R*C)};
}

export function pearson(xv,yv){
  const pairs=xv.map((x,i)=>[x,yv[i]]).filter(([x,y])=>Number.isFinite(x)&&Number.isFinite(y));
  if(pairs.length<3)fail('correlation_needs_three_pairs');
  const xs=pairs.map(p=>p[0]),ys=pairs.map(p=>p[1]),mx=mean(xs),my=mean(ys);
  let sxy=0,sxx=0,syy=0;for(const [x,y] of pairs){sxy+=(x-mx)*(y-my);sxx+=(x-mx)**2;syy+=(y-my)**2}
  if(!(sxx>0&&syy>0))fail('correlation_zero_variance');
  const r=sxy/Math.sqrt(sxx*syy),n=pairs.length,df=n-2,t=r*Math.sqrt(df/Math.max(1e-300,1-r*r));
  return{test:'pearson',n,r,t,df,p:Math.abs(r)>=1?0:tTwoSidedP(t,df)};
}

function invert(m){
  const n=m.length,a=m.map((row,i)=>[...row,...Array.from({length:n},(_,j)=>i===j?1:0)]);
  for(let c=0;c<n;c++){
    let piv=c;for(let r=c+1;r<n;r++)if(Math.abs(a[r][c])>Math.abs(a[piv][c]))piv=r;
    if(Math.abs(a[piv][c])<1e-12)fail('regression_collinear');
    [a[c],a[piv]]=[a[piv],a[c]];const d=a[c][c];for(let j=0;j<2*n;j++)a[c][j]/=d;
    for(let r=0;r<n;r++)if(r!==c){const f=a[r][c];if(f)for(let j=0;j<2*n;j++)a[r][j]-=f*a[c][j]}
  }
  return a.map(row=>row.slice(n));
}
export function olsRegression(y,predictors,names=[]){
  const k=predictors.length;if(!k)fail('regression_needs_predictor');
  const idx=y.map((_,i)=>i).filter(i=>Number.isFinite(y[i])&&predictors.every(p=>Number.isFinite(p[i])));
  const n=idx.length,p=k+1;if(n<=p+1)fail('regression_needs_more_rows');
  const X=idx.map(i=>[1,...predictors.map(col=>col[i])]),Y=idx.map(i=>y[i]);
  const XtX=Array.from({length:p},(_,a)=>Array.from({length:p},(_,b)=>sum(X.map(r=>r[a]*r[b]))));
  const XtY=Array.from({length:p},(_,a)=>sum(X.map((r,i)=>r[a]*Y[i])));
  const inv=invert(XtX),beta=inv.map(row=>sum(row.map((v,j)=>v*XtY[j])));
  const fitted=X.map(r=>sum(r.map((v,j)=>v*beta[j]))),resid=Y.map((v,i)=>v-fitted[i]);
  const sse=sum(resid.map(e=>e*e)),my=mean(Y),sst=sum(Y.map(v=>(v-my)**2)),dfe=n-p,mse=sse/dfe;
  const r2=sst>0?1-sse/sst:NaN,adjR2=1-(1-r2)*(n-1)/dfe,F=((sst-sse)/k)/mse;
  const coefs=beta.map((b,j)=>{const se=Math.sqrt(mse*inv[j][j]),t=b/se;return{name:j===0?'(절편)':(names[j-1]||`X${j}`),b,se,t,p:tTwoSidedP(t,dfe)}});
  return{test:'ols',n,k,coefs,r2,adjR2,F,dfModel:k,dfResid:dfe,pF:fSf(F,k,dfe)};
}

export function cronbachAlpha(items){
  const k=items.length;if(k<2)fail('alpha_needs_two_items');
  const idx=items[0].map((_,i)=>i).filter(i=>items.every(col=>Number.isFinite(col[i])));
  if(idx.length<3)fail('alpha_needs_three_complete_rows');
  const cols=items.map(col=>idx.map(i=>col[i])),totals=idx.map((_,r)=>sum(cols.map(c=>c[r])));
  const itemVar=sum(cols.map(variance)),totalVar=variance(totals);if(!(totalVar>0))fail('alpha_zero_variance');
  return{test:'cronbach_alpha',k,n:idx.length,alpha:(k/(k-1))*(1-itemVar/totalVar)};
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
