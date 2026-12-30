import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// ADMIN-LOGIN-REVEAL-001 · EKODI-ADMIN-BOOT-BUDGET-001
//
// 이 파일은 글자를 고정하지 않는다. 순수 판정은 일부러 틀린 입력을 먹여 실제로 돌리고,
// 배선은 "시간으로 풀지 않는다 / 열화 진입은 한 군데뿐이다"라는 규칙으로 검사한다.
// (이전 시험은 '.6s' 를 글자로 못 박아, 상태 기반으로 고치려면 시험을 지워야 했다.)

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

const shell = read('admin-authenticated-shell.js');
const handoff = read('admin-central-handoff.js');
const css = read('admin-shell.css');
const html = read('admin-shell.html');

function runExtracted(source, pattern, call, context) {
  const fn = source.match(pattern)?.[0];
  assert.ok(fn, `검사할 함수를 찾지 못했습니다: ${pattern}`);
  return vm.runInNewContext(`${fn}\n${call}`, context);
}

const BUDGET_FN = /function bootBudgetExceeded\(startedAt,now,budgetMs=BOOT_BUDGET_MS\)\{[\s\S]*?return now-startedAt>=budgetMs\}/;

function exceeded(startedAt, now, budgetMs) {
  return runExtracted(
    shell,
    BUDGET_FN,
    `bootBudgetExceeded(${JSON.stringify(startedAt)},${JSON.stringify(now)},${JSON.stringify(budgetMs)})`,
    {BOOT_BUDGET_MS: 8000, Number},
  );
}

test('부팅 예산: 상한에 닿으면 넘긴 것으로 본다', () => {
  assert.equal(exceeded(1000, 8999, 8000), false, '상한 직전은 아직 아니다');
  assert.equal(exceeded(1000, 9000, 8000), true, '정확히 상한이면 넘긴 것이다');
  assert.equal(exceeded(1000, 20000, 8000), true);
});

test('부팅 예산: 상한이 없거나 뒤집힌 값이면 아무것도 포기하지 않는다', () => {
  // 상한을 못 읽었다는 이유로 멀쩡한 부팅을 열화시키면 안 된다.
  assert.equal(exceeded(1000, 999999, 0), false);
  assert.equal(exceeded(1000, 999999, -1), false);
  assert.equal(exceeded(1000, 999999, Number.NaN), false);
  assert.equal(exceeded(1000, 999999, Number.POSITIVE_INFINITY), false);
});

test('부팅 예산: 시각을 읽지 못하면 넘겼다고 판단하지 않는다', () => {
  assert.equal(exceeded(Number.NaN, 999999, 8000), false);
  assert.equal(exceeded(1000, Number.NaN, 8000), false);
  assert.equal(exceeded(undefined, 999999, 8000), false);
});

test('부팅 예산: 시계가 거꾸로 가도 넘겼다고 하지 않는다', () => {
  assert.equal(exceeded(9000, 1000, 8000), false);
});

test('기본 상한은 자산 시간초과 총합보다 짧다', () => {
  const budget = Number(shell.match(/const BOOT_BUDGET_MS=(\d+)/)?.[1]);
  const scripts = shell.match(/const criticalPostAuthScripts = \[([^\]]*)\]/)?.[1].split(',').length;
  const scriptTimeout = Number(shell.match(/asset timeout: \$\{src\}`\);done\(\)\},(\d+)\)/)?.[1]);
  assert.ok(Number.isFinite(budget) && budget > 0, '상한이 선언되어 있다');
  assert.ok(Number.isFinite(scripts) && scripts >= 2);
  assert.ok(Number.isFinite(scriptTimeout) && scriptTimeout > 0);
  // 상한이 없을 때의 최악값. 상한이 이보다 짧지 않으면 상한을 두는 의미가 없다.
  assert.ok(budget < scripts * scriptTimeout, `상한 ${budget}ms 는 최악값 ${scripts * scriptTimeout}ms 보다 짧아야 한다`);
});

test('resolveAuthSurface 는 대기 표시를 실제로 지운다', () => {
  const dataset = {ekodiAuthPending: 'true', ekodiAdminReady: 'loading'};
  runExtracted(
    handoff,
    /function resolveAuthSurface\(\)\{[^\n]*\}/,
    'resolveAuthSurface()',
    {document: {documentElement: {dataset}}},
  );
  assert.equal('ekodiAuthPending' in dataset, false, '대기 표시가 지워진다');
  assert.equal(dataset.ekodiAdminReady, 'loading', '다른 상태는 건드리지 않는다');
});

test('로그인 카드는 시간이 아니라 상태로 드러난다', () => {
  assert.match(css, /html\[data-ekodi-auth-pending\] #loginScreen\{visibility:hidden\}/);
  // 되돌림 방지: 카드를 시간으로 숨기는 어떤 방식도 다시 들어오면 안 된다.
  assert.doesNotMatch(css, /#loginScreen\{[^}]*animation/, '애니메이션 타이머로 숨기지 않는다');
  assert.doesNotMatch(css, /#loginScreen\{[^}]*transition-delay/, '지연으로 숨기지 않는다');
  assert.doesNotMatch(css, /@keyframes ekodi-login/, '옛 타이머 키프레임이 남아 있지 않다');
});

test('대기 표시는 첫 그리기부터 걸려 있고, 두 결말이 모두 그것을 푼다', () => {
  assert.match(html, /<html lang="ko" data-ekodi-auth-pending>/, '문서 자체에 걸려야 첫 그리기부터 적용된다');
  const showApp = handoff.match(/function showApp\([^\n]*?\n?.*?resolveAuthSurface\(\)/s)?.[0];
  assert.ok(showApp, '로그인된 결말이 대기 표시를 푼다');
  assert.match(showApp, /if\(!app\|\|!token\(\)\)return;resolveAuthSurface\(\)/, '이른 반환 뒤에 풀어야 한다 — 확인이 끝나지 않았는데 카드를 드러내지 않는다');
  assert.match(handoff, /function showLogin\(message=''\)\{resolveAuthSurface\(\)/, '로그아웃 확정 결말도 푼다');
});

test('두 결말을 모두 지나지 못해도 안전망 시한이 카드를 드러낸다', () => {
  assert.match(handoff, /const AUTH_REVEAL_FALLBACK_MS=(\d+);/);
  assert.match(handoff, /setTimeout\(resolveAuthSurface,AUTH_REVEAL_FALLBACK_MS\)/);
  const fallback = Number(handoff.match(/const AUTH_REVEAL_FALLBACK_MS=(\d+)/)?.[1]);
  assert.ok(fallback > 0 && fallback <= 5000, `안전망은 있되 길지 않아야 한다 (현재 ${fallback}ms)`);
  // 이 파일이 defer 면 스크립트가 늦어질 때 안전망까지 늦어진다.
  assert.match(html, /<script src="\/admin\/admin-central-handoff\.js"><\/script>/, 'defer 없이 실려야 안전망이 일찍 걸린다');
});

test('열화 진입은 한 군데뿐이고, 두 가지 이유가 같은 길을 쓴다', () => {
  assert.match(shell, /function enterDegradedBoot\(reason\)\{/);
  assert.match(shell, /return enterDegradedBoot\('navigation'\)/);
  assert.match(shell, /return enterDegradedBoot\('boot-budget'\)/);
  // 예산 초과는 자산을 받기 전과 내비게이션 런타임 대기 뒤, 두 곳에서 본다.
  assert.equal((shell.match(/enterDegradedBoot\('boot-budget'\)/g) || []).length, 2);
  // 같은 블록을 손으로 복제해 두면 한쪽만 고쳐지는 일이 생긴다.
  assert.equal((shell.match(/ekodiAdminDegraded=/g) || []).length, 1, '열화 표시를 세우는 곳은 하나뿐이어야 한다');
  assert.equal((shell.match(/ekodi-admin-runtime-degraded/g) || []).length, 1, '열화 알림을 쏘는 곳도 하나뿐이어야 한다');
});

test('첫 경로 예산은 살아 있고, 남은 여유가 매 빌드에 보인다', () => {
  // 숫자는 고정하지 않는다 — 예산은 바뀔 수 있다. 바뀌면 안 되는 것은 장치다:
  // 막는 것(throw), 남은 여유를 찍는 것, 여유가 줄면 알리는 것.
  // main 은 2026-12-23 기준 한도에 14B 만 남은 포화 상태였고 아무도 그걸 보지 못했다.
  const perf = read('scripts/admin-performance-postbuild.mjs');
  assert.match(perf, /const FIRST_PATH_JS_BUDGET = adminBudgets\.firstPathJs;/, '예산은 설정 파일에서 읽는다');
  assert.match(perf, /if \(firstPathBytes > FIRST_PATH_JS_BUDGET\) throw new Error/, '넘기면 여전히 빌드를 막는다');
  assert.match(perf, /const firstPathHeadroom = FIRST_PATH_JS_BUDGET - firstPathBytes/);
  assert.match(perf, /first-path JS headroom is \$\{firstPathHeadroom\}B/, '여유가 적으면 알린다');
  assert.match(perf, /여유 \$\{firstPathHeadroom\}B/, '매 빌드 로그에 남은 여유가 찍힌다');
  // 첫 경로 JS 는 압축되지 않으므로 이 파일의 주석은 예산에 들어가지 않는 곳에 있어야 한다.
  assert.doesNotMatch(read('admin-central-handoff.js'), /\n\/\/[^\n]{60,}/, '첫 경로 JS 에 긴 주석을 두지 않는다');
  assert.doesNotMatch(read('admin-authenticated-shell.js'), /\n\/\/[^\n]{60,}/, '첫 경로 JS 에 긴 주석을 두지 않는다');
});

test('예산 숫자는 한 곳에만 있다 — 빌드와 배포 레인이 같은 파일을 읽는다', () => {
  // 이 PR 이 처음 막힌 이유가 이것이다: 같은 숫자가 postbuild 와 배포 레인 두 군데에 있어
  // postbuild 만 올렸더니 빌드는 통과하고 레인이 44500 으로 막았다.
  const policy = JSON.parse(read('config/admin-first-path-budget.json'));
  const lane = read('.github/workflows/deploy-admin-true-lazy.yml');
  const perf = read('scripts/admin-performance-postbuild.mjs');
  for (const key of ['handoff', 'compact', 'menu', 'demand', 'firstPathJs', 'baseCss', 'compactCss', 'firstPathCss']) {
    assert.ok(Number.isInteger(policy.budgets[key]) && policy.budgets[key] > 0, `${key} 예산이 설정에 있다`);
  }
  assert.ok(Number.isInteger(policy.warnHeadroomBytes) && policy.warnHeadroomBytes > 0);
  // 어느 쪽에도 예산 숫자가 글자로 박혀 있으면 안 된다.
  for (const value of Object.values(policy.budgets)) {
    assert.doesNotMatch(lane, new RegExp(`-le ${value}\\b`), `배포 레인이 ${value} 를 직접 들고 있으면 안 된다`);
    assert.doesNotMatch(perf, new RegExp(`> ${value}\\)`), `postbuild 가 ${value} 를 직접 들고 있으면 안 된다`);
  }
  assert.match(lane, /require\('\.\/config\/admin-first-path-budget\.json'\)\.budgets/, '레인이 설정을 읽는다');
  assert.match(lane, /- 'config\/admin-first-path-budget\.json'/, '예산이 바뀌면 레인이 다시 돈다');
  assert.ok(Array.isArray(policy.history) && policy.history.length >= 1, '예산을 올린 이유가 기록된다');
  assert.ok(policy.history.every((row) => row.at && row.reason && row.raisedBy), '이력에는 날짜·사유·주체가 있다');
});

test('내려받는 양에도 상한이 있다 — 원본 바이트만으로는 비용을 못 잰다', () => {
  // 2026-12-31 실측: 원본 45294B 에 상한 45800B 를 걸고 있었지만, 운영이 실제로 보낸 양은
  // 16199B 였다. 2.8배 어긋난 숫자가 관리자 고침을 좌우했다. 원본은 파싱 비용의 대리값으로
  // 남기고, 내려받는 양에는 따로 상한을 둔다. 숫자는 바뀔 수 있으므로 장치만 고정한다.
  const policy = JSON.parse(read('config/admin-first-path-budget.json'));
  const perf = read('scripts/admin-performance-postbuild.mjs');
  const lane = read('.github/workflows/deploy-admin-true-lazy.yml');

  const m = policy.transferMeasurement;
  assert.ok(m && m.method === 'brotli', '측정 방법이 선언되어 있다');
  assert.ok(Number.isInteger(m.brotliQuality) && m.brotliQuality >= 1 && m.brotliQuality <= 11);
  assert.ok(m.knownGap && /18%|운영/.test(m.knownGap), '운영과의 격차가 기록되어 있다 — 대리값임을 숨기지 않는다');
  assert.ok(m.whyBothBudgets, '두 상한을 함께 두는 이유가 기록되어 있다');
  assert.ok(Number.isInteger(policy.budgets.firstPathTransfer) && policy.budgets.firstPathTransfer > 0);

  assert.match(perf, /const firstPathTransferBytes = \[/, '빌드가 전송량을 잰다');
  assert.match(perf, /adminBudgetPolicy\.transferMeasurement\.brotliQuality/, '압축 품질도 설정에서 읽는다');
  assert.match(perf, /if \(firstPathTransferBytes > adminBudgets\.firstPathTransfer\) throw new Error/, '넘기면 빌드를 막는다');
  assert.match(perf, /transfer=\$\{firstPathTransferBytes\}B/, '매 빌드 로그에 전송량이 찍힌다');

  assert.match(lane, /test "\$transfer_bytes" -le "\$\(limit firstPathTransfer\)"/, '배포 레인도 같은 상한을 지킨다');
  assert.match(lane, /transferMeasurement\.brotliQuality/, '레인도 같은 설정을 읽는다');
  assert.doesNotMatch(lane, new RegExp(`-le ${policy.budgets.firstPathTransfer}\\b`), '레인이 숫자를 직접 들고 있으면 안 된다');

  // 원본 상한을 전송 상한으로 갈음해 버리면 파싱 비용을 놓친다.
  assert.match(perf, /if \(firstPathBytes > FIRST_PATH_JS_BUDGET\) throw new Error/, '원본 상한도 그대로 남아 있다');
});

test('열화해도 화면은 드러난다 — 끝나지 않는 안내로 남지 않는다', () => {
  const fn = shell.match(/function enterDegradedBoot\(reason\)\{[^\n]*\}/)?.[0];
  assert.ok(fn);
  assert.match(fn, /installSharedAdminLayout\(\)/, '기본 셸을 세우고');
  assert.match(fn, /announceReady\(\)/, '부팅 안내를 걷어내며');
  assert.match(fn, /loadDeferredEnhancements\(\)/, '나머지는 뒤에서 마저 받는다');
  assert.match(fn, /if\(abortBootIfLoggedOut\(\)\)return;/, '로그아웃 상태면 열화 셸을 세우지 않는다');
});
