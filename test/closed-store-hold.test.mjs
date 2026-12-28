import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import platformRouter from '../platform-router-entry-worker.js';
import {isClosedStorePublicPath} from '../closed-store-hold.js';
import {publicDiscoveryRoute} from '../discovery-layer.js';

const get=path=>platformRouter.fetch(new Request('https://ekodi.kr'+path),{});

test('closed store homepages and their public sub-pages answer a private 404',async()=>{
  for(const path of ['/jadam','/jadam/','/JADAM','/jadam/menu','/yogurt','/yogurt/live/','/yogurt/order']){
    const response=await get(path);
    assert.equal(response.status,404,path);
    assert.equal(response.headers.get('x-ekodi-route'),'closed-store-hold',path);
    assert.match(response.headers.get('x-robots-tag'),/noindex/);
    assert.doesNotMatch(await response.text(),/061-453|배달앱 주문/);
  }
});
test('staff surfaces and other stores are not held',()=>{
  for(const path of ['/jadam/admin','/yogurt/admin/pos','/jadam/marketing','/yogurt/live/admin','/pizzamaru','/bbqcg','/yogurtpurple','/jadamx','/'])assert.equal(isClosedStorePublicPath(path),false,path);
});
test('closed stores leave search listings, and release probes expect the hold',()=>{
  for(const path of ['/jadam','/yogurt'])assert.ok(!publicDiscoveryRoute(path),path);
  const probes=JSON.parse(readFileSync(new URL('../deploy/manifests/shared-site.worker.json',import.meta.url))).worker.requests;
  const space=JSON.parse(readFileSync(new URL('../deploy/manifests/space.worker.json',import.meta.url))).worker.requests;
  for(const url of ['https://ekodi.kr/jadam','https://ekodi.kr/yogurt']){
    assert.deepEqual(probes.find(item=>item.url===url)?.statuses,[404],url);
    assert.ok(!space.some(item=>item.url===url),url);
  }
});
