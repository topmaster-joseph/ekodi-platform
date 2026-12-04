// EKODI Statistics deterministic analysis engine (2026-12-05).
// Pure functions only: no network, no storage, no AI. Every number shown by
// /stats analysis comes from these calculations; AI interpretation (later
// phase) may only describe results returned here and never produce numbers.
export const ENGINE_VERSION='ekodi-stats-engine/1.0.0';
export const LIMITS=Object.freeze({maxRows:20000,maxColumns:60,maxCells:400000,maxTextBytes:2_000_000});
const MISSING=new Set(['','na','n/a','nan','null','none','.','-','결측','없음']);

// ---------- special functions ----------
const LANCZOS=[676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
export function lnGamma(z){
  if(z<0.5)return Math.log(Math.PI/Math.abs(Math.sin(Math.PI*z)))-lnGamma(1-z);
  z-=1;let x=0.99999999999980993;for(let i=0;i<8;i++)x+=LANCZOS[i]/(z+i+1);
  const t=z+7.5;return 0.5*Math.log(2*Math.PI)+(z+0.5)*Math.log(t)-t+Math.log(x);
}
function betacf(a,b,x){
  const FPMIN=1e-300;let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;
  if(Math.abs(d)<FPMIN)d=FPMIN;d=1/d;let h=d;
  for(let m=1;m<=300;m++){
    const m2=2*m;let aa=m*(b-m)*x/((qam+m2)*(a+m2));
    d=1+aa*d;if(Math.abs(d)<FPMIN)d=FPMIN;c=1+aa/c;if(Math.abs(c)<FPMIN)c=FPMIN;d=1/d;h*=d*c;
    aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));
    d=1+aa*d;if(Math.abs(d)<FPMIN)d=FPMIN;c=1+aa/c;if(Math.abs(c)<FPMIN)c=FPMIN;d=1/d;const del=d*c;h*=del;
    if(Math.abs(del-1)<1e-15)break;
  }
  return h;
}
export function regIncBeta(x,a,b){
  if(x<=0)return 0;if(x>=1)return 1;
  const bt=Math.exp(lnGamma(a+b)-lnGamma(a)-lnGamma(b)+a*Math.log(x)+b*Math.log(1-x));
  return x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b;
}
export function regGammaP(a,x){
  if(x<=0)return 0;
  if(x<a+1){let sum=1/a,del=sum,ap=a;for(let n=0;n<1000;n++){ap+=1;del*=x/ap;sum+=del;if(Math.abs(del)<Math.abs(sum)*1e-15)break}return sum*Math.exp(-x+a*Math.log(x)-lnGamma(a))}
  let b=x+1-a,c=1/1e-300,d=1/b,h=d;
  for(let i=1;i<1000;i++){const an=-i*(i-a);b+=2;d=an*d+b;if(Math.abs(d)<1e-300)d=1e-300;c=b+an/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<1e-15)break}
  return 1-Math.exp(-x+a*Math.log(x)-lnGamma(a))*h;
}
export const tTwoSidedP=(t,df)=>regIncBeta(df/(df+t*t),df/2,0.5);
export const fUpperP=(f,d1,d2)=>f<=0?1:regIncBeta(d2/(d2+d1*f),d2/2,d1/2);
export const chiUpperP=(x,df)=>x<=0?1:1-regGammaP(df/2,x/2);

// ---------- data intake ----------
export function parseCsv(text){
  if(typeof text!=='string')throw new TypeError('csv_text_required');
  if(new TextEncoder().encode(text).length>LIMITS.maxTextBytes)throw new RangeError('csv_too_large');
  const src=text.replace(/^﻿/,'');const delim=(src.split('\n',1)[0].match(/\t/g)||[]).length>(src.split('\n',1)[0].match(/,/g)||[]).length?'\t':',';
  const rows=[];let row=[],field='',q=false;
  for(let i=0;i<src.length;i++){
    const ch=src[i];
    if(q){if(ch==='"'){if(src[i+1]==='"'){field+='"';i++}else q=false}else field+=ch;continue}
    if(ch==='"'&&field==='')q=true;
    else if(ch===delim){row.push(field);field=''}
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&src[i+1]==='\n')i++;row.push(field);field='';if(row.some(v=>v.trim()!==''))rows.push(row);row=[]}
    else field+=ch;
  }
  row.push(field);if(row.some(v=>v.trim()!==''))rows.push(row);
  if(rows.length<2)throw new Error('csv_needs_header_and_rows');
  const columns=rows[0].map((c,i)=>String(c).trim()||('col'+(i+1)));
  if(columns.length>LIMITS.maxColumns)throw new RangeError('too_many_columns');
  if(new Set(columns).size!==columns.length)throw new Error('duplicate_column_names');
  const body=rows.slice(1);
  if(body.length>LIMITS.maxRows||body.length*columns.length>LIMITS.maxCells)throw new RangeError('too_many_rows');
  return {columns,rows:body.map(r=>columns.map((_,i)=>r[i]===undefined?'':String(r[i]).trim()))};
}
export function toNumber(v){
  if(typeof v==='number')return Number.isFinite(v)?v:null;
  const s=String(v??'').trim();if(MISSING.has(s.toLowerCase()))return null;
  const n=Number(s.replace(/,(?=\d{3}(\D|$))/g,''));return Number.isFinite(n)?n:null;
}
export function column(table,name){const i=table.columns.indexOf(name);if(i<0)throw new Error('unknown_column:'+name);return table.rows.map(r=>r[i])}
export const numericColumn=(table,name)=>column(table,name).map(toNumber);
export function reverseCode(values,min,max){if(!Number.isFinite(min)||!Number.isFinite(max)||max<=min)throw new RangeError('invalid_scale');return values.map(v=>v===null?null:(v<min||v>max?null:max+min-v))}

// ---------- descriptive ----------
const clean=a=>a.filter(v=>typeof v==='number'&&Number.isFinite(v));
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const variance=a=>{const m=mean(a);return a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1)};
function quantile(sorted,p){const h=(sorted.length-1)*p,lo=Math.floor(h),hi=Math.ceil(h);return sorted[lo]+(sorted[hi]-sorted[lo])*(h-lo)}
export function describe(values){
  const v=clean(values),missing=values.length-v.length;
  if(v.length<1)return {n:0,missing,mean:null,sd:null,se:null,min:null,q1:null,median:null,q3:null,max:null,skewness:null};
  const s=[...v].sort((a,b)=>a-b),m=mean(v),sd=v.length>1?Math.sqrt(variance(v)):null;
  let skew=null;if(v.length>2&&sd>0){const n=v.length;const g=v.reduce((acc,x)=>acc+((x-m)/sd)**3,0);skew=n*g/((n-1)*(n-2))}
  return {n:v.length,missing,mean:m,sd,se:sd===null?null:sd/Math.sqrt(v.length),min:s[0],q1:quantile(s,0.25),median:quantile(s,0.5),q3:quantile(s,0.75),max:s[s.length-1],skewness:skew};
}
export function frequency(values){
  const map=new Map();let missing=0;
  for(const raw of values){const k=String(raw??'').trim();if(MISSING.has(k.toLowerCase())){missing++;continue}map.set(k,(map.get(k)||0)+1)}
  const valid=values.length-missing;
  return {valid,missing,rows:[...map].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([value,count])=>({value,count,percent:count/valid*100}))};
}
export function outliersIqr(values,k=1.5){
  const v=clean(values).sort((a,b)=>a-b);if(v.length<4)return {lower:null,upper:null,indexes:[]};
  const q1=quantile(v,0.25),q3=quantile(v,0.75),iqr=q3-q1,lower=q1-k*iqr,upper=q3+k*iqr;
  return {lower,upper,indexes:values.map((x,i)=>typeof x==='number'&&(x<lower||x>upper)?i:-1).filter(i=>i>=0)};
}

// ---------- inferential ----------
function pairs(x,y){const a=[],b=[];for(let i=0;i<Math.min(x.length,y.length);i++)if(Number.isFinite(x[i])&&Number.isFinite(y[i])){a.push(x[i]);b.push(y[i])}return [a,b]}
export function pearson(x,y){
  const [a,b]=pairs(x,y),n=a.length;if(n<3)throw new Error('need_3_pairs');
  const ma=mean(a),mb=mean(b);let sxy=0,sxx=0,syy=0;for(let i=0;i<n;i++){sxy+=(a[i]-ma)*(b[i]-mb);sxx+=(a[i]-ma)**2;syy+=(b[i]-mb)**2}
  if(sxx===0||syy===0)throw new Error('zero_variance');
  const r=sxy/Math.sqrt(sxx*syy),df=n-2,t=Math.abs(r)>=1?Infinity:r*Math.sqrt(df/(1-r*r));
  return {test:'pearson',n,r,t,df,p:Number.isFinite(t)?tTwoSidedP(t,df):0};
}
export function tTestIndependent(x,y,{equalVariance=false}={}){
  const a=clean(x),b=clean(y);if(a.length<2||b.length<2)throw new Error('need_2_per_group');
  const ma=mean(a),mb=mean(b),va=variance(a),vb=variance(b),na=a.length,nb=b.length;
  let t,df;
  if(equalVariance){const sp=((na-1)*va+(nb-1)*vb)/(na+nb-2);t=(ma-mb)/Math.sqrt(sp*(1/na+1/nb));df=na+nb-2}
  else{const sa=va/na,sb=vb/nb;t=(ma-mb)/Math.sqrt(sa+sb);df=(sa+sb)**2/(sa*sa/(na-1)+sb*sb/(nb-1))}
  const sdp=Math.sqrt(((na-1)*va+(nb-1)*vb)/(na+nb-2));
  return {test:equalVariance?'student_t':'welch_t',n1:na,n2:nb,mean1:ma,mean2:mb,t,df,p:tTwoSidedP(t,df),cohensD:(ma-mb)/sdp};
}
export function tTestPaired(x,y){
  const [a,b]=pairs(x,y);if(a.length<2)throw new Error('need_2_pairs');
  const d=a.map((v,i)=>v-b[i]),md=mean(d),sd=Math.sqrt(variance(d)),t=md/(sd/Math.sqrt(d.length)),df=d.length-1;
  return {test:'paired_t',n:d.length,meanDiff:md,t,df,p:tTwoSidedP(t,df)};
}
export function crosstab(x,y){
  const rows=[],cols=[],cell=new Map();
  for(let i=0;i<Math.min(x.length,y.length);i++){const r=String(x[i]??'').trim(),c=String(y[i]??'').trim();if(MISSING.has(r.toLowerCase())||MISSING.has(c.toLowerCase()))continue;if(!rows.includes(r))rows.push(r);if(!cols.includes(c))cols.push(c);cell.set(r+'\u0000'+c,(cell.get(r+'\u0000'+c)||0)+1)}
  rows.sort();cols.sort();
  return {rows,cols,table:rows.map(r=>cols.map(c=>cell.get(r+'\u0000'+c)||0))};
}
export function chiSquare(table){
  if(!Array.isArray(table)||table.length<2||table[0].length<2)throw new Error('need_2x2_or_larger');
  const R=table.map(r=>r.reduce((s,v)=>s+v,0)),C=table[0].map((_,j)=>table.reduce((s,r)=>s+r[j],0)),N=R.reduce((s,v)=>s+v,0);
  if(!N)throw new Error('empty_table');
  let chi=0;const expected=table.map((r,i)=>r.map((o,j)=>{const e=R[i]*C[j]/N;if(e>0)chi+=(o-e)**2/e;return e}));
  const df=(table.length-1)*(table[0].length-1),k=Math.min(table.length,table[0].length);
  const lowExpected=expected.flat().filter(e=>e<5).length;
  return {test:'pearson_chi_square',chi2:chi,df,p:chiUpperP(chi,df),n:N,cramersV:Math.sqrt(chi/(N*(k-1))),expected,lowExpectedCells:lowExpected,warning:lowExpected>0?'expected_count_below_5':null};
}
export function anovaOneWay(groups){
  const g=groups.map(clean).filter(a=>a.length>0);if(g.length<2)throw new Error('need_2_groups');
  const all=g.flat(),gm=mean(all),N=all.length,k=g.length;
  const ssb=g.reduce((s,a)=>s+a.length*(mean(a)-gm)**2,0),ssw=g.reduce((s,a)=>{const m=mean(a);return s+a.reduce((t,v)=>t+(v-m)**2,0)},0);
  const df1=k-1,df2=N-k;if(df2<1)throw new Error('need_more_observations');
  const F=(ssb/df1)/(ssw/df2);
  return {test:'one_way_anova',k,n:N,ssBetween:ssb,ssWithin:ssw,df1,df2,F,p:fUpperP(F,df1,df2),etaSquared:ssb/(ssb+ssw)};
}
function invert(M){
  const n=M.length,A=M.map((r,i)=>[...r,...Array.from({length:n},(_,j)=>i===j?1:0)]);
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;if(Math.abs(A[p][c])<1e-12)throw new Error('singular_matrix');[A[c],A[p]]=[A[p],A[c]];const d=A[c][c];for(let j=0;j<2*n;j++)A[c][j]/=d;for(let r=0;r<n;r++)if(r!==c){const f=A[r][c];for(let j=0;j<2*n;j++)A[r][j]-=f*A[c][j]}}
  return A.map(r=>r.slice(n));
}
export function olsRegression(y,predictors,names=predictors.map((_,i)=>'x'+(i+1))){
  const rows=[];for(let i=0;i<y.length;i++){const xs=predictors.map(p=>p[i]);if(Number.isFinite(y[i])&&xs.every(Number.isFinite))rows.push([y[i],...xs])}
  const n=rows.length,p=predictors.length+1;if(n<=p+1)throw new Error('need_more_observations');
  const X=rows.map(r=>[1,...r.slice(1)]),Y=rows.map(r=>r[0]);
  const XtX=Array.from({length:p},(_,i)=>Array.from({length:p},(_,j)=>X.reduce((s,r)=>s+r[i]*r[j],0)));
  const inv=invert(XtX),XtY=Array.from({length:p},(_,i)=>X.reduce((s,r,k)=>s+r[i]*Y[k],0));
  const beta=inv.map(r=>r.reduce((s,v,j)=>s+v*XtY[j],0));
  const fitted=X.map(r=>r.reduce((s,v,j)=>s+v*beta[j],0)),my=mean(Y);
  const sse=Y.reduce((s,v,i)=>s+(v-fitted[i])**2,0),sst=Y.reduce((s,v)=>s+(v-my)**2,0),dfe=n-p,mse=sse/dfe;
  const coefficients=beta.map((b,i)=>{const se=Math.sqrt(mse*inv[i][i]),t=b/se;return {name:i===0?'(Intercept)':names[i-1],estimate:b,se,t,p:tTwoSidedP(t,dfe)}});
  const r2=1-sse/sst,df1=p-1,F=((sst-sse)/df1)/mse;
  return {test:'ols_regression',n,coefficients,r2,adjR2:1-(1-r2)*(n-1)/dfe,F,df1,df2:dfe,p:fUpperP(F,df1,dfe)};
}
export function cronbachAlpha(items){
  if(!Array.isArray(items)||items.length<2)throw new Error('need_2_items');
  const n=Math.min(...items.map(i=>i.length)),rows=[];
  for(let r=0;r<n;r++){const v=items.map(it=>it[r]);if(v.every(Number.isFinite))rows.push(v)}
  if(rows.length<3)throw new Error('need_3_complete_cases');
  const k=items.length,itemVar=Array.from({length:k},(_,j)=>variance(rows.map(r=>r[j]))).reduce((s,v)=>s+v,0),totalVar=variance(rows.map(r=>r.reduce((s,v)=>s+v,0)));
  return {test:'cronbach_alpha',k,n:rows.length,alpha:k/(k-1)*(1-itemVar/totalVar)};
}

// ---------- request dispatcher (used by /stats/api/analyze) ----------
const num=(t,c)=>numericColumn(t,c);
export function analyze(request){
  const {csv,method,columns=[],options={}}=request||{};
  const table=parseCsv(csv);const cols=Array.isArray(columns)?columns.map(String).slice(0,LIMITS.maxColumns):[];
  for(const c of cols)if(!table.columns.includes(c))throw new Error('unknown_column:'+c.slice(0,60));
  const need=k=>{if(cols.length<k)throw new Error('need_'+k+'_columns')};
  let result;
  switch(method){
    case 'describe':need(1);result={columns:cols.map(c=>({column:c,...describe(num(table,c)),outliers:outliersIqr(num(table,c)).indexes.length}))};break;
    case 'frequency':need(1);result={column:cols[0],...frequency(column(table,cols[0]))};break;
    case 'correlation':need(2);result=pearson(num(table,cols[0]),num(table,cols[1]));break;
    case 'ttest':{need(2);const g=column(table,cols[0]),v=num(table,cols[1]);const levels=[...new Set(g.filter(x=>!MISSING.has(String(x).toLowerCase())))].sort();if(levels.length!==2)throw new Error('group_must_have_2_levels');result={groups:levels,...tTestIndependent(v.filter((_,i)=>g[i]===levels[0]),v.filter((_,i)=>g[i]===levels[1]),{equalVariance:options.equalVariance===true})};break}
    case 'paired':need(2);result=tTestPaired(num(table,cols[0]),num(table,cols[1]));break;
    case 'chisquare':{need(2);const ct=crosstab(column(table,cols[0]),column(table,cols[1]));result={...ct,...chiSquare(ct.table)};break}
    case 'anova':{need(2);const g=column(table,cols[0]),v=num(table,cols[1]);const levels=[...new Set(g.filter(x=>!MISSING.has(String(x).toLowerCase())))].sort();if(levels.length<2||levels.length>30)throw new Error('group_levels_out_of_range');result={groups:levels,...anovaOneWay(levels.map(l=>v.filter((_,i)=>g[i]===l)))};break}
    case 'regression':need(2);result=olsRegression(num(table,cols[0]),cols.slice(1).map(c=>num(table,c)),cols.slice(1));break;
    case 'alpha':need(2);result=cronbachAlpha(cols.map(c=>num(table,c)));break;
    default:throw new Error('unsupported_method');
  }
  return {engine:ENGINE_VERSION,method,rowsRead:table.rows.length,columnsAvailable:table.columns,result,interpretation:null,note:'계산 엔진 결과입니다. AI 해석은 계산값을 바꾸지 않습니다.'};
}

// Capability Foundry sample entry (synthetic only, no side effects).
export function runStatisticsSample(payload={}){
  const csv=String(payload?.csv||'group,score,hours\nA,72,3\nA,75,4\nA,70,2\nB,81,6\nB,79,5\nB,85,7');
  const checks=['describe','ttest','correlation'].map(method=>{const cols=method==='describe'?['score']:method==='ttest'?['group','score']:['hours','score'];const out=analyze({csv,method,columns:cols});return {method,ok:!!out.result}});
  return {ok:checks.every(c=>c.ok),engine:ENGINE_VERSION,checks,externalNetwork:false,persisted:false};
}
