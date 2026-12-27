#!/usr/bin/env node
// EKODI TREND daily research snapshot (2026-12-07, owner: "계속 직접해").
// GDELT, arXiv and OpenAlex refuse or throttle Cloudflare's shared egress (observed 429/500/
// timeouts from the Worker). This runs on a GitHub runner once a day, politely paced, and
// writes observed values only; a failed source is recorded as an error, never as zeros.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { TREND_WATCHLIST } from '../trend-foundry/sources.mjs';
import { naverCredentials, naverHeaders, naverSearchRequest, normalizeNaverSearch, gdeltRequest, normalizeGdelt, arxivYearRequest, parseArxivTotal, openalexRequest, normalizeOpenalex, wikiResolveRequest, normalizeWikiResolve, pageviewsRequest, normalizePageviews, githubYearRequest, normalizeGithubTotal } from '../trend-foundry/adapters.mjs';
import { computeEti } from '../trend-foundry/eti-engine.mjs';
import { briefFromEti, evaluateForecasts, BRIEF_SCHEMA } from '../trend-foundry/brief.mjs';

const UA='EKODI-Trend-Snapshot/1.0 (+https://ekodi.kr/trend; joseph@ekodi.kr)';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const out=process.argv[2]||'trend-research-snapshot.json';
const historyOut=process.argv[3]||'trend-brief-history.json';
const prevPath=process.argv[4]||'';
const only=process.env.TREND_SNAPSHOT_TOPICS?new Set(process.env.TREND_SNAPSHOT_TOPICS.split(',')):null;
async function get(url,{text=false,accept='application/json',tries=2,backoff=10000,headers={},method='GET',body}={}){
  for(let i=0;i<tries;i++){
    try{
      const res=await fetch(url,{method,body,headers:{'user-agent':UA,accept,...headers},signal:AbortSignal.timeout(30000)});
      if(res.status===429||res.status>=500){if(i+1<tries){await sleep(backoff);continue}throw new Error('http_'+res.status)}
      if(!res.ok)throw new Error('http_'+res.status);
      return text?await res.text():await res.json();
    }catch(e){if(i+1>=tries)throw e;await sleep(backoff)}
  }
}
const now=new Date(),year=now.getUTCFullYear();
const snapshot={schema:'ekodi-trend-research-snapshot/1',generatedAt:now.toISOString(),topics:{}};
const briefs={};
for(const topic of TREND_WATCHLIST){
  if(only&&!only.has(topic.id))continue;
  const row={phrase:topic.en};
  try{const g=gdeltRequest(topic.en);const n=normalizeGdelt(await get(g.url,{tries:1}));if(n.length){row.news=n;row.newsUrl=g.sourceUrl}else row.newsError='no_coverage'}catch(e){row.newsError=String(e.message).slice(0,80)}
  await sleep(6000);
  try{const y={};let u=null;for(const yr of [year-2,year-1]){const r=arxivYearRequest(topic.en,yr);u=r.sourceUrl;y[yr]=parseArxivTotal(await get(r.url,{text:true,accept:'application/atom+xml'}));await sleep(3500)}row.preprints=y;row.preprintsUrl=u}catch(e){row.preprintsError=String(e.message).slice(0,80)}
  try{const o=openalexRequest(topic.en,{now,apiKey:process.env.OPENALEX_API_KEY||null});const r=normalizeOpenalex(await get(o.url));row.research=r.years;row.researchUrl=o.sourceUrl}catch(e){row.researchError=String(e.message).slice(0,80)}
  // Attention (Wikipedia) and development activity (GitHub) for the daily brief.
  const attention={},articles={};
  try{const rk=wikiResolveRequest(topic.ko,'ko');const ko=normalizeWikiResolve(await get(rk.url),rk);articles.ko=ko.ko;
    const re=wikiResolveRequest(topic.en,'en');articles.en=normalizeWikiResolve(await get(re.url),re).en;
    for(const lang of ['ko','en'])if(articles[lang]){const pr=pageviewsRequest(articles[lang],lang,{now});try{attention[lang]=normalizePageviews(await get(pr.url),pr)}catch(e){if(!/http_404/.test(e.message))throw e}}
  }catch(e){row.attentionError=String(e.message).slice(0,80)}
  let repos=null;
  try{const y={};for(const yr of [year-2,year-1]){const r=githubYearRequest(topic.en,yr);y[yr]=normalizeGithubTotal(await get(r.url,{accept:'application/vnd.github+json',headers:process.env.GITHUB_TOKEN?{authorization:'Bearer '+process.env.GITHUB_TOKEN}:{}})).total;await sleep(2500)}repos=y}catch(e){row.reposError=String(e.message).slice(0,80)}
  // Korean search interest (Naver DataLab) so the daily ranking uses the same inputs as the live detail view.
  let search=null;const nc=naverCredentials(process.env);
  if(nc&&topic.ko){try{const nr=naverSearchRequest(topic.ko,{now,mode:nc.mode});const d=normalizeNaverSearch(await get(nr.url,{method:'POST',body:nr.body,headers:{...naverHeaders(nc),'content-type':'application/json'}}),nr);if(d.some(p=>p.value>0))search={naver:d}}catch(e){row.searchError=String(e.message).slice(0,80)}}
  const eti=computeEti({attention,search,news:row.news||null,research:row.research||null,preprints:row.preprints||null,repos},{now});
  const used=[attention.ko&&'wikipedia-ko',attention.en&&'wikipedia-en',search&&'naver-datalab',row.news&&'gdelt',row.research&&'openalex',row.preprints&&'arxiv',repos&&'github'].filter(Boolean);
  briefs[topic.id]=briefFromEti(eti,{articles,sources:used});
  snapshot.topics[topic.id]=row;
  console.log(topic.id,{eti:briefs[topic.id].eti,news:row.news?.length??row.newsError,preprints:row.preprints??row.preprintsError,research:row.research?Object.keys(row.research).length:row.researchError,naver:search?'ok':(row.searchError||(nc?'none':'no_key'))});
}
const ok=Object.values(snapshot.topics).filter(t=>t.news||t.preprints||t.research).length;
snapshot.summary={topics:Object.keys(snapshot.topics).length,withData:ok,withEti:Object.values(briefs).filter(b=>b.eti!=null).length};
// Weights are the engine defaults; the Worker hides this brief when admin weights differ.
let prev=null;try{if(prevPath&&existsSync(prevPath))prev=JSON.parse(readFileSync(prevPath,'utf8'))}catch{prev=null}
snapshot.brief={schema:BRIEF_SCHEMA,weights:'default',briefs,evaluation:evaluateForecasts(prev,briefs,now)};
writeFileSync(historyOut,JSON.stringify({schema:BRIEF_SCHEMA,generatedAt:snapshot.generatedAt,briefs}));
console.log('evaluation',snapshot.brief.evaluation.status,snapshot.brief.evaluation.mape);
writeFileSync(out,JSON.stringify(snapshot));
console.log('wrote',out,snapshot.summary);
if(ok===0){console.error('no topic produced data; not publishing');process.exit(2)}
