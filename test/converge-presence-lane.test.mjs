import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src=fs.readFileSync(new URL('../scripts/converge-orchestrated-pr-merge.mjs',import.meta.url),'utf8');
const wf=fs.readFileSync(new URL('../.github/workflows/deploy-presence.yml',import.meta.url),'utf8');

test('PRESENCE-LANE-001: Presence changes dispatch the guarded Presence release after a protected merge',()=>{
  const m=src.match(/const presenceTouched=changedFiles\.some\(file=>([\s\S]*?)\n\);/);
  assert.ok(m,'presenceTouched defined');
  const touched=new Function('file','return '+m[1].trim())
  for(const f of ['supabase/functions/presence-attendance-api/index.ts','supabase/migrations/20261213150000_presence_participation_overview.sql','.github/workflows/deploy-presence.yml'])assert.equal(touched(f),true,f);
  for(const f of ['supabase/migrations/20261213150000_church_presence.sql','checkin-route.js','supabase/functions/other-api/index.ts'])assert.equal(touched(f),false,f);
  assert.match(src,/if\(presenceTouched\)\{\s*const dispatch=await api\('\/actions\/workflows\/deploy-presence\.yml\/dispatches',\{\s*method:'POST',\s*body:JSON\.stringify\(\{ref:'main',inputs:\{release_branch_ref:branch,release_task_id:taskId\}\}\)/);
  assert.match(src,/\[presenceTouched,'deploy-presence\.yml'\]/);
  // the dispatch inputs match what the guarded workflow requires
  assert.match(wf,/workflow_dispatch:\s*\n\s*inputs:\s*\n\s*release_branch_ref:/);
  assert.match(wf,/release_task_id:/);
});
