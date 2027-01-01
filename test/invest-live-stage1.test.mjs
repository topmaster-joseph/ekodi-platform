import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { LIVE_STAGE1, validateStage1Order, inApprovalWindow, handleOwnerStage1, relayClaim, relayReport, stage1Usage } from '../invest-live-stage1.js';
import { checkOrderLocally, ordersStep, inOrderHours } from '../tools/toss-readonly-relay/relay.mjs';

const kst=(d,h,m=0)=>Date.UTC(2027,0,d,h,m)-9*3600e3; // Jan 2027: 4=Mon
const MON=4;
function db(){
 const sqlite=new DatabaseSync(':memory:');
 for(const f of ['202612081800_invest_toss_push_snapshot.sql','202612082100_invest_toss_relay_lease.sql','202701010900_invest_live_stage1_orders.sql'])
  sqlite.exec(fs.readFileSync(new URL('../migrations/'+f,import.meta.url),'utf8'));
 const st=(sql,p=[])=>({bind(...v){return st(sql,v)},async first(){return sqlite.prepare(sql).get(...p)||null},async all(){return {results:sqlite.prepare(sql).all(...p)}},async run(){const r=sqlite.prepare(sql).run(...p);return {meta:{changes:Number(r.changes)}}}});
 return {sqlite,prepare:sql=>st(sql)};
}
const ctx={subject:{type:'person',key:'owner'}};
const json=(req,env,obj,status=200)=>new Response(JSON.stringify(obj),{status});
const call=async(env,method,path,payload,{aal2=true,now=kst(MON,10)}={})=>{
 const req=new Request('https://ekodi.kr/workspace-api'+path,{method,body:payload?JSON.stringify(payload):undefined});
 const r=await handleOwnerStage1(req,env,ctx,{path,json,body:async q=>q.json().catch(()=>null),aal2,now});
 return {status:r.status,data:await r.json()};
};

test('caps are the owner-approved values',()=>{
 assert.equal(LIVE_STAGE1.totalCapitalKrw,1_000_000);assert.equal(LIVE_STAGE1.perOrderKrw,100_000);assert.equal(LIVE_STAGE1.dailyBuyKrw,300_000);
});

test('validation enforces symbol, LIMIT integers, per-order, daily, total caps, confirmation and hours',()=>{
 const now=kst(MON,10);const ok={symbol:'005930',side:'BUY',quantity:1,limitPrice:55000,confirmAmount:55000};
 assert.equal(validateStage1Order(ok,{now}).ok,true);
 assert.equal(validateStage1Order({...ok,symbol:'AAPL'},{now}).code,'SYMBOL_KR_6_DIGITS_REQUIRED');
 assert.equal(validateStage1Order({...ok,quantity:2,confirmAmount:110000},{now}).code,'PER_ORDER_CAP_EXCEEDED');
 assert.equal(validateStage1Order({...ok,confirmAmount:50000},{now}).code,'AMOUNT_CONFIRMATION_MISMATCH');
 assert.equal(validateStage1Order({...ok,quantity:1.5},{now}).code,'QUANTITY_INVALID');
 assert.equal(validateStage1Order(ok,{now,usage:{dailyBuyKrw:260000,openExposureKrw:0}}).code,'DAILY_BUY_CAP_EXCEEDED');
 assert.equal(validateStage1Order(ok,{now,usage:{dailyBuyKrw:0,openExposureKrw:960000}}).code,'TOTAL_CAPITAL_CAP_EXCEEDED');
 assert.equal(validateStage1Order({...ok,side:'SELL'},{now,usage:{dailyBuyKrw:300000,openExposureKrw:1000000}}).ok,true,'sells are not blocked by buy caps');
 assert.equal(inApprovalWindow(kst(MON,8,59)),false);assert.equal(inApprovalWindow(kst(MON,15,21)),false);assert.equal(inApprovalWindow(kst(MON+5,10)),false,'Saturday');
 assert.equal(validateStage1Order(ok,{now:kst(MON,16)}).code,'OUTSIDE_APPROVAL_WINDOW');
});

test('owner path: disabled, no OTP, halt and caps all refuse; approved order is created',async()=>{
 const DB=db();
 assert.equal((await call({DB},'POST','/v1/invest/autopilot/live/stage1/orders',{})).data.error,'LIVE_STAGE1_DISABLED');
 const env={DB,INVEST_LIVE_STAGE1_ENABLED:'true'};
 assert.equal((await call(env,'POST','/v1/invest/autopilot/live/stage1/orders',{},{aal2:false})).data.error,'STRONG_MFA_AAL2_REQUIRED');
 const o={symbol:'005930',side:'BUY',quantity:1,limitPrice:90000,confirmAmount:90000};
 const a=await call(env,'POST','/v1/invest/autopilot/live/stage1/orders',o);
 assert.equal(a.status,200);assert.equal(a.data.status,'approved');
 await call(env,'POST','/v1/invest/autopilot/live/stage1/orders',o);await call(env,'POST','/v1/invest/autopilot/live/stage1/orders',o);
 const d=await call(env,'POST','/v1/invest/autopilot/live/stage1/orders',o);
 assert.equal(d.data.error,'DAILY_BUY_CAP_EXCEEDED','4th 90k buy exceeds 300k/day');
 const st=await call(env,'GET','/v1/invest/autopilot/live/stage1');
 assert.equal(st.data.usage.dailyBuyKrw,270000);assert.equal(st.data.orders.length,3);assert.equal(st.data.legacyLiveOrdersEndpoint,'locked-423');
 await call(env,'POST','/v1/invest/autopilot/live/stage1/halt',{halted:true});
 assert.equal(DB.sqlite.prepare("SELECT COUNT(*) n FROM investment_live_orders WHERE status='approved'").get().n,0,'halt cancels approvals');
 assert.equal((await call(env,'POST','/v1/invest/autopilot/live/stage1/orders',o)).data.error,'LIVE_STAGE1_HALTED');
});

async function leaseTo(DB,id,now){DB.sqlite.prepare('INSERT OR REPLACE INTO investment_toss_relay_lease(id,holder,expires_at,updated_at) VALUES(1,?,?,?)').run(id,new Date(now+30*60e3).toISOString(),new Date(now).toISOString())}

test('relay: only the lease holder claims; approvals expire after 10 minutes; reports finalize and notify',async()=>{
 const DB=db();const env={DB,INVEST_LIVE_STAGE1_ENABLED:'true'};const now=kst(MON,10);
 const a=await call(env,'POST','/v1/invest/autopilot/live/stage1/orders',{symbol:'069500',side:'BUY',quantity:2,limitPrice:40000,confirmAmount:80000},{now});
 assert.equal((await relayClaim(DB,'HOME-PC',{now})).reason,'NOT_LEASE_HOLDER');
 await leaseTo(DB,'HOME-PC',now);
 const c=await relayClaim(DB,'HOME-PC',{now:now+60e3});
 assert.equal(c.orders.length,1);assert.equal(c.orders[0].orderType,'LIMIT');assert.equal(c.orders[0].clientOrderId,'ekodi-'+a.data.id);
 assert.equal((await relayClaim(DB,'HOME-PC',{now:now+90e3})).orders[0].retry,true,'unconfirmed dispatch is re-sent');
 assert.equal((await relayReport(DB,'OTHER-PC',{id:a.data.id,outcome:'submitted',tossOrderId:'T1'},{now})).code,'ORDER_NOT_DISPATCHED_TO_RELAY');
 const s1=await relayReport(DB,'HOME-PC',{id:a.data.id,outcome:'submitted',tossOrderId:'T1'},{now:now+2*60e3});
 assert.equal(s1.status,'submitted');assert.equal(s1.notice,null);
 const s2=await relayReport(DB,'HOME-PC',{id:a.data.id,outcome:'submitted',tossOrderId:'T1',tossStatus:'FILLED',execution:{filledQuantity:2,averageFilledPrice:39950,filledAmount:79900}},{now:now+3*60e3});
 assert.equal(s2.status,'filled');assert.match(s2.notice.subject,/체결 완료/);assert.equal(s2.notice.source,'invest');
 const usage=await stage1Usage(DB,ctx.subject,now);assert.equal(usage.openExposureKrw,79900);
 // A second approval left unclaimed for over 10 minutes expires.
 await call(env,'POST','/v1/invest/autopilot/live/stage1/orders',{symbol:'069500',side:'BUY',quantity:1,limitPrice:40000,confirmAmount:40000},{now});
 await relayClaim(DB,'NOBODY',{now:now+11*60e3});
 assert.equal(DB.sqlite.prepare("SELECT COUNT(*) n FROM investment_live_orders WHERE status='expired'").get().n,1);
});

test('relay: halted or disabled server hands out no orders',async()=>{
 const DB=db();const env={DB,INVEST_LIVE_STAGE1_ENABLED:'true'};const now=kst(MON,10);
 await call(env,'POST','/v1/invest/autopilot/live/stage1/orders',{symbol:'069500',side:'BUY',quantity:1,limitPrice:40000,confirmAmount:40000},{now});
 await leaseTo(DB,'HOME-PC',now);
 assert.equal((await relayClaim(DB,'HOME-PC',{now,enabled:false})).orders.length,0);
});

test('PC local check refuses anything outside stage-1 even if the server asked',()=>{
 const cfg={enabled:true,maxKrw:100000};const o={symbol:'005930',side:'BUY',orderType:'LIMIT',quantity:'1',price:'55000',clientOrderId:'ekodi-'+'0'.repeat(8)+'-0000-0000-0000-'+'0'.repeat(12)};
 assert.equal(checkOrderLocally(o,cfg),null);
 assert.equal(checkOrderLocally(o,{enabled:false,maxKrw:100000}),'PC_ORDERS_DISABLED');
 assert.equal(checkOrderLocally({...o,orderType:'MARKET'},cfg),'PC_LIMIT_ONLY');
 assert.equal(checkOrderLocally({...o,quantity:'3'},cfg),'PC_CAP_EXCEEDED');
 assert.equal(checkOrderLocally({...o,symbol:'AAPL'},cfg),'PC_SYMBOL_NOT_KR');
 assert.equal(inOrderHours(kst(MON,15,31)),false);assert.equal(inOrderHours(kst(MON,9)),true);
});

test('PC ordersStep: creates a LIMIT order with clientOrderId, reports Toss result, never runs when off',async()=>{
 process.env.TOSS_CLIENT_ID='id';process.env.TOSS_CLIENT_SECRET='sec';process.env.TOSS_RELAY_SHARED_SECRET='s'.repeat(40);process.env.TOSS_RELAY_ID='HOME-PC';
 const now=kst(MON,10);const calls=[];const reports=[];
 const id='11111111-2222-3333-4444-555555555555';
 const fetchImpl=async(url,init={})=>{const u=String(url);calls.push([init.method||'GET',u,init.body]);
  if(u.endsWith('/toss-orders/claim'))return new Response(JSON.stringify({ok:true,orders:[{id,clientOrderId:'ekodi-'+id,symbol:'005930',side:'BUY',orderType:'LIMIT',quantity:'1',price:'55000'}],cancels:[],polls:[]}));
  if(u.endsWith('/toss-orders/report')){reports.push(JSON.parse(init.body));return new Response('{"ok":true}');}
  if(u.endsWith('/oauth2/token'))return new Response(JSON.stringify({access_token:'T',expires_in:3600}));
  if(u.endsWith('/api/v1/accounts'))return new Response(JSON.stringify({result:[{accountSeq:'AB12'}]}));
  if(u.endsWith('/api/v1/orders'))return new Response(JSON.stringify({result:{orderId:'TOSS-1',clientOrderId:'ekodi-'+id}}));
  return new Response('{}',{status:404});};
 process.env.TOSS_ORDER_ENABLED='false';
 assert.equal(await ordersStep({now,fetchImpl}),'orders_idle');assert.equal(calls.length,0);
 process.env.TOSS_ORDER_ENABLED='true';
 await ordersStep({now,fetchImpl});
 const create=calls.find(c=>c[1].endsWith('/api/v1/orders'));
 assert.equal(create[0],'POST');const b=JSON.parse(create[2]);
 assert.deepEqual(b,{clientOrderId:'ekodi-'+id,symbol:'005930',side:'BUY',orderType:'LIMIT',quantity:'1',price:'55000'});
 assert.equal(reports[0].outcome,'submitted');assert.equal(reports[0].tossOrderId,'TOSS-1');
 for(const k of ['TOSS_ORDER_ENABLED','TOSS_RELAY_ID'])delete process.env[k];
});
