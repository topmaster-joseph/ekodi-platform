// Public statistics capability candidate. No production routes, credentials or private data.
export const sources = Object.freeze([
  {id:'world-bank', name:'World Bank', url:'https://data.worldbank.org/', docs:'https://datahelpdesk.worldbank.org/knowledgebase/articles/889392', mode:'adapter_candidate'},
  {id:'kosis', name:'KOSIS 국가통계포털', url:'https://kosis.kr/', docs:'https://kosis.kr/openapi/index/index.jsp', mode:'credential_required'},
  {id:'ecos', name:'한국은행 ECOS', url:'https://ecos.bok.or.kr/', docs:'https://ecos.bok.or.kr/api/', mode:'credential_required'},
  {id:'public-data', name:'공공데이터포털', url:'https://www.data.go.kr/', mode:'catalog_only'},
  {id:'sgis', name:'통계지리정보서비스', url:'https://sgis.kostat.go.kr/', mode:'catalog_only'},
  {id:'oecd', name:'OECD', url:'https://data-explorer.oecd.org/', mode:'catalog_only'},
  {id:'imf', name:'IMF', url:'https://data.imf.org/', mode:'catalog_only'},
  {id:'un-sdgs', name:'UN SDGs', url:'https://unstats.un.org/sdgs/', mode:'catalog_only'},
  {id:'who', name:'WHO', url:'https://www.who.int/data', mode:'catalog_only'},
  {id:'ilo', name:'ILOSTAT', url:'https://ilostat.ilo.org/', mode:'catalog_only'},
  {id:'fao', name:'FAOSTAT', url:'https://www.fao.org/faostat/', mode:'catalog_only'}
].map(Object.freeze));
export const indicators = Object.freeze({
  population: Object.freeze({code:'SP.POP.TOTL',label:'총인구',unit:'명'}),
  gdp: Object.freeze({code:'NY.GDP.MKTP.CD',label:'명목 GDP',unit:'현재 미국 달러'}),
  lifeExpectancy: Object.freeze({code:'SP.DYN.LE00.IN',label:'기대수명',unit:'년'}),
  unemployment: Object.freeze({code:'SL.UEM.TOTL.ZS',label:'실업률 (ILO 모형 추정)',unit:'%'})
});
export function worldBankRequest({indicator,countries,start,end} = {}) {
  if(!Object.hasOwn(indicators,indicator)) throw new TypeError('unsupported_indicator');
  if(!Array.isArray(countries)||countries.length<1||countries.length>8||
    countries.some(c=>typeof c!=='string'||!/^[A-Z]{3}$/.test(c))||
    new Set(countries).size!==countries.length) throw new TypeError('invalid_country_codes');
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<1960||end>new Date().getUTCFullYear()||end<start||end-start>29) throw new TypeError('invalid_period');
  const spec=indicators[indicator];
  const url='https://api.worldbank.org/v2/country/'+countries.join(';')+'/indicator/'+spec.code+'?format=json&source=2&date='+start+':'+end+'&per_page=300';
  return {url,spec,countries:[...countries],start,end};
}
export function normalizeWorldBank(payload, request, retrievedAt) {
  if(!Array.isArray(payload)||payload.length!==2||!payload[0]||!Array.isArray(payload[1])) throw new Error('invalid_upstream_response');
  const [meta,rows]=payload;
  if(Number(meta.pages)!==1||Number(meta.total)!==rows.length||rows.length>300) throw new Error('incomplete_upstream_response');
  if(!Number.isFinite(Date.parse(retrievedAt))) throw new TypeError('invalid_retrieval_date');
  const seen=new Set();
  const observations=rows.map(row=>{
    const code=row.countryiso3code;
    const year=Number(row.date);
    if(!request.countries.includes(code)||row.indicator?.id!==request.spec.code||
      !/^\d{4}$/.test(String(row.date))||year<request.start||year>request.end||
      (row.value!==null&&(typeof row.value!=='number'||!Number.isFinite(row.value)))) throw new Error('invalid_observation');
    const key=code+':'+year;
    if(seen.has(key))throw new Error('duplicate_observation');
    seen.add(key);
    return {geography:code,geographyLabel:String(row.country?.value??code),year,value:row.value,kind:row.value===null?'missing':'source_value'};
  }).sort((a,b)=>a.geography.localeCompare(b.geography)||a.year-b.year);
  return {source:'world-bank',sourceUrl:'https://data.worldbank.org/indicator/'+request.spec.code,indicator:request.spec.code,label:request.spec.label,unit:request.spec.unit,retrievedAt,providerUpdatedAt:typeof meta.lastupdated==='string'?meta.lastupdated:null,observations,coverage:{requested:request.countries.length*(request.end-request.start+1),returned:observations.length,nonMissing:observations.filter(o=>o.value!==null).length}};
}
// Only call from a policy-approved public-data server adapter. Synthetic sample uses injected fetch.
export async function fetchWorldBank(query,{fetchImpl,now=()=>new Date().toISOString()}={}) {
  if(typeof fetchImpl!=='function') throw new TypeError('approved_fetch_required');
  const request=worldBankRequest(query);
  const response=await fetchImpl(request.url,{method:'GET',redirect:'error',headers:{accept:'application/json'},signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error('upstream_http_'+response.status);
  return normalizeWorldBank(await response.json(),request,now());
}
