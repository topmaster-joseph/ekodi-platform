// EKODI scoped browser execution: isolated synthetic lane ONLY.
// This is not a production permission issuer or an alternate login/release path.
// Existing native read-only worker and attended operator policy remain unchanged.
import {verify,createHash} from 'node:crypto';
const sha=v=>createHash('sha256').update(v).digest('hex');
const reject=code=>{throw new Error(code)};
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{8,100}$/.test(v);
const bounded=(v,n)=>typeof v==='string'&&v.length>0&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
const keys=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const pathOk=p=>typeof p==='string'&&/^\/[a-zA-Z0-9_/-]{0,200}$/.test(p)&&!p.startsWith('//')&&!p.includes('//');
const selectorOk=s=>bounded(s,100)&&/^#[A-Za-z][A-Za-z0-9_-]*$/.test(s);
const valueOk=v=>typeof v==='string'&&v.length<=1000&&!/[\x00-\x1f\x7f]/.test(v);
const actionTypes=new Set(['click','fill','select','check','uncheck','press','assertText','goto','upload','download']);
const methodTypes=new Set(['GET','HEAD','POST','PUT','PATCH','DELETE']);
export function validateSyntheticBrowserPlan(plan){
 if(!keys(plan,['version','mode','taskId','nonce','origin','startPath','issuedAt','expiresAt','actions','requests'])||plan.version!==1||plan.mode!=='isolated-synthetic'||!id(plan.taskId)||!id(plan.nonce))reject('BROWSER_PLAN_INVALID');
 if(typeof plan.origin!=='string'||!/^http:\/\/127\.0\.0\.1:[1-9][0-9]{3,4}$/.test(plan.origin))reject('BROWSER_SYNTHETIC_ORIGIN_REQUIRED');
 const parsed=new URL(plan.origin);
 if(parsed.origin!==plan.origin||Number(parsed.port)>65535)reject('BROWSER_SYNTHETIC_ORIGIN_REQUIRED');
 if(!pathOk(plan.startPath)||!Array.isArray(plan.actions)||plan.actions.length<1||plan.actions.length>30||!Array.isArray(plan.requests)||plan.requests.length<1||plan.requests.length>20)reject('BROWSER_BUDGET_INVALID');
 for(const a of plan.actions){
  if(!a||!actionTypes.has(a.type))reject('BROWSER_ACTION_INVALID');
  if(a.type==='goto'){if(!keys(a,['type','path'])||!pathOk(a.path))reject('BROWSER_PATH_INVALID');continue}
  if(!selectorOk(a.selector))reject('BROWSER_SELECTOR_INVALID');
  if(a.type==='upload'||a.type==='download'){if(!keys(a,['type','selector','fileId','fileSha256','fileName','mimeType','size'])||!id(a.fileId)||!/^[a-f0-9]{64}$/.test(a.fileSha256||'')||!bounded(a.fileName,80)||!/^synthetic-[A-Za-z0-9_-]+\.txt$/.test(a.fileName)||a.mimeType!=='text/plain'||!Number.isSafeInteger(a.size)||a.size<1||a.size>65536)reject('BROWSER_FILE_SCOPE_INVALID')}
  else if(a.type==='fill'||a.type==='select'){if(!keys(a,['type','selector','value'])||!valueOk(a.value))reject('BROWSER_VALUE_INVALID')}
  else if(a.type==='press'){if(!keys(a,['type','selector','key'])||!['Enter','Tab','Escape','Space','ArrowDown','ArrowUp'].includes(a.key))reject('BROWSER_KEY_INVALID')}
  else if(a.type==='assertText'){if(!keys(a,['type','selector','text'])||!bounded(a.text,300))reject('BROWSER_ASSERT_INVALID')}
  else if(!keys(a,['type','selector']))reject('BROWSER_ACTION_INVALID');
 }
 if(plan.actions.filter(a=>a.type==='download').length>1)reject('BROWSER_DOWNLOAD_BUDGET_INVALID');
 if(!plan.actions.some(a=>a.type==='assertText'))reject('BROWSER_RESULT_ASSERT_REQUIRED');
 const seen=new Set();
 for(const r of plan.requests){
  if(!keys(r,['method','path','bodySha256','maxCalls'])||!methodTypes.has(r.method)||!pathOk(r.path)||!Number.isInteger(r.maxCalls)||r.maxCalls<1||r.maxCalls>10)reject('BROWSER_REQUEST_SCOPE_INVALID');
  const read=['GET','HEAD'].includes(r.method);
  if(read?r.bodySha256!==undefined:!(/^[a-f0-9]{64}$/.test(r.bodySha256||'')))reject('BROWSER_BODY_SCOPE_INVALID');
  const k=r.method+' '+r.path;if(seen.has(k))reject('BROWSER_DUPLICATE_SCOPE');seen.add(k);
 }
 if(!seen.has('GET '+plan.startPath))reject('BROWSER_START_SCOPE_REQUIRED');
 return plan;
}
export async function authorizeSyntheticBrowserPlan({payload,signature},{trustedPublicKey,consumeNonce,clock=()=>Date.now()}={}){
 if(typeof payload!=='string'||Buffer.byteLength(payload)>65536||typeof signature!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(signature)||!trustedPublicKey||typeof consumeNonce!=='function')reject('BROWSER_GRANT_REQUIRED');
 let valid=false;
 try{valid=verify(null,Buffer.from(payload),trustedPublicKey,Buffer.from(signature,'base64url'))}catch{}
 if(!valid)reject('BROWSER_GRANT_SIGNATURE_INVALID');
 let p;try{p=JSON.parse(payload)}catch{reject('BROWSER_PLAN_INVALID')}
 validateSyntheticBrowserPlan(p);
 const now=clock();
 if(!Number.isSafeInteger(p.issuedAt)||!Number.isSafeInteger(p.expiresAt)||p.issuedAt>now||p.expiresAt<=now||p.expiresAt-p.issuedAt>300000)reject('BROWSER_GRANT_EXPIRED');
 // Issuer/nonce ledger supplied by trusted host, never a caller-controlled plan field.
 if(await consumeNonce({taskId:p.taskId,nonce:p.nonce,expiresAt:p.expiresAt,planHash:sha(payload)})!==true)reject('BROWSER_GRANT_REPLAY_OR_UNAVAILABLE');
 return p;
}
export function createSyntheticRequestGate(plan,clock=()=>Date.now()){
 validateSyntheticBrowserPlan(plan);
 const usage=new Map();
 return (method,rawUrl,body)=>{
  if(clock()>=plan.expiresAt)return false;
  let u;try{u=new URL(rawUrl)}catch{return false}
  if(u.origin!==plan.origin||u.username||u.password||u.search||u.hash)return false;
  const key=method+' '+u.pathname,r=plan.requests.find(x=>x.method===method&&x.path===u.pathname);
  if(!r||(!['GET','HEAD'].includes(method)&&sha(body??Buffer.alloc(0))!==r.bodySha256))return false;
  const count=usage.get(key)||0;if(count>=r.maxCalls)return false;
  usage.set(key,count+1);return true;
 };
}
export async function executeSyntheticBrowserPlan(envelope,authority){
 const plan=await authorizeSyntheticBrowserPlan(envelope,authority);
 const clock=authority.clock||(()=>Date.now());
 const permit=createSyntheticRequestGate(plan,clock);
 const {chromium}=await import('playwright');
 const browser=await chromium.launch({headless:true});
 let context,blocked=0,completed=0,mutations=0,downloadWindow=false,downloadCount=0,verifiedDownloads=0;
 let pendingDownload=null;
 try{
  context=await browser.newContext({acceptDownloads:plan.actions.some(a=>a.type==='download'),serviceWorkers:'block',viewport:{width:390,height:844}});
  // No external network, personal browser profiles, persistent sessions, or credential inputs.
  await context.route('**/*',async route=>{
   const req=route.request(),method=req.method();
   if(!permit(method,req.url(),req.postDataBuffer())){blocked++;return route.abort('blockedbyclient')}
   // fetch with maxRedirects=0 prevents redirect bypass of the scoped request gate.
   try{
    const response=await route.fetch({maxRedirects:0,timeout:Math.max(1,Math.min(10000,plan.expiresAt-clock()))});
    if(response.status()>=300&&response.status()<400){blocked++;return route.abort('blockedbyclient')}
    if(!['GET','HEAD'].includes(method)){if(response.status()<200||response.status()>=300){blocked++;return route.abort('blockedbyclient')}mutations++}
    return route.fulfill({response});
   }catch{blocked++;return route.abort('failed')}
  });
  if(typeof context.routeWebSocket==='function')await context.routeWebSocket('**/*',socket=>{blocked++;socket.close()});
  else reject('BROWSER_WEBSOCKET_GUARD_REQUIRED');
  const page=await context.newPage();
  page.on('download',download=>{downloadCount++;if(!downloadWindow||downloadCount!==1){blocked++;void download.cancel().catch(()=>{})}});
  context.on('page',p=>{if(p!==page){blocked++;void p.close()}});
  const timeout=()=>Math.max(1,Math.min(10000,plan.expiresAt-clock()));
  const active=()=>{if(clock()>=plan.expiresAt)reject('BROWSER_GRANT_EXPIRED');if(blocked)reject('BROWSER_SCOPE_VIOLATION')};
  const go=async p=>{const response=await page.goto(plan.origin+p,{waitUntil:'domcontentloaded',timeout:timeout()});if(!response?.ok())reject('BROWSER_NAVIGATION_FAILED')};
  await go(plan.startPath);
  for(const a of plan.actions){
   active();
   if(a.type==='goto')await go(a.path);
   else{
    const target=page.locator(a.selector);
    if(await target.count()!==1)reject('BROWSER_CONTROL_NOT_UNIQUE');
    const opts={timeout:timeout()};
    if(a.type==='click')await target.click(opts);
    if(a.type==='fill'){
     const type=(await target.getAttribute('type')||'').toLowerCase();
     if(['password','file','hidden'].includes(type)||/password|token|secret|otp|credential/i.test(a.selector))reject('BROWSER_CREDENTIAL_FIELD_FORBIDDEN');
     await target.fill(a.value,opts);
    }
    if(a.type==='upload'){
     if((await target.getAttribute('type')||'').toLowerCase()!=='file'||typeof authority.resolveSyntheticFile!=='function')reject('BROWSER_FILE_RESOLVER_REQUIRED');
     const supplied=await authority.resolveSyntheticFile(a.fileId);
     if(!Buffer.isBuffer(supplied)||supplied.length!==a.size||sha(supplied)!==a.fileSha256)reject('BROWSER_FILE_INTEGRITY_FAILED');
     // Copy only authorized bounded bytes; never pass an arbitrary file path to Chromium.
     await target.setInputFiles({name:a.fileName,mimeType:a.mimeType,buffer:Buffer.from(supplied)},opts);
    }
    if(a.type==='download'){
     if(typeof authority.acceptSyntheticFile!=='function')reject('BROWSER_FILE_SINK_REQUIRED');
     downloadWindow=true;
     try{
      const event=page.waitForEvent('download',{timeout:timeout()});
      [pendingDownload]=await Promise.all([event,target.click(opts)]);
      const source=new URL(pendingDownload.url());
      if(source.origin!==plan.origin||source.search||source.hash||!plan.requests.some(r=>r.method==='GET'&&r.path===source.pathname)||pendingDownload.suggestedFilename()!==a.fileName)reject('BROWSER_DOWNLOAD_SCOPE_INVALID');
      const stream=await pendingDownload.createReadStream();
      const chunks=[];let total=0;
      for await(const chunk of stream){total+=chunk.length;if(total>a.size){stream.destroy();reject('BROWSER_DOWNLOAD_SIZE_INVALID')}chunks.push(chunk)}
      const bytes=Buffer.concat(chunks);
      active();
      if(total!==a.size||sha(bytes)!==a.fileSha256)reject('BROWSER_FILE_INTEGRITY_FAILED');
      // Approved host sink; the browser task cannot select a filesystem path or return bytes.
      if(await authority.acceptSyntheticFile({fileId:a.fileId,fileName:a.fileName,mimeType:a.mimeType,bytes})!==true)reject('BROWSER_FILE_SINK_UNCONFIRMED');
      verifiedDownloads++;
     }finally{downloadWindow=false;await pendingDownload?.delete().catch(()=>{});pendingDownload=null}
    }
    if(a.type==='select')await target.selectOption(a.value,opts);
    if(a.type==='check')await target.check(opts);
    if(a.type==='uncheck')await target.uncheck(opts);
    if(a.type==='press')await target.press(a.key,opts);
    if(a.type==='assertText'){
     await target.waitFor({state:'visible',...opts});
     await target.getByText(a.text,{exact:false}).or(target.filter({hasText:a.text})).first().waitFor({state:'visible',...opts});
    }
   }
   completed++;
  }
  active();
  return {ok:true,mode:'isolated-synthetic',provider:'ekodi-owned',taskId:plan.taskId,completedActions:completed,successfulMutationResponses:mutations,verifiedDownloads,blockedRequests:blocked,productionVerified:false};
 }catch{
  // Error strings and DOM/URLs may contain field values. Return only bounded status.
  return {ok:false,mode:'isolated-synthetic',provider:'ekodi-owned',taskId:plan.taskId,completedActions:completed,successfulMutationResponses:mutations,verifiedDownloads,blockedRequests:blocked,productionVerified:false,code:'BROWSER_EXECUTION_UNVERIFIED'};
 }finally{await context?.close().catch(()=>{});await browser.close().catch(()=>{})}
}
