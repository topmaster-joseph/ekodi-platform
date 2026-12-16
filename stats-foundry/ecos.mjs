// 한국은행 ECOS adapter for EKODI Statistics — 2026-12-11.
// Owner obtained the ECOS key (free) and asked to connect it to /stats.
// API: https://ecos.bok.or.kr/api/StatisticSearch/{KEY}/json/kr/{from}/{to}/{STAT}/{CYCLE}/{START}/{END}/{ITEM1}
// The key only lives in the Worker secret ECOS_API_KEY; it sits in the URL path, so every
// cache key / log line uses ecosCacheId() which removes it.

export const ECOS_HOST='https://ecos.bok.or.kr';
// Series codes: base rate and CPI confirmed against public ECOS usage (2026-12-11);
// any series whose code is wrong returns ECOS INFO-200 and is reported as missing, never faked.
export const ECOS_SERIES=Object.freeze([
  Object.freeze({id:'base_rate',stat:'722Y001',item:'0101000',cycle:'M',ko:'한국은행 기준금리',en:'BOK base rate',unit:'%',kind:'level'}),
  Object.freeze({id:'cpi',stat:'901Y009',item:'0',cycle:'M',ko:'소비자물가지수 (2020=100)',en:'Consumer price index (2020=100)',unit:'지수',kind:'index'}),
  Object.freeze({id:'usdkrw',stat:'731Y004',item:'0000001',item2:'0000100',cycle:'M',ko:'원/달러 환율 (월평균)',en:'KRW per USD (monthly avg)',unit:'원',kind:'level'}),
]);
export function ym(d){return String(d.getUTCFullYear())+String(d.getUTCMonth()+1).padStart(2,'0')}
export function ecosUrl(apiKey,series,start,end){
  if(!apiKey||typeof apiKey!=='string'||!/^[A-Za-z0-9]{8,64}$/.test(apiKey))throw new TypeError('ecos_key_invalid');
  if(!/^\d{6}$/.test(start)||!/^\d{6}$/.test(end)||start>end)throw new TypeError('invalid_period');
  if(!/^[0-9A-Z]{7}$/.test(series.stat)||!/^[0-9A-Za-z]{1,12}$/.test(series.item)||!/^[DMQA]$/.test(series.cycle))throw new TypeError('invalid_series');
  if(series.item2!==undefined&&!/^[0-9A-Za-z]{1,12}$/.test(series.item2))throw new TypeError('invalid_series');
  // 2026-12-11 운영 확인: 731Y004는 같은 달에 평균(0000100)·말일 자료가 함께 와서 item2로 평균만 고정한다.
  return [ECOS_HOST,'api','StatisticSearch',apiKey,'json','kr','1','100',series.stat,series.cycle,start,end,series.item,...(series.item2?[series.item2]:[])].join('/');
}
export function ecosCacheId(url){return url.replace(/\/StatisticSearch\/[^/]+\//,'/StatisticSearch/KEY/')}
// Returns {rows} or throws ecos_error_<code>. INFO-200 (no data) becomes an empty list.
export function parseEcos(payload){
  if(payload&&payload.RESULT){const code=String(payload.RESULT.CODE||'unknown').replace(/[^0-9A-Za-z-]/g,'').slice(0,12);
    if(code==='INFO-200')return [];throw new Error('ecos_error_'+code)}
  const rows=payload?.StatisticSearch?.row;if(!Array.isArray(rows))throw new Error('invalid_upstream_response');
  return rows;
}
export function normalizeEcos(series,rows){
  const seen=new Set(),points=[];let unit=series.unit;
  for(const r of rows){const p=String(r.TIME||'');if(!/^\d{6}$/.test(p))continue;if(seen.has(p))throw new Error('duplicate_observation');seen.add(p);
    const v=r.DATA_VALUE===null||r.DATA_VALUE===undefined||r.DATA_VALUE===''?null:Number(String(r.DATA_VALUE).replace(/,/g,''));
    if(r.UNIT_NAME)unit=String(r.UNIT_NAME).slice(0,20);
    points.push({period:p,value:Number.isFinite(v)?v:null})}
  points.sort((a,b)=>a.period.localeCompare(b.period));
  return {id:series.id,name:series.ko,nameEn:series.en,unit,stat:series.stat,item:series.item,points};
}
