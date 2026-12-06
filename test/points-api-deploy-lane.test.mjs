import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const wf=readFileSync(new URL('../.github/workflows/deploy-points-api.yml',import.meta.url),'utf8');
const api=readFileSync(new URL('../supabase/functions/points-api/index.ts',import.meta.url),'utf8');

test('points-api stays read-only: GET/OPTIONS only, no mutation RPC exposed',()=>{
  assert.match(api,/"Access-Control-Allow-Methods": "GET, OPTIONS"/);
  assert.match(api,/if \(req\.method !== "GET"\) return json\(req, \{ error: "method_not_allowed" \}, 405\)/);
  assert.match(api,/"https:\/\/ekodi\.kr"/);
});

test('deploy lane requires release provenance, keeps JWT verification and proves 401 + ACTIVE',()=>{
  assert.match(wf,/Missing authoritative orchestrator release provenance/);
  assert.match(wf,/validate-ekodi-ai-change-orchestration\.mjs --release/);
  assert.match(wf,/functions deploy points-api --project-ref "\$PROJECT_REF"/);
  assert.doesNotMatch(wf,/--no-verify-jwt/);
  assert.match(wf,/test "\$anon" = 401/);
  assert.match(wf,/f\.status!=="ACTIVE"\|\|f\.verify_jwt!==true/);
  assert.match(wf,/PROJECT_REF: renzehysxirjilvdxacv/);
});
