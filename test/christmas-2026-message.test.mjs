import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {routeChristmasMessage,messageBlocks,CHRISTMAS_MESSAGE_DOC} from '../christmas-2026-message.js';
import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
const bearer='Bearer '+'t'.repeat(40);
const req=(auth,method='GET')=>new Request('https://ekodi.kr/mission/api/christmas/2026/message',{method,headers:auth?{authorization:auth}:{}});
const make=(admin,doc={ok:true,text:'\uFEFF제목\r\n1. 첫째 (본문)\r\n설명\r\n■ 묵상\r\n* 질문 하나\r\n',modifiedTime:'2026-12-22T07:00:00Z'},docStatus=200)=>{
 const calls={doc:0,rpc:[]};
 return {calls,env:{SUPABASE_URL:'https://x.supabase.co',SUPABASE_PUBLISHABLE_KEY:'k',STORAGE:{fetch:async r=>{calls.doc++;calls.body=await r.json();return Response.json(doc,{status:docStatus});}}},
  fetchImpl:async(u,o)=>{calls.rpc.push([u,o.headers.authorization]);return admin instanceof Response?admin:Response.json(admin);}};
};
test('message is returned only to a server-confirmed super admin; nobody else causes the original to be read',async()=>{
 const none=make(true);assert.equal((await routeChristmasMessage(req(''),none.env,none)).status,401);assert.equal(none.calls.rpc.length+none.calls.doc,0);
 for(const v of [false,null,'true',1,{}]){const m=make(v);const r=await routeChristmasMessage(req(bearer),m.env,m);assert.equal(r.status,403);assert.equal(m.calls.doc,0);}
 const expired=make(new Response('{}',{status:401}));assert.equal((await routeChristmasMessage(req(bearer),expired.env,expired)).status,401);assert.equal(expired.calls.doc,0);
 const down=make(new Response('{}',{status:500}));assert.equal((await routeChristmasMessage(req(bearer),down.env,down)).status,503);assert.equal(down.calls.doc,0);
 const post=make(true);assert.equal((await routeChristmasMessage(req(bearer,'POST'),post.env,post)).status,405);
 const ok=make(true);const r=await routeChristmasMessage(req(bearer),ok.env,ok);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/private, no-store/);
 const d=await r.json();assert.equal(ok.calls.body.fileId,CHRISTMAS_MESSAGE_DOC);assert.equal(ok.calls.rpc[0][1],bearer);
 assert.deepEqual(d.blocks.map(b=>b.k),['title','point','p','h','li']);assert.equal(d.blocks[0].t,'제목');
});
test('an unreadable original is reported, not replaced with an old copy',async()=>{
 const m=make(true,{error:'x',code:'CANONICAL_STORAGE_DRIVE_404'},502);const r=await routeChristmasMessage(req(bearer),m.env,m);assert.equal(r.status,502);assert.equal((await r.json()).error,'original_unavailable');
 assert.deepEqual(messageBlocks(''),[]);
});
test('public page ships a hidden tab and a notice only — no message text on church or mission, ko or en',()=>{
 for(const site of ['mission','church'])for(const lang of ['ko','en']){
  const html=renderMissionChristmas2026({activities:[{activity_key:'261225-christmas-worship',title:'성탄기념예배',starts_at:'2099-12-25T02:00:00Z',registration_open:true}]},{site,lang});
  assert.match(html,/data-christmas-tab="christmas-message" data-christmas-message-tab hidden>/);
  assert.match(html,/data-christmas-message-body hidden><\/article>/);
  assert.doesNotMatch(html,/오늘의 시대 앞에서|묵상 질문|이번 주 실천/);
 }
});
test('client renders the original as text (no HTML) and clears it on logout',()=>{
 const js=readFileSync(new URL('../space/ekodimission-christmas-2026.js',import.meta.url),'utf8');const part=js.slice(js.indexOf('// 성탄메시지 tab'));
 assert.doesNotMatch(part,/innerHTML/);assert.match(part,/ekodi:auth-logout/);assert.match(part,/body\.replaceChildren\(\)/);
});
