import test from 'node:test';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';import {validateChristmasGreeting,handleChristmasMessages} from '../christmas-2026-message-board.js';import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
test('public consent and bounded plain text only',()=>{assert.deepEqual(validateChristmasGreeting({message:'Merry Christmas!',nickname:'Neighbor',publicConsent:true}),{message:'Merry Christmas!',nickname:'Neighbor'});for(const value of [{message:'test',publicConsent:false},{message:'x'.repeat(301),publicConsent:true},{message:'<script>',publicConsent:true},{message:'a@b.com',publicConsent:true},{message:'010-1234-5678',publicConsent:true},{message:'https://example.com',publicConsent:true},{message:'hello',website:'bot',publicConsent:true}])assert.equal(validateChristmasGreeting(value),null)});
test('anonymous moderation, church cross-site moderation and foreign origins rejected before DB',async()=>{const endpoint='https://ekodi.kr/mission/board/api/christmas-2026/messages';const instance={status:'active'};const sub='/api/christmas-2026/messages';assert.equal((await handleChristmasMessages(new Request(endpoint+'/moderate'),{}, {siteId:'ekodimission',sub:sub+'/moderate',who:{authenticated:false},instance})).status,401);assert.equal((await handleChristmasMessages(new Request(endpoint+'/moderate'),{}, {siteId:'ekodichurch',sub:sub+'/moderate',who:{authenticated:true,manage:true},instance})).status,403);assert.equal((await handleChristmasMessages(new Request(endpoint,{method:'POST',headers:{origin:'https://foreign.invalid'}}),{},{siteId:'ekodimission',sub,who:{},instance})).status,403)});
test('shared board outside tab panels in both languages; outreach first',()=>{for(const lang of ['ko','en']){const html=renderMissionChristmas2026({activities:[{activity_key:'261225-christmas-worship',title:'Worship',starts_at:'2099-12-25T02:00:00Z',registration_open:true}]},{lang});assert.ok(html.indexOf('data-christmas-tab="outreach"')<html.indexOf('data-christmas-tab="event-guide"'));assert.ok(html.indexOf('data-christmas-messages')>html.indexOf('data-christmas-my'));assert.match(html,/name="publicConsent" type="checkbox" required/);assert.match(html,/name="message" maxlength="300"/);assert.match(html,/data-message-admin hidden/)}});

test('actual SQLite lifecycle: Church and Mission share one approved-only collection, with duplicate suppression and scoped moderation',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 const prepare=sql=>({bind:(...args)=>({all:async()=>({results:sqlite.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}})}),all:async()=>({results:sqlite.prepare(sql).all()}),run:async()=>({meta:{changes:Number(sqlite.prepare(sql).run().changes)}})});
 const env={DB:{prepare,batch:async statements=>{sqlite.exec('BEGIN');try{for(const statement of statements)await statement.run();sqlite.exec('COMMIT')}catch(error){sqlite.exec('ROLLBACK');throw error}}}};
 const instance={status:'active'},guest={authenticated:false},manager={authenticated:true,manage:true,personId:'test-mission-manager'},sub='/api/christmas-2026/messages';
 const call=async(siteId,action='',payload=null,who=guest)=>{
  const path=siteId==='ekodichurch'?'church':'mission';
  return handleChristmasMessages(new Request('https://ekodi.kr/'+path+'/board'+sub+action,{method:payload?'POST':'GET',headers:payload?{origin:'https://ekodi.kr','content-type':'application/json'}:{},...(payload?{body:JSON.stringify(payload)}:{})}),env,{siteId,sub:sub+action,who,instance});
 };
 const greetings=async site=>(await(await call(site)).json()).items;
 try{
  const payload={nickname:'Fixture neighbor',message:'Fixture Christmas greeting',publicConsent:true};
  assert.equal((await call('ekodichurch','',payload)).status,201);
  assert.deepEqual(await greetings('ekodichurch'),[]);assert.deepEqual(await greetings('ekodimission'),[]);
  assert.equal((await call('ekodimission','',payload)).status,429);
  const queue=(await(await call('ekodimission','/moderate',null,manager)).json()).items;
  assert.equal(queue.length,1);assert.equal(queue[0].status,'pending');assert.equal(queue[0].message,payload.message);
  assert.equal((await call('ekodichurch','/moderate',{id:queue[0].id,action:'publish'},manager)).status,403);
  assert.equal((await call('ekodimission','/moderate',{id:queue[0].id,action:'publish'},manager)).status,200);
  const published=await greetings('ekodimission');
  assert.equal(published.length,1);assert.equal(published[0].message,payload.message);
  assert.deepEqual(await greetings('ekodichurch'),published);
  assert.deepEqual(Object.keys(published[0]).sort(),['createdAt','id','message','nickname']);
  assert.equal((await call('ekodimission','/moderate',{id:queue[0].id,action:'hide'},manager)).status,200);
  assert.deepEqual(await greetings('ekodichurch'),[]);assert.deepEqual(await greetings('ekodimission'),[]);
  const forbidden=await call('ekodichurch','',{message:'Private 010-1234-5678',publicConsent:true});assert.equal(forbidden.status,400);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM ekodi_christmas_2026_messages').get().n,1);
 }finally{sqlite.close()}
});
