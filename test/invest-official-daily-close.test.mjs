import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { normalizeOfficialRow, latestOfficialClose, markLedgerToOfficialClose, officialSyncDue, fetchOfficialDailyClose, normalizeSymbols, OFFICIAL_DATA_SOURCE } from '../invest-official-market-data.js';
import { runInvestAutopilotSchedule, runOfficialDataKeyProbe, handleOfficialDataHealth } from '../invest-autopilot-runtime.js';

const kst=(y,m,d,hh=0,mm=0)=>Date.UTC(y,m-1,d,hh,mm)-9*3600e3;
const row=(o={})=>({basDt:'20261207',srtnCd:'069500',itmsNm:'KODEX 200',mrktCtg:'KOSPI',clpr:'41,250',vs:'-150',mkp:'41300',hipr:'41500',lopr:'41000',trqu:'1234567',...o});
const body=items=>JSON.stringify({response:{header:{resultCode:'00',resultMsg:'NORMAL SERVICE.'},body:{items:{item:items}}}});

test('normalizes an official row and derives the previous close',()=>{
 const q=normalizeOfficialRow(row(),'069500');
 assert.equal(q.close,41250);assert.equal(q.prevClose,41400);assert.equal(q.tradeDay,'2026-12-07');
 assert.equal(q.source,OFFICIAL_DATA_SOURCE);
});

test('rejects invalid, mismatched or non-integer rows instead of guessing',()=>{
 assert.equal(normalizeOfficialRow(row({clpr:'1e5'}),'069500'),null);
 assert.equal(normalizeOfficialRow(row({clpr:'0'}),'069500'),null);
 assert.equal(normalizeOfficialRow(row({srtnCd:'005930'}),'069500'),null);
 assert.equal(normalizeOfficialRow(row({basDt:'2026-12-07'}),'069500'),null);
 assert.deepEqual(normalizeSymbols(['069500','069500','bad','a00593',null]),['069500','A00593']);
});

test('picks the newest close and refuses data older than seven days',()=>{
 const rows=[row({basDt:'20261204',clpr:'40000'}),row()];
 assert.equal(latestOfficialClose(rows,'069500',kst(2026,12,8,14)).close,41250);
 assert.equal(latestOfficialClose([row({basDt:'20261120'})],'069500',kst(2026,12,8,14)),null);
});

test('marks only positions that have an official close',()=>{
 const {ledger,marked,unmarked}=markLedgerToOfficialClose({cash:1,positions:[{symbol:'069500',qty:2,price:40000,avgCost:40000},{symbol:'AAPL',qty:1,price:10}]},{'069500':{close:41250,tradeDay:'2026-12-07'}});
 assert.equal(marked,1);assert.equal(unmarked,1);
 assert.equal(ledger.positions[0].price,41250);assert.equal(ledger.positions[1].price,10);
});

test('sync window opens at 14:00 KST once per day',()=>{
 assert.equal(officialSyncDue(kst(2026,12,8,13,59),null),false);
 assert.equal(officialSyncDue(kst(2026,12,8,14,0),null),true);
 assert.equal(officialSyncDue(kst(2026,12,8,15,0),'2026-12-08'),false);
});

test('fails closed without a key and never leaks the key',async()=>{
 assert.equal((await fetchOfficialDailyClose({},'069500')).error,'OFFICIAL_DATA_NOT_CONFIGURED');
 let seen;
 const r=await fetchOfficialDailyClose({DATA_GO_KR_SERVICE_KEY:'SECRET-KEY'},'069500',{now:kst(2026,12,8,14),fetchImpl:async url=>{seen=url;return new Response(body([row()]),{status:200})}});
 assert.equal(r.ok,true);assert.match(seen,/getStockPriceInfo_V2/);assert.match(seen,/likeSrtnCd=069500/);
 assert.doesNotMatch(JSON.stringify(r),/SECRET-KEY/);
});

test('falls back to the legacy endpoint and stops on a rejected key',async()=>{
 const urls=[];
 const r=await fetchOfficialDailyClose({DATA_GO_KR_SERVICE_KEY:'k'},'069500',{now:kst(2026,12,8,14),fetchImpl:async url=>{urls.push(url);return urls.length===1?new Response('x',{status:500}):new Response(body(row()),{status:200})}});
 assert.equal(r.ok,true);assert.equal(urls.length,2);assert.match(urls[1],/service\/GetStockSecuritiesInfoService/);
 const calls=[];
 const k=await fetchOfficialDailyClose({DATA_GO_KR_SERVICE_KEY:'k'},'069500',{fetchImpl:async url=>{calls.push(url);return new Response('<OpenAPI_ServiceResponse><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></OpenAPI_ServiceResponse>',{status:200})}});
 assert.equal(k.error,'OFFICIAL_DATA_KEY_REJECTED');assert.equal(calls.length,1);
});

function d1(){
 const sqlite=new DatabaseSync(':memory:');
 for(const f of ['0086_invest_autonomous_loop.sql','202610251300_invest_autopilot.sql','202612080900_invest_official_daily_close.sql'])
  sqlite.exec(fs.readFileSync(new URL('../migrations/'+f,import.meta.url),'utf8'));
 const statement=(sql,params=[])=>({bind(...v){return statement(sql,v)},async first(){return sqlite.prepare(sql).get(...params)||null},async all(){return {results:sqlite.prepare(sql).all(...params)}},
  async run(){const r=sqlite.prepare(sql).run(...params);return {meta:{changes:Number(r.changes)}}}});
 return {sqlite,prepare:sql=>statement(sql)};
}

test('daily schedule marks paper holdings to the official close once, with no orders',async()=>{
 const DB=d1();
 const ledger={cash:9_000_000,positions:[{symbol:'069500',qty:20,price:40000,avgCost:40000}],startEquity:9_800_000,dayStartEquity:9_800_000,dayKey:'2026-12-08',realizedPnl:0};
 DB.sqlite.prepare(`INSERT INTO investment_autopilot_accounts(subject_type,subject_key,state,policy_json,paper_ledger_json,paper_started_at,created_at,updated_at,updated_by) VALUES('person','p1','PAPER_TRADING','{}',?,?,?,?,?)`)
  .run(JSON.stringify(ledger),'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','owner');
 const env={DB,DATA_GO_KR_SERVICE_KEY:'k'};
 const original=globalThis.fetch;let calls=0;
 globalThis.fetch=async url=>{calls++;return new Response(body([row({srtnCd:String(url).includes('005930')?'005930':'069500'})]),{status:200})};
 try{
  const before=await runInvestAutopilotSchedule(env,{now:kst(2026,12,8,13,0)});
  assert.equal(before.results[0].officialData.skipped,'before_release_window');
  const first=await runInvestAutopilotSchedule(env,{now:kst(2026,12,8,14,10)});
  assert.equal(first.results[0].officialData.status,'ok');assert.equal(first.results[0].officialData.marked,1);
  const again=await runInvestAutopilotSchedule(env,{now:kst(2026,12,8,14,20)});
  assert.equal(again.results[0].officialData.skipped,'already_synced_today');
  assert.equal(before.officialProbe.status,'ok');
  assert.equal(calls,2); // one daily key probe + one holdings sync
 }finally{globalThis.fetch=original}
 const saved=JSON.parse(DB.sqlite.prepare('SELECT paper_ledger_json FROM investment_autopilot_accounts').get().paper_ledger_json);
 assert.equal(saved.positions[0].price,41250);assert.equal(saved.positions[0].priceSource,OFFICIAL_DATA_SOURCE);
 assert.equal(DB.sqlite.prepare('SELECT close_price FROM investment_official_daily_quotes').get().close_price,41250);
 assert.equal(DB.sqlite.prepare('SELECT COUNT(*) n FROM investment_autopilot_orders').get().n,0);
});

test('missing key is recorded as not configured without touching the ledger',async()=>{
 const DB=d1();
 DB.sqlite.prepare(`INSERT INTO investment_autopilot_accounts(subject_type,subject_key,state,policy_json,paper_ledger_json,paper_started_at,created_at,updated_at,updated_by) VALUES('person','p1','PAPER_TRADING','{}',?,?,?,?,?)`)
  .run(JSON.stringify({cash:1,positions:[{symbol:'069500',qty:1,price:1}]}),'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z','owner');
 const r=await runInvestAutopilotSchedule({DB},{now:kst(2026,12,8,14,10)});
 assert.equal(r.results[0].officialData.status,'not_configured');
 assert.equal(DB.sqlite.prepare('SELECT status FROM investment_official_sync_runs').get().status,'not_configured');
});

test('key probe runs at any hour, retries after 20 minutes on failure, and stops after success',async()=>{
 const DB=d1();let calls=0,good=false;
 const fetchImpl=async()=>{calls++;return good?new Response(body([row({basDt:'20261205',srtnCd:'005930'})]),{status:200}):new Response('<x>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</x>',{status:200})};
 const env={DB,DATA_GO_KR_SERVICE_KEY:'k'};
 const a=await runOfficialDataKeyProbe(env,{now:kst(2026,12,8,11,40),fetchImpl});
 assert.equal(a.status,'failed');assert.equal(a.errorCode,'OFFICIAL_DATA_KEY_REJECTED');
 assert.equal((await runOfficialDataKeyProbe(env,{now:kst(2026,12,8,12,0),fetchImpl})).skipped,'already_probed');
 good=true;
 const b=await runOfficialDataKeyProbe(env,{now:kst(2026,12,8,12,50),fetchImpl});
 assert.equal(b.status,'ok');assert.equal(b.tradeDay,'2026-12-05');
 assert.equal((await runOfficialDataKeyProbe(env,{now:kst(2026,12,8,14,50),fetchImpl})).skipped,'already_probed');
 assert.equal(calls,2);
 const res=await handleOfficialDataHealth(new Request('https://ekodi.kr/api/control/invest/official-data/health'),env);
 const json=await res.json();
 assert.equal(res.status,200);assert.equal(json.probe.status,'ok');assert.equal(json.keyPresent,true);
 assert.doesNotMatch(JSON.stringify(json),/"k"|41250|005930/);
 assert.equal(await handleOfficialDataHealth(new Request('https://ekodi.kr/api/control/other'),env),null);
 assert.equal((await handleOfficialDataHealth(new Request('https://ekodi.kr/api/control/invest/official-data/health',{method:'POST'}),env)).status,405);
});

test('probe without a key records not_configured',async()=>{
 const DB=d1();
 assert.equal((await runOfficialDataKeyProbe({DB},{now:kst(2026,12,8,9)})).status,'not_configured');
});

test('an empty answer moves on to the next endpoint and diagnostics carry field names only',async()=>{
 const urls=[];
 const r=await fetchOfficialDailyClose({DATA_GO_KR_SERVICE_KEY:'k'},'069500',{now:kst(2026,12,8,12),fetchImpl:async url=>{urls.push(url);return urls.length<2?new Response(body([{basDt:'20261205',srtnCd:'069500',closePrice:'41250'}]),{status:200}):new Response(body(row({basDt:'20261205'})),{status:200})}});
 assert.equal(r.ok,true);assert.equal(r.endpoint,2);assert.equal(urls.length,2);
 const miss=await fetchOfficialDailyClose({DATA_GO_KR_SERVICE_KEY:'k'},'069500',{now:kst(2026,12,8,12),fetchImpl:async()=>new Response(body([{basDt:'20261205',srtnCd:'069500',closePrice:'41250'}]),{status:200})});
 assert.equal(miss.error,'OFFICIAL_DATA_NO_RECENT_CLOSE');assert.equal(miss.diagnostics.length,2);
 assert.deepEqual(miss.diagnostics[0].fields,['basDt','srtnCd','closePrice']);assert.doesNotMatch(JSON.stringify(miss.diagnostics),/41250/);
});
