import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarize, LEGACY_MAIL_HOST } from '../scripts/retire-mail-host-inspect.mjs';
import { ignoredFiles } from '../scripts/zero-subdomain-guard-lib.mjs';

// EKODI-MAIL-SUBDOMAIN-RETIRE-001 (2026-12-23): 은퇴 전 읽기 전용 확인. 메일 수신(MX)을 깨뜨리지 않는지가 핵심.
test('DNS retirement is only marked safe when no MX points at the host and only web records exist', () => {
  const web = summarize({ dnsRecords: [{ name: LEGACY_MAIL_HOST, type: 'CNAME', proxied: true, content: 'x' }], mxRecords: [{ content: 'aspmx.l.google.com' }] });
  assert.equal(web.safeToRetireDns, true);
  assert.deepEqual(web.dnsRecords, [{ type: 'CNAME', proxied: true }]);
  assert.equal(summarize({ dnsRecords: [], mxRecords: [{ content: LEGACY_MAIL_HOST }] }).safeToRetireDns, false);
  assert.equal(summarize({ dnsRecords: [{ name: LEGACY_MAIL_HOST, type: 'MX' }] }).safeToRetireDns, false);
});

test('the inspector only reads (GET) and is the single guard exemption added for it', () => {
  const src = readFileSync(new URL('../scripts/retire-mail-host-inspect.mjs', import.meta.url), 'utf8');
  assert.match(src, /method: 'GET'/);
  assert.doesNotMatch(src, /method: '(DELETE|PUT|POST|PATCH)'/);
  assert.ok(ignoredFiles.has('scripts/retire-mail-host-inspect.mjs'));
  const wf = readFileSync(new URL('../.github/workflows/cloudflare-production-host-diagnose.yml', import.meta.url), 'utf8');
  assert.match(wf, /- uses: actions\/checkout@v7\n        with:\n          persist-credentials: false\n      - name: Inspect the legacy mail host before retirement \(read-only\)\n        run: node scripts\/retire-mail-host-inspect\.mjs/);
});

// 2026-12-23 읽기 전용 확인 결과(run 51344354229): Worker 도메인·DNS·라우트 모두 없음, MX는 이 이름을 가리키지 않음.
// 그래서 라우터의 옛 메일 호스트 분기는 죽은 코드 — 제거했다.
test('the router no longer has a branch for the retired mail host', () => {
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.doesNotMatch(router, /host===MAIL_HOST/);
  assert.doesNotMatch(router, /handleMailApi/);
});
