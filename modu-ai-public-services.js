// EKODI-SOVEREIGN-AI-001 ⑤ (2026-12-04): public-service shortcuts for 모두의 AI.
// The government announced 31 public services for 2026 and 15 more for 2027 (2026-12-01 국무회의
// reporting). The official list and links are NOT published yet (확인필요). Entries below come only
// from that public reporting and stay `announced` (never shown as a working link) until an official
// https URL is confirmed and the status is set to `confirmed`.
const clean=(value,max=300)=>String(value??'').trim().slice(0,max);
const httpsUrl=value=>{try{const url=new URL(clean(value,1000));return url.protocol==='https:'&&!url.username&&!url.password?url.href:''}catch{return''}};

export const MODU_AI_PUBLIC_SERVICE_POLICY=Object.freeze({
  version:'2026-12-04.v1',
  source:'2026-12-01 국무회의 언론보도 (AI타임스·매일일보 등)',
  launchDate:'2026-12-15',
  announcedCount2026:31,
  announcedCount2027:15,
  status:'awaiting-official-list',
});

const SITES=Object.freeze(['church','mission','cgma','cooperative','mall','biz','all']);

export const MODU_AI_PUBLIC_SERVICES=Object.freeze([
  Object.freeze({id:'health-care',title:'AI 맞춤형 건강관리',category:'생활',sites:Object.freeze(['all']),status:'announced',officialUrl:''}),
  Object.freeze({id:'national-tax-consult',title:'국세 상담',category:'세무',sites:Object.freeze(['church','mission','cgma','cooperative','biz','mall']),status:'announced',officialUrl:''}),
  Object.freeze({id:'e-certificate',title:'전자증명서 발급',category:'행정',sites:Object.freeze(['all']),status:'announced',officialUrl:''}),
]);

export function validateCatalog(catalog=MODU_AI_PUBLIC_SERVICES){
  const ids=new Set();
  for(const entry of catalog){
    if(!/^[a-z0-9-]{3,60}$/.test(entry.id)||ids.has(entry.id))throw new Error(`catalog_id_invalid:${entry.id}`);
    ids.add(entry.id);
    if(!['announced','confirmed','withdrawn'].includes(entry.status))throw new Error(`catalog_status_invalid:${entry.id}`);
    if(entry.status==='confirmed'&&!httpsUrl(entry.officialUrl))throw new Error(`catalog_confirmed_requires_https:${entry.id}`);
    if(!entry.sites.length||entry.sites.some(site=>!SITES.includes(site)))throw new Error(`catalog_sites_invalid:${entry.id}`);
  }
  return true;
}

// Admin shortcut list for a site. Only confirmed entries become links; announced ones are returned
// separately as "준비 중" so an admin screen can show what is coming without a dead or guessed link.
export function shortcutsForSite(siteId='',catalog=MODU_AI_PUBLIC_SERVICES){
  validateCatalog(catalog);
  const site=clean(siteId,40).toLowerCase();
  if(!SITES.includes(site)||site==='all')throw new Error('site_invalid');
  const matches=catalog.filter(entry=>entry.status!=='withdrawn'&&(entry.sites.includes('all')||entry.sites.includes(site)));
  return Object.freeze({
    site,
    ready:Object.freeze(matches.filter(entry=>entry.status==='confirmed').map(entry=>Object.freeze({id:entry.id,title:entry.title,category:entry.category,url:httpsUrl(entry.officialUrl)}))),
    upcoming:Object.freeze(matches.filter(entry=>entry.status==='announced').map(entry=>Object.freeze({id:entry.id,title:entry.title,category:entry.category,note:'12/15 출시 후 공식 목록 확인 뒤 연결 (확인필요)'}))),
    policyVersion:MODU_AI_PUBLIC_SERVICE_POLICY.version,
  });
}
