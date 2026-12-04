// Provider adapters: request builders and normalizers only (pure; the runtime adds cache,
// circuit breaker and budget locks). Hosts are fixed; user text only enters as an encoded
// query parameter or path segment.
export const MAX_QUERY_LENGTH=60;
export const PROVIDERS=Object.freeze({
  wikipedia:{id:'wikipedia',sourceId:'wikipedia-pageviews',costPerCall:0,ttl:12*3600,windowMs:60000,maxCallsPerWindow:600,dailyMax:null},
  gdelt:{id:'gdelt',sourceId:'gdelt-doc',costPerCall:0,ttl:6*3600,windowMs:5000,maxCallsPerWindow:1,dailyMax:null},
  openalex:{id:'openalex',sourceId:'openalex',costPerCall:0.001,ttl:24*3600,windowMs:60000,maxCallsPerWindow:10,dailyMax:40}
});

export function cleanQuery(raw){
  const q=String(raw??'').normalize('NFC').replace(/[\u0000-\u001f\u007f<>{}\[\]\\|^`"]/g,' ').replace(/\s+/g,' ').trim();
  if(!q)throw Object.assign(new Error('query_required'),{status:400});
  if(q.length>MAX_QUERY_LENGTH)throw Object.assign(new Error('query_too_long'),{status:400});
  return q;
}
export const isHangul=q=>/[가-힣]/.test(q);
const ymd=d=>d.toISOString().slice(0,10).replace(/-/g,'');

// One call: top search hit + its interlanguage link.
export function wikiResolveRequest(query,lang){
  if(!['ko','en'].includes(lang))throw new Error('invalid_lang');
  const other=lang==='ko'?'en':'ko';
  const p=new URLSearchParams({action:'query',format:'json',formatversion:'2',generator:'search',gsrsearch:query,gsrlimit:'1',gsrnamespace:'0',prop:'langlinks',lllang:other,redirects:'1'});
  return {url:`https://${lang}.wikipedia.org/w/api.php?${p}`,lang,other};
}
export function normalizeWikiResolve(json,req){
  const page=json?.query?.pages?.[0];
  if(!page?.title||page.missing)return {[req.lang]:null,[req.other]:null};
  return {[req.lang]:page.title,[req.other]:page.langlinks?.[0]?.title||null};
}
export function pageviewsRequest(title,lang,{now=new Date(),days=420}={}){
  if(!title||!['ko','en'].includes(lang))throw new Error('invalid_article');
  const end=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-1));
  const start=new Date(end.getTime()-(days-1)*86400000);
  const article=encodeURIComponent(title.replace(/ /g,'_'));
  return {url:`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${lang}.wikipedia.org/all-access/user/${article}/daily/${ymd(start)}00/${ymd(end)}00`,
    lang,title,start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10),
    sourceUrl:`https://pageviews.wmcloud.org/?project=${lang}.wikipedia.org&pages=${article}&range=latest-90`};
}
// The API omits days with zero views; fill them so windows stay calendar-aligned.
export function normalizePageviews(json,req){
  const got=new Map((json?.items||[]).map(it=>[`${it.timestamp.slice(0,4)}-${it.timestamp.slice(4,6)}-${it.timestamp.slice(6,8)}`,Number(it.views)||0]));
  const out=[];for(let d=new Date(req.start+'T00:00:00Z');d<=new Date(req.end+'T00:00:00Z');d=new Date(d.getTime()+86400000)){const k=d.toISOString().slice(0,10);out.push({date:k,value:got.get(k)??0})}
  return out;
}
export function gdeltRequest(phrase){
  const q=`"${String(phrase).replace(/"/g,'')}"`;
  const p=new URLSearchParams({query:q,mode:'timelinevolraw',format:'json',timespan:'3months',timelinesmooth:'0'});
  return {url:`https://api.gdeltproject.org/api/v2/doc/doc?${p}`,phrase:q,sourceUrl:`https://api.gdeltproject.org/api/v2/doc/doc?${new URLSearchParams({query:q,mode:'timelinevol',timespan:'3months'})}`};
}
// value = matching articles per day, norm = all monitored articles; we keep per-million share.
export function normalizeGdelt(json){
  const series=json?.timeline?.[0]?.data;if(!Array.isArray(series))throw new Error('gdelt_unexpected_shape');
  return series.map(p=>{const d=String(p.date);return {date:`${d.slice(0,4)}-${d.slice(4,6)}-${d.slice(6,8)}`,value:p.norm>0?Number(p.value)/Number(p.norm)*1e6:0,count:Number(p.value)||0}});
}
export function openalexRequest(phrase,{now=new Date(),apiKey=null}={}){
  const y=now.getUTCFullYear();
  const p=new URLSearchParams({search:`"${String(phrase).replace(/"/g,'')}"`,filter:`publication_year:${y-6}-${y}`,group_by:'publication_year'});
  if(apiKey)p.set('api_key',apiKey);
  return {url:`https://api.openalex.org/works?${p}`,sourceUrl:`https://openalex.org/works?${new URLSearchParams({search:`"${phrase}"`})}`};
}
export function normalizeOpenalex(json){
  if(!Array.isArray(json?.group_by))throw new Error('openalex_unexpected_shape');
  const out={};for(const g of json.group_by){const y=Number(g.key);if(Number.isInteger(y))out[y]=Number(g.count)||0}
  return {years:out,costUsd:Number(json?.meta?.cost_usd)||null};
}
