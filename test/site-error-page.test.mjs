import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {shouldGuaranteeFooterTraffic} from '../footer-traffic-guarantee.js';
import {siteErrorResponse,isSiteErrorResponse,isNeutralWorkspaceResponse,replaceUnresolvedWorkspaceService} from '../site-error-page.js';

const request=(path='/unknown/service',init={})=>new Request('https://ekodi.kr'+path,init);
const fallback=(route='space-workspace-service',status=200,type='text/html')=>new Response('unrelated operating spaces',{status,headers:{'content-type':type,'x-ekodi-route':route}});
for(const status of [403,404,410,429,500,502,503,504]){
  test('document status '+status,async()=>{
    const response=siteErrorResponse(request(),status);
    assert.equal(response.status,status);
    assert.equal(isSiteErrorResponse(response),true);
    assert.equal(response.headers.get('location'),null);
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.match(response.headers.get('x-robots-tag'),/noindex/);
    const html=await response.text();
    assert.match(html,/EKODI SERVICE GUIDE/);
    assert.doesNotMatch(html,/<script|내 운영공간|unrelated operating spaces/);
    const css=html.match(/<style>([\s\S]*?)<\/style>/)[1];
    const hash=createHash('sha256').update(css).digest('base64');
    assert.ok(response.headers.get('content-security-policy').includes("sha256-"+hash));
  });
}
test('HEAD response has no body',async()=>{
  assert.equal(await siteErrorResponse(request('/unknown/service',{method:'HEAD'}),404).text(),'');
});
test('same public error independent of account and query',async()=>{
  const guest=siteErrorResponse(request(),404);
  const auth=siteErrorResponse(request('/unknown/service?token=private-sentinel',{headers:{cookie:'private-sentinel',authorization:'Bearer private-sentinel'}}),404);
  assert.equal(await guest.text(),await auth.text());
  assert.equal(auth.headers.get('set-cookie'),null);
});
test('API/assets and non-document traffic untouched',()=>{
  for(const p of ['/a/api/orders','/a/assets/image.png','/a/admin','/workspace-api/v1/me','/a/file.js','/a/auth','/a/_ekodi/asset'])assert.equal(siteErrorResponse(request(p),404),null,p);
  assert.equal(siteErrorResponse(request('/a/service',{method:'POST'}),404),null);
  assert.equal(siteErrorResponse(request('/a/service',{headers:{accept:'application/json'}}),404),null);
  assert.equal(siteErrorResponse(request('/a/service',{headers:{accept:'text/html;q=0'}}),404),null);
  assert.equal(siteErrorResponse(request('/a/service',{headers:{'sec-fetch-dest':'script'}}),404),null);
});
test('unrecognized nested generic shell replaced, valid roots/routes preserved',async()=>{
  const result=replaceUnresolvedWorkspaceService(request('/bbq/order'),fallback());
  assert.equal(result.status,404);
  assert.doesNotMatch(await result.text(),/unrelated operating spaces/);
  for(const path of ['/guro/','/deployment-probe'])assert.equal(replaceUnresolvedWorkspaceService(request(path),fallback('space-workspace')),null);
  for(const marker of ['space-storefront','bbqcg-qr-order','space-organization','space-home'])assert.equal(replaceUnresolvedWorkspaceService(request('/bbqcg/order'),fallback(marker)),null,marker);
  assert.equal(replaceUnresolvedWorkspaceService(request('/a/service'),fallback('space-workspace-service',503)),null);
  assert.equal(replaceUnresolvedWorkspaceService(request('/a/service'),fallback('space-workspace-service',200,'application/json')),null);
});
test('gateway short-circuits before shell/discovery and attribution',()=>{
  const source=readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  assert.match(source,/const unresolved=replaceUnresolvedWorkspaceService\(request,routed\);\s*if\(unresolved\)return unresolved;/);
  assert.match(source,/request\.method==='GET'&&!isSiteErrorResponse\(response\)&&!isNeutralWorkspaceResponse\(response\)\?decorateDiscoveryResponse/);
  assert.match(source,/if\(isSiteErrorResponse\(response\)\|\|isNeutralWorkspaceResponse\(response\)\)return finalize\(response\);\s*\/\/ Phase 8/);
  assert.match(source,/if\(isSiteErrorResponse\(response\)\|\|isNeutralWorkspaceResponse\(response\)\)return applyPlatformSecurityHeaders\(response,request\);/);
});

test('neutral root marker excludes unrelated shell and public footer, not ordinary pages',()=>{
  const neutral=new Response('guide',{headers:{'content-type':'text/html','x-ekodi-route':'space-workspace','x-ekodi-space-route-mode':'member-resolution'}});
  assert.equal(isNeutralWorkspaceResponse(neutral),true);
  assert.equal(shouldGuaranteeFooterTraffic(neutral,request('/guro/')),false);
  assert.equal(isNeutralWorkspaceResponse(fallback('space-workspace')),false);
  assert.equal(isNeutralWorkspaceResponse(fallback('space-storefront')),false);
  const router=readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  assert.ok(router.indexOf('if(isNeutralWorkspaceResponse(routed))')<router.indexOf('if(isBbqcgChromePublicRoute(workspacePath'));
  const worker=readFileSync(new URL('../space-worker.js',import.meta.url),'utf8');
  assert.match(worker,/gated=route==='space-workspace'&&new URL\(request.url\).pathname!=='\/deployment-probe'/);
  assert.match(worker,/'__SPACE_INTERNAL_CLASS__':gated\|\|profile.theme==='yogurt'\?'hidden':''/);
});
test('targeted membership resolution occurs before personal UI or unrelated workspace list',()=>{
  const app=readFileSync(new URL('../space/app.js',import.meta.url),'utf8');
  const gate=app.slice(app.indexOf('async function renderVerifiedWorkspaceRoot()'),app.indexOf('async function renderSignedIn()'));
  assert.match(gate,/api\(`\/spaces\/resolve\?slug=/);
  assert.match(gate,/space\.slug!==slug/);
  assert.match(gate,/workspace\.workspace_id\)!==String\(space\.workspace_id\)/);
  assert.doesNotMatch(gate,/api\('\/spaces'\)|user\?\.email|renderSwitcher\(/);
  assert.ok(gate.indexOf('workspace_snapshot_unverified')<gate.indexOf("show('internalShell',true)"));
  const boot=app.slice(app.indexOf('async function boot()'));
  assert.ok(boot.indexOf('if(memberResolution)')<boot.indexOf('if(routeMatch'));
  assert.match(boot,/catch\{renderRouteGate\(\);\}/);
});

function rootHarness(){
  const els=new Map();
  function element(id){
    if(!els.has(id))els.set(id,{textContent:'',hidden:false,classList:{toggle(name,hidden){if(name==='hidden')els.get(id).hidden=hidden;}}});
    return els.get(id);
  }
  const document={documentElement:{dataset:{ekodiSpaceRoute:'member-resolution'}},getElementById:element,querySelectorAll:()=>[],title:''};
  const location={pathname:'/guro/',href:'https://ekodi.kr/guro/'};
  const ctx=createContext({document,location,window:{EKODI_SPACE_CONFIG:{dataEnabled:true}},URL,URLSearchParams,console});
  const source=readFileSync(new URL('../space/app.js',import.meta.url),'utf8').replace(/\nboot\(\);\s*$/,'');
  runInContext(source+"\n globalThis.exercise=async function(responses){const calls=[];renderRouteGate();api=async path=>{calls.push(path);const value=responses.shift();if(value instanceof Error)throw value;return value;};try{await renderSignedIn();}catch{renderRouteGate();}return calls;};",ctx);
  return {ctx,element,document};
}
test('root gate behavior: unauthorized, absent, and cross-workspace store responses stay neutral',async()=>{
  for(const result of [[{}],[{space:{workspace_id:'a',slug:'other'}}],[{space:{workspace_id:'a',slug:'guro',kind:'store'}},{workspace:{workspace_id:'b',slug:'guro'}}]]){
    const h=rootHarness();const calls=await h.ctx.exercise(result);
    assert.equal(h.element('internalShell').hidden,true);
    assert.equal(h.element('routeGate').hidden,false);
    assert.equal(h.element('account').textContent,'');
    assert.equal(h.document.documentElement.dataset.workspaceId,undefined);
    assert.equal(calls.includes('/spaces'),false);
  }
});
test('root gate behavior: authorized matching organization reveals only its own space',async()=>{
  const h=rootHarness();const calls=await h.ctx.exercise([{space:{workspace_id:'a',slug:'guro',name:'Verified workspace',kind:'organization',role:'member'}}]);
  assert.equal(h.element('internalShell').hidden,false);
  assert.equal(h.element('routeGate').hidden,true);
  assert.equal(h.element('spaceIndex').hidden,true);
  assert.equal(h.element('workspaceName').textContent,'Verified workspace');
  assert.equal(h.document.documentElement.dataset.workspaceId,'a');
  assert.equal(calls.length,1);
  assert.equal(calls[0],'/spaces/resolve?slug=guro');
});
