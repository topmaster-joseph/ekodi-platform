// 에코디헌법AI 매일 점검 (EKODI-CONSTITUTION-AI-001).
//   inspect <out.json>          공개 화면만 비로그인 GET으로 읽어 조항별 결과를 만든다
//   tasks <in.json> <outdir>    사이트별 수리작업 본문과 닫을 작업 목록을 만든다(네트워크 없음)
// 사이트를 고치거나 권한을 얻지 않는다. 화면의 글은 저장하지 않는다.
import fs from 'node:fs/promises';
import path from 'node:path';
import { ARTICLES, CHECKS, GUIDE_VERSION, constitutionSites } from '../constitution-ai-catalog.js';
import { evaluateSite, summarize } from '../constitution-ai-checks.mjs';

export const SNAPSHOT_SCHEMA='ekodi-constitution-ai/1';
const ORIGIN='https://ekodi.kr',UA='EKODI-Constitution-AI/1.0 (+https://ekodi.kr/constitution)';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const get=(url,redirect,fetcher)=>fetcher(url,{redirect,headers:{'user-agent':UA,accept:'text/html'},signal:AbortSignal.timeout(20000)});

export async function inspectSite(site,{fetcher=fetch,pause=sleep}={}){
  let input={};
  for(let attempt=0;attempt<3;attempt++){
    if(attempt)await pause(3000*attempt);
    try{const res=await get(ORIGIN+site.path,'follow',fetcher);input={status:res.status,finalUrl:res.url||ORIGIN+site.path,headers:Object.fromEntries(res.headers),html:await res.text()};
      if(res.status<500&&res.status!==429)break}catch{input={}}
  }
  if(input.status===200&&input.finalUrl.startsWith(ORIGIN)){
    try{const u=new URL(input.finalUrl);u.searchParams.set('utm_source','constitution-ai');const res=await get(u.href,'manual',fetcher);
      const to=res.headers.get('location');await res.body?.cancel?.();
      input.cleanProbe=!!to&&!new URL(to,ORIGIN).searchParams.has('utm_source')}catch{input.cleanProbe=null}
  }
  return {...site,httpStatus:input.status||0,checks:evaluateSite(input)};
}
export async function buildSnapshot({sites=constitutionSites(),now=new Date(),fetcher=fetch,pause=sleep,gap=400}={}){
  const constitution=JSON.parse(await fs.readFile(new URL('../governance/constitution/constitution.json',import.meta.url),'utf8'));
  const index=JSON.parse(await fs.readFile(new URL('../governance/registry/amendment-index.json',import.meta.url),'utf8'));
  const results=[];
  for(const s of sites){results.push(await inspectSite(s,{fetcher,pause}));await pause(gap)}
  return {schema:SNAPSHOT_SCHEMA,generatedAt:now.toISOString(),constitutionVersion:constitution.version,guideVersion:GUIDE_VERSION,guideCurrent:constitution.version===GUIDE_VERSION,
    summary:summarize(results),sites:results,
    amendments:(index.entries||[]).filter(e=>!e.defect&&e.status==='approved').sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,10).map(e=>({version:e.version,date:e.date,file:e.file}))};
}
export const taskTitle=id=>`[에코디헌법AI·${id}] 헌법 적용 수리작업`;
export function buildTasks(snap){
  const file=[],close=[];
  for(const s of snap.sites){
    const fixes=Object.entries(s.checks).filter(([,c])=>c.status==='fix');
    // 재지 못한 항목이 있으면 열린 작업을 닫지 않는다: 오류를 해결로 오해하지 않기 위해서다.
    const readable=s.httpStatus===200;
    if(fixes.length)file.push({title:taskTitle(s.id),body:['<!-- EKODI-CONSTITUTION-AI-001 site='+s.id+' -->',`## ${s.name} · 헌법 적용 점검`,'',`화면: https://ekodi.kr${s.path}`,`점검: ${snap.generatedAt} · 헌법 v${snap.constitutionVersion}`,'','| 조항 | 항목 | 고칠 점 |','|---|---|---|',
      ...fixes.map(([k,c])=>{const a=ARTICLES.find(x=>x.id===CHECKS[k].article);return `| §${a.source} ${a.title} | ${CHECKS[k].label} | ${c.note} |`}),'',
      '담당: 이 사이트의 사이트AI. 공통 엔진·로그인·권한·결제에 닿는 수정은 중앙AI가 먼저 검토하고, 필요하면 최고관리자 확인을 받습니다.','해결되면 다음 점검에서 에코디헌법AI가 스스로 닫습니다. 화면의 글은 기록하지 않습니다.'].join('\n')});
    else if(readable)close.push(taskTitle(s.id));
  }
  if(!snap.guideCurrent)file.push({title:taskTitle('쉬운헌법'),body:`<!-- EKODI-CONSTITUTION-AI-001 guide -->\n헌법 원문은 v${snap.constitutionVersion}, 쉬운 풀이는 v${snap.guideVersion} 기준입니다.\n\nconstitution-ai-catalog.js의 풀이를 원문과 대조해 고치고 GUIDE_VERSION을 올려 주세요.`});
  else close.push(taskTitle('쉬운헌법'));
  return {file,close};
}
async function main(){
  const [cmd,a,b]=process.argv.slice(2);
  if(cmd==='inspect'&&a){const s=await buildSnapshot();if(s.sites.filter(x=>x.httpStatus===200).length<s.sites.length/2)throw new Error('절반 이상을 읽지 못해 결과를 게시하지 않습니다.');await fs.writeFile(a,JSON.stringify(s));console.log(JSON.stringify(s.summary));return}
  if(cmd==='tasks'&&a&&b){const t=buildTasks(JSON.parse(await fs.readFile(a,'utf8')));await fs.mkdir(b,{recursive:true});await fs.writeFile(path.join(b,'tasks.json'),JSON.stringify(t));console.log(`수리작업 ${t.file.length}건, 해결 확인 대상 ${t.close.length}건`);return}
  throw new Error('usage: inspect <out.json> | tasks <in.json> <outdir>');
}
if(import.meta.url===`file://${process.argv[1]}`)main().catch(e=>{console.error(e.message);process.exit(1)});
