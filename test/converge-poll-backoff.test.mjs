import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pendingPollDelayMs, CONVERGE_RUN_BUDGET_MS } from '../scripts/lib/converge-stuck-check.mjs';

test('CONVERGE-POLL-BACKOFF-001: waiting for checks backs off 10s -> 20s -> 30s',()=>{
  assert.deepEqual([0,1,2,3,9,10,50].map(pendingPollDelayMs),[10000,10000,10000,20000,20000,30000,30000]);
  assert.equal(pendingPollDelayMs(-1),10000);assert.equal(pendingPollDelayMs(NaN),10000);
});

test('a full run budget now polls tens of times, not hundreds',()=>{
  let t=0,cycles=0;while(t<CONVERGE_RUN_BUDGET_MS){t+=pendingPollDelayMs(cycles);cycles++}
  assert.ok(cycles<=30,`cycles=${cycles}`);
});

test('the pending-check waits in the convergence loop use the backoff, not a fixed 3s',()=>{
  const src=readFileSync(new URL('../scripts/converge-orchestrated-pr-merge.mjs',import.meta.url),'utf8');
  // CONVERGE-EXIT-ON-PENDING-001 supersedes polling: pending checks end the run; CI/gate re-dispatch.
  assert.equal((src.match(/handOffConvergence\('stuck-required-check'\);awaitRequiredChecks\(/g)||[]).length,2);
  assert.ok(!/handOffConvergence\('stuck-required-check'\);await sleep\(3000\)/.test(src));
});
