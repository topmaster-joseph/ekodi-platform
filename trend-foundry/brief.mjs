// Daily brief and forecast-vs-actual check (2026-12-08). Pure functions shared by the GitHub
// runner collector and tests. A brief is a compact copy of one topic's ETI result; the check
// compares the 4-week forecast stored in an earlier brief with the value observed now.
export const BRIEF_SCHEMA='ekodi-trend-brief/1';
export function briefFromEti(r,{articles={},sources=[]}={}){
  const vel=r.dimensions.find(d=>d.id==='velocity')?.basis;
  const f4=r.forecast?.status==='ok'?r.forecast.horizons.find(h=>h.weeks===4):null;
  return {eti:r.eti,status:r.status,engine:r.engine,lifecycle:r.lifecycle,reliability:r.reliability,uncertainty:r.uncertainty,
    change28d:vel?.change28dVsPrev28d??null,dims:Object.fromEntries(r.dimensions.map(d=>[d.id,d.score])),
    lastWeekly:r.forecast?.lastWeeklyMean??null,forecast4:f4?{mid:f4.mid,lo80:f4.lo80,hi80:f4.hi80}:null,
    backtestMape:r.forecast?.backtest?.mape??null,articles,sources};
}
const round=(v,d=4)=>v==null||!Number.isFinite(v)?null:Math.round(v*10**d)/10**d;
// prev: an earlier history file {generatedAt, briefs:{id:brief}}; cur: {id:brief}.
// Only a prediction made 21~35 days ago is judged against today's observed weekly mean.
export function evaluateForecasts(prev,cur,now=new Date()){
  if(!prev?.briefs||!prev.generatedAt)return {status:'no_prior_forecast',checks:[]};
  const ageDays=(new Date(now)-new Date(prev.generatedAt))/86400000;
  if(!(ageDays>=21&&ageDays<=35))return {status:'no_prior_forecast',ageDays:round(ageDays,1),checks:[]};
  const checks=[];
  for(const [id,p] of Object.entries(prev.briefs)){
    const c=cur[id];if(!p?.forecast4||c?.lastWeekly==null)continue;
    const actual=c.lastWeekly,pred=p.forecast4.mid;
    checks.push({id,predictedAt:prev.generatedAt,predicted:pred,lo80:p.forecast4.lo80,hi80:p.forecast4.hi80,actual,
      ape:actual>0?round(Math.abs(pred-actual)/actual):null,withinInterval:actual>=p.forecast4.lo80&&actual<=p.forecast4.hi80});
  }
  const apes=checks.map(c=>c.ape).filter(v=>v!=null);
  return {status:checks.length?'ok':'no_comparable_topics',ageDays:round(ageDays,1),topics:checks.length,
    mape:apes.length?round(apes.reduce((a,b)=>a+b,0)/apes.length):null,
    intervalHitRate:checks.length?round(checks.filter(c=>c.withinInterval).length/checks.length):null,checks};
}
