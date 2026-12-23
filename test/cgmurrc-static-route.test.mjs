import assert from 'node:assert/strict';
import test from 'node:test';
import worker,{isCgmurrcStaticPath} from '../platform-router-entry-worker.js';

test('cgmurrc homepage, share image and booth pages are asset-first; admin stays with the workspace',()=>{
  for(const p of ['/cgmurrc','/cgmurrc/','/cgmurrc/og.png','/cgmurrc/booth','/cgmurrc/booth/','/cgmurrc/booth/app.js','/cgmurrc/booth/admin/','/cgmurrc/booth/admin/app.js','/cgmurrc/booth/board/','/cgmurrc/opinion','/cgmurrc/opinion/','/cgmurrc/opinion/plan-map.jpg','/cgmurrc/img/hero.webp','/cgmurrc/minutes','/cgmurrc/minutes/','/cgmurrc/minutes/rules-2024-12-18.pdf','/cgmurrc/opinion/admin/'])
    assert.equal(isCgmurrcStaticPath(p),true,p);
  for(const p of ['/cgmurrc/admin','/cgmurrc/admin/members','/cgmurrc/notice','/cgmurrcx','/cgmurrc/opinions','/api/cgmurrc/booth/board'])
    assert.equal(isCgmurrcStaticPath(p),false,p);
});

test('the Site Core router serves cgmurrc static paths from ASSETS, not the workspace service',async()=>{
  const asked=[];
  const env={ASSETS:{fetch:async req=>{const u=new URL(req.url);asked.push(u.pathname);return new Response(u.pathname.endsWith('.js')?'// js':'<!doctype html>',{headers:{'content-type':u.pathname.endsWith('.js')?'text/javascript':'text/html'}})}}};
  const ctx={waitUntil(){},passThroughOnException(){}};
  for(const [path,want] of [['/cgmurrc','/cgmurrc'],['/cgmurrc/','/cgmurrc'],['/cgmurrc/booth/admin/app.js','/cgmurrc/booth/admin/app.js']]){
    asked.length=0;
    const res=await worker.fetch(new Request('https://ekodi.kr'+path),env,ctx);
    assert.equal(res.status,200,path);
    assert.equal(res.headers.get('x-ekodi-route'),'cgmurrc-static',path);
    assert.deepEqual(asked,[want],path);
  }
});
