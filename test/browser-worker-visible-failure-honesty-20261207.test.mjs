// P0-VERIFY-HONESTY-001 (2026-12-07): the logged-out EKODI browser blocked every Supabase RPC POST,
// so /cgma/programs/assembly/2026/ rendered "총회 정보를 불러오지 못했습니다" while the run said ok:true.
// Real visitors received HTTP 200 from the same RPC (Supabase edge logs), so the verifier was wrong twice:
// it broke the page it was checking and then reported the broken page as a pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PUBLIC_READ_RPCS, isAllowedPublicReadPost, isAllowedAuthenticatedPost, visibleFailureMarkers,
} from '../scripts/ekodi-background-browser-worker.mjs';

const SB = 'https://renzehysxirjilvdxacv.supabase.co';

test('public read RPCs pass in logged-out checks; everything else stays blocked', () => {
  assert.ok(PUBLIC_READ_RPCS.includes('cgma_assembly_2026_read'));
  assert.ok(PUBLIC_READ_RPCS.includes('cgma_programs_public'));
  assert.equal(isAllowedPublicReadPost(SB + '/rest/v1/rpc/cgma_assembly_2026_read'), true);
  assert.equal(isAllowedPublicReadPost(SB + '/rest/v1/rpc/cgma_programs_public'), true);
  // write or unknown RPCs, other origins, auth endpoints and table writes are refused
  assert.equal(isAllowedPublicReadPost(SB + '/rest/v1/rpc/cgma_assembly_2026_apply'), false);
  assert.equal(isAllowedPublicReadPost(SB + '/rest/v1/cgma_assembly_registrations'), false);
  assert.equal(isAllowedPublicReadPost(SB + '/auth/v1/token'), false);
  assert.equal(isAllowedPublicReadPost('https://evil.example/rest/v1/rpc/cgma_programs_public'), false);
  assert.equal(isAllowedPublicReadPost('https://ekodi.kr/api/telemetry/visit'), false);
  assert.equal(isAllowedPublicReadPost('not a url'), false);
  // authenticated allowlist is unchanged
  assert.equal(isAllowedAuthenticatedPost(SB + '/rest/v1/rpc/cgma_assembly_2026_read'), false);
});

test('allowlisted public RPCs carry no write verbs (names stay read-shaped)', () => {
  // print_price_from / print_price_quote: reviewed exceptions — STABLE functions that only return sale prices
  // (test/print-pay.test.mjs proves 'stable security definer' in their migration).
  const REVIEWED_STABLE = new Set(['print_price_from', 'print_price_quote']);
  for (const name of PUBLIC_READ_RPCS) if (!REVIEWED_STABLE.has(name)) assert.match(name, /_(read|public)$/);
  for (const name of PUBLIC_READ_RPCS) assert.doesNotMatch(name, /(apply|insert|update|delete|create|submit|pay|order|write|set)/);
});

test('visible failure text is reported as marker ids, not page text', () => {
  assert.deepEqual(visibleFailureMarkers('총회 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'), ['load_failed']);
  assert.deepEqual(visibleFailureMarkers('현재 총회 서비스 연결을 확인할 수 없습니다.'), ['load_failed']);
  assert.deepEqual(visibleFailureMarkers('CGMA owner admin unavailable'), ['plain_gateway_error']);
  assert.deepEqual(visibleFailureMarkers('이름: undefined'), ['raw_undefined']);
  assert.deepEqual(visibleFailureMarkers('2026년 12월 제3회 청계면상인회 정기총회 · 청계면 도시재생센터'), []);
});

test('worker routes POSTs through both allowlists and records visibleFailures in the receipt', () => {
  const src = fs.readFileSync(new URL('../scripts/ekodi-background-browser-worker.mjs', import.meta.url), 'utf8');
  assert.match(src, /isAllowedPublicReadPost\(req\.url\(\)\)/);
  assert.match(src, /blockedMutations\.push\(\{method,url:/);
  assert.match(src, /visibleFailures\.push\(\{url:snap\.url,markers:snap\.visibleFailureMarkers\}\)/);
  assert.match(src, /blockedMutations,\n\s+visibleFailures,/);
});

test('dispatch workflow fails a run whose page visibly failed', () => {
  const wf = fs.readFileSync(new URL('../.github/workflows/ekodi-background-browser-worker.yml', import.meta.url), 'utf8');
  assert.match(wf, /\(\.visibleFailures \/\/ \[\]\) \| length == 0/);
});

test('every lane fails on a visible page failure, decided once inside the worker (2026-12-08)', () => {
  const src = fs.readFileSync(new URL('../scripts/ekodi-background-browser-worker.mjs', import.meta.url), 'utf8');
  const at = src.indexOf('P0-VERIFY-HONESTY-002');
  assert.ok(at > 0);
  const block = src.slice(at, src.indexOf('const report={', at));
  assert.match(block, /if\(visibleFailures\.length\)\{/);
  assert.match(block, /e\.code='BROWSER_VISIBLE_FAILURE';/);
  assert.match(block, /e\.diagnostics=\{visibleFailures:visibleFailures\.slice\(0,10\)\};/);
  assert.doesNotMatch(block, /bodyText/); // no page text in the failure
  // the verdict comes before the success report is built
  assert.ok(at < src.indexOf('const report={', at));
  // the generic failure diagnostics keep the visibleFailures list instead of replacing it
  assert.match(src, /error\.diagnostics=\{\.\.\.\(error\.diagnostics&&typeof error\.diagnostics==='object'\?error\.diagnostics:\{\}\),finalUrl:page\.url\(\),/);
});
