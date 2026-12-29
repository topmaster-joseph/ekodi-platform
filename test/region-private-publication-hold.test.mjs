import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localRegionBySlug} from '../local-region-registry.js';
import {isPublicDiscoveryPath, buildEkodiPublicRegistry} from '../public-discovery-registry.js';
import {
  CHEONGGYE_PUBLICATION_HOLD,
  isCheonggyeUnreleasedPublicPath,
  isCheonggyeUnreleasedPublicApi,
  cheonggyePublicHoldResponse,
  cheonggyePublicApiHoldResponse,
} from '../region-publication-hold.js';

const root='https://ekodi.kr';
// 2026-12-29 owner decision: Cheonggye and Cheonggye Pass are public. 국민의숲 keeps its own 2026-12-28 private decision.
const heldPaths=['/cgconnect/forest','/cgconnect/forest/map','/cgconnect/forest/parcels','/cgconnect/local-region-forest-public.js','/cgconnect/local-region-forest-leaflet.js','/cgconnect/local-region-forest-leaflet.css'];
const publicPaths=['/cgconnect','/cgconnect/','/cgpass','/cgpass/sponsor','/cheonggyepass','/cheonggye/pass','/cgconnect/region-tabs-ui.js','/cgconnect/local-region-module-public.js',...localRegionBySlug('cheonggye').modules.filter(x=>x.id!=='forest').map(x=>x.publicPath)];
const adminPaths=['/cgma','/cgma/','/cgma/admin','/cgconnect/admin','/cgconnect/admin/access','/cgconnect/admin/directory','/cheonggye/admin/pass','/cgpass/admin','/cgpass/admin/vendors','/cheonggyepass/admin','/cgconnect/local-region-admin-auth.js','/cgconnect/local-region-module-admin.js','/cgconnect/local-region-operations-admin.js','/cgconnect/local-region-forest-admin.js','/cgconnect/cheonggyepass-vendor-intake-ui.js'];

test('only the forest project stays withheld; released regional pages are open',async()=>{
  assert.equal(CHEONGGYE_PUBLICATION_HOLD,false);
  for(const path of publicPaths){
    assert.equal(isCheonggyeUnreleasedPublicPath(path),false,path);
    assert.equal(cheonggyePublicHoldResponse(new Request(root+path)),null,path);
  }
  for(const path of heldPaths){
    assert.equal(isCheonggyeUnreleasedPublicPath(path),true,path);
    const response=cheonggyePublicHoldResponse(new Request(root+path));
    assert.equal(response?.status,404,path);
    assert.equal(response.headers.get('x-ekodi-route'),'regional-private-hold');
    assert.equal(response.headers.get('x-ekodi-region-publication'),'private-owner-release-required');
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.match(response.headers.get('x-robots-tag'),/noindex/);
    const body=await response.text();
    assert.match(body,/서비스 비공개/);
    assert.doesNotMatch(body,/지역 공개정보|role="tablist"|청계패스 운영관리/);
    const head=cheonggyePublicHoldResponse(new Request(root+path,{method:'HEAD'}));
    assert.equal(head.status,404);
    assert.equal(await head.text(),'');
    assert.equal(isPublicDiscoveryPath(path),false,path);
  }
});

test('CGMA and region/pass operator administration remain separated and routable',()=>{
  for(const path of adminPaths){
    assert.equal(isCheonggyeUnreleasedPublicPath(path),false,path);
    assert.equal(cheonggyePublicHoldResponse(new Request(root+path)),null,path);
  }
  assert.equal(isPublicDiscoveryPath('/cgma'),true);
  assert.equal(isCheonggyeUnreleasedPublicPath('/cgpass-other'),false);
  assert.equal(isCheonggyeUnreleasedPublicPath('/cheonggyepassion'),false);
  assert.equal(isCheonggyeUnreleasedPublicPath('/cheonggyeother'),false);
});

test('public regional ledger GET API is withheld while authenticated admin API keeps normal guards',async()=>{
  for(const path of ['/api/local-operations/cheonggye/projects/forest','/api/local-operations/cheonggye/projects/forest/parcels']){
    assert.equal(isCheonggyeUnreleasedPublicApi(path,'GET'),true);
    const response=cheonggyePublicApiHoldResponse(new Request(root+path));
    assert.equal(response?.status,404);
    assert.equal((await response.json()).code,'REGIONAL_PUBLICATION_PRIVATE');
  }
  for(const [path,method] of [
    ['/api/local-operations/cheonggye/modules/directory','GET'],
    ['/api/local-operations/cheonggye/modules/directory/admin','GET'],
    ['/api/local-operations/cheonggye/modules/directory/actions','POST'],
    ['/api/local-operations/cheonggye/projects/forest/admin','GET'],
    ['/api/local-operations/cheonggye/operators','GET'],
    ['/api/local-operations/cheonggye/modules/directory','POST'],
    ['/api/local-operations/another/modules/directory','GET']
  ]){
    assert.equal(isCheonggyeUnreleasedPublicApi(path,method),false,path);
  }
});

test('router enforces hold before site publication, redirects, and regional page rendering',async()=>{
  const router=await readFile(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  const controller=await readFile(new URL('../local-region-operations-control.js',import.meta.url),'utf8');
  const hold=router.indexOf('const regionPrivateHold=cheonggyePublicHoldResponse(request)');
  assert.ok(hold>0);
  assert.ok(hold<router.indexOf('canonicalTrackingQueryRedirect(request)'));
  assert.ok(hold<router.indexOf('await sitePublicationGuard(request,env)'));
  assert.match(controller,/cheonggyePublicApiHoldResponse\(request\)/);
});

test('deploy canaries enforce a noindex private hold on the forest route',async()=>{
  const manifest=JSON.parse(await readFile(new URL('../deploy/manifests/shared-site.worker.json',import.meta.url),'utf8'));
  const byUrl=new Map(manifest.worker.requests.map(x=>[x.url,x]));
  for(const path of ['/cgconnect/forest']){
    const probe=byUrl.get(root+path);
    assert.ok(probe,path);
    assert.deepEqual(probe.statuses,[404],path);
    assert.ok(probe.headerExpect.includes('x-ekodi-route: regional-private-hold'),path);
    assert.ok(probe.headerExpect.includes('x-robots-tag: noindex'),path);
  }
  for(const path of ['/cgpass/admin','/cgconnect/admin','/cgconnect/admin/directory']){
    assert.deepEqual(byUrl.get(root+path)?.statuses,[200]);
  }
});

test('sitemap and public registry cannot advertise frozen regional pages',async()=>{
  const registry=await buildEkodiPublicRegistry({});
  for(const item of registry.resources){
    const path=new URL(item.url).pathname;
    assert.equal(isCheonggyeUnreleasedPublicPath(path),false,item.url);
  }
});


test('protected release probes require the exact private no-store hold headers',async()=>{
  const manifests=[
    ['shared',new URL('../deploy/manifests/shared-site.worker.json',import.meta.url),1],
    ['control',new URL('../deploy/manifests/control-api.worker.json',import.meta.url),1]
  ];
  for(const [label,file,count] of manifests){
    const manifest=JSON.parse(await readFile(file,'utf8'));
    const probes=manifest.worker.requests.filter(x=>x.headerExpect?.includes('x-ekodi-route: regional-private-hold'));
    assert.equal(probes.length,count,label+' hold probes count');
    for(const probe of probes){
      assert.deepEqual(probe.statuses,[404],probe.url);
      assert.ok(probe.headerExpect.includes('cache-control: private, no-store'),probe.url);
      assert.ok(probe.headerExpect.includes('x-ekodi-region-publication: private-owner-release-required'),probe.url);
      assert.ok(probe.headerExpect.includes('x-robots-tag: noindex'),probe.url);
      assert.ok(probe.headerExpect.includes('x-content-type-options: nosniff'),probe.url);
    }
  }
  const heldPage=cheonggyePublicHoldResponse(new Request(root+'/cgconnect/forest'));
  const heldApi=cheonggyePublicApiHoldResponse(new Request(root+'/api/local-operations/cheonggye/projects/forest'));
  for(const response of [heldPage,heldApi]){
    assert.equal(response.status,404);
    assert.equal(response.headers.get('cache-control'),'private, no-store, max-age=0');
    assert.equal(response.headers.get('x-ekodi-route'),'regional-private-hold');
  }
});

test('router keeps the regional hold private no-store policy end to end (traffic governor + security headers)',async()=>{
  const {applyTrafficResponsePolicy}=await import('../traffic-governor.js');
  const held=cheonggyePublicApiHoldResponse(new Request(root+'/api/local-operations/cheonggye/projects/forest'));
  const out=applyTrafficResponsePolicy(held,new Request(root+'/api/local-operations/cheonggye/projects/forest',{headers:{cookie:'a=b'}}),{tier:'L1'});
  assert.equal(out.headers.get('cache-control'),'private, no-store, max-age=0');
  const leaky=applyTrafficResponsePolicy(new Response('{}',{headers:{'content-type':'application/json','cache-control':'public, no-store'}}),new Request(root+'/api/x',{headers:{cookie:'a=b'}}),{tier:'L1'});
  assert.equal(leaky.headers.get('cache-control'),'no-store');
});
