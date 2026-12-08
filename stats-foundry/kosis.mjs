// KOSIS (국가통계포털) adapter for EKODI Statistics — 2026-12-08.
// Owner obtained a KOSIS 공유서비스 key (REST, 자동승인) and asked to connect it to /stats.
// Spec: https://kosis.kr/openapi/devGuide/devGuide_0201List.do (통계표선택 방식,
// statisticsParameterData.do: apiKey, orgId, tblId, objL1, itmId, prdSe 필수).
// Region codes are not hard-coded: they are resolved by name from the table's own
// latest snapshot (objL1=ALL), so a wrong guess can never mislabel a region.
// The key only ever lives in the Worker secret KOSIS_API_KEY and is never echoed.

export const KOSIS_HOST='https://kosis.kr';
export const KOSIS_POPULATION=Object.freeze({
  orgId:'101',tblId:'DT_1B040A3',prdSe:'M',
  label:'주민등록인구 (행정구역 시군구별)',labelEn:'Resident registration population',
  publisher:'행정안전부 · KOSIS',itemName:'총인구수',unit:'명',
  sourceUrl:'https://kosis.kr/statHtml/statHtml.do?orgId=101&tblId=DT_1B040A3'
});
// 2026-12-09 운영 확인: KOSIS DT_1B040A3의 시도 명칭은 '전남광주통합특별시'(광주·전남 통합). 통계표에 없는 이름은 missing으로만 보고한다.
export const DEFAULT_KOSIS_REGIONS=Object.freeze(['전국','전남광주통합특별시','목포시','무안군']);

export function kosisUrl(apiKey,{objL1='ALL',itmId='ALL',newEstPrdCnt=1}={},spec=KOSIS_POPULATION){
  if(!apiKey||typeof apiKey!=='string')throw new TypeError('kosis_key_missing');
  if(!/^(ALL|[0-9A-Za-z]{1,12}(\+[0-9A-Za-z]{1,12}){0,7})$/.test(objL1))throw new TypeError('invalid_region_code');
  const n=Number(newEstPrdCnt);if(!Number.isInteger(n)||n<1||n>60)throw new TypeError('invalid_period');
  const u=new URL(KOSIS_HOST+'/openapi/Param/statisticsParameterData.do');
  const q={method:'getList',apiKey,orgId:spec.orgId,tblId:spec.tblId,objL1,itmId,prdSe:spec.prdSe,newEstPrdCnt:String(n),format:'json',jsonVD:'Y'};
  for(const [k,v] of Object.entries(q))u.searchParams.set(k,v);
  return u.toString();
}
// Cache/log key without the secret.
export function kosisCacheId(url){const u=new URL(url);u.searchParams.delete('apiKey');return u.toString()}

export function parseKosisRows(payload){
  if(payload&&!Array.isArray(payload)&&(payload.err||payload.errMsg))throw Object.assign(new Error('kosis_error_'+String(payload.err||'unknown').replace(/[^0-9A-Za-z_]/g,'').slice(0,12)),{kosisMessage:String(payload.errMsg||'').slice(0,120)});
  if(!Array.isArray(payload))throw new Error('invalid_upstream_response');
  return payload;
}
function num(v){if(v===null||v===undefined)return null;const s=String(v).replace(/,/g,'').trim();if(!/^-?\d+(\.\d+)?$/.test(s))return null;const n=Number(s);return Number.isFinite(n)?n:null}
function isTotalItem(row,spec){return String(row.ITM_NM||'').replace(/\s/g,'')===spec.itemName}

// Snapshot (objL1=ALL, latest period): name -> code map of every region in the table.
export function regionIndex(rows,spec=KOSIS_POPULATION){
  const byName=new Map();
  for(const r of rows){if(!isTotalItem(r,spec))continue;const name=String(r.C1_NM||'').trim(),code=String(r.C1||'').trim();if(!name||!/^[0-9A-Za-z]{1,12}$/.test(code))continue;
    if(!byName.has(name))byName.set(name,[]);if(!byName.get(name).includes(code))byName.get(name).push(code)}
  return byName;
}
// Resolve requested names; ambiguous names (e.g. 동구) are refused, not guessed.
export function resolveRegions(names,index){
  const found=[],missing=[],ambiguous=[];
  for(const n of names){const codes=index.get(n);if(!codes)missing.push(n);else if(codes.length>1)ambiguous.push(n);else found.push({name:n,code:codes[0]})}
  return {found,missing,ambiguous};
}
export function normalizeKosisSeries(rows,spec,regions,retrievedAt){
  const want=new Map(regions.map(r=>[r.code,r.name]));const seen=new Set();const series=new Map();
  for(const r of rows){
    if(!isTotalItem(r,spec))continue;const code=String(r.C1||'');if(!want.has(code))continue;
    const period=String(r.PRD_DE||'');if(!/^\d{6}$/.test(period))throw new Error('invalid_period_in_response');
    const key=code+':'+period;if(seen.has(key))throw new Error('duplicate_observation');seen.add(key);
    if(!series.has(code))series.set(code,{code,name:want.get(code),points:[]});
    series.get(code).points.push({period,value:num(r.DT)});
  }
  const out=regions.filter(r=>series.has(r.code)).map(r=>{const s=series.get(r.code);s.points.sort((a,b)=>a.period.localeCompare(b.period));return s});
  return {source:'kosis',table:{orgId:spec.orgId,tblId:spec.tblId,label:spec.label,labelEn:spec.labelEn,publisher:spec.publisher,item:spec.itemName,unit:spec.unit},
    sourceUrl:spec.sourceUrl,retrievedAt,license:'KOSIS 공유서비스 이용약관(출처 표시)',series:out};
}
