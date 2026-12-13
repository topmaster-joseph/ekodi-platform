// EKODI Trend Index (ETI) engine — deterministic, versioned, reproducible (2026-12-05).
// Inputs are observed daily series only. The engine never invents a score: when the data
// is not enough it returns eti:null with status 'insufficient_data'. Reliability and
// uncertainty are separate indicators, never folded into ETI.
export const ETI_VERSION='eti-0.2.1';
export const DEFAULT_WEIGHTS=Object.freeze({interest:0.20,velocity:0.20,acceleration:0.10,persistence:0.15,spread:0.10,industrial:0.125,social:0.125});
export const DIMENSIONS=Object.freeze([
  ['interest','관심도','Interest'],['velocity','변화 속도','Velocity'],['acceleration','변화 가속도','Acceleration'],['persistence','지속성','Persistence'],
  ['spread','확산 범위','Spread'],['industrial','산업적 영향력','Industrial impact'],['social','사회적 영향력','Social impact']
].map(([id,ko,en])=>Object.freeze({id,ko,en})));
export const LIFECYCLE=Object.freeze([
  ['signal','초기징후','Weak signal'],['emerging','출현','Emerging'],['growth','성장','Growth'],['diffusion','확산','Diffusion'],
  ['mature','성숙','Mature'],['decline','쇠퇴','Decline'],['resurgence','재부상','Resurgence'],['unknown','판정 불가','Undetermined']
].map(([id,ko,en])=>Object.freeze({id,ko,en})));
export const MIN_AVAILABLE_WEIGHT=0.55;

const clamp=(v,lo=0,hi=100)=>Math.min(hi,Math.max(lo,v));
const r1=v=>v==null||!Number.isFinite(v)?null:Math.round(v*10)/10;
const r4=v=>v==null||!Number.isFinite(v)?null:Math.round(v*1e4)/1e4;
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const tanhScore=(x,scale=0.5)=>x==null||!Number.isFinite(x)?null:clamp(50+50*Math.tanh(x/scale));

// Validate admin-supplied weights (env TREND_ETI_WEIGHTS JSON). Invalid input falls back to defaults.
export function resolveWeights(raw){
  if(!raw)return {weights:DEFAULT_WEIGHTS,source:'default'};
  try{
    const o=typeof raw==='string'?JSON.parse(raw):raw,out={};let sum=0;
    for(const d of DIMENSIONS){const v=Number(o[d.id]);if(!Number.isFinite(v)||v<0||v>1)return {weights:DEFAULT_WEIGHTS,source:'default',error:'invalid_weight_'+d.id};out[d.id]=v;sum+=v}
    if(Math.abs(sum-1)>0.001)return {weights:DEFAULT_WEIGHTS,source:'default',error:'weights_must_sum_to_1'};
    return {weights:Object.freeze(out),source:'admin'};
  }catch{return {weights:DEFAULT_WEIGHTS,source:'default',error:'invalid_json'}}
}

// Daily points [{date:'YYYY-MM-DD',value}] → values ordered by date, last `days` days.
export function tail(points,days){return (points||[]).slice(-days).map(p=>p.value)}
function windowMeans(points){
  if(!points||points.length<84)return null;
  const v=points.map(p=>p.value),n=v.length,m=(a,b)=>mean(v.slice(n-b,n-a).filter(Number.isFinite));
  return {recent:m(0,28),prev:m(28,56),prev2:m(56,84)};
}
export function changeRates(points){
  const w=windowMeans(points);if(!w)return null;
  const rate=(a,b)=>b>0?a/b-1:(a>0?1:0);
  const velocity=rate(w.recent,w.prev),prevVelocity=rate(w.prev,w.prev2);
  return {velocity,acceleration:velocity-prevVelocity,recentMean:w.recent,previousMean:w.prev};
}
export function weekly(points){
  const out=[];const v=(points||[]).map(p=>p.value);
  for(let end=v.length;end-7>=0;end-=7)out.unshift(mean(v.slice(end-7,end)));
  return out;
}
export function persistenceScore(points){
  const w=weekly(points);if(w.length<26)return null;
  const ref=median(w.slice(-52));if(!(ref>0))return 0;
  const last=w.slice(-12);return clamp(100*last.filter(x=>x>=ref).length/last.length);
}
export function interestScore(dailyMean){
  if(dailyMean==null||!Number.isFinite(dailyMean))return null;
  if(dailyMean<=10)return 0;
  return clamp((Math.log10(dailyMean)-1)/4*100); // 10/day → 0, 100,000/day → 100
}
export function industrialScore(yearCounts,currentYear){
  if(!yearCounts)return null;
  const a=yearCounts[currentYear-1],b=yearCounts[currentYear-2];
  if(!(a>=0)||!(b>=30))return null; // too few works to read a research trend
  return tanhScore(a/b-1,0.5);
}
function sumSeries(list){
  const valid=list.filter(s=>s&&s.length);if(!valid.length)return null;
  const map=new Map();for(const s of valid)for(const p of s)map.set(p.date,(map.get(p.date)||0)+(Number.isFinite(p.value)?p.value:0));
  return [...map.entries()].sort((a,b)=>a[0]<b[0]?-1:1).map(([date,value])=>({date,value}));
}
function coefVar(a){const m=mean(a);if(!(m>0)||a.length<2)return null;const sd=Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1));return sd/m}

// OLS on log weekly means; forecast + 80% interval + holdout backtest (last 4 weeks).
export function forecast(points,{horizons=[4,12],fitWeeks=26}={}){
  const w=weekly(points).map(x=>Math.log(Math.max(x,0)+1));
  if(w.length<fitWeeks+4)return {status:'insufficient_data',method:'ols_log_weekly'};
  const fit=ys=>{const n=ys.length,xs=ys.map((_,i)=>i),mx=mean(xs),my=mean(ys);let sxx=0,sxy=0;for(let i=0;i<n;i++){sxx+=(xs[i]-mx)**2;sxy+=(xs[i]-mx)*(ys[i]-my)}const b=sxy/sxx,a=my-b*mx;const res=ys.map((y,i)=>y-(a+b*i));const se=Math.sqrt(res.reduce((s,e)=>s+e*e,0)/(n-2));return {a,b,n,mx,sxx,se}};
  const pred=(m,x)=>{const y=m.a+m.b*x,half=1.2816*m.se*Math.sqrt(1+1/m.n+(x-m.mx)**2/m.sxx);return {mid:Math.exp(y)-1,lo:Math.max(0,Math.exp(y-half)-1),hi:Math.exp(y+half)-1}};
  const train=w.slice(-(fitWeeks+4),-4),test=w.slice(-4).map(y=>Math.exp(y)-1),bt=fit(train);
  const errs=test.map((y,i)=>{const p=pred(bt,train.length+i).mid;return y>0?Math.abs(p-y)/y:null}).filter(x=>x!=null);
  const m=fit(w.slice(-fitWeeks)),last=Math.exp(w.at(-1))-1;
  return {status:'ok',method:'ols_log_weekly',fitWeeks,weeklySlopePct:r4(Math.exp(m.b)-1),lastWeeklyMean:r1(last),
    horizons:horizons.map(h=>{const p=pred(m,fitWeeks-1+h);return {weeks:h,mid:r1(p.mid),lo80:r1(p.lo),hi80:r1(p.hi)}}),
    backtest:{holdoutWeeks:4,mape:errs.length?r4(mean(errs)):null}};
}

// Resurgence needs a real slump, not a seasonal dip (eti-0.2.1, 2026-12-08: the 0.2.0 rule —
// 20% below the first 120 days — tagged 5 of 24 watchlist topics, mostly holiday/summer dips):
// the lowest 90-day mean is ≥40% under the first 90 days and the last 28 days are ≥1.5× that trough.
export function classifyLifecycle(s,{slump=null}={}){
  const {interest,velocity,acceleration,persistence}=s;
  if(interest==null||velocity==null)return 'unknown';
  if(velocity>=60&&slump&&slump.trough<=0.6*slump.first&&slump.recent>=1.5*slump.trough)return 'resurgence';
  if(velocity>=60&&interest<35)return 'signal';
  if(velocity>=60&&interest<50&&(acceleration??50)>=55)return 'emerging';
  if(velocity>=60)return 'growth';
  if(velocity<40)return 'decline';
  if(velocity>=52&&interest>=50)return 'diffusion';
  if(interest>=50&&(persistence??0)>=50)return 'mature';
  return interest<35?'signal':'mature';
}

/**
 * computeEti({attention:{ko,en}, search:{naver}, news, research, preprints, repos}, {weights, now})
 * research/preprints/repos are {year:count} maps (OpenAlex, arXiv, GitHub).
 * Every dimension carries its observed basis so users can see why the index moved.
 */
export function computeEti(input={},{weights=DEFAULT_WEIGHTS,now=new Date()}={}){
  const year=new Date(now).getUTCFullYear();
  const att=sumSeries(Object.values(input.attention||{}));
  const attRates=att?changeRates(att):null;
  // Relative search interest (Naver DataLab, max=100) joins velocity/acceleration/persistence
  // only; it has no absolute level, so interest stays on Wikipedia views.
  const naver=input.search?.naver?.length>=84?input.search.naver:null,naverRates=naver?changeRates(naver):null;
  const avg=a=>{const v=a.filter(x=>x!=null&&Number.isFinite(x));return v.length?v.reduce((s,x)=>s+x,0)/v.length:null};
  const newsRates=input.news?changeRates(input.news):null;
  const research=[['openalex',input.research,'연구 논문(OpenAlex)'],['arxiv',input.preprints,'프리프린트(arXiv)'],['github',input.repos,'공개 저장소(GitHub)']].filter(([,y])=>y);
  const available={...Object.fromEntries(Object.entries(input.attention||{}).map(([l,s])=>['wiki_'+l,!!s?.length])),naver:!!naver,news:!!input.news?.length,research:research.length>0};
  const perSource=[];
  for(const [l,s] of Object.entries(input.attention||{})){const r=s?.length?changeRates(s):null;if(r)perSource.push({id:l==='ko'?'wikiKo':l==='en'?'wikiEn':'wiki_'+l,velocity:r.velocity})}
  if(naverRates)perSource.push({id:'naver',velocity:naverRates.velocity});
  if(newsRates)perSource.push({id:'news',velocity:newsRates.velocity});
  const researchScores=[];
  for(const [id,y,label] of research){const sc=industrialScore(y,year);if(sc!=null){researchScores.push({id,label,score:sc,from:y[year-2],to:y[year-1]});perSource.push({id,velocity:y[year-1]/y[year-2]-1})}}

  const dims={
    interest:{score:attRates?r1(interestScore(attRates.recentMean)):null,basis:attRates?{dailyMeanViews28d:r1(attRates.recentMean)}:null},
    velocity:{score:r1(avg([attRates?tanhScore(attRates.velocity):null,naverRates?tanhScore(naverRates.velocity):null])),basis:attRates||naverRates?{change28dVsPrev28d:attRates?r4(attRates.velocity):null,naverChange28d:naverRates?r4(naverRates.velocity):null}:null},
    acceleration:{score:r1(avg([attRates?tanhScore(attRates.acceleration):null,naverRates?tanhScore(naverRates.acceleration):null])),basis:attRates||naverRates?{velocityChange:attRates?r4(attRates.acceleration):null,naverVelocityChange:naverRates?r4(naverRates.acceleration):null}:null},
    persistence:{score:r1(avg([att?persistenceScore(att):null,naver?persistenceScore(naver):null])),basis:att?{weeksObserved:weekly(att).length}:null},
    spread:{score:perSource.length>=2?r1(100*perSource.filter(p=>p.velocity>0.05).length/perSource.length):null,basis:{risingSources:perSource.filter(p=>p.velocity>0.05).map(p=>p.id),sources:perSource.map(p=>p.id)}},
    industrial:{score:r1(avg(researchScores.map(x=>x.score))),basis:researchScores.length?{years:[year-2,year-1],sources:researchScores.map(x=>({id:x.id,label:x.label,from:x.from,to:x.to,score:r1(x.score)}))}:null},
    social:{score:newsRates?r1(tanhScore(newsRates.velocity)):null,basis:newsRates?{newsShareChange28d:r4(newsRates.velocity)}:null}
  };
  let wsum=0,acc=0;for(const d of DIMENSIONS){const sc=dims[d.id].score;if(sc!=null){wsum+=weights[d.id];acc+=weights[d.id]*sc}}
  const enough=wsum>=MIN_AVAILABLE_WEIGHT&&dims.interest.score!=null&&dims.velocity.score!=null&&attRates!=null;
  const eti=enough?r1(acc/wsum):null;

  const sourcesUsed=Math.min(Object.values(available).filter(Boolean).length,4);
  const recentAtt=att?att.slice(-90):[];
  const completeness=recentAtt.length?recentAtt.filter(p=>Number.isFinite(p.value)).length/90:0;
  const history=att?Math.min(att.length/365,1):0;
  const reliability=r1(clamp(sourcesUsed/4*50+Math.min(completeness,1)*30+history*20));
  const cv=att?coefVar(weekly(att).slice(-12)):null;
  const vels=perSource.map(p=>Math.max(-1,Math.min(1,p.velocity)));
  const disagree=vels.length>=2?Math.sqrt(vels.reduce((s,v)=>s+(v-mean(vels))**2,0)/(vels.length-1)):null;
  const uncertainty=(cv==null&&disagree==null)?null:r1(clamp(100*(0.6*Math.min(cv??0.5,1)+0.4*Math.min(disagree??0.5,1))));
  let slump=null;
  if(att&&att.length>=300){const v=att.map(p=>p.value),body=v.slice(0,-28),means=[];for(let i=0;i+90<=body.length;i+=30)means.push(mean(body.slice(i,i+90)));
    if(means.length>=3&&means[0]>0)slump={first:means[0],trough:Math.min(...means.slice(1)),recent:mean(v.slice(-28))}}
  const scores=Object.fromEntries(DIMENSIONS.map(d=>[d.id,dims[d.id].score]));
  const lifecycle=classifyLifecycle(scores,{slump});
  return {
    engine:ETI_VERSION,status:enough?'ok':'insufficient_data',eti,availableWeight:r4(wsum),weights,
    dimensions:DIMENSIONS.map(d=>({...d,score:dims[d.id].score,weight:weights[d.id],contribution:enough&&dims[d.id].score!=null?r1(weights[d.id]*dims[d.id].score/wsum):null,basis:dims[d.id].basis})),
    reliability,uncertainty,lifecycle,
    explanation:explain(dims,lifecycle,enough),
    forecast:att?forecast(att):{status:'insufficient_data'}
  };
}

function explain(d,lifecycle,enough){
  const out=[];
  if(!enough){out.push('관측 자료가 부족해 지수를 산출하지 않았습니다(임의 점수 미생성).');return out}
  const v=d.velocity.basis?.change28dVsPrev28d;if(v!=null)out.push(`최근 28일 관심 ${v>=0?'+':''}${Math.round(v*100)}% (직전 28일 대비) → 변화 속도 ${d.velocity.score}`);
  const a=d.acceleration.basis?.velocityChange;if(a!=null)out.push(`변화율이 직전 구간보다 ${a>=0?'커짐':'작아짐'} (${a>=0?'+':''}${Math.round(a*100)}%p) → 가속도 ${d.acceleration.score}`);
  const s=d.social.basis?.newsShareChange28d;if(s!=null)out.push(`뉴스 언급 비중 ${s>=0?'+':''}${Math.round(s*100)}% (GDELT) → 사회적 영향력 ${d.social.score}`);
  const n=d.velocity.basis?.naverChange28d;if(n!=null)out.push(`네이버 검색 관심 ${n>=0?'+':''}${Math.round(n*100)}% (최근 28일, 데이터랩)`);
  const ind=d.industrial.basis;if(ind&&d.industrial.score!=null)for(const x of ind.sources)out.push(`${x.label} ${ind.years[0]}년 ${x.from}건 → ${ind.years[1]}년 ${x.to}건`);
  if(ind&&d.industrial.score!=null)out.push(`→ 산업적 영향력 ${d.industrial.score} (출처 ${ind.sources.length}곳 평균)`);
  out.push('생애주기 판정: '+(LIFECYCLE.find(l=>l.id===lifecycle)?.ko||'판정 불가'));
  return out;
}

// Rule-based (not AI) action prompts by lifecycle × audience. Always labelled as such on screen.
const PLAY={
  signal:['관찰 목록에 올리고 월 1회 신호를 점검','검증 비용이 작은 소규모 실험만'],
  emerging:['초기 수요를 작은 시범(파일럿)으로 확인','관련 교육·정보를 먼저 확보'],
  growth:['수요가 커지는 구간 — 상품·프로그램을 빠르게 시범 출시','경쟁자 진입 전 고객 접점 확보'],
  diffusion:['대중화 단계 — 차별화 포인트와 가격 경쟁력 점검','지역·대상 맞춤형으로 확장'],
  mature:['효율화·비용 절감·고객 유지에 집중','다음 변화로 옮겨갈 신호를 함께 관찰'],
  decline:['신규 투자 보류, 기존 자산 정리 계획','대체 수요(재부상 신호)를 모니터링'],
  resurgence:['과거 실패 원인을 점검한 뒤 재진입 검토','새로운 고객층·용도에서 기회 탐색'],
  unknown:['자료가 부족 — 원출처 확인 후 판단 보류']
};
const AUD={
  person:['개인','관련 정보 구독·학습 계획 세우기'],smallbiz:['소상공인','매장 상품·메뉴·홍보 문구에 반영할지 4주 단위로 시험'],
  company:['기업','시장조사·파일럿 예산을 분기 단위로 배정'],nonprofit:['교회·비영리','지역 공동체 필요와 연결되는 프로그램 검토'],
  school:['교육기관','관련 교육과정·특강 개설 검토'],gov:['지방자치단체','지역 영향 조사와 주민 의견 수렴']
};
export function strategyFor(lifecycle){
  const play=PLAY[lifecycle]||PLAY.unknown;
  return {basis:'rule_based',label:'규칙 기반 제안(AI 해석 아님)',lifecycle,
    actions:Object.entries(AUD).map(([id,[ko,how]])=>({audience:id,audienceKo:ko,what:play[0],why:'생애주기 판정: '+(LIFECYCLE.find(l=>l.id===lifecycle)?.ko||'판정 불가'),when:lifecycle==='growth'||lifecycle==='emerging'?'이번 분기':'다음 점검 주기',how,also:play[1]||null}))};
}
