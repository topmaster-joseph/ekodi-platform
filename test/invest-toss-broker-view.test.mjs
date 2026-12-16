import test from 'node:test';
import assert from 'node:assert/strict';
import { tossSnapshotToView, buildTossBrokerView } from '../invest-toss-broker-view.js';

const now=Date.parse('2026-12-10T10:00:00Z');
const snap=(collectedAt='2026-12-10T09:30:00Z')=>({collected_at:collectedAt,snapshot_json:JSON.stringify({schema:'ekodi.invest.toss-snapshot.v1',collectedAt,status:'ok',accounts:[{accountSeq:'AB12',holdings:{totals:{KRWMinor:'82000000'},positions:[
 {symbol:'005930',market:'KR',currency:'KRW',name:'삼성전자',quantity:'10',marketValueMinor:'82000000'},
 {symbol:'AAPL',market:'US',currency:'USD',name:'Apple',quantity:'1.5',marketValueMinor:'34050'},
 {symbol:'../x',market:'KR',currency:'KRW',quantity:'1',marketValueMinor:'1'}]}}]})});

test('fresh snapshot becomes a read-only connected view the UI contract accepts',async()=>{
 const v=await tossSnapshotToView(snap(),{now,strongMfaVerified:true});
 assert.equal(v.connection,'connected-readonly');assert.equal(v.readOnly,true);assert.equal(v.liveOrdersEnabled,false);assert.equal(v.orderExecutionPerformed,false);
 assert.equal(v.snapshot.positions.length,2,'invalid symbol dropped');
 assert.equal(v.snapshot.holdingsMinor,'82000000','USD not added to KRW total');
 assert.equal(v.snapshot.cashMinor,null);assert.match(v.snapshot.accountRef,/^acct_[0-9a-f]{16}$/);
 assert.doesNotMatch(JSON.stringify(v),/AB12/,'accountSeq never exposed');
 assert.equal(v.blockers.length,0);assert.ok(v.validation.checks.every(c=>c.label&&c.status));
 assert.match(v.notice,/해외 종목 1개/);
});

test('stale, missing and no-OTP cases never show real balances',async()=>{
 const stale=await tossSnapshotToView(snap('2026-12-08T09:00:00Z'),{now,strongMfaVerified:true});
 assert.deepEqual(stale.blockers,['TOSS_SNAPSHOT_STALE']);assert.match(stale.label,/오래된/);
 const none=await tossSnapshotToView(null,{now,strongMfaVerified:true});
 assert.equal(none.snapshot,null);assert.deepEqual(none.blockers,['TOSS_PC_RELAY_NO_SNAPSHOT']);
 const noMfa=await buildTossBrokerView({db:{prepare(){throw new Error('must not read')}},now,strongMfaVerified:false});
 assert.equal(noMfa.snapshot,null);assert.deepEqual(noMfa.blockers,['STRONG_MFA_AAL2_REQUIRED']);
 const bad=await tossSnapshotToView({collected_at:'x',snapshot_json:'{'},{now,strongMfaVerified:true});
 assert.equal(bad.connection,'error');assert.equal(bad.snapshot,null);
});

test('reads only the newest successful snapshot',async()=>{
 let sql;const db={prepare(q){sql=q;return {first:async()=>snap()}}};
 const v=await buildTossBrokerView({db,now,strongMfaVerified:true});
 assert.match(sql,/status='ok' ORDER BY id DESC LIMIT 1/);assert.equal(v.connection,'connected-readonly');
});
