// SGIS (통계지리정보서비스, 국가데이터처) adapter for EKODI Statistics — 2026-12-11.
// Owner obtained an SGIS service ID/secret and asked to show 읍면동 statistics down to 청계면.
// Spec (sgis.mods.go.kr developer docs, read 2026-12-11):
//   auth  https://sgisapi.mods.go.kr/OpenAPI3/auth/authentication.json?consumer_key&consumer_secret → result.accessToken/accessTimeout
//   stats https://sgisapi.mods.go.kr/OpenAPI3/stats/population.json?accessToken&year&adm_cd&low_search
//         adm_cd: none = 시도 list, 2 = 시도, 5 = 시군구, 8 = 읍면동; year: 인구 2015~2025, 사업체 2000~2024
// Region codes are never hard-coded: they are resolved by name level by level.
// The secret and the short-lived token are never cached or echoed (sgisCacheId strips them).

export const SGIS_HOST='https://sgisapi.mods.go.kr';
export const SGIS_PROVINCE_NAMES=Object.freeze(['전남광주통합특별시','전라남도']);
export const SGIS_FIELDS=Object.freeze(['tot_ppltn','avg_age','tot_family','tot_house','corp_cnt','employee_cnt']);

export function sgisAuthUrl(key,secret){
  if(!/^[A-Za-z0-9_-]{6,80}$/.test(String(key||''))||!/^[A-Za-z0-9_-]{6,120}$/.test(String(secret||'')))throw new TypeError('sgis_key_invalid');
  const u=new URL(SGIS_HOST+'/OpenAPI3/auth/authentication.json');u.searchParams.set('consumer_key',key);u.searchParams.set('consumer_secret',secret);return u.toString();
}
export function sgisStatsUrl(token,{year,admCd,lowSearch=1}){
  if(!/^[A-Za-z0-9._~+/=-]{8,400}$/.test(String(token||'')))throw new TypeError('sgis_token_invalid');
  if(!Number.isInteger(year)||year<2000||year>2030)throw new TypeError('invalid_year');
  if(admCd!==undefined&&!/^\d{2}(\d{3}(\d{3})?)?$/.test(String(admCd)))throw new TypeError('invalid_region_code');
  const u=new URL(SGIS_HOST+'/OpenAPI3/stats/population.json');u.searchParams.set('accessToken',token);u.searchParams.set('year',String(year));
  if(admCd!==undefined)u.searchParams.set('adm_cd',String(admCd));u.searchParams.set('low_search',String(lowSearch));return u.toString();
}
export function sgisCacheId(url){const u=new URL(url);u.searchParams.delete('accessToken');u.searchParams.delete('consumer_key');u.searchParams.delete('consumer_secret');return u.toString()}
export function parseSgisAuth(payload){
  if(!payload||Number(payload.errCd)!==0||!payload.result?.accessToken)throw new Error('sgis_error_'+String(payload?.errCd??'auth').replace(/[^0-9A-Za-z-]/g,'').slice(0,8));
  return {token:String(payload.result.accessToken),expiresAt:Number(payload.result.accessTimeout)||0};
}
// errCd 0 = success; -100 (no data) becomes an empty list; anything else is an error code.
export function parseSgisStats(payload){
  const code=Number(payload?.errCd);
  if(code===-100)return [];
  if(code!==0)throw new Error('sgis_error_'+String(payload?.errCd??'unknown').replace(/[^0-9A-Za-z-]/g,'').slice(0,8));
  if(!Array.isArray(payload.result))throw new Error('invalid_upstream_response');
  return payload.result;
}
const num=v=>{if(v===null||v===undefined||v===''||v==='N/A')return null;const n=Number(String(v).replace(/,/g,''));return Number.isFinite(n)?n:null};
export function normalizeSgisRows(rows){
  return rows.filter(r=>/^\d{2,8}$/.test(String(r.adm_cd||''))).map(r=>{const o={code:String(r.adm_cd),name:String(r.adm_nm||'').trim().split(' ').pop()};for(const f of SGIS_FIELDS)o[f]=num(r[f]);return o});
}
export function findByName(rows,names){for(const n of names){const hit=rows.filter(r=>r.name===n);if(hit.length===1)return hit[0];if(hit.length>1)return null}return null}
