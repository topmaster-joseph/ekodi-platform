// 브이월드(국토교통부 공간정보 오픈플랫폼) 연속지적도 연동 — 순수 함수(네트워크 없음)
// 원칙
// - 지오코더 결과(좌표)는 필지를 찾는 데만 쓰고 저장하지 않는다(이용조건: 실시간 사용, 저장 금지).
// - 저장 후보는 2D 데이터 API(LP_PA_CBND_BUBUN)가 돌려준 PNU·경계뿐이며, PNU의 산/본번/부번이
//   고시 지번과 정확히 일치할 때만 'matched'로 본다. 불일치·미발견은 절대 반영하지 않는다.
// - 인증키는 URL을 만들 때만 쓰고, 로그·보고서에는 redactKey()로 가린다.

import { validBoundary } from './local-region-forest-parcels.js';

export const VWORLD_LAYER='LP_PA_CBND_BUBUN';
export const VWORLD_SOURCE_LABEL='브이월드 연속지적도(LP_PA_CBND_BUBUN)';
export const VWORLD_DOMAIN='https://ekodi.kr';

export function geocodeUrl(key,address){
  const q=new URLSearchParams({service:'address',request:'getcoord',version:'2.0',crs:'epsg:4326',address,refine:'true',simple:'false',format:'json',type:'parcel',key});
  return 'https://api.vworld.kr/req/address?'+q.toString();
}
export function cadastreUrl(key,[x,y]){
  const q=new URLSearchParams({service:'data',request:'GetFeature',data:VWORLD_LAYER,key,domain:VWORLD_DOMAIN,geomFilter:`POINT(${x} ${y})`,crs:'EPSG:4326',format:'json',geometry:'true',attribute:'true',size:'10',page:'1'});
  return 'https://api.vworld.kr/req/data?'+q.toString();
}
export function redactKey(text,key){
  let out=String(text||'');
  if(key)out=out.split(key).join('[KEY]');
  return out.replace(/([?&]key=)[^&\s"]+/gi,'$1[KEY]');
}

export function parseGeocode(json){
  const r=json?.response;
  if(r?.status!=='OK')return {ok:false,status:String(r?.status||'NO_RESPONSE'),error:String(r?.error?.text||r?.error?.code||'')};
  const x=Number(r?.result?.point?.x),y=Number(r?.result?.point?.y);
  if(!Number.isFinite(x)||!Number.isFinite(y))return {ok:false,status:'NO_POINT'};
  const s=r?.refined?.structure||{};
  return {ok:true,point:[x,y],legalDongCode:/^\d{10}$/.test(String(s.level4LC||''))?String(s.level4LC):null,refinedText:String(r?.refined?.text||'')};
}

export function parseCadastre(json){
  const r=json?.response;
  if(r?.status==='NOT_FOUND')return {ok:true,features:[]};
  if(r?.status!=='OK')return {ok:false,status:String(r?.status||'NO_RESPONSE'),error:String(r?.error?.text||r?.error?.code||'')};
  const list=r?.result?.featureCollection?.features;
  return {ok:true,features:(Array.isArray(list)?list:[]).map(f=>({
    pnu:String(f?.properties?.pnu||''),
    jibun:String(f?.properties?.jibun||''),
    addr:String(f?.properties?.addr||''),
    geometry:f?.geometry&&['Polygon','MultiPolygon'].includes(f.geometry.type)?{type:f.geometry.type,coordinates:f.geometry.coordinates}:null,
  }))};
}

// '산63-1' → {mountain:true,main:63,sub:1}
export function parseLot(lot){
  const m=String(lot||'').trim().match(/^(산)?\s*(\d{1,4})(?:-(\d{1,4}))?$/);
  return m?{mountain:Boolean(m[1]),main:Number(m[2]),sub:Number(m[3]||0)}:null;
}
// PNU 19자리: 법정동(10) + 산구분(1: 일반, 2: 산) + 본번(4) + 부번(4)
export function pnuMatchesLot(pnu,lot){
  const want=parseLot(lot);
  if(!want||!/^\d{19}$/.test(String(pnu||'')))return false;
  return pnu[10]===(want.mountain?'2':'1')&&Number(pnu.slice(11,15))===want.main&&Number(pnu.slice(15,19))===want.sub;
}

// 경계 면적(㎡) — 위경도 다각형의 구면 근사(외곽 링 기준, 구멍 차감)
export function ringAreaSqm(ring){
  const R=6378137,rad=Math.PI/180;let a=0;
  for(let i=0;i<ring.length-1;i++){const [x1,y1]=ring[i],[x2,y2]=ring[i+1];a+=(x2-x1)*rad*(2+Math.sin(y1*rad)+Math.sin(y2*rad))}
  return Math.abs(a*R*R/2);
}
export function geometryAreaSqm(geometry){
  if(!validBoundary(geometry))return null;
  const polys=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
  return Math.round(polys.reduce((sum,rings)=>sum+ringAreaSqm(rings[0])-rings.slice(1).reduce((h,r)=>h+ringAreaSqm(r),0),0));
}

// 한 필지의 판정: 지오코더 → 지적 조회 결과를 받아 반영 가능 여부를 정한다.
export function judgeParcel(parcel,geocode,cadastre){
  if(!parseLot(parcel.lot))return {status:'skipped',reason:'지번 범위 미확정(예: 일대) — 수동 조사 대상'};
  if(!geocode?.ok)return {status:'not_found',reason:'지오코더 '+(geocode?.status||'오류')};
  if(!cadastre?.ok)return {status:'error',reason:'지적 조회 '+(cadastre?.status||'오류')};
  const hit=cadastre.features.find(f=>pnuMatchesLot(f.pnu,parcel.lot));
  if(!hit)return {status:'mismatch',reason:'조회된 필지 번호가 고시 지번과 다름',candidates:cadastre.features.map(f=>f.pnu).slice(0,3)};
  if(!validBoundary(hit.geometry))return {status:'error',reason:'경계 형식 오류',pnu:hit.pnu};
  const areaSqm=geometryAreaSqm(hit.geometry);
  const ratio=parcel.areaSqm?areaSqm/parcel.areaSqm:null;
  return {status:'matched',pnu:hit.pnu,legalDongCode:hit.pnu.slice(0,10),geometry:hit.geometry,jibun:hit.jibun,addr:hit.addr,areaSqm,areaRatio:ratio==null?null:Math.round(ratio*1000)/1000,
    areaWarning:ratio!=null&&(ratio<0.8||ratio>1.25)?'경계 계산 면적이 고시 공부면적과 20% 이상 다름 — 확인필요':null};
}

export function patchFor(result,today){
  return {
    pnu:result.pnu,pnuStatus:'confirmed',legalDongCode:result.legalDongCode,
    geometry:result.geometry,boundaryStatus:'official',crs:'EPSG:4326',boundarySource:VWORLD_SOURCE_LABEL,boundaryUpdatedOn:today,
    boundaryAreaSqm:result.areaSqm,
  };
}

function sqlString(value){return "'"+String(value).replace(/'/g,"''")+"'"}
// 기존 관리자 입력을 보존하며(json_patch) 경계 관련 키만 덮어쓴다.
export function upsertSql(regionId,projectId,parcel,patch,actor,now){
  const json=JSON.stringify(patch);
  return `INSERT INTO local_region_forest_parcels(region_id,project_id,parcel_id,lot,data_json,visibility,updated_by,created_at,updated_at) VALUES(${sqlString(regionId)},${sqlString(projectId)},${sqlString(parcel.id)},${sqlString(parcel.lot)},${sqlString(json)},'public',${sqlString(actor)},${sqlString(now)},${sqlString(now)}) ON CONFLICT(region_id,project_id,parcel_id) DO UPDATE SET data_json=json_patch(local_region_forest_parcels.data_json,excluded.data_json),updated_by=excluded.updated_by,updated_at=excluded.updated_at;`;
}
