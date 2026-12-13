// Provider adapters: request builders and normalizers only (pure; the runtime adds cache,
// circuit breaker and budget locks). Hosts are fixed; user text only enters as an encoded
// query parameter or path segment.
export const MAX_QUERY_LENGTH=60;
export const PROVIDERS=Object.freeze({
  wikipedia:{id:'wikipedia',sourceId:'wikipedia-pageviews',costPerCall:0,ttl:12*3600,windowMs:60000,maxCallsPerWindow:600,dailyMax:null},
  gdelt:{id:'gdelt',sourceId:'gdelt-doc',costPerCall:0,ttl:6*3600,windowMs:5000,maxCallsPerWindow:1,dailyMax:null,timeoutMs:25000},
  openalex:{id:'openalex',sourceId:'openalex',costPerCall:0.001,ttl:24*3600,windowMs:60000,maxCallsPerWindow:10,dailyMax:40},
naver:{id:'naver',sourceId:'naver-datalab',costPerCall:0,ttl:12*3600,windowMs:1000,maxCallsPerWindow:5,dailyMax:300},
  arxiv:{id:'arxiv',sourceId:'arxiv',costPerCall:0,ttl:24*3600,windowMs:6000,maxCallsPerWindow:2,dailyMax:null},
  github:{id:'github',sourceId:'github',costPerCall:0,ttl:24*3600,windowMs:60000,maxCallsPerWindow:8,dailyMax:null}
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
import { WIKI_LANGS } from './areas.mjs';
export function pageviewsRequest(title,lang,{now=new Date(),days=420}={}){
  if(!title||!WIKI_LANGS.includes(lang))throw new Error('invalid_article');
  const end=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-1));
  const start=new Date(end.getTime()-(days-1)*86400000);
  const article=encodeURIComponent(title.replace(/ /g,'_'));
  return {url:`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${lang}.wikipedia.org/all-access/user/${article}/daily/${ymd(start)}00/${ymd(end)}00`,
    lang,title,start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10),
    sourceUrl:`https://pageviews.wmcloud.org/?project=${lang}.wikipedia.org&pages=${article}&range=latest-90`};
}
// The API omits days with zero views; fill them so windows stay calendar-aligned.
// All interlanguage titles of one English article in a single call (areas, 2026-12-12).
export function wikiLanglinksRequest(enTitle){
  const p=new URLSearchParams({action:'query',format:'json',formatversion:'2',titles:String(enTitle),prop:'langlinks',lllimit:'max',redirects:'1'});
  return {url:`https://en.wikipedia.org/w/api.php?${p}`};
}
export function normalizeLanglinks(json){
  const page=json?.query?.pages?.[0];const out={};
  for(const l of page?.langlinks||[])if(WIKI_LANGS.includes(l.lang)&&l.title)out[l.lang]=l.title;
  if(page?.title&&!page.missing)out.en=page.title;
  return out;
}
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
  // An empty timeline means no matching coverage in the window — return no series (never zeros).
  if((Array.isArray(json?.timeline)&&json.timeline.length===0)||(json&&typeof json==='object'&&!Array.isArray(json)&&Object.keys(json).length===0))return [];
  const series=json?.timeline?.[0]?.data;
  if(!Array.isArray(series))throw new Error('gdelt_unexpected_shape:'+JSON.stringify(json).replace(/[^\w:{}\[\],"-]/g,' ').slice(0,90));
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

// ---- 2026-12-07: keyed and additional keyless providers ----
const isoDay=d=>d.toISOString().slice(0,10);
// 2026-07-31부터 개발자센터는 데이터랩 신규 등록을 막았고 새 키는 NAVER API HUB에서 발급한다(2026-12-08 확인).
// API HUB 키를 우선 쓰고, 예전 개발자센터 키(2027-06-30까지 유효)도 받는다.
export function naverCredentials(env={}){
  if(env.NAVER_API_HUB_CLIENT_ID&&env.NAVER_API_HUB_CLIENT_SECRET)return {id:String(env.NAVER_API_HUB_CLIENT_ID),secret:String(env.NAVER_API_HUB_CLIENT_SECRET),mode:'hub'};
  if(env.NAVER_DATALAB_CLIENT_ID&&env.NAVER_DATALAB_CLIENT_SECRET)return {id:String(env.NAVER_DATALAB_CLIENT_ID),secret:String(env.NAVER_DATALAB_CLIENT_SECRET),mode:'legacy'};
  return null;
}
export function naverHeaders(c){return c.mode==='hub'?{'x-ncp-apigw-api-key-id':c.id,'x-ncp-apigw-api-key':c.secret}:{'x-naver-client-id':c.id,'x-naver-client-secret':c.secret}}
const NAVER_URLS={hub:{search:'https://naverapihub.apigw.ntruss.com/search-trend/v1/search',shopping:'https://naverapihub.apigw.ntruss.com/shopping/v1/categories'},
  legacy:{search:'https://openapi.naver.com/v1/datalab/search',shopping:'https://openapi.naver.com/v1/datalab/shopping/categories'}};
function naverWindow(now,days){const end=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-1));return {start:new Date(end.getTime()-(days-1)*86400000),end}}
// Naver DataLab search trend: POST JSON, relative ratio (max=100 inside the request).
export function naverSearchRequest(keyword,{now=new Date(),days=420,mode='hub'}={}){
  const {start,end}=naverWindow(now,days),k=String(keyword).slice(0,60);
  return {url:NAVER_URLS[mode==='legacy'?'legacy':'hub'].search,method:'POST',start:isoDay(start),end:isoDay(end),
    body:JSON.stringify({startDate:isoDay(start),endDate:isoDay(end),timeUnit:'date',keywordGroups:[{groupName:k,keywords:[k]}]}),
    sourceUrl:'https://datalab.naver.com/keyword/trendSearch.naver'};
}
function fillDaily(map,startIso,endIso){const out=[];for(let d=new Date(startIso+'T00:00:00Z');d<=new Date(endIso+'T00:00:00Z');d=new Date(d.getTime()+86400000)){const k=isoDay(d);out.push({date:k,value:map.get(k)??0})}return out}
export function normalizeNaverSearch(json,req){
  const data=json?.results?.[0]?.data;if(!Array.isArray(data))throw new Error('naver_unexpected_shape');
  return fillDaily(new Map(data.map(p=>[String(p.period).slice(0,10),Number(p.ratio)||0])),req.start,req.end);
}
// Naver Shopping Insight top-level categories (max 3 per request; ratios compare only within a request,
// so the UI shows each category's own 28-day change, never cross-request levels).
export const SHOPPING_CATEGORIES=Object.freeze([['50000000','패션의류'],['50000001','패션잡화'],['50000002','화장품/미용'],['50000003','디지털/가전'],['50000004','가구/인테리어'],['50000005','출산/육아'],['50000006','식품'],['50000007','스포츠/레저'],['50000008','생활/건강'],['50000009','여가/생활편의']].map(([code,name])=>Object.freeze({code,name})));
export function naverShoppingRequest(cats,{now=new Date(),days=120,mode='hub'}={}){
  const {start,end}=naverWindow(now,days);
  return {url:NAVER_URLS[mode==='legacy'?'legacy':'hub'].shopping,method:'POST',start:isoDay(start),end:isoDay(end),
    body:JSON.stringify({startDate:isoDay(start),endDate:isoDay(end),timeUnit:'date',category:cats.slice(0,3).map(c=>({name:c.name,param:[c.code]}))}),
    sourceUrl:'https://datalab.naver.com/shoppingInsight/sCategory.naver'};
}
export function normalizeNaverShopping(json,req){
  if(!Array.isArray(json?.results))throw new Error('naver_unexpected_shape');
  return json.results.map(r=>({name:String(r.title),series:fillDaily(new Map((r.data||[]).map(p=>[String(p.period).slice(0,10),Number(p.ratio)||0])),req.start,req.end)}));
}
// arXiv: one call per calendar year; totals come from opensearch:totalResults.
export function arxivYearRequest(phrase,year){
  const q=`all:"${String(phrase).replace(/"/g,'')}" AND submittedDate:[${year}01010000 TO ${year}12312359]`;
  return {url:`https://export.arxiv.org/api/query?${new URLSearchParams({search_query:q,start:'0',max_results:'1'})}`,year,accept:'application/atom+xml',
    sourceUrl:`https://arxiv.org/search/?${new URLSearchParams({query:phrase,searchtype:'all'})}`};
}
export function parseArxivTotal(xml){const m=String(xml).match(/<opensearch:totalResults[^>]*>(\d+)<\/opensearch:totalResults>/);if(!m)throw new Error('arxiv_unexpected_shape');return Number(m[1])}
// GitHub repository search: repositories created in a calendar year mentioning the phrase.
export function githubYearRequest(phrase,year){
  const q=`"${String(phrase).replace(/"/g,'')}" created:${year}-01-01..${year}-12-31`;
  return {url:`https://api.github.com/search/repositories?${new URLSearchParams({q,per_page:'1'})}`,year,
    sourceUrl:`https://github.com/search?${new URLSearchParams({q,type:'repositories'})}`};
}
export function normalizeGithubTotal(json){if(!Number.isFinite(json?.total_count))throw new Error('github_unexpected_shape');return {total:json.total_count,incomplete:!!json.incomplete_results}}
