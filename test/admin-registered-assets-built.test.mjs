// ADMIN-ASSET-REGISTRY-BUILD-001
//
// 측정 2026-12-06. 인증 관리자 생산 검증이 12월 3일부터 모든 실행에서 같은 줄로
// 실패하고 있었다:
//
//   [E2E:platform-overview] fatal stage=diagnostics Error: Admin JS/CSS request
//   failures: GET https://ekodi.kr/admin/admin-journal-inbox.js :: net::ERR_ABORTED
//
// EKODI 브라우저로 두 경로를 직접 쟀다.
//
//   /admin-release-convergence.js  ->  HTTP 200, 정상 JavaScript
//   /admin-journal-inbox.js        ->  HTTP 404
//
// 파일은 저장소에 있고, site-worker 의 ADMIN_ASSETS 에 등록돼 있고,
// deploy-site-core 의 경로 필터에도 있었다. 빠진 곳은 한 군데였다 —
// scripts/build.mjs 의 assets 배열. 그래서 dist/ 에도, dist/admin/ 미러에도
// 복사되지 않았다. 경로는 멀쩡한데 파일이 없었다.
//
// 등록부(무엇을 서빙한다고 약속했는가)와 빌드(무엇을 실제로 만드는가)가 서로를
// 보지 않으면, 이 어긋남은 조용히 다시 생긴다. 그래서 둘을 소스에서 읽어
// 대조한다. 목록을 여기에 다시 적지 않는다 — 다시 적으면 세 번째 사본이 되고,
// 어긋날 자리가 하나 더 늘 뿐이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

function registeredAdminAssets(source = read('site-worker.js')) {
  const match = source.match(/const ADMIN_ASSETS = new Set\(\[(.*?)\]\)/s);
  assert.ok(match, 'site-worker.js 에서 ADMIN_ASSETS 를 찾지 못했다');
  const paths = [...match[1].matchAll(/'(\/[^']+)'/g)].map(m => m[1]);
  assert.ok(paths.length > 50, `ADMIN_ASSETS 가 너무 적다(${paths.length}) — 읽기가 깨졌을 수 있다`);
  return paths;
}

function buildCopiedAssets(source = read('scripts/build.mjs')) {
  const match = source.match(/const assets = \[(.*?)\n\]/s);
  assert.ok(match, 'scripts/build.mjs 에서 assets 배열을 찾지 못했다');
  const names = [...match[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.ok(names.length > 100, `빌드 assets 가 너무 적다(${names.length}) — 읽기가 깨졌을 수 있다`);
  return new Set(names);
}

// build.mjs 의 배열 말고 다른 경로로 dist 에 놓이는 자산들. 각 항목은 '어느
// 스크립트가 만드는가' 로 확인한다 — 이름만 적어두면 그 스크립트가 사라져도
// 시험은 계속 통과한다.
const PRODUCED_ELSEWHERE = Object.freeze({
  '/admin-compact.js': 'scripts/admin-thin-postbuild.mjs',
  '/admin-perf-diagnostics.js': 'scripts/admin-performance-postbuild.mjs',
  '/capability-foundry.json': 'scripts/build.mjs',
});

test('등록된 관리자 자산은 모두 빌드가 실제로 만든다', () => {
  const registered = registeredAdminAssets();
  const built = buildCopiedAssets();
  const orphans = registered.filter(path => !built.has(path.slice(1)) && !(path in PRODUCED_ELSEWHERE));
  assert.deepEqual(orphans, [],
    `site-worker 가 서빙한다고 등록했지만 빌드가 만들지 않는 자산: ${orphans.join(', ')}\n` +
    '운영에서 404 가 된다. scripts/build.mjs 의 assets 배열에 추가하거나, 다른 단계가 만든다면 ' +
    'PRODUCED_ELSEWHERE 에 그 스크립트와 함께 적을 것.');
});

test('다른 단계가 만든다고 적은 자산은 그 단계가 실제로 존재한다', () => {
  // 면제 목록이 과거의 메모로 남아 실제 구멍을 가리지 않게 한다.
  for (const [asset, producer] of Object.entries(PRODUCED_ELSEWHERE)) {
    const name = asset.slice(1);
    let source;
    assert.doesNotThrow(() => { source = read(producer); }, `${asset} 의 생성자라던 ${producer} 가 없다`);
    assert.ok(source.includes(name), `${producer} 가 더 이상 ${name} 을 만들지 않는다`);
  }
});

test('면제 목록에 쓸모없는 항목이 남아 있지 않다', () => {
  const registered = new Set(registeredAdminAssets());
  const built = buildCopiedAssets();
  for (const asset of Object.keys(PRODUCED_ELSEWHERE)) {
    assert.ok(registered.has(asset), `${asset} 는 더 이상 등록된 관리자 자산이 아니다 — 면제에서 지울 것`);
    assert.ok(!built.has(asset.slice(1)), `${asset} 는 이제 빌드 배열에 있다 — 면제에서 지울 것`);
  }
});

test('빌드가 복사하는 파일은 저장소에 실제로 있다', () => {
  // 배열에 이름만 적고 파일이 없으면 빌드가 그 자리에서 깨진다.
  const root = new URL('../', import.meta.url);
  const present = new Set(readdirSync(root));
  const missing = [...buildCopiedAssets()].filter(name => !name.includes('/') && !present.has(name));
  assert.deepEqual(missing, [], `빌드 assets 에 적혔지만 저장소에 없는 파일: ${missing.join(', ')}`);
});

test('읽기가 깨지면 조용히 통과하지 않고 멈춘다', () => {
  // 정규식이 어긋나 목록을 못 읽으면, 대조는 '어긋남 0건' 으로 조용히 통과해
  // 버린다. 그 조용한 통과가 이 시험의 가장 위험한 실패 방식이므로 못을 박는다.
  for (const broken of ['', 'const ADMIN_ASSETS = new Set([])', "const ADMIN_ASSETS = new Set(['/a.js','/b.js'])"]) {
    assert.throws(() => registeredAdminAssets(broken), /ADMIN_ASSETS|너무 적다/, JSON.stringify(broken.slice(0, 40)));
  }
  for (const broken of ['', 'const assets = [\n]', "const assets = ['a.js','b.js'\n]"]) {
    assert.throws(() => buildCopiedAssets(broken), /assets|너무 적다/, JSON.stringify(broken.slice(0, 40)));
  }
});

test('이번에 빠졌던 자산이 제자리에 있다', () => {
  // 회귀 못. 같은 파일이 다시 빠지면 여기서 걸린다.
  assert.ok(buildCopiedAssets().has('admin-journal-inbox.js'),
    'admin-journal-inbox.js 가 다시 빌드에서 빠졌다 — 운영에서 404 가 된다');
  assert.ok(registeredAdminAssets().includes('/admin-journal-inbox.js'));
  // 관리자 셸이 실제로 이 파일을 부르는지도 함께 고정한다.
  assert.match(read('admin-authenticated-shell.js'), /admin-journal-inbox\.js/);
});
