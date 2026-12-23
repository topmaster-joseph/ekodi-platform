import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

// ADMIN-LANE-COVERAGE-001 (2026-12-23): #13103은 병합됐지만 배포가 시작되지 않았다. 토큰 병합은 push 이벤트를 만들지 않아
// converger의 파일 목록에 없는 관리자 파일은 main에만 남는다. 배포 워크플로의 관리자 파일은 모두 그 목록에도 있어야 한다.
test('every admin asset that deploys the Site Core is dispatched after an orchestrated merge', () => {
  const workflow = read('.github/workflows/deploy-site-core.yml');
  const triggers = workflow.slice(0, workflow.indexOf('\njobs:'));
  const assets = [...new Set([...triggers.matchAll(/^\s+- '([^'*]+)'/gm)].map((m) => m[1]))]
    .filter((file) => /^(?:admin-|common-services-admin|confirmation-admin|google-admin)/.test(file));
  assert.ok(assets.length > 20, `admin assets found: ${assets.length}`);
  const converger = read('scripts/converge-orchestrated-pr-merge.mjs');
  const block = converger.slice(converger.indexOf('const sharedSiteTouched='), converger.indexOf('const churchPagesTouched='));
  assert.ok(block.length > 1000);
  assert.deepEqual(assets.filter((file) => !block.includes(`'${file}'`)), []);
});
