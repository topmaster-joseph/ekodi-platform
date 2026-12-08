import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isAllowedCanaryMutation, GONGBANG_REQUEST_CANARY_POLICY as P, CGMA_ACCOUNTING_CANARY_POLICY } from '../scripts/ekodi-background-browser-worker.mjs';

const API = 'https://renzehysxirjilvdxacv.supabase.co/rest/v1/gongbang_requests';
const ID = 'abcdef12-0000-4000-8000-000000000001';
const ok = JSON.stringify({ request_key:ID, owner_id:ID, module_key:'craft', item:'목공예', quantity:1, finish_level:'standard', idea:'[EKODI 점검] 자동 점검 의뢰', terms_version:'gongbang-request-2026-12' });

test('gongbang canary allows exactly one marked submit and its own cancel', () => {
  assert.equal(isAllowedCanaryMutation(P, 'POST', API + '?select=id,created_at,status', ok), true);
  assert.equal(isAllowedCanaryMutation(P, 'PATCH', `${API}?id=eq.${ID}&status=eq.received`, '{"status":"cancelled"}'), true);
});

test('gongbang canary refuses everything else', () => {
  const bad = (m, u, b) => assert.equal(isAllowedCanaryMutation(P, m, u, b), false, `${m} ${u} ${b}`);
  bad('POST', API, ok.replace('[EKODI 점검]', '진짜 의뢰'));                       // unmarked = real request
  bad('POST', API, JSON.stringify({ ...JSON.parse(ok), quantity:40 }));             // only qty 1
  bad('POST', API, JSON.stringify({ ...JSON.parse(ok), status:'answered' }));       // no status forging
  bad('POST', API, JSON.stringify({ ...JSON.parse(ok), staff_note:'x' }));
  bad('POST', API.replace('gongbang_requests', 'gongbang_partner_applications'), ok);
  bad('POST', 'https://ekodi.kr/rest/v1/gongbang_requests', ok);                    // wrong origin
  bad('POST', API, 'not json');
  bad('PATCH', `${API}?id=eq.${ID}`, '{"status":"cancelled"}');                    // must target received only
  bad('PATCH', `${API}?id=eq.${ID}&status=eq.received`, '{"status":"answered"}');
  bad('PATCH', `${API}?id=eq.${ID}&status=eq.received`, '{"status":"cancelled","staff_note":"x"}');
  bad('PATCH', `${API}?status=eq.received`, '{"status":"cancelled"}');              // no bulk cancel
  bad('DELETE', `${API}?id=eq.${ID}`, '');
  bad('POST', 'https://renzehysxirjilvdxacv.supabase.co/rest/v1/rpc/gongbang_admin_requests', '{}');
  // policies do not leak into each other
  assert.equal(isAllowedCanaryMutation(CGMA_ACCOUNTING_CANARY_POLICY, 'POST', API, ok), false);
  assert.equal(isAllowedCanaryMutation('', 'POST', API, ok), false);
});

test('authenticated lane seeds, runs and always cleans up verifier rows', () => {
  const wf = fs.readFileSync(new URL('../.github/workflows/ekodi-authenticated-browser-check.yml', import.meta.url), 'utf8');
  assert.match(wf, /'\/gongbang\/order\/'\]/);
  assert.match(wf, /mutation_policy=gongbang-request-canary/);
  assert.match(wf, /- name: Remove Gongbang verifier rows\n\s+if: always\(\) && inputs\.surface_path == '\/gongbang\/order\/'/);
  assert.match(wf, /remaining'\)" = 0/);
  // Cleanup touches only the verifier's own rows.
  for (const m of wf.matchAll(/delete from public\.gongbang_requests where ([^;]+);/g)) assert.match(m[1], /owner_id=\(select id from auth\.users where lower\(email\)='\$VERIFIER_EMAIL'\)/);
});
