// 공공데이터포털(data.go.kr) adapters for EKODI Statistics — 2026-12-11.
// Owner applied (approved 2026-12-11, valid to 2028-12-11) for:
//   * 소상공인시장진흥공단_상가(상권)정보_API  (data.go.kr/data/15012005)
//       base https://apis.data.go.kr/B553077/api/open/sdsc2 — baroApi (resId=dong, catId=mega|cty|admi|zone),
//       storeListInDong (divId=ctprvnCd|signguCd|adongCd, key=code, pageNo, numOfRows, type=json)
//   * 기상청_지상(종관, ASOS) 일자료 조회서비스 (data.go.kr/data/15059093)
//       https://apis.data.go.kr/1360000/AsosDalyInfoService/getWthrDataList
// The service key (Decoding value) only lives in the Worker secret DATA_GO_KR_SERVICE_KEY; it is
// URL-encoded by URLSearchParams and stripped from every cache id. Region codes are resolved by name.
// The data.go.kr gateway answers key errors as XML even for JSON requests, so parsers take raw text.

export const STORE_BASE='https://apis.data.go.kr/B553077/api/open/sdsc2';
export const ASOS_URL='https://apis.data.go.kr/1360000/AsosDalyInfoService/getWthrDataList';
export const ASOS_STATIONS=Object.freeze({mokpo:Object.freeze({id:'165',ko:'목포',en:'Mokpo'})});

function checkKey(key){if(!key||typeof key!=='string'||key.length<20||key.length>200||/[\s<>"']/.test(key))throw new TypeError('datagokr_key_invalid');}
export function storeBoundaryUrl(key,catId){checkKey(key);if(!['mega','cty','admi'].includes(catId))throw new TypeError('invalid_catid');
  const u=new URL(STORE_BASE+'/baroApi');u.searchParams.set('ServiceKey',key);u.searchParams.set('resId','dong');u.searchParams.set('catId',catId);u.searchParams.set('type','json');return u.toString();}
export function storeListUrl(key,{divId,code,pageNo=1,numOfRows=1000}){checkKey(key);
  if(!['ctprvnCd','signguCd','adongCd'].includes(divId)||!/^\d{2,10}$/.test(String(code)))throw new TypeError('invalid_region_code');
  if(!Number.isInteger(pageNo)||pageNo<1||pageNo>50||!Number.isInteger(numOfRows)||numOfRows<1||numOfRows>1000)throw new TypeError('invalid_page');
  const u=new URL(STORE_BASE+'/storeListInDong');u.searchParams.set('ServiceKey',key);u.searchParams.set('divId',divId);u.searchParams.set('key',String(code));
  u.searchParams.set('pageNo',String(pageNo));u.searchParams.set('numOfRows',String(numOfRows));u.searchParams.set('type','json');return u.toString();}
export function asosUrl(key,{station,start,end}){checkKey(key);
  if(!/^\d{2,4}$/.test(String(station))||!/^\d{8}$/.test(start)||!/^\d{8}$/.test(end)||start>end)throw new TypeError('invalid_period');
  const u=new URL(ASOS_URL);for(const [k,v] of Object.entries({serviceKey:key,pageNo:'1',numOfRows:'60',dataType:'JSON',dataCd:'ASOS',dateCd:'DAY',startDt:start,endDt:end,stnIds:String(station)}))u.searchParams.set(k,v);return u.toString();}
export function datagokrCacheId(url){const u=new URL(url);u.searchParams.delete('ServiceKey');u.searchParams.delete('serviceKey');return u.toString();}

// Gateway XML errors (e.g. SERVICE_KEY_IS_NOT_REGISTERED_ERROR) → datagokr_error_<reason>.
function gatewayError(text){const m=String(text).match(/<returnAuthMsg>([^<]{1,80})<\/returnAuthMsg>|<resultMsg>([^<]{1,80})<\/resultMsg>/);
  return new Error('datagokr_error_'+String(m?(m[1]||m[2]):'gateway').replace(/[^0-9A-Za-z_]/g,'').slice(0,40));}
function asJson(text){const t=String(text||'').trim();if(t.startsWith('<'))throw gatewayError(t);try{return JSON.parse(t)}catch{throw new Error('invalid_upstream_response')}}
const items=b=>Array.isArray(b?.items)?b.items:Array.isArray(b?.items?.item)?b.items.item:b?.items?.item?[b.items.item]:[];

export function parseStoreText(text){
  const j=asJson(text);const code=String(j?.header?.resultCode??j?.resultCode??'');
  if(code==='03')return {items:[],totalCount:0};
  if(code&&code!=='00')throw new Error('datagokr_error_'+code.replace(/[^0-9A-Za-z]/g,'').slice(0,8));
  const body=j.body||j;return {items:items(body),totalCount:Number(body.totalCount)||0};
}
export function parseAsosText(text){
  const j=asJson(text);const h=j?.response?.header||{};const code=String(h.resultCode??'');
  if(code==='03')return [];
  if(code!=='00')throw new Error('datagokr_error_'+code.replace(/[^0-9A-Za-z]/g,'').slice(0,8));
  return items(j.response.body);
}
const num=v=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null};
export function normalizeAsos(rows){
  const seen=new Set(),out=[];
  for(const r of rows){const d=String(r.tm||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||seen.has(d))continue;seen.add(d);
    out.push({date:d,avgTa:num(r.avgTa),minTa:num(r.minTa),maxTa:num(r.maxTa),sumRn:r.sumRn===''||r.sumRn==null?0:num(r.sumRn)});}
  return out.sort((a,b)=>a.date.localeCompare(b.date));
}
// 영업 중 상가업소 목록(공개 데이터 항목만: 상호·지점·업종·주소). 한 행정동으로 한정한다.
export function listStores(items,{dong}){
  const seen=new Set(),t=v=>String(v??'').trim(),deg=(v,lo,hi)=>{const n=Number(v);return n>lo&&n<hi?Math.round(n*1e6)/1e6:null};
  return items.filter(s=>{const id=t(s.bizesId);if(t(s.adongNm)!==dong||!t(s.bizesNm)||(id&&seen.has(id)))return false;if(id)seen.add(id);return true;})
    .map(s=>({name:t(s.bizesNm),branch:t(s.brchNm),group:t(s.indsLclsNm),industry:t(s.indsSclsNm)||t(s.indsMclsNm),legalDong:t(s.ldongNm),road:t(s.rdnmAdr),lot:t(s.lnoAdr),lat:deg(s.lat,33,39),lng:deg(s.lon,124,132)}))
    .sort((a,b)=>a.road.localeCompare(b.road,'ko')||a.name.localeCompare(b.name,'ko'));
}
export function summarizeStores(items,{highlight}){
  const byDong=new Map(),byIndustry=new Map();let seen=new Set();
  for(const s of items){const id=String(s.bizesId||'');if(id&&seen.has(id))continue;if(id)seen.add(id);
    const dong=String(s.adongNm||'').trim()||'(미상)',ind=String(s.indsLclsNm||'').trim()||'(미분류)';
    byDong.set(dong,(byDong.get(dong)||0)+1);if(dong===highlight)byIndustry.set(ind,(byIndustry.get(ind)||0)+1);}
  const sort=m=>[...m.entries()].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'ko'));
  return {total:seen.size||items.length,byDong:sort(byDong),highlightIndustries:sort(byIndustry)};
}
