import {deliberationPermissions,calculateDeliberationBudget,normalizeDeliberationFeedback,summarizeDeliberation,CGMA_PROJECTS} from './cgma-deliberation-core.js';
import { createDeliberationAuthorityAdapter } from './cgma-deliberation-authority-adapter.js';
const ROOT='/cgma/my/deliberation-api', YEAR=2027;
const SCENARIOS=['conservative','base','growth'];
const TABLES={feedback:'cgma_delib_feedback',simulation:'cgma_delib_simulation',plan:'cgma_delib_chair_plan',summary:'cgma_delib_published_summary'};
const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','x-ekodi-route':'cgma-my','x-robots-tag':'noindex, nofollow'};
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers});
const whole=(x,max=1_000_000_000)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const requireValue=v=>{if(!v)throw new TypeError('INVALID_INPUT')};
const rowOf=r=>r?{revision:Number(r.revision),value:JSON.parse(r.payload),updatedAt:r.updated_at}:null;
const projectNames={membership:'회원 확대 및 소통',marketing:'공동홍보·마케팅',university:'목포대학교 협력','urban-regeneration':'도시재생·지역협력','digital-education':'AI·디지털 교육',governance:'재정·운영 투명성',other:'기타 사업'};
function budgetRows(data,carry){
 const rows=data.filter(r=>['in','out'].includes(r.direction)&&!(r.direction==='in'&&/^(전년도|전년|전기)?이월금?$/.test(r.name.replace(/\s/g,'')))).map(({direction,name,amount})=>({direction,name,amount}));
 if(rows.length)rows.unshift({direction:'in',name:'전년도 이월금',amount:carry});
 return rows;
}
export function isCgmaDeliberationApi(path){return path===ROOT||path.startsWith(ROOT+'/')}
export function deliberationD1Store(db){
 const table=k=>{requireValue(Object.hasOwn(TABLES,k));return TABLES[k]};
 return {
  async get(k,owner){return rowOf(await db.prepare('SELECT revision,payload,updated_at FROM '+table(k)+' WHERE year=? AND owner=?').bind(YEAR,owner).first())},
  async save(k,owner,expected,value,actor,now=Date.now()){
   requireValue(whole(expected));const t=table(k),at=new Date(now).toISOString(),payload=JSON.stringify(value);
   // Feedback mutations and deadline check are in one SQL statement, not a read-then-write race.
   const gate=k==='feedback'?" AND EXISTS (SELECT 1 FROM cgma_delib_chair_plan WHERE year=2027 AND owner='chair' AND json_extract(payload,'$.open')=1 AND (json_extract(payload,'$.deadline')='' OR json_extract(payload,'$.deadline')>?))":"";
   const gateArgs=k==='feedback'?[at]:[];
   const q=expected===0?
     db.prepare('INSERT INTO '+t+'(year,owner,revision,payload,updated_at,actor) SELECT ?,?,1,?,?,? WHERE 1=1'+gate+' ON CONFLICT(year,owner) DO NOTHING').bind(YEAR,owner,payload,at,actor,...gateArgs):
     db.prepare('UPDATE '+t+' SET revision=revision+1,payload=?,updated_at=?,actor=? WHERE year=? AND owner=? AND revision=?'+gate).bind(payload,at,actor,YEAR,owner,expected,...gateArgs);
   const r=await q.run();return Number(r.meta?.changes)===1?{revision:expected+1,value,updatedAt:at}:null;
  },
  async feedbackRows(){const r=await db.prepare('SELECT owner,revision,payload FROM cgma_delib_feedback WHERE year=?').bind(YEAR).all();return(r.results||[]).map(x=>({personId:x.owner,revision:Number(x.revision),feedback:JSON.parse(x.payload)}))},
  async memberBudget(){
   const rows=await db.prepare("SELECT direction,name,SUM(budget) AS amount FROM cgma_acc_budget WHERE year=? GROUP BY direction,name ORDER BY direction,name").bind(String(YEAR)).all();
   return rows.results||[];
  },
  async references(){const [a,b]=await Promise.all([
   db.prepare("SELECT kind,category,SUM(amount) AS amount,MAX(entry_date) AS through FROM cgma_acc_entries WHERE year='2026' GROUP BY kind,category").all(),
   db.prepare("SELECT direction,name,SUM(budget) AS amount,MAX(updated_at) AS asOf FROM cgma_acc_budget WHERE year='2027' GROUP BY direction,name ORDER BY direction,name").all()
  ]);return {ledger2026:a.results||[],budget2027:budgetRows(b.results||[],null),source:'회계 원장 조회 자료(결산 및 예산 의결 여부 별도 확인)',asOf:new Date().toISOString()}}
 };
}
// No generic administrator fallback. Explicitly disabled until the scoped authority adapter is approved and bound.
export function cgmaDeliberationAuthority(env){
 if(env?.CGMA_DELIBERATION_ENABLED!=='true'||typeof env?.STORAGE?.fetch!=='function'||!env?.DB)return null;
 const call=async(token,path)=>{const r=await env.STORAGE.fetch(new Request('https://storage.internal/api/storage/v1/cgma/deliberation-authority/'+path,{headers:{authorization:'Bearer '+token,accept:'application/json'},cache:'no-store'}));if(r.status===401)return null;if(!r.ok)throw new Error('AUTHORITY_UNAVAILABLE');return r.json()};
 return createDeliberationAuthorityAdapter({identity:token=>call(token,'identity'),office:token=>call(token,'office'),roster:(token,id,options)=>call(token,options.includeAll?'roster':'own-roster')});
}
async function readBody(request){
 requireValue((request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'));
 const reader=request.body?.getReader();requireValue(reader);let n=0;const chunks=[];
 for(;;){const x=await reader.read();if(x.done)break;n+=x.value.length;if(n>65536){await reader.cancel();throw new TypeError('TOO_LARGE')}chunks.push(x.value)}
 const bytes=new Uint8Array(n);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
 const b=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));requireValue(b&&typeof b==='object'&&!Array.isArray(b)&&whole(b.revision));return b;
}
function normalizePlan(v){
 requireValue(v&&Array.isArray(v.projects)&&v.projects.length<=CGMA_PROJECTS.length);
 requireValue(v.deadline===''||(typeof v.deadline==='string'&&Number.isFinite(Date.parse(v.deadline))&&new Date(v.deadline).toISOString()===v.deadline));
 const string=(x,max=2000)=>{requireValue(typeof x==='string'&&x.length<=max);return x.trim()};
 const date=x=>{requireValue(x===''||(/^202[67]-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x));return x};
 const seen=new Set();const projects=v.projects.map(p=>{
  requireValue(CGMA_PROJECTS.includes(p.project)&&!seen.has(p.project));seen.add(p.project);
  const out={project:p.project};for(const k of ['goal','activities','owner','partner','metric','risk','followup','reason'])out[k]=string(p[k]??'');
  requireValue(['draft','adopt','revise','defer','reject'].includes(p.decision)&&['not-started','in-progress','done','blocked'].includes(p.progress));
  requireValue(whole(p.unitCost)&&whole(p.quantity,100000)&&p.unitCost*p.quantity<=1_000_000_000&&['own','restricted'].includes(p.fund));
  Object.assign(out,{decision:p.decision,progress:p.progress,unitCost:p.unitCost,quantity:p.quantity,amount:p.unitCost*p.quantity,fund:p.fund,start:date(p.start??''),end:date(p.end??'')});
  requireValue(!out.start||!out.end||out.start<=out.end);return out;
 });
 return {projects,deadline:v.deadline,note:string(v.note??'',4000),open:v.open===true};
}
const draftActivities={
 membership:['회원 참여 기반 확대','기존 정회원 명부와 납부 현황 점검 → 신규 상가 안내 → 월별 참여 현황 확인','2027-01-01','2027-12-31','총무·기획팀(담당 미확정)','청계면 상가','유효 정회원 수, 신규 가입 수, 참여율','가입·납부 기준 확인 및 개인정보 최소 수집'],
 marketing:['회원 점포 고객 유입','공동상권지도 정비 → 학기 초 공동홍보 → 참여점포별 성과 점검','2027-02-01','2027-11-30','기획팀(담당 미확정)','참여 상가','참여점포 수, 공동홍보 도달, 이용자 반응','참여 의사 및 비용 분담 확인'],
 university:['목포대 학생과 상권 연결','개강 일정 확인 → 대학 협력 제안 → 신입생·재학생 이용행사 검토','2027-02-01','2027-09-30','기획팀(담당 미확정)','목포대학교 및 학생단체(협의 대상)','협력 회의 수, 참여점포 수, 행사 이용 건수','대학 협조와 일정 미확정'],
 'urban-regeneration':['지역사업과 상권 활성화 연계','현장지원센터 사업 검토 → 주민·상인 공동 제안 → 승인된 사업 연계','2027-01-01','2027-12-31','기획팀(담당 미확정)','청계면 도시재생 관계기관(협의 대상)','협의·제안 건수, 채택 및 진행 건수','지원금 확정 전 자체회비와 구분'],
 'digital-education':['상인의 디지털 마케팅 역량 강화','수요조사 → 실습형 AI·온라인 홍보 교육 → 적용 사례 공유','2027-04-01','2027-10-31','기획팀(담당 미확정)','지역 교육기관(협의 대상)','교육 참여 수, 수료율, 실무 적용 사례','강사·장소·재원 사전 확정'],
 governance:['재정 투명성과 책임 실행','월별 회계 확인 → 분기별 사업·예산 비교 → 연말 결산과 성과 공유','2027-01-01','2027-12-31','회장·총무(담당 미확정)','운영위원회','월별 보고 여부, 예산 집행률, 후속 조치 완료율','정관상 승인 및 개인정보 보호'],
 other:['정회원 신규 제안 검토','수렴된 제안의 타당성·비용 검토 후 채택 여부 결정','','','미정','미정','제안 검토 및 결과 기록','의견 및 재원 확인 전 사업 확정 금지']
};
function emptyPlan(stats,responses){
 return {open:false,deadline:'',note:'초안: 사업·담당·일정은 협의 및 의결 전 제안이며 금액은 미편성입니다.',projects:CGMA_PROJECTS.map(project=>{
  const [goal,activities,start,end,owner,partner,metric,risk]=draftActivities[project],x=stats.projects[project];
  const budgets=responses.flatMap(r=>r.feedback.projects.filter(p=>p.project===project&&p.proposedBudget!=null).map(p=>p.proposedBudget)).sort((a,b)=>a-b);
  const median=budgets.length?Math.round((budgets[Math.floor((budgets.length-1)/2)]+budgets[Math.floor(budgets.length/2)])/2):null;
  const reason=x.answered?'제출 의견 '+x.answered+'건: 찬성 '+x.approve+', 수정 '+x.revise+', 반대 '+x.oppose+', 보류 '+x.defer+'; 평균 우선순위 '+(x.priorityTotal/x.answered).toFixed(1)+(median==null?'':'; 제안 금액 중앙값 '+median.toLocaleString('ko-KR')+'원 (참고, 예산 미확정)'):'미수렴: 실제 의견 없음. 사업 후보로만 검토.';
  return {project,goal,activities,owner,partner,metric,risk,followup:'사업별 실제 의견과 가용 재원을 검토하고 회장이 채택·보완·보류·기각 결정. 필요한 총회 의결 별도 진행.',reason,decision:'draft',progress:'not-started',unitCost:0,quantity:0,amount:0,fund:'own',start,end};
 })};
}
const surveyOpen=(p,n)=>p?.open===true&&(!p.deadline||Date.parse(p.deadline)>n);
function validRoster(r){requireValue(r?.verified===true&&r.tenant==='cgma'&&Array.isArray(r.personIds)&&r.personIds.length<=100000&&r.personIds.every(x=>typeof x==='string'&&x.length>0)&&typeof r.asOf==='string'&&Number.isFinite(Date.parse(r.asOf)));return r}
export async function handleCgmaDeliberation(request,{authority,store,now=()=>Date.now()}={}){
 const u=new URL(request.url);if(!isCgmaDeliberationApi(u.pathname))return null;
 if(!authority||!store)return json({error:'NOT_AVAILABLE'},503);
 if(!['GET','PUT'].includes(request.method))return json({error:'METHOD_NOT_ALLOWED'},405);
 if(request.headers.has('origin')&&request.headers.get('origin')!==u.origin)return json({error:'ORIGIN_FORBIDDEN'},403);
 const match=/^Bearer ([^\s]{1,8192})$/.exec(request.headers.get('authorization')||'');if(!match)return json({error:'AUTH_REQUIRED'},401);
 try{
  const token=match[1],ctx=await authority.resolveContext(token);if(!ctx)return json({error:'AUTH_REQUIRED'},401);
  const perms=deliberationPermissions(ctx),sub=u.pathname.slice(ROOT.length),person=ctx.personId;
  if(sub==='/access'&&request.method==='GET')return json({permissions:perms});
  const doc=/^\/bulletin\/(meeting|amendment|result|estimate)$/.exec(sub)?.[1];
  const kind=doc?(request.method==='PUT'?'plan':'feedback'):sub==='/feedback'||sub==='/summary'?'feedback':sub==='/references'||sub.startsWith('/simulation/')?'budget':sub==='/plan'||sub==='/summary-publish'?'plan':'';
  if(!kind)return json({error:'NOT_FOUND'},404);if(!perms[kind])return json({error:'FORBIDDEN'},403);
  const permittedAgain=async()=>{const a=await authority.resolveContext(token);return a?.personId===person&&a.authUserId===ctx.authUserId&&deliberationPermissions(a)[kind]};
  const save=async(k,o,b,v)=>{if(!await permittedAgain())return json({error:'FORBIDDEN'},403);const record=await store.save(k,o,b.revision,v,person,now());return record?json({record}):json({error:'REVISION_CONFLICT_OR_CLOSED'},409)};
  if(doc){
   const owner='bulletin-'+doc;
   if(request.method==='PUT'){
    const b=await readBody(request),v=b.value;
    requireValue(typeof v?.published==='boolean');
    if(doc==='estimate'){
     requireValue(v.carry===null||whole(v.carry));
     const rows=v.published?budgetRows(await store.memberBudget(),v.carry):[];
     requireValue(!v.published||(rows.some(x=>x.direction==='out')&&rows.some(x=>x.direction==='in'&&x.name!=='전년도 이월금')));
     return await save('summary',owner,b,{published:v.published,carry:v.carry,rows});
    }
    requireValue(typeof v.text==='string'&&v.text.length<=4000&&(!v.published||v.text.trim()));
    return await save('summary',owner,b,{published:v.published,text:v.text.trim()});
   }
   const record=await store.get('summary',owner);
   if(!record?.value?.published)return json({record:null});
   if(!await permittedAgain())return json({error:'FORBIDDEN'},403);
   return json({record});
  }
  if(sub==='/feedback'){
   const plan=(await store.get('plan','chair'))?.value,open=surveyOpen(plan,now());
   if(request.method==='GET')return json({record:await store.get('feedback',person),open,deadline:plan?.deadline||'',projects:projectNames,summary:await store.get('summary','approved')});
   if(!open)return json({error:'SURVEY_CLOSED'},409);
   const b=await readBody(request),v=normalizeDeliberationFeedback(b.value);if(!v.projects.length&&!v.comment)return json({error:'EMPTY_FEEDBACK'},400);
   return await save('feedback',person,b,v);
  }
  if(sub==='/summary')return request.method==='GET'?json({record:await store.get('summary','approved')}):json({error:'METHOD_NOT_ALLOWED'},405);
  if(sub==='/references')return request.method==='GET'?json(await store.references()):json({error:'METHOD_NOT_ALLOWED'},405);
  if(sub.startsWith('/simulation/')){
   const s=sub.slice('/simulation/'.length);if(!SCENARIOS.includes(s))return json({error:'NOT_FOUND'},404);
   const key=person+':'+s;if(request.method==='GET')return json({record:await store.get('simulation',key)});
   const b=await readBody(request),result=calculateDeliberationBudget(b.value);
   const input=Object.fromEntries(['existingMembers','newMembers','annualFee','joiningFee','paymentRate','carry','confirmedSponsorship','otherConfirmed','restrictedGrant'].map(k=>[k,b.value[k]]));
   input.expenses=b.value.expenses.map(e=>({id:e.id,fund:e.fund,category:e.category,amount:e.amount}));
   return await save('simulation',key,b,{input,result});
  }
  const roster=validRoster(await authority.resolveRoster(token)),ids=new Set(roster.personIds);
  const responses=(await store.feedbackRows()).filter(r=>ids.has(r.personId)),stats=summarizeDeliberation(roster.personIds,responses);
  if(sub==='/plan'&&request.method==='GET'){
   const record=await store.get('plan','chair'),summary=await store.get('summary','approved');
   if(!await permittedAgain())return json({error:'FORBIDDEN'},403);
   const publications={};
   for(const key of ['meeting','amendment','result','estimate'])publications[key]=await store.get('summary','bulletin-'+key);
   if(!await permittedAgain())return json({error:'FORBIDDEN'},403);
   return json({publications,record,defaultPlan:emptyPlan(stats,responses),stats,coverage:roster.coverage??null,rosterAsOf:roster.asOf,responses,summary});
  }
  if(request.method!=='PUT')return json({error:'METHOD_NOT_ALLOWED'},405);
  const b=await readBody(request);
  if(sub==='/summary-publish'){
   if(stats.responded<5)return json({error:'INSUFFICIENT_RESPONSES'},409);
   // Only aggregate participation, never raw feedback or small project cells.
   return await save('summary','approved',b,{eligible:stats.eligible,responded:stats.responded,unanswered:stats.unanswered,responseRate:stats.responseRate,coverage:roster.coverage??null,rosterAsOf:roster.asOf});
  }
  return await save('plan','chair',b,normalizePlan(b.value));
 }catch(e){const invalid=e instanceof TypeError||e instanceof RangeError||e instanceof SyntaxError;return json({error:invalid?'INVALID_INPUT':'SERVICE_UNAVAILABLE'},invalid?400:503)}
}
