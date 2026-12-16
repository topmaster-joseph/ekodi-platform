// EKODI Print production canary — GET only, no customer data or orders.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
export const PRINT_PATHS=Object.freeze(['/print/','/print/cards/','/print/banners/','/print/flyers/','/print/posters/','/print/stickers/','/print/booklets/']);
export const PRINT_VIEW_PATHS=Object.freeze(['/print/designs/','/print/orders/','/print/status/']);
const ORIGIN='https://ekodi.kr';
const HTML_MARKERS=['id="products"','id="editor"','id="cardHandoff"','/print/cards/','/print/studio.js','/print/studio.css'];
function inspect(path,type,body,headers,{requireIntegrated=false}={}){
  if(PRINT_PATHS.includes(path)){
    assert.match(type,/text\/html/i,path+' content-type');
    const csp=String(headers.get('content-security-policy')||'');
    const directives=csp.split(';').map(part=>part.trim()).filter(Boolean);
    for(const directive of ["default-src 'none'","script-src 'self'","style-src 'self'"]){
      assert.ok(directives.includes(directive),path+' CSP missing '+directive+'; observed: '+csp.slice(0,500));
    }
    // Edge-injected same-origin visit analytics can replace the static connect-src 'none'
    // with 'self'. An absent directive is also safe because default-src remains 'none'.
    // Fail closed for arbitrary third-party network destinations.
    const connections=directives.filter(item=>item==='connect-src'||item.startsWith('connect-src '));
    const allowed=new Set(["connect-src 'none'","connect-src 'self'","connect-src 'self' https://renzehysxirjilvdxacv.supabase.co"]);
    assert.ok(connections.every(item=>allowed.has(item)),
      path+' unexpected outbound CSP: '+csp.slice(0,500));
    assert.ok(!csp.includes("script-src 'none'"),path+' blocks editor JavaScript');
    assert.match(String(headers.get('cache-control')||''),/no-store/,path+' draft cache policy');
    for(const marker of HTML_MARKERS) assert.ok(body.includes(marker),path+' missing '+marker);
    if(path==='/print/cards/'){
      const integrated=body.includes('data-integrated-card-studio');
      if(integrated||requireIntegrated){
        for(const marker of ['data-integrated-card-studio','id="frontPreview"','id="backPreview"','id="request"','/print/cards/cards.js','/o2o-qr-vendor.js'])assert.ok(body.includes(marker),path+' missing '+marker);
        assert.ok(!body.includes('href="/ekodibiz/cards/"'),path+' still links to separate card editor');
      }else{
        // The candidate PR is not deployed yet; do not confuse a healthy old release with candidate acceptance.
        assert.ok(body.includes('id="requestQuote"')&&body.includes('/ekodibiz/cards/'),path+' missing legacy editor contract');
      }
    }else assert.ok(body.includes('id="requestQuote"'),path+' missing quote action');
    assert.match(body,/<meta name="robots" content="noindex,nofollow"/,path+' privacy');
  }else if(path==='/print/studio.js'){
    assert.match(type,/javascript/i,path+' content-type');
    for(const marker of ['createObjectURL','svgFor(',"'requestQuote'"])
      assert.ok(body.includes(marker),path+' missing '+marker);
  }else{
    assert.match(type,/css/i,path+' content-type');
    for(const marker of ['.products','@media print','@media(max-width:480px)'])
      assert.ok(body.includes(marker),path+' missing '+marker);
  }
}
export async function verifyPrintProduction({fetchImpl=fetch,log=()=>{},requireIntegrated=false}={}){
  const checked=[];
  let integratedCardStudio=false;
  let currentOrderUI=false;
  let currentPreflightUI=false;
  for(const path of [...PRINT_PATHS,'/print/studio.js','/print/studio.css']){
    let error;
    for(let attempt=0;attempt<3;attempt++){
      try{
        const response=await fetchImpl(ORIGIN+path,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(12000)});
        if(response.status>=500&&attempt<2)continue;
        assert.equal(response.status,200,path+' unexpected status '+response.status);
        const body=await response.text();
        inspect(path,response.headers.get('content-type')||'',body,response.headers,{requireIntegrated});
        if(path==='/print/cards/')integratedCardStudio=body.includes('data-integrated-card-studio');
        if(path==='/print/'){
          currentOrderUI=body.includes('<script defer src="/print/orders.js"></script>');
          currentPreflightUI=body.includes('<script defer src="/print/preflight.js"></script>');
        }
        checked.push({path,status:response.status,characters:body.length});
        log('OK '+path);
        error=null;break;
      }catch(err){
        error=err;
        if(err?.name==='AssertionError')break;
      }
    }
    if(error)throw Error('EKODI Print canary failure '+path+': '+String(error.message||error));
  }
  // During staged release the old static build may remain live. Only require
  // the new orders asset if the deployed HTML actually references it.
  if(currentOrderUI){
    const orders=await fetchImpl(ORIGIN+'/print/orders.js',{method:'GET',redirect:'manual',signal:AbortSignal.timeout(12000)});
    assert.equal(orders.status,200,'print orders.js not deployed');
    assert.match(String(orders.headers.get('content-type')||''),/javascript/i);
    const code=await orders.text();
    for(const marker of ['EKODIPrintOrders','print_requests','print_quote_acceptances','print_fulfillment_events'])
      assert.ok(code.includes(marker),'orders.js missing '+marker);
    checked.push({path:'/print/orders.js',status:200,characters:code.length});
    log('OK /print/orders.js');
  }
  if(currentPreflightUI){
    const preflight=await fetchImpl(ORIGIN+'/print/preflight.js',{method:'GET',redirect:'manual',signal:AbortSignal.timeout(12000)});
    assert.equal(preflight.status,200,'print preflight.js not deployed');
    assert.match(String(preflight.headers.get('content-type')||''),/javascript/i);
    const code=await preflight.text();
    for(const marker of ['EKODIPrintPreflight','detectedType','recommendedDpi','MAX_BYTES'])
      assert.ok(code.includes(marker),'preflight.js missing '+marker);
    checked.push({path:'/print/preflight.js',status:200,characters:code.length});
    log('OK /print/preflight.js');
  }
  // Workspace paths: tolerated as 404 only while the release that adds them is not live.
  let workspaceViews=0;
  for(const path of PRINT_VIEW_PATHS){
    const response=await fetchImpl(ORIGIN+path,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(12000)});
    if(response.status===404&&!requireIntegrated){log('PENDING '+path+' (not deployed yet)');continue;}
    assert.equal(response.status,200,path+' unexpected status '+response.status);
    assert.match(String(response.headers.get('content-type')||''),/text\/html/i,path+' content-type');
    const body=await response.text();
    const view=path.split('/')[2];
    for(const marker of ['data-print-view="'+view+'"','id="printViewIntro"','id="printDesignLibrary"','id="dashboardTitle"','/print/design-library.js','/print/orders.js','data-print-tab="'+view+'"'])
      assert.ok(body.includes(marker),path+' missing '+marker);
    assert.match(body,/<meta name="robots" content="noindex,nofollow"/,path+' privacy');
    checked.push({path,status:200,characters:body.length});workspaceViews++;
    log('OK '+path);
  }
  const res=await fetchImpl(ORIGIN+'/__ekodi/version',{method:'GET',redirect:'manual',signal:AbortSignal.timeout(12000)});
  assert.equal(res.status,200,'Shared Site attestation response');
  const version=await res.json();
  assert.equal(version.service,'shared-site');
  assert.equal(version.ok,true);
  assert.ok(version.versionId&&version.versionId!=='unknown','missing release version');
  log('Verified '+checked.length+' public print routes/assets on Shared Site version '+version.versionId);
  log('Integrated card studio live: '+integratedCardStudio+' (required: '+requireIntegrated+')');
  log('Print workspace views live: '+workspaceViews+'/'+PRINT_VIEW_PATHS.length);
  return {checked,versionId:version.versionId,integratedCardStudio,workspaceViews};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  verifyPrintProduction({log:console.log,requireIntegrated:process.argv.includes('--require-integrated')}).catch(error=>{console.error(error.message);process.exitCode=1;});
}
