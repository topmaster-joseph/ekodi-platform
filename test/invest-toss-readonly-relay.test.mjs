import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ROUTES, planUpstream, signRelayRequest, signPushBody, collectSnapshot, pushSnapshot, pushDue, __resetTokenForTest } from '../tools/toss-readonly-relay/relay.mjs';
import { DatabaseSync } from 'node:sqlite';
import { handleTossSnapshotPush, signPushBodyWeb, reduceSnapshot, handleTossLease, readTossRelaySummary, validPublicIp } from '../invest-toss-snapshot.js';
import { relayStep, requestLease, tokenErrorCode } from '../tools/toss-readonly-relay/relay.mjs';
import { signRelayPath, fetchTossHoldings, fetchTossAccounts, tossRelayHealth, handleTossRelayHealth, tossRelayConfig } from '../invest-toss-readonly-client.js';

const SECRET='s'.repeat(40);
const NONCE='0123456789abcdef0123456789abcdef';
const signed=(path,now=Date.now(),nonce=NONCE)=>({'x-ekodi-timestamp':String(now),'x-ekodi-nonce':nonce,'x-ekodi-signature':signRelayRequest(SECRET,String(now),nonce,path)});

test('relay read routes stay read-only; order calls are confined to the stage-1 executor',()=>{
 assert.deepEqual(Object.keys(ROUTES).sort(),['/v1/accounts','/v1/holdings','/v1/prices']);
 for(const r of Object.values(ROUTES))assert.doesNotMatch(r.toss,/order|withdraw|transfer/i);
 const src=fs.readFileSync(new URL('../tools/toss-readonly-relay/relay.mjs',import.meta.url),'utf8');
 // Literal POSTs: the OAuth token request to Toss, and four signed calls to ekodi.kr
 // (snapshot push, multi-PC lease, 에코디정책 law facts — POLICY-LAW-RELAY-001, stage-1 order claim/report —
 // INVEST-LIVE-STAGE1-001). Toss order calls exist only in tossOrderCall, limited to three fixed paths.
 assert.equal((src.match(/method: 'POST'/g)||[]).length,5);
 assert.match(src,/const path = kind === 'create' \? '\/api\/v1\/orders' : kind === 'get' \? `\/api\/v1\/orders\/\$\{encodeURIComponent\(tossOrderId\)\}` : `\/api\/v1\/orders\/\$\{encodeURIComponent\(tossOrderId\)\}\/cancel`;/);
 assert.equal((src.match(/TOSS_BASE \+ path/g)||[]).length,1,'only tossOrderCall builds order URLs');
 // The law-facts POST goes to ekodi.kr's signed endpoint, never to Toss or law.go.kr.
 assert.match(src,/LAW_FACTS_URL = process\.env\.EKODI_LAW_FACTS_URL \|\| 'https:\/\/ekodi\.kr' \+ LAW_FACTS_PATH/);
 assert.match(src,/oauth2\/token`, \{ method: 'POST'/);
 assert.match(src,/fetchImpl\(url, \{ method: 'POST'/);
 // Every Toss data call goes through forward(), which is GET-only.
 assert.match(src,/fetchImpl\(plan\.url, \{ method: 'GET'/);
});

test('relay refuses every non-GET method and unknown route',()=>{
 for(const method of ['POST','PUT','PATCH','DELETE'])
  assert.throws(()=>planUpstream({method,url:'/v1/accounts',headers:signed('/v1/accounts'),secret:SECRET}),e=>e.status===405);
 assert.throws(()=>planUpstream({method:'GET',url:'/v1/orders',headers:signed('/v1/orders'),secret:SECRET}),e=>e.code==='ROUTE_NOT_ALLOWED');
 assert.throws(()=>planUpstream({method:'GET',url:'/api/v1/orders',headers:signed('/api/v1/orders'),secret:SECRET}),e=>e.code==='ROUTE_NOT_ALLOWED');
});

test('relay verifies signature, freshness and replay',()=>{
 const now=Date.now();const seen=new Map();
 const ok=planUpstream({method:'GET',url:'/v1/holdings?account=AB12',headers:signed('/v1/holdings?account=AB12',now),secret:SECRET,now,seenNonces:seen});
 assert.equal(ok.url,'https://openapi.tossinvest.com/api/v1/holdings');assert.equal(ok.account,'AB12');
 assert.throws(()=>planUpstream({method:'GET',url:'/v1/holdings?account=AB12',headers:signed('/v1/holdings?account=AB12',now),secret:SECRET,now,seenNonces:seen}),e=>e.code==='REPLAYED_NONCE');
 assert.throws(()=>planUpstream({method:'GET',url:'/v1/holdings?account=ZZ99',headers:signed('/v1/holdings?account=AB12',now),secret:SECRET,now}),e=>e.code==='INVALID_SIGNATURE');
 assert.throws(()=>planUpstream({method:'GET',url:'/v1/accounts',headers:signed('/v1/accounts',now-120000),secret:SECRET,now}),e=>e.code==='STALE_OR_INVALID_TIMESTAMP');
 assert.throws(()=>planUpstream({method:'GET',url:'/v1/accounts',headers:signed('/v1/accounts'),secret:'short'}),e=>e.code==='RELAY_NOT_CONFIGURED');
});

test('relay rejects injected queries and bad symbols',()=>{
 const p='/v1/prices?symbols=005930,AAPL';
 assert.equal(planUpstream({method:'GET',url:p,headers:signed(p),secret:SECRET}).url,'https://openapi.tossinvest.com/api/v1/prices?symbols=005930%2CAAPL');
 for(const bad of ['/v1/prices?symbols=..%2Forders','/v1/accounts?account=x','/v1/holdings?account=AB12&side=BUY','/v1/holdings'])
  assert.throws(()=>planUpstream({method:'GET',url:bad,headers:signed(bad),secret:SECRET}));
});

test('worker signature matches the relay signature',async()=>{
 assert.equal(await signRelayPath(SECRET,'1765000000000',NONCE,'/v1/accounts'),signRelayRequest(SECRET,'1765000000000',NONCE,'/v1/accounts'));
});

const env={INVEST_TOSS_READONLY_ENABLED:'true',TOSS_RELAY_URL:'https://relay.example.test',TOSS_RELAY_SHARED_SECRET:SECRET};

test('client is off by default and refuses non-https relay urls',async()=>{
 assert.equal((await fetchTossAccounts({})).code,'TOSS_READONLY_DISABLED');
 assert.equal(tossRelayConfig({...env,TOSS_RELAY_URL:'http://1.2.3.4'}).configured,false);
 assert.equal((await fetchTossAccounts({...env,TOSS_RELAY_URL:''})).code,'TOSS_RELAY_NOT_CONFIGURED');
});

test('client signs GETs that the relay accepts and normalizes holdings',async()=>{
 const holdings={result:{marketValue:{amount:{krw:'820000',usd:null}},items:[{symbol:'005930',name:'삼성전자',marketCountry:'KR',currency:'KRW',quantity:'10',marketValue:{amount:'820000'}}]}};
 let seenPlan;
 const fetchImpl=async(url,init)=>{
  assert.equal(init.method,'GET');
  const u=new URL(url);
  seenPlan=planUpstream({method:'GET',url:u.pathname+u.search,headers:init.headers,secret:SECRET});
  return new Response(JSON.stringify(holdings),{status:200});
 };
 const r=await fetchTossHoldings(env,'AB12',{fetchImpl});
 assert.equal(r.ok,true);assert.equal(r.holdings.positions[0].symbol,'005930');assert.equal(seenPlan.account,'AB12');
 assert.equal((await fetchTossHoldings(env,'../x',{fetchImpl})).code,'ACCOUNT_REQUIRED');
 const acc=await fetchTossAccounts(env,{fetchImpl:async()=>new Response(JSON.stringify({result:[{accountSeq:'AB12',accountType:'BROKERAGE',accountNo:'123-45-678'}]}),{status:200})});
 assert.deepEqual(acc.accounts,[{accountSeq:'AB12',type:'BROKERAGE'}]);
 assert.doesNotMatch(JSON.stringify(acc),/123-45-678/);
});

test('relay error codes pass through without upstream bodies',async()=>{
 const r=await fetchTossAccounts(env,{fetchImpl:async()=>new Response(JSON.stringify({ok:false,code:'TOSS_IP_NOT_ALLOWED',detail:'secret stuff'}),{status:502})});
 assert.equal(r.code,'TOSS_IP_NOT_ALLOWED');assert.doesNotMatch(JSON.stringify(r),/secret stuff/);
});

test('public health is data-free',async()=>{
 assert.equal((await tossRelayHealth({})).relayConfigured,false);
 const h=await tossRelayHealth(env,{fetchImpl:async()=>new Response(JSON.stringify({ok:true,service:'ekodi-toss-readonly-relay',configured:true}),{status:200})});
 assert.equal(h.relayReachable,true);assert.equal(h.tossConfigured,true);assert.equal(h.orders,'impossible');
 assert.doesNotMatch(JSON.stringify(h),/relay\.example|ssss/);
 const res=await handleTossRelayHealth(new Request('https://ekodi.kr/api/control/invest/toss-relay/health'),{});
 assert.equal(res.status,200);
 assert.equal(await handleTossRelayHealth(new Request('https://ekodi.kr/api/control/x'),{}),null);
});

const HOLD={result:{marketValue:{amount:{krw:'820000',usd:null}},items:[{symbol:'005930',name:'삼성전자',marketCountry:'KR',currency:'KRW',quantity:'10',marketValue:{amount:'820000'}}]}};

test('push signatures match between PC relay and Worker',async()=>{
 assert.equal(await signPushBodyWeb(SECRET,'1765000000000',NONCE,'{"a":1}'),signPushBody(SECRET,'1765000000000',NONCE,'{"a":1}'));
});

test('push window is weekdays 08-20 KST at the configured interval',()=>{
 const kst=(d,h,m=0)=>Date.UTC(2026,11,d,h,m)-9*3600e3;
 assert.equal(pushDue(kst(8,7,59),0),false);assert.equal(pushDue(kst(8,8),0),true);
 assert.equal(pushDue(kst(8,9),kst(8,8,40)),false);assert.equal(pushDue(kst(8,9,10),kst(8,8,40)),true);
 assert.equal(pushDue(kst(13,10),0),false,'Sunday');
});

function db(){
 const sqlite=new DatabaseSync(':memory:');
 for(const f of ['202612081800_invest_toss_push_snapshot.sql','202612082100_invest_toss_relay_lease.sql'])sqlite.exec(fs.readFileSync(new URL('../migrations/'+f,import.meta.url),'utf8'));
 const st=(sql,p=[])=>({bind(...v){return st(sql,v)},async first(){return sqlite.prepare(sql).get(...p)||null},async run(){const r=sqlite.prepare(sql).run(...p);return {meta:{changes:Number(r.changes)}}}});
 return {sqlite,prepare:sql=>st(sql)};
}

test('PC collects GET-only, pushes signed snapshot, Worker verifies and stores without account numbers',async()=>{
 process.env.TOSS_CLIENT_ID='id';process.env.TOSS_CLIENT_SECRET='sec';
 __resetTokenForTest();
 const calls=[];
 const toss=async(url,init)=>{calls.push([init.method,String(url)]);
  if(String(url).endsWith('/oauth2/token'))return new Response(JSON.stringify({access_token:'T',expires_in:3600}),{status:200});
  if(String(url).endsWith('/api/v1/accounts'))return new Response(JSON.stringify({result:[{accountSeq:'AB12',accountType:'BROKERAGE',accountNo:'123-45-678'}]}),{status:200});
  return new Response(JSON.stringify(HOLD),{status:200});};
 const body=await collectSnapshot(toss);
 assert.equal(body.status,'ok');assert.equal(body.accounts.length,1);assert.equal(body.accounts[0].accountSeq,'AB12');
 assert.deepEqual(calls.map(c=>c[0]),['POST','GET','GET']);
 assert.equal(calls.find(c=>c[1].includes('holdings'))[0],'GET');
 for(const [m] of calls)assert.ok(m==='GET'||m==='POST');
 for(const [m,u] of calls)if(m==='POST')assert.match(u,/oauth2\/token$/);
 const DB=db();const env={DB,INVEST_TOSS_READONLY_ENABLED:'true',TOSS_RELAY_SHARED_SECRET:SECRET};
 let captured;
 const status=await pushSnapshot(body,{secret:SECRET,url:'https://ekodi.kr/api/control/invest/toss-snapshot',fetchImpl:async(url,init)=>{captured=new Request(url,init);return handleTossSnapshotPush(captured.clone(),env)}});
 assert.equal(status,200);
 const row=DB.sqlite.prepare('SELECT status,accounts,positions,snapshot_json FROM investment_toss_snapshots').get();
 assert.equal(row.positions,1);assert.doesNotMatch(row.snapshot_json,/123-45-678/);
 // Replay of the exact same signed request is refused.
 assert.equal((await handleTossSnapshotPush(captured.clone(),env)).status,401);
 // Tampered body is refused.
 const bad=new Request(captured.url,{method:'POST',headers:captured.headers,body:JSON.stringify({...body,status:'failed'})});
 assert.equal((await handleTossSnapshotPush(bad,env)).status,401);
});

test('receiver is off unless enabled and rejects bad snapshots',async()=>{
 assert.equal((await handleTossSnapshotPush(new Request('https://ekodi.kr/api/control/invest/toss-snapshot',{method:'POST',body:'{}'}),{})).status,503);
 assert.equal((await handleTossSnapshotPush(new Request('https://ekodi.kr/api/control/invest/toss-snapshot'),{})).status,405);
 assert.equal(reduceSnapshot({schema:'x'}).ok,false);
 assert.equal(reduceSnapshot({schema:'ekodi.invest.toss-push-snapshot.v1',collectedAt:'2026-12-08T00:00:00Z',accounts:[{accountSeq:'../x'}]}).code,'SNAPSHOT_ACCOUNT_INVALID');
 const r=reduceSnapshot({schema:'ekodi.invest.toss-push-snapshot.v1',collectedAt:'2026-12-08T00:00:00Z',status:'failed',code:'TOSS_IP_NOT_ALLOWED',accounts:[]});
 assert.equal(r.snapshot.code,'TOSS_IP_NOT_ALLOWED');assert.equal(r.snapshot.liveOrdersEnabled,false);
});

test('lease: one PC at a time, release on blocked IP alerts once, standby takes over',async()=>{
 const DB=db();const env={DB,INVEST_TOSS_READONLY_ENABLED:'true',TOSS_RELAY_SHARED_SECRET:SECRET};
 const alerts=[];const notify=async(e,n)=>{alerts.push(n);return {ok:true}};
 let now=Date.UTC(2026,11,9,1,0);
 const call=async(id,body)=>{process.env.TOSS_RELAY_ID=id;
  return requestLease(body,{secret:SECRET,now,url:'https://ekodi.kr/api/control/invest/toss-lease',fetchImpl:async(url,init)=>handleTossLease(new Request(url,init),env,{now,notify})});};
 assert.equal((await call('HOME-PC',{publicIp:'1.2.3.4'})).granted,true);
 assert.equal((await call('CHURCH-PC',{publicIp:'5.6.7.8'})).granted,false);
 // HOME is refused by Toss: releases and the owner is alerted once for this IP.
 assert.equal((await call('HOME-PC',{publicIp:'1.2.3.9',lastCode:'TOSS_IP_NOT_ALLOWED',release:true})).granted,false);
 await call('HOME-PC',{publicIp:'1.2.3.9',lastCode:'TOSS_IP_NOT_ALLOWED',release:true});
 assert.equal(alerts.length,1);assert.match(alerts[0].lines[0],/1\.2\.3\.9/);assert.equal(alerts[0].source,'invest');
 assert.equal((await call('CHURCH-PC',{publicIp:'5.6.7.8'})).granted,true);
 // CHURCH holds; OFFICE must wait until the 45-minute lease lapses.
 assert.equal((await call('OFFICE-PC',{})).granted,false);
 now+=46*60e3;
 assert.equal((await call('OFFICE-PC',{})).granted,true);
 const sum=await readTossRelaySummary(env,now);
 assert.equal(sum.relaysRegistered,3);assert.equal(sum.activeRelay,true);
 assert.doesNotMatch(JSON.stringify(sum),/PC|\d+\.\d+\.\d+\.\d+/);
 delete process.env.TOSS_RELAY_ID;
});

test('lease rejects bad relay ids and only stores valid IPs',async()=>{
 assert.equal(validPublicIp('1.2.3.4'),true);assert.equal(validPublicIp('999.1.1.1'),false);assert.equal(validPublicIp('<script>'),false);
 const DB=db();const env={DB,INVEST_TOSS_READONLY_ENABLED:'true',TOSS_RELAY_SHARED_SECRET:SECRET};
 const now=Date.now();const text=JSON.stringify({relayId:'../x'});const nonce='ab'.repeat(16);
 const req=new Request('https://ekodi.kr/api/control/invest/toss-lease',{method:'POST',headers:{'x-ekodi-timestamp':String(now),'x-ekodi-nonce':nonce,'x-ekodi-signature':signPushBody(SECRET,String(now),nonce,text,'/api/control/invest/toss-lease')},body:text});
 assert.equal((await handleTossLease(req,env,{now})).status,400);
 // A push signature cannot be replayed against the lease path.
 const t2=JSON.stringify({relayId:'A'});const n2='cd'.repeat(16);
 const cross=new Request('https://ekodi.kr/api/control/invest/toss-lease',{method:'POST',headers:{'x-ekodi-timestamp':String(now),'x-ekodi-nonce':n2,'x-ekodi-signature':signPushBody(SECRET,String(now),n2,t2)},body:t2});
 assert.equal((await handleTossLease(cross,env,{now})).status,401);
});

test('relayStep: standby PC stays quiet, leader pushes, blocked IP hands over',async()=>{
 process.env.TOSS_CLIENT_ID='id';process.env.TOSS_CLIENT_SECRET='sec';process.env.TOSS_RELAY_ID='HOME-PC';
 __resetTokenForTest();
 const now=Date.UTC(2026,11,9,1,0);
 let granted=true,blocked=false;const leaseBodies=[];let pushes=0;
 const fetchImpl=async(url,init={})=>{
  const u=String(url);
  if(u.includes('ipify'))return new Response('1.2.3.4');
  if(u.endsWith('/toss-lease')){const b=JSON.parse(init.body);leaseBodies.push(b);return new Response(JSON.stringify({ok:true,granted:granted&&!b.release,leaseUntil:new Date(now+45*60e3).toISOString()}));}
  if(u.endsWith('/toss-snapshot')){pushes++;return new Response('{"ok":true}');}
  if(u.endsWith('/oauth2/token'))return new Response(JSON.stringify({access_token:'T',expires_in:3600}));
  if(u.endsWith('/api/v1/accounts'))return blocked?new Response('{}',{status:403}):new Response(JSON.stringify({result:[{accountSeq:'AB12'}]}));
  return new Response(JSON.stringify(HOLD));
 };
 granted=false;
 const st={leaseUntil:0,lastPushAt:0,lastLeaseTry:0};
 assert.equal(await relayStep(st,{now,fetchImpl}),'standby');assert.equal(pushes,0);
 assert.equal(await relayStep(st,{now:now+60e3,fetchImpl}),'standby');assert.equal(leaseBodies.length,1,'retry only every 5 min');
 granted=true;
 assert.equal(await relayStep(st,{now:now+6*60e3,fetchImpl}),'pushed');assert.equal(pushes,1);
 assert.equal(await relayStep(st,{now:now+7*60e3,fetchImpl}),'leader_idle');
 blocked=true;
 assert.equal(await relayStep(st,{now:now+40*60e3,fetchImpl}),'released_ip_not_allowed');
 assert.equal(leaseBodies.at(-1).release,true);assert.equal(leaseBodies.at(-1).lastCode,'TOSS_IP_NOT_ALLOWED');
 assert.equal(await relayStep(st,{now:now+50*60e3,fetchImpl}),'blocked_ip_backoff');
 delete process.env.TOSS_RELAY_ID;
});

test('token errors map to documented Toss causes without echoing descriptions',()=>{
 assert.equal(tokenErrorCode(401,{error:'invalid_client',error_description:'Client authentication failed: client_secret'}),'TOSS_INVALID_CLIENT_SECRET');
 assert.equal(tokenErrorCode(401,{error:'invalid_client',error_description:'Client authentication failed.'}),'TOSS_INVALID_CLIENT');
 assert.equal(tokenErrorCode(403,{error:'access_denied',error_description:'IP address not allowed'}),'TOSS_IP_NOT_ALLOWED');
 assert.equal(tokenErrorCode(403,{code:'edge-blocked'}),'TOSS_EDGE_BLOCKED');
 assert.equal(tokenErrorCode(400,{error:'invalid_request'}),'TOSS_INVALID_REQUEST');
 assert.equal(tokenErrorCode(429,null),'TOSS_RATE_LIMITED');
 assert.equal(tokenErrorCode(500,null),'TOSS_TOKEN_FAILED_500');
});

test('pasted keys are trimmed before the token request',async()=>{
 process.env.TOSS_CLIENT_ID='  abc \n';process.env.TOSS_CLIENT_SECRET='xyz\r\n';__resetTokenForTest();
 let sent;
 await collectSnapshot(async(url,init)=>{if(String(url).endsWith('/oauth2/token')){sent=String(init.body);return new Response(JSON.stringify({error:'invalid_client'}),{status:401});}return new Response('{}');});
 assert.match(sent,/client_id=abc&/);assert.match(sent,/client_secret=xyz$/);
});

test('heartbeat records presence outside market hours without taking the lease',async()=>{
 const DB=db();const env={DB,INVEST_TOSS_READONLY_ENABLED:'true',TOSS_RELAY_SHARED_SECRET:SECRET};
 const now=Date.UTC(2026,11,8,16,30); // 01:30 KST
 process.env.TOSS_RELAY_ID='HOME-PC';process.env.TOSS_RELAY_SHARED_SECRET=SECRET;
 const fetchImpl=async(url,init={})=>{const u=String(url);
  if(u.includes('ipify'))return new Response('1.2.3.4');
  if(u.endsWith('/toss-lease'))return handleTossLease(new Request(u,init),env,{now});
  throw new Error('no toss call expected at night');};
 const st={leaseUntil:0,lastPushAt:0,lastLeaseTry:0};
 assert.equal(await relayStep(st,{now,fetchImpl}),'heartbeat');
 assert.equal(await relayStep(st,{now:now+60e3,fetchImpl}),'outside_window');
 const sum=await readTossRelaySummary(env,now);
 assert.equal(sum.relaysRegistered,1);assert.equal(sum.relaysOnline,1);assert.equal(sum.activeRelay,false);
 assert.equal(DB.sqlite.prepare('SELECT COUNT(*) n FROM investment_toss_relay_lease').get().n,0);
 delete process.env.TOSS_RELAY_ID;delete process.env.TOSS_RELAY_SHARED_SECRET;
});
