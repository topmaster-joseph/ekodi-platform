// EKODI-PR-REST-001 — PR 은 REST 로 연다.
//
// 2026-12-11 측정: EKODI Schedule Governor 가 12-05 부터 7회 연속 실패했고,
// 원인은 마지막 한 걸음이었다.
//
//   pull request create failed: GraphQL: Resource not accessible by
//   personal access token (createPullRequest)
//
// 브랜치는 정상적으로 밀려 올라가므로 실패가 '아무 일도 없었던 것' 처럼 보인다.
// 그래서 사람이 알아차리기 전까지 일주일 동안 조절 결과가 하나도 반영되지 않았다.
// 이 시험은 그 길이 다시 열리지 않게 막는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const WORKFLOW_DIR = new URL('../.github/workflows/', import.meta.url);
const SCRIPT = new URL('../scripts/open-pr-rest.sh', import.meta.url);

/** 주석을 걷어낸 실행 줄만 본다 — '# gh pr create 는 …' 같은 설명은 호출이 아니다. */
function runnableLines(text) {
  return text.split('\n')
    .map(line => line.replace(/#.*$/, ''))
    .filter(line => line.trim());
}

test('어느 워크플로도 gh pr create 를 쓰지 않는다', () => {
  const offenders = [];
  for (const name of readdirSync(WORKFLOW_DIR)) {
    if (!name.endsWith('.yml') && !name.endsWith('.yaml')) continue;
    const text = readFileSync(new URL(name, WORKFLOW_DIR), 'utf8');
    for (const line of runnableLines(text)) {
      if (/\bgh\s+pr\s+create\b/.test(line)) offenders.push(name + ': ' + line.trim().slice(0, 80));
    }
  }
  assert.deepEqual(offenders, [],
    'gh pr create 는 GraphQL 을 쓰고 EKODI 토큰으로는 접근할 수 없다. '
    + 'scripts/open-pr-rest.sh 를 쓰십시오. 브랜치는 올라가고 PR 만 안 열려서 '
    + '실패가 눈에 띄지 않는다 — 이 가드가 유일한 방어선이다.');
});

test('PR 을 여는 워크플로는 공용 스크립트를 쓴다', () => {
  // 브랜치를 밀어 올리면서 PR 을 열려는 워크플로가 어느 것인지 코드에서 찾아낸다.
  // 목록을 손으로 적으면 새 워크플로가 추가될 때 조용히 빠진다.
  const users = [];
  for (const name of readdirSync(WORKFLOW_DIR)) {
    if (!name.endsWith('.yml') && !name.endsWith('.yaml')) continue;
    const text = readFileSync(new URL(name, WORKFLOW_DIR), 'utf8');
    if (text.includes('open-pr-rest.sh')) users.push(name);
  }
  assert.ok(users.length >= 3, 'PR 을 REST 로 여는 워크플로가 줄었다: ' + users.join(', '));
  for (const name of ['schedule-governor.yml', 'site-improvement-cloud.yml', 'ekodi-credential-broker.yml']) {
    assert.ok(users.includes(name), name + ' 이 공용 스크립트를 쓰지 않는다');
  }
});

test('스크립트는 REST 경로를 쓰고 GraphQL 을 쓰지 않는다', () => {
  const raw = readFileSync(SCRIPT, 'utf8');
  // 주석은 코드가 아니다. 스크립트 머리말은 'gh pr create 를 쓰지 말라' 는 이유를
  // 설명하므로, 설명을 지우는 것으로 시험을 통과시킬 수 있게 두면 안 된다.
  const code = runnableLines(raw).join('\n');
  assert.match(code, /gh api "repos\/\$repo\/pulls"/, 'REST 경로로 PR 을 열지 않는다');
  assert.doesNotMatch(code, /\bgh\s+pr\s+create\b/);
  assert.doesNotMatch(code, /graphql/i, 'GraphQL 을 쓰는 길이 생겼다');
  // 본문은 셸 보간이 아니라 jq 로 JSON 을 만든다 — 긴 본문·따옴표에서 깨지지 않게.
  assert.match(code, /jq -n/, '본문을 JSON 으로 만들지 않는다');
  assert.match(code, /--input "\$payload"/, '본문을 --input 으로 넘기지 않는다');
  assert.doesNotMatch(code, /-f body=/, '-f body= 는 긴 본문에서 깨진다');
  // 왜 REST 를 쓰는지 설명이 남아 있어야 한다 — 이유 없는 우회는 다음 사람이 되돌린다.
  assert.match(raw, /GraphQL/, '왜 gh pr create 를 쓰지 않는지 설명이 사라졌다');
  // 릴리스 출처 복구는 비초안 PR 에만 돈다.
  assert.match(code, /draft:false/, '초안으로 열면 릴리스 출처 복구가 돌지 않는다');
  assert.match(code, /set -euo pipefail/, '실패가 조용히 지나갈 수 있다');
});

test('스크립트는 필요한 인수가 없으면 멈춘다', () => {
  const run = (args, env = {}) => {
    try {
      execFileSync('bash', [SCRIPT.pathname, ...args], {
        env: { ...process.env, GITHUB_REPOSITORY: 'owner/repo', ...env },
        stdio: 'pipe',
      });
      return { ok: true, stderr: '' };
    } catch (error) {
      return { ok: false, stderr: String(error.stderr || '') };
    }
  };
  // 인수가 없으면 멈춘다. 다만 '실패했다' 만 보면 안 된다 — 어느 인수가 빠져도
  // 결국은 실패하므로, 어떤 관문이 사라져도 시험이 통과해 버린다(변이 시험이 그걸
  // 드러냈다). 그래서 '어느 인수가 없다고 말하는지' 를 본다.
  const missingBase = run([]);
  assert.equal(missingBase.ok, false);
  assert.match(missingBase.stderr, /base 브랜치/, 'base 관문이 사라졌다');

  const missingHead = run(['main']);
  assert.equal(missingHead.ok, false);
  assert.match(missingHead.stderr, /head 브랜치/, 'head 관문이 사라졌다');

  const missingTitle = run(['main', 'branch']);
  assert.equal(missingTitle.ok, false);
  assert.match(missingTitle.stderr, /제목이 필요/, '제목 관문이 사라졌다');
  // 저장소를 모르면 멈춘다.
  const noRepo = run(['main', 'branch', '제목'], { GITHUB_REPOSITORY: '' });
  assert.equal(noRepo.ok, false);
  assert.match(noRepo.stderr, /GITHUB_REPOSITORY/);
});

test('본문에 줄바꿈·따옴표·역따옴표가 있어도 올바른 JSON 이 된다', () => {
  // 실제 실패 원인에 가까운 본문으로 시험한다. 자격증명 브로커의 본문에는
  // 역따옴표가, 조절기의 본문에는 줄바꿈이 들어 있다.
  const body = '첫 줄\n"따옴표" 와 `역따옴표` 와 \\ 역슬래시\n$(명령치환처럼 보이는 글자)';
  const payload = execFileSync('jq', [
    '-n', '--arg', 'base', 'main', '--arg', 'head', 'b', '--arg', 'title', '제목', '--arg', 'body', body,
    '{base:$base, head:$head, title:$title, body:$body, draft:false}',
  ], { encoding: 'utf8' });
  const parsed = JSON.parse(payload);
  assert.equal(parsed.body, body, 'jq 가 본문을 그대로 보존하지 못했다');
  assert.equal(parsed.draft, false);
});
