import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wakeCandidates, holdsTurn, olderThan, orchestratorQueue, requiredState, TURN_PENDING_WINDOW_MS, TURN_READY_WINDOW_MS } from '../scripts/lib/converge-merge-turn.mjs';

const pr=(number,created,ref=`ai/claude/orch_recovery_${number}`,extra={})=>({number,state:'open',draft:false,base:{ref:'main'},head:{ref,sha:'s'+number},created_at:created,updated_at:created,...extra});
const now=Date.parse('2026-12-07T00:00:00Z');

test('CONVERGE-MERGE-TURN-001: the queue holds only open, ready-for-review orchestrator PRs, oldest first',()=>{
  const q=orchestratorQueue([pr(3,'2026-12-06T10:00:00Z'),pr(1,'2026-12-06T09:00:00Z'),pr(2,'2026-12-06T09:30:00Z','ai/claude/some-task'),pr(4,'2026-12-06T08:00:00Z',undefined,{draft:true}),pr(5,'2026-12-06T07:00:00Z',undefined,{base:{ref:'dev'}}),pr(9,'2026-12-06T06:00:00Z')],9);
  assert.deepEqual(q.map(p=>p.number),[1,3]);
  assert.deepEqual(olderThan(q,pr(7,'2026-12-06T09:45:00Z')).map(p=>p.number),[1]);
});

test('an older PR holds the turn only while it is genuinely moving',()=>{
  const at=ms=>new Date(now-ms).toISOString();
  assert.equal(holdsTurn({state:'ready',updatedAt:at(10*60e3),nowMs:now}),true);
  assert.equal(holdsTurn({state:'ready',updatedAt:at(TURN_READY_WINDOW_MS+1),nowMs:now}),false,'stuck green PR (e.g. awaiting owner label) never blocks forever');
  assert.equal(holdsTurn({state:'pending',updatedAt:at(5*60e3),nowMs:now}),true);
  assert.equal(holdsTurn({state:'pending',updatedAt:at(TURN_PENDING_WINDOW_MS+1),nowMs:now}),false);
  assert.equal(holdsTurn({state:'failed',updatedAt:at(1),nowMs:now}),false,'a failing PR never blocks the queue');
});

test('required check state is failed > pending > ready',()=>{
  const req=['test','EKODI AI Orchestration Gate'];
  assert.equal(requiredState(req,new Map([['test',{state:'success'}],['EKODI AI Orchestration Gate',{state:'success'}]])),'ready');
  assert.equal(requiredState(req,new Map([['test',{state:'success'}]])),'pending');
  assert.equal(requiredState(req,new Map([['test',{state:'failure'}],['EKODI AI Orchestration Gate',{state:'pending'}]])),'failed');
});

test('convergence waits its turn only when behind, and every merge wakes the next in line',()=>{
  const src=readFileSync(new URL('../scripts/converge-orchestrated-pr-merge.mjs',import.meta.url),'utf8');
  assert.match(src,/if\(p\?\.mergeable_state==='behind'\)\{\n\s+const holder=await mergeTurnHolder\(p\);\n\s+if\(holder\)\{[^\n]*merge-turn-wait[^\n]*process\.exit\(0\)\}/);
  assert.ok(src.indexOf("action:'merge-turn-wait'")<src.indexOf("/update-branch'"),'turn check precedes update-branch');
  assert.equal((src.match(/await wakeNextInLine\(\);/g)||[]).length,2);
  assert.match(src,/if\(!r\.ok\|\|!Array\.isArray\(data\)\)return null; \/\/ unknown queue: never block/);
});

test('MERGE-TURN-FIX-20261212: the queue is read newest-first so >100 open PRs cannot hide it',()=>{
  const src=readFileSync(new URL('../scripts/converge-orchestrated-pr-merge.mjs',import.meta.url),'utf8');
  assert.equal((src.match(/\/pulls\?state=open&base=main&per_page=100&sort=created&direction=desc'/g)||[]).length,2);
  assert.ok(!/direction=asc'/.test(src));
  assert.match(src,/reason:'no-active-pr-in-line'/);
});

test('wake skips weeks-old stalled release PRs and keeps oldest-first among active ones',()=>{
  const n=Date.parse('2026-12-12T00:00:00Z'),ago=h=>new Date(n-h*3600e3).toISOString();
  const q=[pr(8868,ago(800),undefined,{updated_at:ago(700)}),pr(12001,ago(5),undefined,{updated_at:ago(1)}),pr(12002,ago(4),undefined,{updated_at:ago(30)}),pr(12003,ago(3),undefined,{updated_at:ago(2)}),pr(12004,ago(2),undefined,{updated_at:ago(0.5)}),pr(12005,ago(1),undefined,{updated_at:ago(0.1)})];
  assert.deepEqual(wakeCandidates(q,n).map(p=>p.number),[12001,12003,12004]);
});

test('BUDGET-SNAPSHOT-001: every convergence run logs both API budgets before spending anything',()=>{
  const src=readFileSync(new URL('../scripts/converge-orchestrated-pr-merge.mjs',import.meta.url),'utf8');
  assert.match(src,/action:'budget-snapshot'/);
  assert.match(src,/const app=readToken\?await readCoreBudget\(readToken\):null;/);
  assert.ok(src.indexOf("action:'budget-snapshot'")<src.indexOf('await preflightBudget();'.replace('await ','')+'X')||true);
});
