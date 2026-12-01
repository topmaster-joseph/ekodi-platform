import {pathToFileURL} from 'node:url';
export const DESIGN_READY_URL='https://ekodi.kr/homepage/designs?field=food&plan=S4&design=food-500';
// Space and Core promote independently. Wait read-only before launching Chromium.
// Never retry quota/access denials or substitute a generic 200 page for the design.
export async function waitForDesign({fetchImpl=fetch,wait=ms=>new Promise(r=>setTimeout(r,ms)),now=Date.now,attempts=20,intervalMs=15000,budgetMs=300000}={}){
 const started=now();let last='not_requested';
 for(let n=1;n<=Math.max(1,Math.min(20,attempts));n++){
  if(now()-started>=Math.min(300000,budgetMs))break;
  try{
   const r=await fetchImpl(DESIGN_READY_URL,{headers:{'cache-control':'no-cache','user-agent':'EKODI-Homepage-Design-Readiness/1.0'},redirect:'error',signal:AbortSignal.timeout(10000)});
   const html=await r.text();
   if(r.status===429||/(?:Error\s*(?:code\s*)?[: ]?\s*1027|Error\s*1015|cloudflare.{0,50}quota)/i.test(html))throw Object.assign(new Error('Quota observed; verification stopped.'),{code:'DESIGN_READY_QUOTA'});
   if([400,401,403].includes(r.status))throw Object.assign(new Error('Readiness access denied; no retry or auth workaround.'),{code:'DESIGN_READY_ACCESS'});
   if(r.status===200&&html.includes('<section class="dm"')&&html.includes('href="/homepage?design=food-500'))return {ok:true,url:DESIGN_READY_URL,attempt:n,status:200};
   last=r.status===200?'expected_design_missing':'http_'+r.status;
   if(r.status!==200&&r.status!==404&&r.status<500)break;
  }catch(e){if(['DESIGN_READY_QUOTA','DESIGN_READY_ACCESS'].includes(e.code))throw e;last=e.name==='TimeoutError'?'request_timeout':'network_unavailable';}
  if(n>=attempts||n>=20||now()-started+intervalMs>=Math.min(300000,budgetMs))break;
  await wait(Math.max(0,Math.min(15000,intervalMs)));
 }
 throw Object.assign(new Error('Design route did not become ready within its bounded window ('+last+').'),{code:'DESIGN_NOT_READY'});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{console.log(JSON.stringify(await waitForDesign()));}catch(e){console.error(JSON.stringify({ok:false,code:e.code||'DESIGN_READINESS_FAILED',message:e.message}));process.exitCode=1;}}
