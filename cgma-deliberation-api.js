import {deliberationPermissions,calculateDeliberationBudget,normalizeDeliberationFeedback,summarizeDeliberation,CGMA_PROJECTS} from './cgma-deliberation-core.js';
const ROOT='/cgma/my/deliberation-api', YEAR=2027;
const SCENARIOS=['conservative','base','growth'];
const TABLES={feedback:'cgma_delib_feedback',simulation:'cgma_delib_simulation',plan:'cgma_delib_chair_plan',summary:'cgma_delib_published_summary'};
const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','x-ekodi-route':'cgma-my','x-robots-tag':'noindex, nofollow'};
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers});
const whole=(x,max=1_000_000_000)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const requireValue=v=>{if(!v)throw new TypeError('INVALID_INPUT')};
const rowOf=r=>r?{revision:Number(r.revision),value:JSON.parse(r.payload),updatedAt:r.updated_at}:null;
const projectNames={membership:'회원 확대 및 소통',marketing:'공동홍보·마케팅',university:'목포대학교 협력','urban-regeneration':'도시재생·지역협력','digital-education':'AI·디지털 교육',governance:'재정·운영 투명성',other:'기타 사업'};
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
  async references(){const [a,b]=await Promise.all([
   db.prepare("SELECT kind,category,SUM(amount) AS amount,MAX(entry_date) AS through FROM cgma_acc_entries WHERE year='2026' GROUP BY kind,category").all(),
   db.prepare("SELECT direction,name,SUM(budget) AS amount,MAX(updated_at) AS asOf FROM cgma_acc_budget WHERE year='2027' GROUP BY direction,name ORDER BY direction,name").all()
  ]);return {ledger2026:a.results||[],budget2027:b.results||[],source:'회계 원장 조회 자료(결산 및 예산 의결 여부 별도 확인)',asOf:new Date().toISOString()}}
 };
}
// No generic administrator fallback. Explicitly disabled until the scoped authority adapter is approved and bound.
export function cgmaDeliberationAuthority(env){
 if(env?.CGMA_DELIBERATION_ENABLED!=='true'||typeof env?.CGMA_DELIBERATION_AUTHORITY?.fetch!=='function'||!env?.DB)return null;
 const call=async(token,path)=>{const r=await env.CGMA_DELIBERATION_AUTHORITY.fetch(new Request('https://cgma-deliberation-authority.internal/'+path,{headers:{authorization:'Bearer '+token,accept:'application/json'},cache:'no-store'}));if(r.status===401)return null;if(!r.ok)throw new Error('AUTHORITY_UNAVAILABLE');return r.json()};
 return {resolveContext:token=>call(token,'context'),resolveRoster:token=>call(token,'roster')};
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
function emptyPlan(){return {open:false,deadline:'',note:'',projects:CGMA_PROJECTS.map(project=>({project,goal:projectNames[project],activities:'',owner:'',partner:'',metric:'',risk:'',followup:'',reason:'',decision:'draft',progress:'not-started',unitCost:0,quantity:0,amount:0,fund:'own',start:'',end:''}))}}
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
  const kind=sub==='/feedback'||sub==='/summary'?'feedback':sub==='/references'||sub.startsWith('/simulation/')?'budget':sub==='/plan'||sub==='/summary-publish'?'plan':'';
  if(!kind)return json({error:'NOT_FOUND'},404);if(!perms[kind])return json({error:'FORBIDDEN'},403);
  const permittedAgain=async()=>{const a=await authority.resolveContext(token);return a?.personId===person&&deliberationPermissions(a)[kind]};
  const save=async(k,o,b,v)=>{if(!await permittedAgain())return json({error:'FORBIDDEN'},403);const record=await store.save(k,o,b.revision,v,person,now());return record?json({record}):json({error:'REVISION_CONFLICT_OR_CLOSED'},409)};
  if(sub==='/feedback'){
   const plan=(await store.get('plan','chair'))?.value,open=surveyOpen(plan,now());
   if(request.method==='GET')return json({record:await store.get('feedback',person),open,deadline:plan?.deadline||'',projects:projectNames,summary:await store.get('summary','approved')});
   if(!open)return json({error:'SURVEY_CLOSED'},409);
   const b=await readBody(request),v=normalizeDeliberationFeedback(b.value);if(!v.projects.length&&!v.comment)return json({error:'EMPTY_FEEDBACK'},400);
   return save('feedback',person,b,v);
  }
  if(sub==='/summary')return request.method==='GET'?json({record:await store.get('summary','approved')}):json({error:'METHOD_NOT_ALLOWED'},405);
  if(sub==='/references')return request.method==='GET'?json(await store.references()):json({error:'METHOD_NOT_ALLOWED'},405);
  if(sub.startsWith('/simulation/')){
   const s=sub.slice('/simulation/'.length);if(!SCENARIOS.includes(s))return json({error:'NOT_FOUND'},404);
   const key=person+':'+s;if(request.method==='GET')return json({record:await store.get('simulation',key)});
   const b=await readBody(request),result=calculateDeliberationBudget(b.value);
   const input=Object.fromEntries(['existingMembers','newMembers','annualFee','joiningFee','paymentRate','carry','confirmedSponsorship','otherConfirmed','restrictedGrant'].map(k=>[k,b.value[k]]));
   input.expenses=b.value.expenses.map(e=>({id:e.id,fund:e.fund,category:e.category,amount:e.amount}));
   return save('simulation',key,b,{input,result});
  }
  const roster=validRoster(await authority.resolveRoster(token)),ids=new Set(roster.personIds);
  const responses=(await store.feedbackRows()).filter(r=>ids.has(r.personId)),stats=summarizeDeliberation(roster.personIds,responses);
  if(sub==='/plan'&&request.method==='GET')return json({record:await store.get('plan','chair'),defaultPlan:emptyPlan(),stats,rosterAsOf:roster.asOf,responses,summary:await store.get('summary','approved')});
  if(request.method!=='PUT')return json({error:'METHOD_NOT_ALLOWED'},405);
  const b=await readBody(request);
  if(sub==='/summary-publish'){
   if(stats.responded<5)return json({error:'INSUFFICIENT_RESPONSES'},409);
   // Only aggregate participation, never raw feedback or small project cells.
   return save('summary','approved',b,{eligible:stats.eligible,responded:stats.responded,unanswered:stats.unanswered,responseRate:stats.responseRate,rosterAsOf:roster.asOf});
  }
  return save('plan','chair',b,normalizePlan(b.value));
 }catch(e){const invalid=e instanceof TypeError||e instanceof RangeError||e instanceof SyntaxError;return json({error:invalid?'INVALID_INPUT':'SERVICE_UNAVAILABLE'},invalid?400:503)}
}
