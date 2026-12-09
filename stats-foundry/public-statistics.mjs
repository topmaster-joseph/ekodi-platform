// Public statistics capability candidate. No production routes, credentials or private data.
// mode: live_adapter = 실제 조회 중, credential_required = 인증키 필요(미연동),
// catalog_only = 출처 안내만(미연동). 미연동 기관을 연동 완료로 표시하지 않는다.
const src=(id,name,scope,url,mode,docs=null)=>({id,name,scope,url,docs,mode});
export const sources = Object.freeze([
  src('world-bank','World Bank (WDI)','world','https://data.worldbank.org/','live_adapter','https://datahelpdesk.worldbank.org/knowledgebase/articles/889392'),
  src('kosis','KOSIS 국가통계포털','kr','https://kosis.kr/','credential_required','https://kosis.kr/openapi/index/index.jsp'),
  src('ecos','한국은행 ECOS','kr','https://ecos.bok.or.kr/','credential_required','https://ecos.bok.or.kr/api/'),
  src('public-data','공공데이터포털','kr','https://www.data.go.kr/','credential_required'),
  src('sgis','통계지리정보서비스 SGIS','kr','https://sgis.kostat.go.kr/','credential_required','https://sgis.kostat.go.kr/developer/'),
  src('sbiz365','소상공인365','kr','https://bigdata.sbiz.or.kr/','catalog_only'),
  src('lofin365','지방재정365','kr','https://www.lofin365.go.kr/','catalog_only'),
  src('mois-population','행정안전부 주민등록 인구통계','kr','https://jumin.mois.go.kr/','catalog_only'),
  src('kess','교육통계서비스','kr','https://kess.kedi.re.kr/','catalog_only'),
  src('mohw','보건복지부 통계','kr','https://www.mohw.go.kr/','catalog_only'),
  src('kma-data','기상자료개방포털','kr','https://data.kma.go.kr/','credential_required'),
  src('molit-rtms','국토교통부 실거래가 공개시스템','kr','https://rt.molit.go.kr/','catalog_only'),
  src('un-data','UN Data','world','https://data.un.org/','catalog_only'),
  src('un-sdgs','UN SDGs','world','https://unstats.un.org/sdgs/','catalog_only'),
  src('oecd','OECD Data Explorer','world','https://data-explorer.oecd.org/','catalog_only'),
  src('imf','IMF Data','world','https://data.imf.org/','catalog_only'),
  src('who','WHO Global Health Observatory','world','https://www.who.int/data/gho','catalog_only'),
  src('ilo','ILOSTAT','world','https://ilostat.ilo.org/','catalog_only'),
  src('unesco','UNESCO UIS','world','https://uis.unesco.org/','catalog_only'),
  src('unicef','UNICEF Data','world','https://data.unicef.org/','catalog_only'),
  src('fao','FAOSTAT','world','https://www.fao.org/faostat/','catalog_only'),
  src('wto','WTO Stats','world','https://stats.wto.org/','catalog_only'),
  src('eurostat','Eurostat','world','https://ec.europa.eu/eurostat/','catalog_only')
].map(Object.freeze));
// 세계 → 대한민국 → 전남광주통합특별시(KOSIS 명칭, 2026) → 목포시·무안군 → 청계면 → 목포대 후문 상권.
// 지역 단계는 KOSIS·SGIS 키 연결 또는 자체 설문 전까지 '미연동'으로만 표시한다.
export const regionPath = Object.freeze([
  {id:'world',ko:'세계',en:'World',geo:'WLD',status:'live'},
  {id:'korea',ko:'대한민국',en:'Republic of Korea',geo:'KOR',status:'live'},
  {id:'jeonnam',ko:'전남광주통합특별시',en:'Jeonnam-Gwangju Special City',geo:null,status:'needs_kosis_key'},
  {id:'mokpo-muan',ko:'목포시·무안군',en:'Mokpo-si · Muan-gun',geo:null,status:'needs_kosis_key'},
  {id:'cheonggye',ko:'청계면',en:'Cheonggye-myeon',geo:null,status:'needs_sgis_key'},
  {id:'mnu-backgate',ko:'목포대 후문 상권',en:'MNU back-gate district',geo:null,status:'needs_local_survey'}
].map(Object.freeze));
// category ids follow the /stats menu (economy, population, health, education, environment).
const ind=(code,label,labelEn,unit,unitEn,category)=>Object.freeze({code,label,labelEn,unit,unitEn,category});
export const indicators = Object.freeze({
  population: ind('SP.POP.TOTL','총인구','Population, total','명','people','population'),
  gdp: ind('NY.GDP.MKTP.CD','명목 GDP','GDP (current US$)','현재 미국 달러','current US$','economy'),
  lifeExpectancy: ind('SP.DYN.LE00.IN','기대수명','Life expectancy at birth','년','years','health'),
  unemployment: ind('SL.UEM.TOTL.ZS','실업률 (ILO 모형 추정)','Unemployment (modeled ILO estimate)','%','% of labor force','economy'),
  gdpPerCapita: ind('NY.GDP.PCAP.CD','1인당 GDP','GDP per capita (current US$)','현재 미국 달러','current US$','economy'),
  gdpGrowth: ind('NY.GDP.MKTP.KD.ZG','경제성장률(실질 GDP)','GDP growth (annual %)','%','annual %','economy'),
  inflation: ind('FP.CPI.TOTL.ZG','소비자물가 상승률','Inflation, consumer prices (annual %)','%','annual %','economy'),
  exports: ind('NE.EXP.GNFS.ZS','수출 비중(GDP 대비)','Exports of goods and services (% of GDP)','% (GDP 대비)','% of GDP','economy'),
  aged65: ind('SP.POP.65UP.TO.ZS','65세 이상 인구 비율','Population ages 65+ (% of total)','%','% of total','population'),
  fertility: ind('SP.DYN.TFRT.IN','합계출산율','Fertility rate, total (births per woman)','명(여성 1인당)','births per woman','population'),
  urban: ind('SP.URB.TOTL.IN.ZS','도시인구 비율','Urban population (% of total)','%','% of total','population'),
  healthSpend: ind('SH.XPD.CHEX.GD.ZS','경상 의료비(GDP 대비)','Current health expenditure (% of GDP)','% (GDP 대비)','% of GDP','health'),
  physicians: ind('SH.MED.PHYS.ZS','인구 천 명당 의사 수','Physicians (per 1,000 people)','명(천 명당)','per 1,000 people','health'),
  tertiary: ind('SE.TER.ENRR','고등교육 총취학률','School enrollment, tertiary (% gross)','% (총취학률)','% gross','education'),
  eduSpend: ind('SE.XPD.TOTL.GD.ZS','공교육비(GDP 대비)','Government expenditure on education (% of GDP)','% (GDP 대비)','% of GDP','education'),
  renewable: ind('EG.FEC.RNEW.ZS','재생에너지 비중(최종소비)','Renewable energy consumption (% of final)','%','% of final energy','environment'),
  forest: ind('AG.LND.FRST.ZS','산림 면적 비율','Forest area (% of land area)','%','% of land area','environment'),
  internet: ind('IT.NET.USER.ZS','인터넷 이용률','Individuals using the Internet (% of population)','%','% of population','education')
});
// ISO3 codes accepted by the World Bank API; aggregates (WLD, OED) are World Bank groups.
export const countries = Object.freeze([
  ['KOR','대한민국','Korea, Rep.'],['WLD','세계','World'],['OED','OECD 회원국','OECD members'],['USA','미국','United States'],['JPN','일본','Japan'],
  ['CHN','중국','China'],['DEU','독일','Germany'],['GBR','영국','United Kingdom'],['FRA','프랑스','France'],['CAN','캐나다','Canada'],['AUS','호주','Australia'],
  ['ITA','이탈리아','Italy'],['ESP','스페인','Spain'],['SWE','스웨덴','Sweden'],['FIN','핀란드','Finland'],['NLD','네덜란드','Netherlands'],['CHE','스위스','Switzerland'],
  ['SGP','싱가포르','Singapore'],['IND','인도','India'],['IDN','인도네시아','Indonesia'],['VNM','베트남','Viet Nam'],['PHL','필리핀','Philippines'],['THA','태국','Thailand'],
  ['MNG','몽골','Mongolia'],['KHM','캄보디아','Cambodia'],['NPL','네팔','Nepal'],['UZB','우즈베키스탄','Uzbekistan'],['KAZ','카자흐스탄','Kazakhstan'],['RUS','러시아','Russian Federation'],
  ['BRA','브라질','Brazil'],['MEX','멕시코','Mexico'],['ZAF','남아프리카공화국','South Africa'],['KEN','케냐','Kenya'],['EGY','이집트','Egypt'],['TUR','튀르키예','Turkiye'],['ISR','이스라엘','Israel']
].map(([code,ko,en])=>Object.freeze({code,ko,en})));
// Only indicators with the same code and unit are comparable; anything else is refused.
export function comparability(seriesList){
  const list=Array.isArray(seriesList)?seriesList.filter(Boolean):[];
  if(list.length<2)return {comparable:true,reason:null};
  const [first,...rest]=list;
  for(const s of rest){
    if(s.source!==first.source)return {comparable:false,reason:'different_source'};
    if(s.indicator!==first.indicator)return {comparable:false,reason:'different_indicator_definition'};
    if(s.unit!==first.unit)return {comparable:false,reason:'different_unit'};
  }
  return {comparable:true,reason:null};
}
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
  return {source:'world-bank',sourceName:'World Bank World Development Indicators',sourceUrl:'https://data.worldbank.org/indicator/'+request.spec.code,apiUrl:request.url,license:'CC BY 4.0 (World Bank Open Data, 원출처 약관 확인)',indicator:request.spec.code,label:request.spec.label,labelEn:request.spec.labelEn,unit:request.spec.unit,unitEn:request.spec.unitEn,retrievedAt,providerUpdatedAt:typeof meta.lastupdated==='string'?meta.lastupdated:null,observations,coverage:{requested:request.countries.length*(request.end-request.start+1),returned:observations.length,nonMissing:observations.filter(o=>o.value!==null).length}};
}
// Only call from a policy-approved public-data server adapter. Synthetic sample uses injected fetch.
export async function fetchWorldBank(query,{fetchImpl,now=()=>new Date().toISOString()}={}) {
  if(typeof fetchImpl!=='function') throw new TypeError('approved_fetch_required');
  const request=worldBankRequest(query);
  const response=await fetchImpl(request.url,{method:'GET',redirect:'error',headers:{accept:'application/json'},signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error('upstream_http_'+response.status);
  return normalizeWorldBank(await response.json(),request,now());
}
