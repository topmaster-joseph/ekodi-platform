// EKODI-CONSTITUTION-AI-002 (owner approval 2026-12-31): 에코디헌법AI가 찾은 고칠 점을 사이트AI가 수리한다.
//   scan   <siteId> <out.json>                 공개 화면을 지금 다시 잰다
//   repair <before.json> <root> <out.json>     허용된 치환만 원본에 적용한다
//   judge  <before.json> <after.json>          keep | unresolved | rollback
// AI가 코드를 지어내지 않는다. 표에 적힌 '정적 파일의 옛 주소 → 같은 파일의 새 주소'만 바꾼다.
// 로그인·결제·권한·데이터·배포 파일은 건드리지 않고 중앙 검토로 남긴다.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { constitutionSites } from '../constitution-ai-catalog.js';
import { inspectSite } from './constitution-ai-inspection.mjs';

const host=label=>[label,'ekodi','kr'].join('.');
export const STATIC_MOVES=Object.freeze({[host('shell')]:'https://ekodi.kr/shell/'});
export const MAX_FILES=5;
const SOURCE=/\.(?:html|css|js|mjs)$/;
const PROTECTED=/(?:^|\/)(?:\.github|functions|supabase|migrations|node_modules|dist|tests?|docs)\/|\.test\.|auth|login|session|pay|billing|refund|admin|permission|secret|wrangler|(?:^|\/)_(?:headers|redirects)$/i;
const TYPES={js:/javascript/,css:/css/,svg:/svg/,png:/png/,webp:/webp/,woff2:/woff2|octet-stream/};
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export const isRepairable=file=>SOURCE.test(file)&&!PROTECTED.test(file);

export function planText(text,hosts=Object.keys(STATIC_MOVES)){
  const moves=new Map();
  for(const h of hosts){const base=STATIC_MOVES[h];if(!base)continue;
    for(const m of text.matchAll(new RegExp(`(?:https?:)?//${escape(h)}/((?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_.-]+\\.(js|css|svg|png|webp|woff2))(?![A-Za-z0-9_./-])`,'g')))moves.set(m[0],{to:base+m[1],ext:m[2]});
  }
  return moves;
}
export async function targetServes({to,ext},fetcher=fetch){
  try{const res=await fetcher(to,{redirect:'manual',signal:AbortSignal.timeout(20000)});const type=res.headers.get('content-type')||'';const size=(await res.arrayBuffer()).byteLength;
    return res.status===200&&size>0&&TYPES[ext].test(type)}catch{return false}
}
export async function repairTree({root,files,hosts,fetcher=fetch}){
  const changed=[],central=[],verified=new Map();const writes=[];
  for(const file of files){
    if(!SOURCE.test(file))continue;
    const full=path.join(root,file);if((await fs.lstat(full)).isSymbolicLink())continue;
    const before=await fs.readFile(full,'utf8');if(!hosts.some(h=>before.includes(h)))continue;
    if(!isRepairable(file)){central.push({file,why:'보호 파일'});continue}
    let after=before;
    for(const [from,move] of [...planText(before,hosts)].sort((a,b)=>b[0].length-a[0].length)){
      if(!verified.has(move.to))verified.set(move.to,await targetServes(move,fetcher));
      if(verified.get(move.to))after=after.replaceAll(from,move.to);
    }
    if(after!==before){changed.push(file);writes.push([full,after])}
    if(hosts.some(h=>after.includes(h)))central.push({file,why:'정해진 치환으로 고칠 수 없는 옛 주소'});
  }
  // 한도를 넘으면 일부만 고치지 않고 전부 중앙 검토로 넘긴다.
  if(changed.length>MAX_FILES)return {changed:[],central:[{file:`${changed.length}개 파일`,why:`한도 ${MAX_FILES}개 초과`}]};
  for(const [full,text] of writes)await fs.writeFile(full,text);
  return {changed,central};
}
const fixes=s=>Object.entries(s.checks||{}).filter(([,c])=>c.status==='fix').map(([k])=>k);
export function judge(before,after){
  if(after.httpStatus!==200||after.checks?.guest_open?.status!=='pass')return {verdict:'rollback',reason:`화면이 열리지 않음(HTTP ${after.httpStatus||0})`};
  const added=fixes(after).filter(k=>!fixes(before).includes(k));
  if(added.length)return {verdict:'rollback',reason:`새로 생긴 고칠 점: ${added.join(', ')}`};
  return after.checks.one_address?.status==='pass'?{verdict:'keep',reason:'옛 주소 해결'}:{verdict:'unresolved',reason:'옛 주소가 아직 보임'};
}
async function main(){
  const [cmd,a,b,c]=process.argv.slice(2);const read=async f=>JSON.parse(await fs.readFile(f,'utf8'));
  if(cmd==='scan'&&a&&b){const site=constitutionSites().find(s=>s.id===a);if(!site)throw new Error('등록되지 않은 사이트입니다.');const r=await inspectSite(site);await fs.writeFile(b,JSON.stringify(r));console.log(JSON.stringify({site:r.id,http:r.httpStatus,fix:fixes(r)}));return}
  if(cmd==='repair'&&a&&b&&c){
    const before=await read(a);let result={changed:[],central:[]};
    if(before.httpStatus===200&&before.checks.one_address.status==='fix'){
      const hosts=Object.keys(STATIC_MOVES).filter(h=>before.checks.one_address.note.includes(h));
      const files=execFileSync('git',['ls-files','-z'],{cwd:b,encoding:'utf8',maxBuffer:64e6}).split('\0').filter(Boolean);
      result=hosts.length?await repairTree({root:b,files,hosts}):{changed:[],central:[{file:'-',why:'수리표에 없는 옛 주소'}]};
    }
    for(const k of fixes(before))if(k!=='one_address')result.central.push({file:k,why:'자동 수리 대상이 아닌 조항'});
    await fs.writeFile(c,JSON.stringify(result));console.log(JSON.stringify(result));return}
  if(cmd==='judge'&&a&&b){const r=judge(await read(a),await read(b));console.error(r.reason);console.log(r.verdict);return}
  throw new Error('usage: scan|repair|judge');
}
if(import.meta.url===`file://${process.argv[1]}`)main().catch(e=>{console.error(e.message);process.exit(1)});
