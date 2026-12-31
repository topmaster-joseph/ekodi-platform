// EKODI-STATS-002 (2026-12-27 owner: 「각각의 해당 사이트별 푸터에 추가한 에코디통계 링크 클릭시
// 해당 사이트 관련 주제나 이슈에 대한 통계도 같이 보여줘」).
// Each EKODI site maps to one topic. A topic is a fixed list of indicator ids that the stats route
// computes from already-connected official adapters (SGIS, KOSIS, ECOS, data.go.kr), plus one KOSIS
// 통합검색 keyword that lists related national statistics tables. No figures are invented here:
// this file only decides *which* official figures belong to a site.

export const SITE_TOPICS=Object.freeze({
  community:{ko:'지역 공동체',en:'Local community',lead:'교회·선교 공동체가 함께하는 청계면·무안군의 사람과 변화',leadEn:'People and change in Cheonggye and Muan',
    items:['cheonggye_resident_pop','cheonggye_population','cheonggye_avg_age','cheonggye_households','muan_population','region_yoy'],search:'종교',org:'101'},
  market:{ko:'상권·소상공인',en:'Local business',lead:'청계면 상권의 점포·업종·사업체와 금리',leadEn:'Shops, industries, businesses and rates in Cheonggye',
    items:['cheonggye_stores','cheonggye_top_industry','cheonggye_companies','cheonggye_workers','muan_apt_deals','muan_apt_price','base_rate'],search:'소상공인'},
  village:{ko:'마을·생활환경',en:'Village life',lead:'마을 인구와 고령화, 최근 날씨',leadEn:'Village population, ageing and recent weather',
    items:['cheonggye_resident_pop','cheonggye_avg_age','muan_population','muan_apt_deals','mokpo_temp30','mokpo_rain30'],search:'귀농'},
  finance:{ko:'가계·금융',en:'Household finance',lead:'보험·가계 결정에 영향을 주는 금리·물가·환율',leadEn:'Rates, prices and exchange that shape household decisions',
    items:['base_rate','cpi','usdkrw','muan_apt_price','muan_population'],search:'가계금융복지'},
  education:{ko:'교육·인구',en:'Education & population',lead:'배움 공동체가 마주한 지역 인구와 연령',leadEn:'Local population and age for learning communities',
    items:['cheonggye_resident_pop','cheonggye_avg_age','muan_population','region_yoy'],search:'평생교육'},
  family:{ko:'혼인·가족',en:'Marriage & family',lead:'지역의 가구·연령과 인구 흐름',leadEn:'Households, age and population trend',
    items:['cheonggye_resident_pop','cheonggye_households','cheonggye_avg_age','muan_population','region_yoy'],search:'혼인'},
  health:{ko:'지역 의료',en:'Regional healthcare',lead:'서남권 의료 수요를 이루는 인구·고령화',leadEn:'Population and ageing behind regional healthcare demand',
    items:['region_yoy','muan_population','cheonggye_avg_age','cheonggye_population'],search:'의료인력'},
  local:{ko:'우리 지역',en:'Our area',lead:'청계면·무안군 기본 현황',leadEn:'Basic facts for Cheonggye and Muan',
    items:['cheonggye_resident_pop','cheonggye_stores','muan_apt_deals','muan_population','base_rate'],search:'무안군'}
});

// Site key = first path segment on ekodi.kr, or the first host label elsewhere (ekodibiz.kr → ekodibiz).
const SITE_TO_TOPIC=Object.freeze({
  church:'community',ekodichurch:'community',churches:'community',ekodimission:'community',mission:'community',bible:'community',
  presbytery:'community','mokpo-presbytery':'community',mokpopresbytery:'community',space:'community',
  cheonggye:'market',merchants:'market',mokdaehumun:'market',homepage:'market',ekodibiz:'market',biz:'market',print:'market',
  open:'market',jubilee:'market',mall:'market',cafe:'market','ekodi-cafe':'market','ekodi-mall':'market','business-cooperative':'market',
  village:'village',dorim3:'village',guro:'village',pyeonggongmok:'village',
  insurance:'finance','ekodi-insurance':'finance',fund:'finance',missionfund:'finance',
  edu:'education',mnubiz:'education',lab:'education','ekodi-lab':'education',research:'education',
  singles:'family','ekodi-singles':'family',
  seonammedi:'health'
});

export function normalizeSiteKey(raw){
  const s=String(raw||'').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,39}$/.test(s)?s:'';
}
export function resolveSiteTopic(raw){
  const site=normalizeSiteKey(raw);
  const id=SITE_TO_TOPIC[site]||'local';
  return {site,id,...SITE_TOPICS[id]};
}

// KOSIS 통합검색 (https://kosis.kr/openapi/devGuide/devGuide_0701List.do):
// statisticsSearch.do?method=getList&apiKey&searchNm&format=json, optional sort/startCount/resultCount.
export function kosisSearchUrl(apiKey,searchNm,resultCount=4,orgId=''){
  if(!apiKey||typeof apiKey!=='string')throw new TypeError('kosis_key_missing');
  if(!/^[가-힣A-Za-z0-9 ]{1,20}$/.test(String(searchNm||'')))throw new TypeError('invalid_search');
  const n=Math.max(1,Math.min(10,Number(resultCount)||4));
  if(orgId&&!/^[0-9A-Za-z]{1,12}$/.test(String(orgId)))throw new TypeError('invalid_org');
  const u=new URL('https://kosis.kr/openapi/statisticsSearch.do');
  for(const [k,v] of Object.entries({method:'getList',apiKey,searchNm,format:'json',jsonVD:'Y',sort:'RANK',startCount:'1',resultCount:String(n)}))u.searchParams.set(k,v);
  // 주제에 맞지 않는 기관 표가 섞이면(예: '종교' → 범죄 통계) 공식 작성기관으로 좁힌다. 2026-12-27 운영 확인.
  if(orgId)u.searchParams.set('orgId',String(orgId));
  return u.toString();
}
export function kosisSearchCacheId(url){const u=new URL(url);u.searchParams.delete('apiKey');return u.toString()}
const clean=v=>String(v??'').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
const period=v=>{const s=clean(v);return /^\d{4}/.test(s)?s.slice(0,4)+(s.length>=6?'.'+s.slice(4,6):''):''};
export function parseKosisSearch(payload,limit=4){
  if(payload&&!Array.isArray(payload)&&(payload.err||payload.errMsg))throw new Error('kosis_error_'+String(payload.err||'unknown').replace(/[^0-9A-Za-z_]/g,'').slice(0,12));
  if(!Array.isArray(payload))throw new Error('invalid_upstream_response');
  const out=[],seen=new Set();
  for(const r of payload){
    const title=clean(r.TBL_NM).slice(0,80),org=clean(r.ORG_NM).slice(0,30),orgId=clean(r.ORG_ID),tblId=clean(r.TBL_ID);
    if(!title||!/^[0-9A-Za-z]{1,12}$/.test(orgId)||!/^[0-9A-Za-z_]{1,40}$/.test(tblId))continue;
    const key=orgId+':'+tblId;if(seen.has(key))continue;seen.add(key);
    // Link is rebuilt from the ids (never echo an upstream URL) so it always opens the official KOSIS table.
    out.push({title,org,from:period(r.STRT_PRD_DE),to:period(r.END_PRD_DE),url:'https://kosis.kr/statHtml/statHtml.do?orgId='+orgId+'&tblId='+tblId});
    if(out.length>=limit)break;
  }
  return out;
}
