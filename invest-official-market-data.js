// EKODI Invest: official daily close feed (금융위원회_주식시세정보, 공공데이터포털).
// Free, official, once-per-business-day data (released the next business day after 13:00 KST).
// It is NOT a real-time quote and must never be used as an order-execution quote.
// Server-only: the service key never leaves this module (no logs, responses or returned URLs).
export const INVEST_OFFICIAL_DATA_SCHEMA='ekodi.invest.official-daily-close.v1';
export const OFFICIAL_DATA_SOURCE='FSC_DATA_GO_KR_STOCK_PRICE';
export const OFFICIAL_DATA_BASIS='official_daily_close_next_business_day';
// The portal documents only the V2 base URL; the operation name is not published there, so both
// spellings are tried before the legacy service. An empty answer moves on to the next endpoint.
const ENDPOINTS=Object.freeze([
  'https://apis.data.go.kr/1160100/GetStockSecuritiesInfoService_V2/getStockPriceInfo',
  'https://apis.data.go.kr/1160100/GetStockSecuritiesInfoService_V2/getStockPriceInfo_V2',
  'https://apis.data.go.kr/1160100/service/GetStockSecuritiesInfoService/getStockPriceInfo'
]);
const SYMBOL=/^[0-9A-Z]{6}$/;
const DAY=/^[0-9]{8}$/;
const MAX_SYMBOLS=30;
const MAX_BYTES=1_000_000;
const KST=9*3600e3;
export const MAX_OFFICIAL_CLOSE_AGE_DAYS=7;

export const officialDataKey=env=>String(env?.DATA_GO_KR_SERVICE_KEY||env?.PUBLIC_DATA_SERVICE_KEY||'').trim();
export const kstDate=ms=>new Date(ms+KST).toISOString().slice(0,10);
const ymd=ms=>kstDate(ms).replaceAll('-','');
const toDay=s=>`${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6,8)}`;

// Integer KRW amounts only; reject exponents, decimals and garbage instead of guessing.
const int=(v,{signed=false}={})=>{
  const s=String(v??'').trim().replaceAll(',','');
  if(!(signed?/^[-+]?[0-9]{1,15}$/:/^[0-9]{1,15}$/).test(s))return null;
  const n=Number(s);return Number.isSafeInteger(n)?n:null;
};

export function normalizeSymbols(input=[]){
  const out=[];
  for(const raw of Array.isArray(input)?input:[]){
    const s=String(raw??'').trim().toUpperCase();
    if(SYMBOL.test(s)&&!out.includes(s))out.push(s);
    if(out.length>=MAX_SYMBOLS)break;
  }
  return out;
}

// Pure: provider row -> verified daily close, or null when any core field is invalid.
export function normalizeOfficialRow(row={},symbol){
  const srtn=String(row?.srtnCd??'').trim().toUpperCase().replace(/^A/,'');
  const basDt=String(row?.basDt??'').trim();
  if(!SYMBOL.test(srtn)||(symbol&&srtn!==symbol)||!DAY.test(basDt))return null;
  const close=int(row.clpr),vs=int(row.vs,{signed:true});
  if(!close||close<=0)return null;
  const prevClose=vs==null?null:close-vs;
  return {symbol:srtn,tradeDay:toDay(basDt),name:String(row.itmsNm??'').trim().slice(0,80)||null,
    market:String(row.mrktCtg??'').trim().slice(0,20)||null,close,
    prevClose:prevClose&&prevClose>0?prevClose:null,open:int(row.mkp),high:int(row.hipr),low:int(row.lopr),
    volume:int(row.trqu),source:OFFICIAL_DATA_SOURCE,basis:OFFICIAL_DATA_BASIS};
}

// Pure: newest valid row for the symbol, refusing anything older than the freshness window.
export function latestOfficialClose(rows=[],symbol,now=Date.now()){
  const valid=(Array.isArray(rows)?rows:[]).map(r=>normalizeOfficialRow(r,symbol)).filter(Boolean)
    .sort((a,b)=>a.tradeDay<b.tradeDay?1:-1);
  const top=valid[0];
  if(!top)return null;
  const ageDays=(Date.parse(kstDate(now))-Date.parse(top.tradeDay))/86400e3;
  if(ageDays<0||ageDays>MAX_OFFICIAL_CLOSE_AGE_DAYS)return null;
  return top;
}

function extractItems(data){
  const header=data?.response?.header;
  if(header&&String(header.resultCode)!=='00')return {error:'OFFICIAL_DATA_PROVIDER_ERROR',providerCode:/^[0-9]{2,3}$/.test(String(header.resultCode))?String(header.resultCode):null};
  const item=data?.response?.body?.items?.item;
  if(item==null)return {items:[]};
  return {items:Array.isArray(item)?item:[item]};
}

async function fetchJson(fetcher,url){
  let res;
  try{res=await fetcher(url,{method:'GET',redirect:'manual',cache:'no-store',headers:{accept:'application/json'},signal:AbortSignal.timeout(8000)})}
  catch{return {error:'OFFICIAL_DATA_UNAVAILABLE'}}
  if(!res.ok)return {error:'OFFICIAL_DATA_HTTP_ERROR'};
  const text=await res.text().catch(()=>null);
  if(!text||text.length>MAX_BYTES)return {error:'OFFICIAL_DATA_INVALID_RESPONSE'};
  // The portal answers key errors with XML even when JSON is requested.
  if(/^\s*</.test(text))return {error:/SERVICE_KEY|SERVICE KEY/i.test(text)?'OFFICIAL_DATA_KEY_REJECTED':'OFFICIAL_DATA_INVALID_RESPONSE'};
  try{return {data:JSON.parse(text)}}catch{return {error:'OFFICIAL_DATA_INVALID_RESPONSE'}}
}

// One symbol, last ~10 calendar days (covers weekends/holidays). Tries V2 then the legacy path.
export async function fetchOfficialDailyClose(env,symbol,options={}){
  const now=options.now??Date.now();
  const s=normalizeSymbols([symbol])[0];
  if(!s)return {ok:false,error:'INVALID_SYMBOL'};
  const key=officialDataKey(env);
  if(!key)return {ok:false,error:'OFFICIAL_DATA_NOT_CONFIGURED'};
  const fetcher=options.fetchImpl??fetch;
  let lastError='OFFICIAL_DATA_UNAVAILABLE';
  const diagnostics=[];
  for(const endpoint of ENDPOINTS){
    const url=new URL(endpoint);
    url.searchParams.set('serviceKey',key);
    url.searchParams.set('resultType','json');
    url.searchParams.set('numOfRows','20');
    url.searchParams.set('pageNo','1');
    url.searchParams.set('likeSrtnCd',s);
    url.searchParams.set('beginBasDt',ymd(now-10*86400e3));
    const r=await fetchJson(fetcher,url.href);
    if(r.error){lastError=r.error;diagnostics.push({endpoint:ENDPOINTS.indexOf(endpoint)+1,error:r.error});if(r.error==='OFFICIAL_DATA_KEY_REJECTED')break;continue}
    const ex=extractItems(r.data);
    if(ex.error){lastError=ex.error;diagnostics.push({endpoint:ENDPOINTS.indexOf(endpoint)+1,error:ex.error,providerCode:ex.providerCode});continue}
    const quote=latestOfficialClose(ex.items,s,now);
    if(quote)return {ok:true,quote,fetchedAt:new Date(now).toISOString(),endpoint:ENDPOINTS.indexOf(endpoint)+1};
    lastError='OFFICIAL_DATA_NO_RECENT_CLOSE';
    // Data-free diagnostics: how many rows came back and which fields they carried (names only).
    diagnostics.push({endpoint:ENDPOINTS.indexOf(endpoint)+1,rows:ex.items.length,fields:Object.keys(ex.items[0]||{}).filter(k=>/^[A-Za-z]{2,20}$/.test(k)).slice(0,20)});
  }
  return {ok:false,error:lastError,symbol:s,diagnostics};
}

// Pure: mark paper positions to the newest official close. Positions without a close keep their price.
export function markLedgerToOfficialClose(ledger={},quotes={}){
  const positions=Array.isArray(ledger.positions)?ledger.positions:[];
  let marked=0;
  const next=positions.map(p=>{
    const q=quotes[String(p?.symbol||'').toUpperCase()];
    if(!q||!(q.close>0))return p;
    marked++;
    return {...p,price:q.close,priceSource:OFFICIAL_DATA_SOURCE,priceDay:q.tradeDay};
  });
  return {ledger:{...ledger,positions:next},marked,unmarked:positions.length-marked};
}

// Daily sync window: once per KST day, after the provider's 13:00 release (we use 14:00).
export function officialSyncDue(now,lastSyncDay){
  const kstHour=new Date(now+KST).getUTCHours();
  return kstHour>=14&&lastSyncDay!==kstDate(now);
}
