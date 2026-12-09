// 청계면 국민의숲(가칭) 후보지 데이터 모델 — 단일 기준(Source of Truth)
// 원칙: 공식 원문으로 재검증되지 않은 값은 'notice'(고시 기재값) 또는 'unverified'로 표시하고,
// 경계(geometry)·PNU·좌표는 공식 데이터가 확보되기 전까지 null로 둔다. 임의 생성 금지.

export const FOREST_NOTICE={
  id:'muan-notice-2026-8',
  title:'무안군 고시 제2026-8호 토지 세목조서(국립목포대학교 학교시설)',
  issuedOn:'2026-01-15',
  url:'https://www.jeonnam.go.kr/boardDown.do?boardId=J0204&fileLinkSeq=1&fileLinkTp=F&seq=960#page=74',
  verification:'원문 대조 재검증 필요',
};

export const FACT_STATUS={
  confirmed:'확인됨(공식 원문 재검증)',
  notice:'고시 기재값(재검증 전)',
  estimated:'추정',
  unverified:'확인필요',
};

// 색상: 요청 기준(국유림 빨강, 교육부 파랑, 도·군유지 노랑, 종중 녹색, 개인 주황, 공동 보라)
export const OWNERSHIP_CLASSES=[
  {id:'forest_service',label:'산림청 소관 국유림',color:'#d7263d'},
  {id:'moe_national',label:'교육부 소관 국유지',color:'#1f5fbf'},
  {id:'other_state',label:'기타 국가기관 소관 토지',color:'#5b6b7a'},
  {id:'province',label:'전라남도 소유지',color:'#e8b10a'},
  {id:'county',label:'무안군 소유지',color:'#c99700'},
  {id:'university',label:'대학 소유·관리 토지',color:'#2aa3b5'},
  {id:'clan',label:'종중·문중 소유지',color:'#2e8b3e'},
  {id:'corporation',label:'법인 소유지',color:'#8a5a2b'},
  {id:'individual',label:'개인 소유지',color:'#f07c18'},
  {id:'co_owned',label:'공동 소유지',color:'#7b3fb5'},
  {id:'unknown',label:'소유구분 미확인',color:'#9aa3a0'},
];
const OWNERSHIP_IDS=new Set(OWNERSHIP_CLASSES.map(item=>item.id));
export function ownershipClass(id){return OWNERSHIP_CLASSES.find(item=>item.id===id)||OWNERSHIP_CLASSES[OWNERSHIP_CLASSES.length-1]}

export const SURVEY_ANCHOR={label:'승달산길 37-1',address:'전남광주통합특별시 무안군 청계면 승달산길 37-1',coordinate:null,status:'unverified',note:'기준점 좌표는 공식 주소좌표(도로명주소 API 등) 확인 후 등록'};
// 2026-07-01 전남광주통합특별시 출범으로 전라남도 법정동(리) 코드가 폐지·신설되었다(행정안전부).
// PNU 앞 10자리는 새 코드로만 만든다. 이전 코드는 참고용이며 PNU 생성에 쓰지 않는다.
export const LEGAL_DONG_CODE={
  name:'전남광주통합특별시 무안군 청계면 도림리',current:null,status:'unverified',
  previous:{code:'4684033023',name:'전라남도 무안군 청계면 도림리',validUntil:'2026-06-30',status:'reference_only',note:'민간 주소 사이트 표기값(비공식) — 2026-07-01 폐지'},
  source:{label:'행정안전부 행정기관(행정동) 및 관할구역(법정동) 변경내역(2026.7.1. 시행)',url:'https://www.mois.go.kr/frt/bbs/type001/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000052&nttId=127039'},
};
export const SURVEY_RADII_M=[500,1000,2000,3000];
export const PILOT_TARGET_SQM={min:10000,max:20000,note:'초기 시범숲 목표 — 실제 협의 결과에 따라 변경'};

export const RESTRICTED_ZONE={
  label:'승달산 입산통제구역 도림리 산15 외 95필지',
  parcelCount:96,
  status:'official_list_missing',
  note:'공식 필지 목록 미확보. 국유림으로 단정하지 않으며 필지별 소유구분·관리기관을 조사해야 합니다.',
};

export const EVALUATION_CRITERIA=[
  {id:'land',label:'토지 확보 가능성',weight:25},
  {id:'access',label:'주민 접근성',weight:20},
  {id:'ecology',label:'생태환경 보전',weight:15},
  {id:'legal',label:'행정 및 법적 적합성',weight:15},
  {id:'cost',label:'조성·운영 비용',weight:10},
  {id:'linkage',label:'대학·상권 연계성',weight:10},
  {id:'safety',label:'안전성',weight:5},
];

export const AGENCIES=[
  '산림청 영암국유림관리소','전라남도','무안군','청계면사무소','국립목포대학교','청계면상인회','청계면 도시재생 주민협의체','기타 토지관리기관 및 소유단체',
];

export const OFFICIAL_SOURCES=[
  {label:'산림청 산림공간정보서비스',url:'https://map.forest.go.kr/'},
  {label:'국유재산 지도서비스',url:'https://www.k-pis.go.kr/'},
  {label:'브이월드',url:'https://www.vworld.kr/'},
  {label:'토지이음',url:'https://www.eum.go.kr/'},
  {label:'산지정보시스템',url:'https://igis.forestland.go.kr/'},
  {label:'공공데이터포털',url:'https://www.data.go.kr/'},
  {label:FOREST_NOTICE.title,url:FOREST_NOTICE.url},
  {label:'행정안전부 법정동 변경내역(2026.7.1. 전남광주통합특별시)',url:'https://www.mois.go.kr/frt/bbs/type001/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000052&nttId=127039'},
];

export const CADASTRE_DISCLAIMER='연속지적도는 참고용이며 법적 경계측량을 대체하지 않습니다.';

// [지번, 고시상 소유구분, 공부면적㎡, 학교시설 편입면적㎡] — 기존 PR #11370 조사값(고시 기재값)
const NOTICE_ROWS=[["산60","교육부",37801,2103],["산63-1","교육부",50983,20411],["산63-7","교육부",29634,28334],["산69-1","교육부",14182,14011],["산67-1","교육부",2777,2777],["산66","교육부",1091,1091],["산65-3","교육부",1289,1289],["산65-1","교육부",2479,2479],["산63-9","교육부",358,358],["산63-6","교육부",3336,3336],["산61-5","교육부",10857,10857],["산60-1","교육부",2529,2528],["산58-4","교육부",7474,7474],["산63-8","교육부",6455,6455],["산63-11","교육부",7881,7881],["산63-10","교육부",11119,11119],["산55-1","종중",231214,129906],["산37-1","종중",115537,8398],["산57","종중",35504,2990],["산64","종중",99,99],["산58-2","개인",114840,12595],["산61-1","국유·개인 공유",18697,3446]];
const NOTICE_OWNER_MAP={'교육부':'moe_national','종중':'clan','개인':'individual','국유·개인 공유':'co_owned'};
const PRIORITY_LOTS=new Set(['산60','산63-1','산63-7','산69-1','산63-10','산61-5','산63-11','산58-4','산63-8','산55-1','산37-1','산57','산58-2','산61-1']);

export function parcelId(lot){return 'dorim-'+String(lot).replace(/[^0-9a-z가-힣-]/gi,'').replace(/산/g,'san')}

function baseParcel(lot){
  return {
    id:parcelId(lot),lot,legalDong:'도림리',address:'전남광주통합특별시 무안군 청계면 도림리 '+lot,noticeAddress:'전라남도 무안군 청계면 도림리 '+lot,
    pnu:null,pnuStatus:'unverified',geometry:null,boundaryStatus:'missing',crs:null,boundarySource:null,boundaryUpdatedOn:null,
    areaSqm:null,areaStatus:'unverified',schoolIncludedSqm:null,landCategory:null,landCategoryStatus:'unverified',
    ownership:'unknown',ownershipStatus:'unverified',managingAgency:null,zoning:null,mountainClass:null,
    access:null,slope:null,elevation:null,vegetation:null,graves:null,negotiation:'not_started',
    developableSqm:null,estimatedCost:null,photos:[],evidence:[],surveyor:null,verifiedOn:null,
    visibility:'public',priority:false,scores:{},note:'',
  };
}

export const SEED_PARCELS=Object.freeze([
  ...NOTICE_ROWS.map(([lot,owner,total,included])=>({
    ...baseParcel(lot),
    areaSqm:total,areaStatus:'notice',schoolIncludedSqm:included,
    landCategory:'임야',landCategoryStatus:'notice',
    ownership:NOTICE_OWNER_MAP[owner]||'unknown',ownershipStatus:'notice',ownershipNoticeLabel:owner,
    managingAgency:owner==='교육부'?'교육부(국립목포대학교 관리 여부 확인필요)':null,
    evidence:[{label:FOREST_NOTICE.title,url:FOREST_NOTICE.url,status:'notice'}],
    priority:PRIORITY_LOTS.has(lot),
  })),
  {...baseParcel('13-3 일대'),id:'dorim-13-3-area',note:'기존 사유지 조사 대상. 필지 범위·소유형태·최신 등기 확인필요.'},
  {...baseParcel('산10-25'),id:'dorim-san10-25',note:'기존 사유지 조사 대상. 소유형태·면적·최신 등기 확인필요.'},
].map(item=>Object.freeze(item)));

export function pyeong(sqm){const n=Number(sqm);return Number.isFinite(n)?Math.round(n/3.305785*10)/10:null}

// 표준 PNU(19자리) = 법정동코드(10) + 대지/산 구분(1:일반,2:산) + 본번(4) + 부번(4)
export function buildPnu(legalDongCode,lot){
  if(!/^\d{10}$/.test(String(legalDongCode||'')))return null;
  if(String(legalDongCode)===LEGAL_DONG_CODE.previous.code)return null; // 2026-07-01 폐지 코드
  const match=String(lot||'').trim().match(/^(산)?\s*(\d{1,4})(?:-(\d{1,4}))?$/);
  if(!match)return null;
  return String(legalDongCode)+(match[1]?'2':'1')+match[2].padStart(4,'0')+String(match[3]||'0').padStart(4,'0');
}

function polygonRings(geometry){
  if(!geometry)return[];
  if(geometry.type==='Polygon')return [geometry.coordinates?.[0]||[]];
  if(geometry.type==='MultiPolygon')return (geometry.coordinates||[]).map(poly=>poly?.[0]||[]);
  return[];
}
export function validBoundary(geometry){
  const rings=polygonRings(geometry);
  return rings.length>0&&rings.every(ring=>Array.isArray(ring)&&ring.length>=4&&ring.every(pt=>Array.isArray(pt)&&Number.isFinite(pt[0])&&Number.isFinite(pt[1])&&Math.abs(pt[0])<=180&&Math.abs(pt[1])<=90));
}
export function centroid(geometry){
  const pts=polygonRings(geometry).flat();
  if(!pts.length)return null;
  const [x,y]=pts.reduce((acc,pt)=>[acc[0]+pt[0],acc[1]+pt[1]],[0,0]);
  return [x/pts.length,y/pts.length];
}
export function distanceMeters(a,b){
  if(!a||!b)return null;
  const R=6371008.8,rad=Math.PI/180;
  const dLat=(b[1]-a[1])*rad,dLon=(b[0]-a[0])*rad;
  const h=Math.sin(dLat/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.sqrt(h));
}
// 반경 판정: 기준점·경계 중 하나라도 미확인이면 'unknown'(포함/제외로 단정하지 않음)
export function radiusStatus(parcel,anchorCoordinate,radiusM){
  if(!anchorCoordinate||!validBoundary(parcel?.geometry))return 'unknown';
  return distanceMeters(anchorCoordinate,centroid(parcel.geometry))<=radiusM?'inside':'outside';
}

export function normalizeWeights(input){
  const weights={};
  for(const item of EVALUATION_CRITERIA){
    const value=Number(input?.[item.id]);
    weights[item.id]=Number.isFinite(value)&&value>=0&&value<=100?Math.round(value):item.weight;
  }
  const total=Object.values(weights).reduce((a,b)=>a+b,0);
  return {weights,total,valid:total===100};
}

// 점수는 권한 있는 평가자가 근거와 함께 입력한 값만 사용한다. 근거 없는 항목이 하나라도 있으면 '평가 보류'.
export function evaluateParcel(parcel,weightsInput){
  const {weights,valid}=normalizeWeights(weightsInput);
  if(!valid)return {status:'invalid_weights',total:null,missing:[],items:[]};
  const items=EVALUATION_CRITERIA.map(item=>{
    const entry=parcel?.scores?.[item.id];
    const ratio=Number(entry?.ratio);
    const hasEvidence=Array.isArray(entry?.evidence)&&entry.evidence.some(ev=>String(ev?.label||'').trim());
    const scorer=String(entry?.scoredBy||'').trim();
    const ok=Number.isFinite(ratio)&&ratio>=0&&ratio<=1&&hasEvidence&&scorer&&!/^ai[:_-]|자동|ai$/i.test(scorer);
    return {id:item.id,label:item.label,weight:weights[item.id],points:ok?Math.round(ratio*weights[item.id]*10)/10:null,status:ok?'scored':'pending'};
  });
  const missing=items.filter(item=>item.status==='pending').map(item=>item.id);
  if(missing.length)return {status:'pending',total:null,missing,items};
  return {status:'scored',total:Math.round(items.reduce((a,b)=>a+b.points,0)*10)/10,missing,items};
}

export function summarizeParcels(parcels){
  const byOwnership=OWNERSHIP_CLASSES.map(cls=>{
    const list=parcels.filter(p=>p.ownership===cls.id);
    return {id:cls.id,label:cls.label,color:cls.color,count:list.length,areaSqm:list.reduce((a,p)=>a+(Number(p.areaSqm)||0),0),areaUnknown:list.filter(p=>p.areaSqm==null).length};
  }).filter(item=>item.count>0);
  const withBoundary=parcels.filter(p=>validBoundary(p.geometry)).length;
  return {total:parcels.length,withBoundary,withoutBoundary:parcels.length-withBoundary,priority:parcels.filter(p=>p.priority).length,byOwnership};
}

// 선택 필지 비교: 공부면적 합계와 학교시설 편입 외 면적은 '사용 가능 면적'이 아님을 함께 반환
export function compareParcels(parcels,ids){
  const chosen=parcels.filter(p=>ids.includes(p.id));
  const total=chosen.reduce((a,p)=>a+(Number(p.areaSqm)||0),0);
  const outside=chosen.reduce((a,p)=>a+(p.areaSqm!=null&&p.schoolIncludedSqm!=null?p.areaSqm-p.schoolIncludedSqm:0),0);
  const developable=chosen.every(p=>p.developableSqm!=null)?chosen.reduce((a,p)=>a+Number(p.developableSqm),0):null;
  return {count:chosen.length,totalSqm:total,outsideSchoolSqm:outside,developableSqm:developable,
    pilotFit:developable==null?'unknown':developable>=PILOT_TARGET_SQM.min&&developable<=PILOT_TARGET_SQM.max?'within':developable<PILOT_TARGET_SQM.min?'below':'above',
    caution:'공부면적·편입 외 면적은 실제 조성 가능 면적이 아닙니다. 조성 가능 면적은 현장조사·협의 후 등록합니다.'};
}

const PRIVATE_FIELDS=['ownerName','ownerContact','internalNote','estimatedCost','negotiationDetail'];
export function publicParcel(parcel){
  const copy={...parcel};
  for(const key of PRIVATE_FIELDS)delete copy[key];
  return copy;
}

export function toGeoJSON(parcels){
  return {type:'FeatureCollection',name:'cheonggye-forest-candidates',
    features:parcels.map(p=>({type:'Feature',id:p.id,geometry:validBoundary(p.geometry)?p.geometry:null,
      properties:{lot:p.lot,address:p.address,pnu:p.pnu,ownership:ownershipClass(p.ownership).label,ownershipStatus:FACT_STATUS[p.ownershipStatus]||p.ownershipStatus,areaSqm:p.areaSqm,areaStatus:FACT_STATUS[p.areaStatus]||p.areaStatus,schoolIncludedSqm:p.schoolIncludedSqm,boundaryStatus:validBoundary(p.geometry)?'공식 경계':'경계 미확인',crs:p.crs,boundarySource:p.boundarySource,verifiedOn:p.verifiedOn}}))};
}

function csvCell(value){const text=value==null?'':String(value);return /[",\n\r]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text}
export function toCSV(parcels){
  const head=['지번','주소','PNU','소유구분','소유구분 상태','공부면적(㎡)','면적(평)','면적 상태','학교시설 편입(㎡)','편입 외(㎡, 사용가능면적 아님)','지목','관리기관','경계','최종 검증일','비고'];
  const rows=parcels.map(p=>[p.lot,p.address,p.pnu||'확인필요',ownershipClass(p.ownership).label,FACT_STATUS[p.ownershipStatus]||'',p.areaSqm??'확인필요',pyeong(p.areaSqm)??'',FACT_STATUS[p.areaStatus]||'',p.schoolIncludedSqm??'',p.areaSqm!=null&&p.schoolIncludedSqm!=null?p.areaSqm-p.schoolIncludedSqm:'',p.landCategory||'확인필요',p.managingAgency||'확인필요',validBoundary(p.geometry)?'공식 경계':'경계 미확인',p.verifiedOn||'미검증',p.note||'']);
  return '﻿'+[head,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n');
}

// DB 행 → 모델 (DB 미적용 시 SEED 사용)
export function parcelFromRow(row){
  let data={};try{data=JSON.parse(row.data_json||'{}')||{}}catch{data={}}
  const seed=SEED_PARCELS.find(p=>p.id===row.parcel_id)||baseParcel(row.lot||'');
  const merged={...seed,...data,id:row.parcel_id,lot:row.lot||seed.lot,visibility:row.visibility||'public'};
  if(!OWNERSHIP_IDS.has(merged.ownership))merged.ownership='unknown';
  if(!validBoundary(merged.geometry)){merged.geometry=null;merged.boundaryStatus='missing'}
  return merged;
}

const EDITABLE=['address','legalDongCode','pnu','pnuStatus','areaSqm','areaStatus','schoolIncludedSqm','landCategory','landCategoryStatus','ownership','ownershipStatus','managingAgency','zoning','mountainClass','access','slope','elevation','vegetation','graves','negotiation','developableSqm','estimatedCost','surveyor','verifiedOn','priority','note','geometry','crs','boundarySource','boundaryUpdatedOn','evidence','photos','scores'];
const STATUS_FIELDS=new Set(['pnuStatus','areaStatus','landCategoryStatus','ownershipStatus']);
const NUMBER_FIELDS=new Set(['areaSqm','schoolIncludedSqm','developableSqm','estimatedCost','elevation']);
export function sanitizeParcelInput(input){
  const out={};
  for(const key of EDITABLE){
    if(!(key in (input||{})))continue;
    let value=input[key];
    if(STATUS_FIELDS.has(key)){if(!(value in FACT_STATUS))continue}
    else if(key==='ownership'){if(!OWNERSHIP_IDS.has(value))continue}
    else if(NUMBER_FIELDS.has(key)){if(value===null||value===''){value=null}else{value=Number(value);if(!Number.isFinite(value)||value<0)continue}}
    else if(key==='pnu'){value=value?String(value).trim():null;if(value&&!/^\d{19}$/.test(value))continue}
    else if(key==='legalDongCode'){value=value?String(value).trim():null;if(value&&(!/^\d{10}$/.test(value)||value===LEGAL_DONG_CODE.previous.code))continue}
    else if(key==='geometry'){if(value!==null&&!validBoundary(value))continue}
    else if(key==='priority'){value=Boolean(value)}
    else if(key==='verifiedOn'||key==='boundaryUpdatedOn'){value=value?String(value).slice(0,10):null;if(value&&!/^\d{4}-\d{2}-\d{2}$/.test(value))continue}
    else if(['evidence','photos'].includes(key)){value=Array.isArray(value)?value.slice(0,20).map(item=>({label:String(item?.label||'').slice(0,160),url:String(item?.url||'').slice(0,600),status:item?.status in FACT_STATUS?item.status:'unverified'})).filter(item=>item.label):[]}
    else if(key==='scores'){const scores={};for(const c of EVALUATION_CRITERIA){const s=value?.[c.id];if(!s)continue;const ratio=Number(s.ratio);if(!Number.isFinite(ratio)||ratio<0||ratio>1)continue;scores[c.id]={ratio,scoredBy:String(s.scoredBy||'').slice(0,120),evidence:Array.isArray(s.evidence)?s.evidence.slice(0,6).map(ev=>({label:String(ev?.label||'').slice(0,160),url:String(ev?.url||'').slice(0,600)})).filter(ev=>ev.label):[]}}value=scores}
    else if(typeof value==='string'){value=value.trim().slice(0,600)}
    else if(value!==null&&typeof value!=='number'&&typeof value!=='boolean')continue;
    out[key]=value;
  }
  if(out.geometry&&!out.boundarySource)delete out.geometry; // 출처 없는 경계는 받지 않는다
  return out;
}
