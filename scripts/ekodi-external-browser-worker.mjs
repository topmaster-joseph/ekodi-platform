// EKODI-BROWSER-WORKER-EXTERNAL-001
// EKODI-owned, isolated, read-only browser lane for ANY public HTTPS website.
// The canonical EKODI-BROWSER-WORKER-001 (ekodi.kr only) is intentionally untouched.
//
// Security layers (all enforced, none optional):
//  1. URL gate: https only, port 443 only, no userinfo, no IP-literal hosts,
//     no local/internal hostnames.
//  2. DNS gate: every request host is resolved and refused when ANY address is
//     private, loopback, link-local, CGNAT, metadata, multicast or reserved.
//  3. Connected-address gate: the IP Chromium actually connected to
//     (response.serverAddr) is re-checked, closing the DNS-rebinding gap.
//  4. Read-only: only GET/HEAD/OPTIONS leave the browser; no text input,
//     no credential entry, no raw JavaScript, WebSockets blocked.
//  5. Isolation: ephemeral context, downloads denied, service workers blocked,
//     no permissions, popups closed, no EKODI credentials attached.
//  6. Evidence: password fields masked in screenshots; receipt URLs reduced to
//     origin+path with secrets/PII redacted; no page body text in the receipt.
//  7. Licensed images: saveLicensedImage stores image bytes only from the
//     Pexels/Unsplash image CDNs, GET with no redirects, MIME + size checked,
//     with the licence and public source page written next to the file.
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import dns from 'node:dns/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { sanitizeNativeBrowserReceipt, sanitizeNativeBrowserFailure } from './ekodi-background-browser-worker.mjs';

export const POLICY_ID='EKODI-BROWSER-WORKER-EXTERNAL-001';
const ACTIONS=new Set(['goto','click','press','waitFor','assertText','snapshot','screenshot','probe','assertRedirect','assertGone','saveLicensedImage']);
// saveLicensedImage (2026-12-06, owner request, issue #11160): GET-only capture of a single
// image from a free-licence stock host into the task artifacts, with licence + source recorded.
// Only these hosts, only these licences, only image bytes, size-capped. Never executes anything.
export const LICENSED_IMAGE_HOSTS=Object.freeze({'images.pexels.com':'pexels-license','images.unsplash.com':'unsplash-license'});
const LICENSED_IMAGE_TYPES=new Set(['image/jpeg','image/png','image/webp']);
const LICENSED_IMAGE_MAX_BYTES=8*1024*1024;
const LICENSED_IMAGE_MAX_PER_TASK=12;
// probe/assertRedirect/assertGone: read-only address lifecycle evidence (legacy-address retirement proof).
const REDIRECT_STATUSES=new Set([301,308]);
const GONE_CODES=new Set(['BROWSER_DNS_FAILED','BROWSER_NAVIGATION_FAILED']);
const SAFE_KEYS=new Set(['Enter','Tab','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown','Space']);
const DENIED_SUFFIXES=['localhost','local','internal','intranet','lan','home.arpa','corp'];
const READ_METHODS=new Set(['GET','HEAD','OPTIONS']);
const PROFILE=Object.freeze({
  'mobile-portrait':{width:390,height:844,isMobile:true,hasTouch:true},
  tablet:{width:768,height:1024,isMobile:false,hasTouch:true},
  desktop:{width:1440,height:900,isMobile:false,hasTouch:false},
});
const LIMITS=Object.freeze({maxActions:20,maxNavigations:8,maxDistinctHosts:12,maxTaskMs:120000});

const clean=(v,max=300)=>String(v??'').trim().slice(0,max);
const now=()=>new Date().toISOString();
function fail(code,message){const e=new Error(message||code);e.code=code;throw e;}

function ipv4ToInt(ip){return ip.split('.').reduce((a,o)=>(a*256)+Number(o),0);}
const V4_BLOCKS=[
  ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],
  ['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],
  ['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4],
].map(([base,bits])=>[ipv4ToInt(base),bits]);

/** True when an IP literal must never be reached by the external lane. */
export function isForbiddenAddress(raw){
  let ip=String(raw??'').trim().replace(/^\[|\]$/g,'').split('%')[0].toLowerCase();
  const kind=net.isIP(ip);
  if(!kind) return true; // unknown → fail closed
  if(kind===4){
    const n=ipv4ToInt(ip);
    return V4_BLOCKS.some(([base,bits])=>{const size=2**(32-bits);return n>=base&&n<base+size;});
  }
  if(ip==='::'||ip==='::1') return true;
  const mapped=ip.match(/^(?:::ffff:|64:ff9b::|::)(\d+\.\d+\.\d+\.\d+)$/);
  if(mapped) return isForbiddenAddress(mapped[1]);
  const hexMapped=ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if(hexMapped){
    const a=parseInt(hexMapped[1],16),b=parseInt(hexMapped[2],16);
    return isForbiddenAddress(`${a>>8}.${a&255}.${b>>8}.${b&255}`);
  }
  const first=parseInt(ip.split(':')[0]||'0',16);
  if((first&0xfe00)===0xfc00) return true;  // fc00::/7 unique local
  if((first&0xffc0)===0xfe80) return true;  // fe80::/10 link local
  if((first&0xffc0)===0xfec0) return true;  // fec0::/10 site local (deprecated)
  if((first&0xff00)===0xff00) return true;  // ff00::/8 multicast
  if(ip.startsWith('2001:db8:')||ip.startsWith('2001:db8::')) return true; // documentation
  if(ip.startsWith('100::')) return true;   // discard prefix
  return false;
}

/** Static URL gate (no network). Returns a reason code or null when allowed. */
export function externalUrlViolation(raw){
  let u;
  try{u=new URL(String(raw??''));}catch{return 'BROWSER_URL_INVALID';}
  if(u.protocol!=='https:') return 'BROWSER_SCHEME_FORBIDDEN';
  if(u.username||u.password) return 'BROWSER_USERINFO_FORBIDDEN';
  if(u.port&&u.port!=='443') return 'BROWSER_PORT_FORBIDDEN';
  const host=u.hostname.replace(/\.$/,'').toLowerCase();
  if(!host) return 'BROWSER_URL_INVALID';
  if(net.isIP(host.replace(/^\[|\]$/g,''))) return 'BROWSER_IP_LITERAL_FORBIDDEN';
  if(!host.includes('.')) return 'BROWSER_HOST_FORBIDDEN';
  if(DENIED_SUFFIXES.some(s=>host===s||host.endsWith('.'+s))) return 'BROWSER_HOST_FORBIDDEN';
  return null;
}

/** DNS gate: every resolved address must be public. Fails closed on errors. */
export async function resolvePublicHost(host,lookup=dns.lookup){
  let rows;
  try{rows=await lookup(host,{all:true,verbatim:true});}catch{return {ok:false,code:'BROWSER_DNS_FAILED'};}
  if(!Array.isArray(rows)||!rows.length) return {ok:false,code:'BROWSER_DNS_FAILED'};
  if(rows.some(r=>isForbiddenAddress(r.address))) return {ok:false,code:'BROWSER_PRIVATE_NETWORK_FORBIDDEN'};
  return {ok:true};
}

export function normalizeExternalTask(raw={}){
  const deviceProfile=clean(raw.deviceProfile,40)||'desktop';
  if(!PROFILE[deviceProfile]) fail('BROWSER_DEVICE_PROFILE_INVALID','Unsupported device profile');
  const url=clean(raw.url,1200);
  const startCode=externalUrlViolation(url);
  if(startCode) fail(startCode,'Start URL rejected by external browser policy');
  const actions=Array.isArray(raw.actions)?raw.actions:[];
  if(actions.length>LIMITS.maxActions) fail('BROWSER_TOO_MANY_ACTIONS','Too many browser actions');
  let navigations=1,images=0;
  const normalized=actions.map((item,i)=>{
    const type=clean(item?.type,40);
    if(type==='fill'||type==='type') fail('BROWSER_TEXT_INPUT_FORBIDDEN','External lane never types text or credentials');
    if(!ACTIONS.has(type)) fail('BROWSER_ACTION_INVALID',`Unsupported browser action at ${i}`);
    const sel=()=>{const v=clean(item.selector,300);if(!v)fail('BROWSER_SELECTOR_REQUIRED','Selector is required');return v;};
    if(type==='goto'){
      const target=clean(item.url,1200);
      const code=externalUrlViolation(target);
      if(code) fail(code,`goto URL rejected at ${i}`);
      if(++navigations>LIMITS.maxNavigations) fail('BROWSER_TOO_MANY_NAVIGATIONS','Too many navigations');
      return {type,url:target};
    }
    if(type==='probe'||type==='assertGone'||type==='assertRedirect'){
      const target=clean(item.url,1200);
      const code=externalUrlViolation(target);
      if(code) fail(code,`${type} URL rejected at ${i}`);
      if(++navigations>LIMITS.maxNavigations) fail('BROWSER_TOO_MANY_NAVIGATIONS','Too many navigations');
      if(type!=='assertRedirect') return {type,url:target};
      const to=clean(item.to,1200);
      if(!to) fail('BROWSER_REDIRECT_TARGET_REQUIRED',`assertRedirect needs a canonical target at ${i}`);
      const toCode=externalUrlViolation(to);
      if(toCode) fail(toCode,`assertRedirect target rejected at ${i}`);
      return {type,url:target,to};
    }
    if(type==='saveLicensedImage'){
      const target=clean(item.url,1200);
      const code=externalUrlViolation(target);
      if(code) fail(code,`saveLicensedImage URL rejected at ${i}`);
      const host=new URL(target).hostname.toLowerCase();
      const licence=LICENSED_IMAGE_HOSTS[host];
      if(!licence) fail('BROWSER_IMAGE_HOST_NOT_LICENSED',`saveLicensedImage host not in licensed stock allowlist at ${i}`);
      if(clean(item.license,40)!==licence) fail('BROWSER_IMAGE_LICENSE_MISMATCH',`saveLicensedImage licence must be ${licence} at ${i}`);
      const sourcePage=clean(item.sourcePage,1200);
      if(!sourcePage||externalUrlViolation(sourcePage)) fail('BROWSER_IMAGE_SOURCE_REQUIRED',`saveLicensedImage needs the public source page at ${i}`);
      if(++images>LICENSED_IMAGE_MAX_PER_TASK) fail('BROWSER_TOO_MANY_IMAGES','Too many licensed images in one task');
      if(++navigations>LIMITS.maxNavigations*3) fail('BROWSER_TOO_MANY_NAVIGATIONS','Too many navigations');
      return {type,url:target,license:licence,sourcePage,name:clean(item.name,60).replace(/[^a-z0-9-]/g,'')||`image-${i+1}`};
    }
    if(type==='click') return {type,selector:sel(),optional:item.optional===true};
    if(type==='press'){
      const key=clean(item.key,40);
      if(!SAFE_KEYS.has(key)) fail('BROWSER_KEY_INVALID','Unsupported key');
      return {type,selector:sel(),key};
    }
    if(type==='waitFor') return {type,selector:sel(),optional:item.optional===true,timeoutMs:Math.min(Math.max(Number(item.timeoutMs)||5000,100),20000)};
    if(type==='assertText'){const text=String(item.text??'').slice(0,300);if(!text)fail('BROWSER_ASSERT_TEXT_REQUIRED','assertText requires text');return {type,text};}
    if(type==='screenshot') return {type,name:clean(item.name,80).replace(/[^a-zA-Z0-9._-]/g,'_')||`shot-${i+1}`,fullPage:item.fullPage===true};
    return {type};
  });
  return {
    taskId:clean(raw.taskId,120).replace(/[^a-zA-Z0-9._-]/g,'_')||`external-${Date.now()}`,
    url,deviceProfile,actions:normalized,
    timeoutMs:Math.min(Math.max(Number(raw.timeoutMs)||60000,5000),LIMITS.maxTaskMs),
  };
}

/** Failure receipt that keeps the evidence gathered before the failing step (sanitized). */
export function sanitizeExternalFailure(error){
  const base=sanitizeNativeBrowserFailure(error);
  if(!Array.isArray(error?.partialResults)) return base;
  return sanitizeNativeBrowserReceipt({...base,policyId:POLICY_ID,results:error.partialResults,
    screenshots:error.partialScreenshots||[],blocked:error.blocked||[]});
}

export async function runExternalTask(rawTask,options={}){
  const task=normalizeExternalTask(rawTask);
  const lookup=options.lookup||dns.lookup;
  const artifactRoot=path.resolve(options.artifactRoot||process.env.EKODI_BROWSER_ARTIFACT_DIR||'artifacts/external-browser-worker');
  const taskDir=path.join(artifactRoot,task.taskId);
  await fs.mkdir(taskDir,{recursive:true});
  const {chromium}=await import('playwright');
  const browser=await chromium.launch({headless:true});
  const device=PROFILE[task.deviceProfile];
  const context=await browser.newContext({
    viewport:{width:device.width,height:device.height},isMobile:device.isMobile,hasTouch:device.hasTouch,
    acceptDownloads:false,serviceWorkers:'block',permissions:[],locale:'ko-KR',timezoneId:'Asia/Seoul',
  });
  const hostVerdicts=new Map();
  const blocked=[];
  let violation=null;
  const checkHost=async host=>{
    if(!hostVerdicts.has(host)){
      if(hostVerdicts.size>=LIMITS.maxDistinctHosts) return {ok:false,code:'BROWSER_TOO_MANY_HOSTS'};
      hostVerdicts.set(host,resolvePublicHost(host,lookup));
    }
    return hostVerdicts.get(host);
  };
  if(typeof context.routeWebSocket==='function')
    await context.routeWebSocket(/.*/,ws=>{blocked.push({code:'BROWSER_WEBSOCKET_FORBIDDEN'});ws.close().catch(()=>{});});
  await context.route('**/*',async route=>{
    const req=route.request();
    const rawUrl=req.url();
    if(/^(data|blob):/i.test(rawUrl)) return route.continue();
    if(violation) return route.abort('blockedbyclient');
    const code=externalUrlViolation(rawUrl);
    if(code){blocked.push({code});return route.abort('blockedbyclient');}
    if(!READ_METHODS.has(req.method().toUpperCase())){blocked.push({code:'BROWSER_MUTATION_FORBIDDEN',method:req.method()});return route.abort('blockedbyclient');}
    const verdict=await checkHost(new URL(rawUrl).hostname.toLowerCase());
    if(!verdict.ok){
      blocked.push({code:verdict.code});
      if(req.isNavigationRequest()) violation=verdict.code;
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  const page=await context.newPage();
  // Popups are closed; the owned page itself must never be closed by this guard.
  context.on('page',opened=>{if(opened!==page)opened.close().catch(()=>{});});
  const consoleErrors=[],httpErrors=[];
  page.on('console',m=>{if(m.type()==='error'&&consoleErrors.length<20)consoleErrors.push(clean(m.text(),300));});
  page.on('response',async res=>{
    if(res.status()>=400&&httpErrors.length<30)httpErrors.push({url:res.url(),status:res.status()});
    try{const addr=await res.serverAddr();if(addr&&isForbiddenAddress(addr.ipAddress)){violation='BROWSER_PRIVATE_NETWORK_FORBIDDEN';blocked.push({code:violation,stage:'connected-address'});}}catch{}
  });
  const deadline=Date.now()+task.timeoutMs;
  const remaining=()=>Math.max(100,deadline-Date.now());
  const guard=()=>{
    if(violation) fail(violation,'External browser policy violation; task stopped');
    if(Date.now()>=deadline) fail('BROWSER_TASK_TIMEOUT','Browser task timed out');
    const current=page.url();
    const code=externalUrlViolation(current);
    if(current!=='about:blank'&&!current.startsWith('chrome-error://')&&code) fail(code,'Page left the allowed public HTTPS space');
  };
  const results=[],screenshots=[];
  const goto=async url=>{
    const res=await page.goto(url,{waitUntil:'domcontentloaded',timeout:Math.min(30000,remaining())});
    await page.waitForLoadState('networkidle',{timeout:Math.min(5000,remaining())}).catch(()=>{});
    guard();
    return {url:page.url(),status:res?.status()??null};
  };
  // Read-only address probe: DNS verdict, HTTP status, final URL and the redirect hops.
  // Never throws for an unreachable address, so retired addresses can be proven gone.
  const probe=async url=>{
    const host=new URL(url).hostname.toLowerCase();
    const verdict=await resolvePublicHost(host,lookup);
    if(!verdict.ok) return {url,reachable:false,code:verdict.code};
    const blockedBefore=blocked.length;
    const blockedHop=()=>blocked.slice(blockedBefore).map(b=>b.code).find(Boolean);
    try{
      const res=await page.goto(url,{waitUntil:'domcontentloaded',timeout:Math.min(30000,remaining())});
      await page.waitForLoadState('networkidle',{timeout:Math.min(3000,remaining())}).catch(()=>{});
      const redirectChain=[];
      for(let req=res?.request()?.redirectedFrom();req;req=req.redirectedFrom()){
        const hop=await req.response().catch(()=>null);
        redirectChain.unshift({url:req.url(),status:hop?.status()??null});
      }
      const finalUrl=page.url();
      if(externalUrlViolation(finalUrl)){
        await page.goto('about:blank').catch(()=>{});
        return {url,reachable:false,code:'BROWSER_REDIRECT_LEFT_HTTPS',blockedHop:blockedHop()||null,status:res?.status()??null,redirectChain};
      }
      return {url,reachable:true,status:res?.status()??null,finalUrl,redirectChain};
    }catch(e){
      if(violation) throw e;
      const hop=blockedHop();
      await page.goto('about:blank').catch(()=>{});
      if(hop) return {url,reachable:false,code:'BROWSER_REDIRECT_BLOCKED',blockedHop:hop,error:clean(e?.message,160)};
      return {url,reachable:false,code:'BROWSER_NAVIGATION_FAILED',error:clean(e?.message,160)};
    }
  };
  const startedAt=now();
  try{
    results.push({type:'initial-goto',...(await goto(task.url))});
    for(let i=0;i<task.actions.length;i++){
      guard();
      const a=task.actions[i];
      if(a.type==='goto'){results.push({type:'goto',...(await goto(a.url))});continue;}
      if(a.type==='probe'){results.push({type:'probe',...(await probe(a.url))});guard();continue;}
      if(a.type==='assertRedirect'){
        const p=await probe(a.url);guard();
        const first=p.redirectChain?.[0];
        const ok=p.reachable&&p.status===200&&String(p.finalUrl||'').startsWith(a.to)&&first&&REDIRECT_STATUSES.has(first.status);
        results.push({type:'assertRedirect',to:a.to,matched:Boolean(ok),...p});
        if(!ok) fail('BROWSER_ASSERT_REDIRECT_FAILED',`Expected permanent redirect to canonical; got ${p.reachable?`HTTP ${p.status} first-hop ${first?.status??'none'}`:p.code}`);
        continue;
      }
      if(a.type==='assertGone'){
        const p=await probe(a.url);guard();
        const gone=p.reachable?Number(p.status)>=400:GONE_CODES.has(p.code);
        results.push({type:'assertGone',gone,...p});
        if(!gone) fail('BROWSER_ASSERT_GONE_FAILED',`Retired address still answers ${p.reachable?`HTTP ${p.status}`:p.code}`);
        continue;
      }
      if(a.type==='saveLicensedImage'){
        const host=new URL(a.url).hostname.toLowerCase();
        const verdict=await resolvePublicHost(host,lookup);
        if(!verdict.ok) fail(verdict.code,'Licensed image host failed the DNS gate');
        const res=await page.request.get(a.url,{maxRedirects:0,timeout:Math.min(30000,remaining()),failOnStatusCode:false});
        const type=String(res.headers()['content-type']||'').split(';')[0].trim().toLowerCase();
        if(res.status()!==200) fail('BROWSER_IMAGE_HTTP_STATUS',`Licensed image answered HTTP ${res.status()}`);
        if(!LICENSED_IMAGE_TYPES.has(type)) fail('BROWSER_IMAGE_TYPE_REJECTED','Response is not a jpeg/png/webp image');
        const body=await res.body();
        if(body.length>LICENSED_IMAGE_MAX_BYTES) fail('BROWSER_IMAGE_TOO_LARGE','Licensed image exceeds 8MB');
        const ext=type==='image/png'?'png':type==='image/webp'?'webp':'jpg';
        const file=`image-${a.name}.${ext}`;
        await fs.writeFile(path.join(taskDir,file),body);
        await fs.writeFile(path.join(taskDir,`image-${a.name}.license.json`),JSON.stringify({file,license:a.license,sourcePage:a.sourcePage,imageUrl:a.url,bytes:body.length,contentType:type,capturedAt:now()},null,2));
        results.push({type:'saveLicensedImage',file,license:a.license,bytes:body.length,contentType:type});
        guard();continue;
      }
      if(a.type==='click'){
        try{await page.locator(a.selector).first().click({timeout:Math.min(10000,remaining())});}
        catch(e){if(!a.optional)throw e;results.push({type:'click',selector:a.selector,skipped:true});continue;}
        await page.waitForLoadState('domcontentloaded',{timeout:Math.min(15000,remaining())}).catch(()=>{});
        await page.waitForLoadState('networkidle',{timeout:Math.min(5000,remaining())}).catch(()=>{});
        guard();results.push({type:'click',selector:a.selector,url:page.url()});continue;
      }
      if(a.type==='press'){
        await page.locator(a.selector).first().press(a.key,{timeout:Math.min(10000,remaining())});
        await page.waitForTimeout(300);guard();results.push({type:'press',selector:a.selector,key:a.key,url:page.url()});continue;
      }
      if(a.type==='waitFor'){
        try{await page.locator(a.selector).first().waitFor({state:'visible',timeout:Math.min(a.timeoutMs,remaining())});}
        catch(e){if(!a.optional)throw e;results.push({type:'waitFor',selector:a.selector,visible:false,skipped:true});continue;}
        results.push({type:'waitFor',selector:a.selector,visible:true});continue;}
      if(a.type==='assertText'){
        const body=(await page.locator('body').innerText({timeout:Math.min(10000,remaining())})).slice(0,100000);
        if(!body.includes(a.text)) fail('BROWSER_ASSERT_TEXT_FAILED','Expected text not found');
        results.push({type:'assertText',matched:true});continue;
      }
      if(a.type==='snapshot'){
        const snap=await page.evaluate(()=>({title:document.title,readyState:document.readyState,
          passwordFields:document.querySelectorAll('input[type=password]').length,
          buttons:[...document.querySelectorAll('a,button')].map(e=>(e.innerText||'').trim()).filter(Boolean).slice(0,40)}));
        results.push({type:'snapshot',url:page.url(),...snap});continue;
      }
      if(a.type==='screenshot'){
        const file=`${String(i+1).padStart(2,'0')}-${a.name}.png`;
        await page.screenshot({path:path.join(taskDir,file),fullPage:a.fullPage,
          mask:[page.locator('input[type=password]'),page.locator('input[autocomplete*="password"]')]});
        const {size}=await fs.stat(path.join(taskDir,file));
        screenshots.push({name:a.name,file,bytes:size,url:page.url()});
        results.push({type:'screenshot',file});
      }
    }
    guard();
    const report=sanitizeNativeBrowserReceipt({
      ok:true,policyId:POLICY_ID,mode:'ekodi-owned-external-readonly-browser',
      virtualizationProvider:'ekodi-background-browser-worker',virtualizationProviderType:'native',
      taskId:task.taskId,startedAt,completedAt:now(),finalUrl:page.url(),deviceProfile:task.deviceProfile,
      headless:true,ephemeralContext:true,readOnly:true,textInput:false,ekodiCredentialsAttached:false,
      hostsChecked:hostVerdicts.size,blocked:blocked.slice(0,40),results,screenshots,
      consoleErrors,httpErrors,
    });
    await fs.writeFile(path.join(taskDir,'result.json'),JSON.stringify(report,null,2));
    return report;
  }catch(e){
    if(e&&typeof e==='object'){e.partialResults=results;e.partialScreenshots=screenshots;e.blocked=blocked.slice(0,40);}
    throw e;
  }finally{
    await context.close().catch(()=>{});
    await browser.close().catch(()=>{});
  }
}

async function readTask(){
  const file=clean(process.env.EKODI_BROWSER_TASK_FILE,1000);
  if(!file) fail('BROWSER_TASK_REQUIRED','EKODI_BROWSER_TASK_FILE is required');
  const root=process.cwd();
  const resolved=path.resolve(root,file);
  if(!resolved.startsWith(root+path.sep)) fail('BROWSER_TASK_PATH_FORBIDDEN','Task file must stay inside the workspace');
  return JSON.parse(await fs.readFile(resolved,'utf8'));
}

const invoked=process.argv[1]&&path.resolve(process.argv[1])===path.resolve(fileURLToPath(import.meta.url));
if(invoked){
  Promise.resolve().then(readTask).then(t=>runExternalTask(t))
    .then(r=>console.log(JSON.stringify(r)))
    .catch(e=>{console.error(JSON.stringify(sanitizeExternalFailure(e)));process.exitCode=1;});
}
