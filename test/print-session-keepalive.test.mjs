import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const src=read('print-studio/session.js'),html=read('print-studio/index.html'),hub=read('print-studio/hub.js');
const KEY='sb-renzehysxirjilvdxacv-auth-token';

function harness(stored,response){
  const store=new Map(stored?[[KEY,JSON.stringify(stored)]]:[]),events=[],calls=[];
  const ctx={console,JSON,Date,Math,Number,Object,Promise,
    localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},
    fetch:async(url,o)=>{calls.push({url,body:JSON.parse(o.body)});return {ok:response.ok,json:async()=>response.body};},
    StorageEvent:class{constructor(t,i){this.type=t;this.key=i.key;}},
    navigator:{},document:{addEventListener(){},visibilityState:'visible'},
    setTimeout:()=>0,clearTimeout(){}};
  ctx.window={addEventListener(){},dispatchEvent:e=>events.push(e)};
  vm.runInNewContext(src,ctx);
  return {ready:ctx.window.EKODIPrintSession.ready,store,events,calls};
}
const uid='11111111-2222-3333-4444-555555555555',now=()=>Math.floor(Date.now()/1000);

test('expired access token with a live refresh token is renewed silently and announced',async()=>{
  const h=harness({access_token:'old',refresh_token:'r1',expires_at:now()-10,user:{id:uid}},{ok:true,body:{access_token:'new',refresh_token:'r2',expires_in:3600,user:{id:uid}}});
  assert.equal(await h.ready,true);
  assert.equal(h.calls.length,1);assert.match(h.calls[0].url,/grant_type=refresh_token$/);assert.equal(h.calls[0].body.refresh_token,'r1');
  const saved=JSON.parse(h.store.get(KEY));
  assert.equal(saved.access_token,'new');assert.equal(saved.refresh_token,'r2');assert.ok(saved.expires_at>now()+3000);assert.equal(saved.user.id,uid);
  assert.equal(h.events.length,1);assert.equal(h.events[0].key,KEY);
});
test('fresh session is left untouched',async()=>{
  const h=harness({access_token:'a',refresh_token:'r',expires_at:now()+3000,user:{id:uid}},{ok:true,body:{}});
  assert.equal(await h.ready,true);assert.equal(h.calls.length,0);assert.equal(h.events.length,0);
});
test('failed refresh keeps the stored session and the login gate',async()=>{
  const before={access_token:'old',refresh_token:'dead',expires_at:now()-10,user:{id:uid}};
  const h=harness(before,{ok:false,body:{error:'invalid_grant'}});
  assert.equal(await h.ready,false);assert.deepEqual(JSON.parse(h.store.get(KEY)),before);assert.equal(h.events.length,0);
});
test('no session means no network call',async()=>{
  const h=harness(null,{ok:true,body:{}});
  assert.equal(await h.ready,false);assert.equal(h.calls.length,0);
});
test('session keeper loads first and the hub waits for it before showing login',()=>{
  const scripts=[...html.matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(scripts[0],'/print/session.js');
  assert.match(hub,/async function start\(\)\{\n  try\{await window\.EKODIPrintSession\?\.ready;\}catch\{\}\n  auth=session\(\);/);
  assert.match(hub,/addEventListener\('storage',e=>\{if\(\(e\.key===SESSION\|\|e\.key===null\)&&!auth&&session\(\)\)start\(\);\}\)/);
  assert.ok(!/console\./.test(src),'never logs tokens');
});
