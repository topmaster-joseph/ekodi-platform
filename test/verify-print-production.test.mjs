import test from 'node:test';
import assert from 'node:assert/strict';
import {PRINT_PATHS,PRINT_VIEW_PATHS,verifyPrintProduction} from '../scripts/verify-print-production.mjs';

const routes=[...PRINT_PATHS,'/print/studio.js','/print/studio.css','/print/orders.js','/print/preflight.js'];
const html='<!doctype html><meta name="robots" content="noindex,nofollow"><div id="products"></div><div id="editor"></div><div id="cardHandoff"></div><button id="requestQuote"></button><a href="/print/cards/">명함</a><script src="/print/studio.js"></script><script defer src="/print/orders.js"></script><script defer src="/print/preflight.js"></script><link rel="stylesheet" href="/print/studio.css">';
const js="const createObjectURL=()=>{};const id='requestQuote';function svgFor(){};window.EKODIPrintOrders.open({});";
const orders="window.EKODIPrintOrders={};const print_requests=true;const print_quote_acceptances=true;const print_fulfillment_events=true;";
const preflight="window.EKODIPrintPreflight={};const detectedType=true;const recommendedDpi=300;const MAX_BYTES=20971520;";
const css='.products{} @media print{} @media(max-width:480px){}';
const goodCsp="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co";
function fixture(path,{legacy=false,brokenCsp='',brokenAsset=false,oldCards=false,views=false,brokenView=false}={}){
  if(PRINT_VIEW_PATHS.includes(path)){
    if(!views)return new Response('Not found',{status:404});
    const view=path.split('/')[2];
    const page='<!doctype html><meta name="robots" content="noindex,nofollow"><body data-print-view="'+view+'"><a data-print-tab="'+view+'"></a><section id="printViewIntro"></section>'+(brokenView?'':'<section id="printDesignLibrary"></section>')+'<h2 id="dashboardTitle"></h2><script src="/print/design-library.js"></script><script src="/print/orders.js"></script>';
    return new Response(page,{status:200,headers:{'content-type':'text/html','content-security-policy':goodCsp,'cache-control':'no-store'}});
  }
  if(path==='/__ekodi/version')return new Response(JSON.stringify({ok:true,service:'shared-site',versionId:'test-version'}),{status:200,headers:{'content-type':'application/json'}});
  const document=legacy?html.replace('<script defer src="/print/orders.js"></script>','').replace('<script defer src="/print/preflight.js"></script>',''):html;
  if(brokenAsset&&path==='/print/orders.js')return new Response('Missing',{status:404});
  const cardDocument=document+'<section data-integrated-card-studio><div id="frontPreview"></div><div id="backPreview"></div><button id="request"></button><script src="/print/cards/cards.js"></script><script src="/o2o-qr-vendor.js"></script></section>';
  const content=path==='/print/studio.js'?js:path==='/print/studio.css'?css:path==='/print/orders.js'?orders:path==='/print/preflight.js'?preflight:path==='/print/cards/'?(oldCards?document+'<a href="/ekodibiz/cards/">기존 명함 편집기</a>':cardDocument):document;
  const type=path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':'text/html';
  return new Response(content,{status:200,headers:{'content-type':type,...(type==='text/html'?{'content-security-policy':brokenCsp||goodCsp,'cache-control':'no-store'}:{})}});
}
test('production canary reads all product paths, two editor scripts, CSS and release attestation with GET only',async()=>{
  const seen=[];
  const result=await verifyPrintProduction({fetchImpl:(url,opts)=>{seen.push({url,opts});return fixture(new URL(url).pathname);}});
  assert.equal(result.checked.length,11);
  assert.equal(result.versionId,'test-version');
  assert.deepEqual(seen.map(x=>new URL(x.url).pathname),[...routes.slice(0,-2),'/print/orders.js','/print/preflight.js',...PRINT_VIEW_PATHS,'/__ekodi/version']);
  assert.ok(seen.every(x=>x.url.startsWith('https://ekodi.kr/')&&x.opts.method==='GET'&&x.opts.redirect==='manual'));
});
test('a safe, already-deployed legacy static page remains testable during staged rollout',async()=>{
  const r=await verifyPrintProduction({fetchImpl:(url)=>fixture(new URL(url).pathname,{legacy:true})});
  assert.equal(r.checked.length,9);
});
test('only EKODI Supabase is an approved external connect-src destination',async()=>{
  for(const allowed of ["connect-src 'self'","connect-src 'none'",goodCsp]){
    const csp=allowed===goodCsp?allowed:"default-src 'none'; script-src 'self'; style-src 'self'; "+allowed;
    const result=await verifyPrintProduction({fetchImpl:url=>fixture(new URL(url).pathname,{brokenCsp:csp})});
    assert.equal(result.checked.length,11);
  }
  for(const unsafe of ["connect-src https://unknown.example","connect-src 'self' https://unknown.example","script-src 'none'"]){
    const csp="default-src 'none'; script-src 'self'; style-src 'self'; "+unsafe;
    await assert.rejects(verifyPrintProduction({fetchImpl:url=>fixture(new URL(url).pathname,{brokenCsp:csp})}));
  }
});
test('fail closed on missing or redirected pages, blocked editor scripts and false release receipt',async()=>{
  for(const failed of [
    path=>path==='/print/'?new Response(null,{status:307,headers:{location:'/print/flyers/'}}):null,
    path=>path==='/print/cards/'?new Response('404',{status:404}):null,
    path=>path==='/print/orders.js'?new Response('404',{status:404}):null,
    path=>path==='/print/'?fixture(path,{brokenCsp:"default-src 'none'; script-src 'none'; style-src 'unsafe-inline'"}):null,
    path=>path==='/__ekodi/version'?new Response(JSON.stringify({ok:false,service:'shared-site',versionId:'unknown'}),{status:200}):null
  ]){
    await assert.rejects(verifyPrintProduction({fetchImpl:url=>{
      const path=new URL(url).pathname;return failed(path)||fixture(path);
    }}));
  }
});

test('pre-release canary distinguishes healthy old card release from strict post-deploy acceptance',async()=>{
 const fetchImpl=url=>fixture(new URL(url).pathname,{oldCards:true});
 const old=await verifyPrintProduction({fetchImpl});assert.equal(old.integratedCardStudio,false);
 await assert.rejects(verifyPrintProduction({fetchImpl,requireIntegrated:true}),/data-integrated-card-studio/);
 const current=await verifyPrintProduction({fetchImpl:url=>fixture(new URL(url).pathname,{views:true}),requireIntegrated:true});
 assert.equal(current.integratedCardStudio,true);
});

test('design library and order center paths are checked once live and required in strict mode',async()=>{
  const live=await verifyPrintProduction({fetchImpl:url=>fixture(new URL(url).pathname,{views:true})});
  assert.equal(live.workspaceViews,PRINT_VIEW_PATHS.length);
  assert.equal(live.checked.length,11+PRINT_VIEW_PATHS.length);
  const pending=await verifyPrintProduction({fetchImpl:url=>fixture(new URL(url).pathname)});
  assert.equal(pending.workspaceViews,0);
  await assert.rejects(verifyPrintProduction({requireIntegrated:true,fetchImpl:url=>fixture(new URL(url).pathname)}),/print\/designs\/ unexpected status 404/);
  await assert.rejects(verifyPrintProduction({fetchImpl:url=>fixture(new URL(url).pathname,{views:true,brokenView:true})}),/missing id="printDesignLibrary"/);
});
