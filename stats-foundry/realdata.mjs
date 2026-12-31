// EKODI-STATS-003 (2026-12-31 owner 「둘다」): 국토교통부 실거래가 + 행정안전부 주민등록 인구 (공공데이터포털).
//   * 국토교통부_아파트 매매 실거래가 자료 (data.go.kr/data/15126469)
//       https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade
//       LAWD_CD = 법정동코드 앞 5자리(무안군 46840), DEAL_YMD = 계약년월 6자리. XML only.
//   * 행정안전부_법정동별(행정동 통반단위) 주민등록 인구 및 세대현황 (data.go.kr/data/15108071)
//       https://apis.data.go.kr/1741000/stdgPpltnHhStus/selectStdgPpltnHhStus
//       stdgCd(법정동코드 10자리), srchFrYm/srchToYm(2022.10~, 3개월 이내), lv, type=JSON, numOfRows ≤ 100.
// Both use the same data.go.kr key (DATA_GO_KR_SERVICE_KEY) but each service needs its own 활용신청.
// The portal does not publish response field names for either, so parsers pick fields from a short list of
// candidates and fail loudly (never guess a value) when none match.

export const APT_TRADE_URL='https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade';
export const STDG_POP_URL='https://apis.data.go.kr/1741000/stdgPpltnHhStus/selectStdgPpltnHhStus';
// 2026-12-31: 전남광주통합특별시 출범(2026.07)으로 코드가 바뀌었다. KOSIS 운영 응답에서 무안군 = 12810(시도 12) 확인.
// newLawd를 먼저, 옛 46840은 2026.06 이전 기간용으로 함께 조회한다.
export const MUAN=Object.freeze({lawd:'46840',newLawd:'12810',stdgCd:'4684000000',ko:'무안군',focus:'청계면'});

function checkKey(key){if(!key||typeof key!=='string'||key.length<20||key.length>200||/[\s<>"']/.test(key))throw new TypeError('datagokr_key_invalid');}
const ym6=v=>{if(!/^\d{6}$/.test(String(v)))throw new TypeError('invalid_ym');return String(v)};

export function aptTradeUrl(key,{lawd=MUAN.lawd,ym,numOfRows=1000}={}){
  checkKey(key);if(!/^\d{5}$/.test(String(lawd)))throw new TypeError('invalid_lawd');
  const u=new URL(APT_TRADE_URL);
  for(const [k,v] of Object.entries({serviceKey:key,LAWD_CD:String(lawd),DEAL_YMD:ym6(ym),pageNo:'1',numOfRows:String(Math.min(1000,Math.max(10,numOfRows)))}))u.searchParams.set(k,v);
  return u.toString();
}
export function stdgPopUrl(key,{stdgCd=MUAN.stdgCd,ym,lv=3,numOfRows=100,pageNo=1}={}){
  checkKey(key);if(!/^\d{10}$/.test(String(stdgCd)))throw new TypeError('invalid_stdg');
  if(![1,2,3,4,5,6,7].includes(Number(lv)))throw new TypeError('invalid_lv');
  const u=new URL(STDG_POP_URL),m=ym6(ym);
  for(const [k,v] of Object.entries({serviceKey:key,stdgCd:String(stdgCd),srchFrYm:m,srchToYm:m,lv:String(lv),regSeCd:'1',type:'JSON',pageNo:String(Math.max(1,Math.min(50,Number(pageNo)||1))),numOfRows:String(Math.min(100,Math.max(10,numOfRows)))}))u.searchParams.set(k,v);
  return u.toString();
}
export function realdataCacheId(url){const u=new URL(url);u.searchParams.delete('serviceKey');u.searchParams.delete('ServiceKey');return u.toString()}

const errCode=s=>String(s).replace(/[^0-9A-Za-z_]/g,'').slice(0,40);
function gatewayError(text){const m=String(text).match(/<returnAuthMsg>([^<]{1,80})<\/returnAuthMsg>|<resultMsg>([^<]{1,80})<\/resultMsg>/);
  return new Error('datagokr_error_'+errCode(m?(m[1]||m[2]):'gateway'));}
const tag=(xml,name)=>{const m=String(xml).match(new RegExp('<'+name+'>\\s*([^<]*?)\\s*</'+name+'>'));return m?m[1]:null};
const decode=s=>String(s??'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").trim();
const num=v=>{if(v===null||v===undefined)return null;const s=String(v).replace(/,/g,'').trim();if(s==='')return null;const n=Number(s);return Number.isFinite(n)?n:null};

// ---- 실거래가 (XML) ----
export function parseAptTradeText(text){
  const t=String(text||'');
  if(!t.trim().startsWith('<'))throw new Error('datagokr_error_invalid_response');
  const code=tag(t,'resultCode');
  if(code==null||/returnAuthMsg/.test(t)&&!/<item>/.test(t)&&!/<items/.test(t))throw gatewayError(t);
  if(!['00','000'].includes(code))throw new Error('datagokr_error_'+errCode(tag(t,'resultMsg')||code));
  const out=[];
  for(const m of t.matchAll(/<item>([\s\S]*?)<\/item>/g)){
    const x=m[1],g=n=>{const v=tag(x,n);return v==null?null:decode(v)};
    const price=num(g('dealAmount')),area=num(g('excluUseAr'));
    if(price==null||area==null||area<=0)continue;
    if(/^O$/i.test(g('cdealType')||''))continue; // 해제(취소)된 거래 제외
    out.push({apt:g('aptNm')||'',umd:g('umdNm')||'',area,price,floor:num(g('floor')),
      year:num(g('dealYear')),month:num(g('dealMonth')),day:num(g('dealDay')),built:num(g('buildYear'))});
  }
  return out;
}
const median=a=>{const s=a.filter(x=>x!=null).sort((x,y)=>x-y);if(!s.length)return null;const m=s.length>>1;return s.length%2?s[m]:Math.round((s[m-1]+s[m])/2)};
export function summarizeAptTrades(byMonth){
  // byMonth: [{ym:'202611', rows:[...]}] oldest→newest
  const months=byMonth.map(({ym,rows})=>({ym,count:rows.length,medianPrice:median(rows.map(r=>r.price)),
    medianPerPyeong:median(rows.map(r=>Math.round(r.price/(r.area/3.305785))))}));
  const all=byMonth.flatMap(m=>m.rows);
  const byUmd=new Map();for(const r of all){const k=r.umd||'기타';byUmd.set(k,(byUmd.get(k)||0)+1)}
  const latest=[...months].reverse().find(m=>m.count>0)||null;
  return {months,latest,total:all.length,medianPrice:median(all.map(r=>r.price)),
    medianPerPyeong:median(all.map(r=>Math.round(r.price/(r.area/3.305785)))),
    topAreas:[...byUmd.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,count])=>({name,count})),
    recent:[...all].sort((a,b)=>(b.year*10000+b.month*100+b.day)-(a.year*10000+a.month*100+a.day)).slice(0,8)
      .map(r=>({apt:r.apt.slice(0,40),umd:r.umd.slice(0,20),area:r.area,price:r.price,floor:r.floor,date:r.year+'.'+String(r.month).padStart(2,'0')+'.'+String(r.day).padStart(2,'0')}))};
}

// ---- 주민등록 인구 (JSON, field names unpublished) ----
const POP_KEYS=['totNmprCnt','totPpltnCnt','totNmpr','totPpltn'],HH_KEYS=['hhCnt','hhldCnt','totHhCnt','hhNum'];
const MALE_KEYS=['maleNmprCnt','malePpltnCnt','maleNmpr'],FEMALE_KEYS=['femlNmprCnt','femalePpltnCnt','femlNmpr','femaleNmprCnt'];
const NAME_KEYS=['stdgNm','emdNm','admmNm','dongNm','liNm','sggNm','ctpvNm'],YM_KEYS=['statsYm','srchYm','ym','stdrYm'];
const pick=(row,keys)=>{for(const k of keys)if(row[k]!=null&&row[k]!=='')return row[k];return null};
function popRows(j){
  const h=j?.Response?.head||j?.response?.header||j?.header||j?.head||{};
  const code=String(h.resultCode??h.RESULT_CODE??'');
  if(code&&!['0','00','000','INFO-0'].includes(code))throw new Error('datagokr_error_'+errCode(h.resultMsg||code));
  const b=j?.Response?.items||j?.response?.body?.items||j?.body?.items||j?.items||j?.Response?.body?.items;
  const list=Array.isArray(b)?b:Array.isArray(b?.item)?b.item:b?.item?[b.item]:[];
  return list;
}
// 2026-12-31 운영: 한 페이지 100줄 상한 때문에 무안군 합계가 KOSIS보다 2,290명 적었다 → totalCount로 모든 페이지를 받는다.
export function parseStdgPopPage(text){
  const rows=parseStdgPopText(text);let j={};try{j=JSON.parse(String(text||'').trim())}catch{}
  const h=j?.Response?.head||j?.response?.body||j?.body||j?.Response||{};
  const total=num(h.totalCount??j?.Response?.totalCount??j?.response?.body?.totalCount??j?.totalCount);
  return {rows,totalCount:total};
}
export function parseStdgPopText(text){
  const t=String(text||'').trim();
  if(t.startsWith('<'))throw gatewayError(t);
  let j;try{j=JSON.parse(t)}catch{throw new Error('datagokr_error_invalid_response')}
  const rows=popRows(j).map(r=>({names:NAME_KEYS.map(k=>r[k]).filter(Boolean).map(String),
    name:String(pick(r,['liNm','stdgNm','emdNm','admmNm','dongNm','sggNm'])||''),
    ym:String(pick(r,YM_KEYS)||''),pop:num(pick(r,POP_KEYS)),hh:num(pick(r,HH_KEYS)),male:num(pick(r,MALE_KEYS)),female:num(pick(r,FEMALE_KEYS))}));
  const usable=rows.filter(r=>r.pop!=null);
  if(rows.length&&!usable.length)throw new Error('datagokr_error_fields_'+errCode(Object.keys(popRows(j)[0]||{}).slice(0,6).join('_')));
  return usable;
}
// Sum rows that belong to one 읍면 (e.g. 청계면) — rows may come per 리 or already per 읍면.
export function sumArea(rows,area){
  const hit=rows.filter(r=>r.names.includes(area)||r.name===area);
  if(!hit.length)return null;
  const exact=hit.filter(r=>r.name===area);const use=exact.length?exact:hit;
  const s=k=>use.every(r=>r[k]!=null)?use.reduce((a,r)=>a+r[k],0):null;
  return {area,pop:s('pop'),hh:s('hh'),male:s('male'),female:s('female'),rows:use.length};
}
