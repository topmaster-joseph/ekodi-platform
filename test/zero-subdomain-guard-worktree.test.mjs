import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { newSubdomainReferences, porcelainPaths, renderWorktreeNotice } from '../scripts/zero-subdomain-guard-lib.mjs';

const read = file => fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
const GUARD = 'scripts/zero-subdomain-guard.mjs';

test('porcelain lines keep their whole path', () => {
  // 이 가드가 알려 주는 파일 이름이 틀리면, 알림이 사람을 엉뚱한 곳으로 보낸다.
  // 전체 문자열을 trim() 하면 첫 줄의 앞 공백이 지워져 경로 첫 글자가 잘린다.
  const status = ' M scripts/one.mjs\n?? scripts/two.mjs\nA  scripts/three.mjs\n';
  assert.deepEqual(porcelainPaths(status),
    ['scripts/one.mjs', 'scripts/two.mjs', 'scripts/three.mjs']);
  // 첫 줄이 공백으로 시작하는 바로 그 경우를 따로 못박는다.
  assert.deepEqual(porcelainPaths(' M scripts/first.mjs\n'), ['scripts/first.mjs']);
  assert.deepEqual(porcelainPaths('MM a/b.mjs\n'), ['a/b.mjs']);

  // 이름이 바뀐 항목은 새 이름을 쓴다.
  assert.deepEqual(porcelainPaths('R  old/name.mjs -> new/name.mjs\n'), ['new/name.mjs']);
  // 공백이 든 경로는 git 이 따옴표로 감싼다.
  assert.deepEqual(porcelainPaths('?? "a file.mjs"\n'), ['a file.mjs']);

  assert.deepEqual(porcelainPaths(''), [], '깨끗한 트리는 빈 목록');
  assert.deepEqual(porcelainPaths('\n\n'), []);
  assert.deepEqual(porcelainPaths(undefined), []);
  assert.deepEqual(porcelainPaths(' M '), [], '경로가 없는 줄은 버린다');
});

test('a diff that adds a subdomain reference is reported with file and host', () => {
  const diff = [
    '+++ b/some/file.mjs',
    "+const host = 'tenant.ekodi.kr';",
  ].join('\n');
  assert.deepEqual(newSubdomainReferences(diff), [{ file: 'some/file.mjs', host: 'tenant.ekodi.kr' }]);

  // 주석에 적어도 참조는 참조다 — 2026-12-13 이것으로 CI 가 막혔다.
  const commentDiff = ['+++ b/other/file.yml', '+          # 선언 라우트 thing.ekodi.kr 가 운영과 일치'].join('\n');
  assert.deepEqual(newSubdomainReferences(commentDiff), [{ file: 'other/file.yml', host: 'thing.ekodi.kr' }]);

  // 같은 줄을 옮기기만 한 경우(추가 == 삭제)는 새 참조가 아니다.
  const moved = [
    '+++ b/moved/file.mjs',
    "-const host = 'kept.ekodi.kr';",
    "+const host = 'kept.ekodi.kr';",
  ].join('\n');
  assert.deepEqual(newSubdomainReferences(moved), []);

  // apex 는 서브도메인이 아니다.
  assert.deepEqual(newSubdomainReferences(["+++ b/f.mjs", "+fetch('https://ekodi.kr/space/health')"].join('\n')), []);
  // 메일 주소는 호스트 참조로 세지 않는다. 주소의 호스트에 서브도메인이 있어야
  // 이 검사가 의미를 가진다 — 'x@ekodi.kr' 는 서브도메인이 없어 애초에 안 걸린다.
  assert.deepEqual(newSubdomainReferences(["+++ b/f.mjs", "+const mail = 'joseph@mail.ekodi.kr';"].join('\n')), [],
    '@ 뒤의 호스트는 새 서브도메인 참조가 아니다');
  // 같은 호스트라도 주소가 아니면 센다.
  assert.deepEqual(newSubdomainReferences(["+++ b/f.mjs", "+const h = 'mail.ekodi.kr';"].join('\n')),
    [{ file: 'f.mjs', host: 'mail.ekodi.kr' }]);

  assert.deepEqual(newSubdomainReferences(''), []);
  assert.deepEqual(newSubdomainReferences(undefined), []);
});

test('the guard prints the notice after its verdict, and the verdict ignores the worktree', () => {
  const body = read(GUARD).replace(/\/\/[^\n]*/g, '');
  assert.match(body, /renderWorktreeNotice/, '가드는 알림 렌더링을 실제로 불러야 한다');
  assert.match(body, /from '\.\/zero-subdomain-guard-lib\.mjs'/,
    '판정부는 import 해도 실행되지 않는 모듈에서 와야 한다 — 가드 본체를 import 하면 검사가 돌고 위반 시 부르는 쪽까지 죽는다');

  const passed = body.indexOf('Guard passed');
  const printed = body.indexOf('renderWorktreeNotice(notice)');
  const exited = body.indexOf('process.exit(1)');
  assert.ok(passed > 0 && printed > passed, '알림이 통과 메시지보다 앞서면 함께 읽히지 않는다');
  assert.ok(exited > 0 && printed > exited, '알림은 판정 뒤에 와야 한다');

  // 판정은 커밋된 내역만으로 내린다. 관문은 산출물을 쓰는 단계 뒤에 이 가드를
  // 돌리므로, 작업 트리가 더럽다고 실패시키면 엉뚱하게 깨진다.
  const exitBlock = body.slice(body.indexOf('if (failures.length)'), passed);
  assert.doesNotMatch(exitBlock, /notice/, '작업 트리 상태가 종료 코드를 바꾸면 안 된다');
});

test('the notice really renders, and says nothing when the tree is clean', () => {
  // 알림을 통째로 꺼도 소스 글자만 보면 알 수 없다. 실제로 줄이 나오는지 본다.
  assert.deepEqual(renderWorktreeNotice({ files: [], pending: [] }), [],
    '깨끗한 트리에서는 한 줄도 말하지 않는다');
  assert.deepEqual(renderWorktreeNotice(null), []);
  assert.deepEqual(renderWorktreeNotice({ files: ['', null] }), [], '빈 이름은 세지 않는다');

  const plain = renderWorktreeNotice({ files: ['a.mjs', 'b.mjs'], pending: [] });
  assert.equal(plain.length, 3);
  assert.match(plain[0], /커밋되지 않은 변경 2건/);
  assert.match(plain[0], /이 통과는 커밋된 내역에 대한 것입니다/);
  assert.deepEqual(plain.slice(1), ['    - a.mjs', '    - b.mjs']);

  const withPending = renderWorktreeNotice({
    files: ['a.mjs'],
    pending: [{ file: 'a.mjs', host: 'tenant.ekodi.kr' }],
  });
  assert.match(withPending.join('\n'), /커밋하면 이 가드가 막습니다/);
  assert.match(withPending.at(-1), /a\.mjs: tenant\.ekodi\.kr/,
    '막힐 참조를 파일과 호스트로 이름 붙여야 한다');

  // 목록이 길면 줄이되, 몇 건을 줄였는지 밝힌다.
  const many = renderWorktreeNotice({ files: Array.from({ length: 25 }, (_, i) => 'f' + i + '.mjs') });
  assert.equal(many.length, 1 + 20 + 1);
  assert.match(many.at(-1), /외 5건/);
});

test('running the guard with a dirty worktree really prints the notice', () => {
  // 위의 시험들은 소스 글자와 순수 함수를 본다. 출력을 통째로 끄면 둘 다
  // 통과한다 — 실제로 돌려서 알림이 사람 눈에 닿는지 확인한다.
  const probe = 'artifacts/zero-subdomain-notice-probe.tmp';
  fs.mkdirSync('artifacts', { recursive: true });
  fs.writeFileSync(probe, 'probe for EKODI-SUBDOMAIN-GUARD-LIB notice\n');
  try {
    const result = spawnSync(process.execPath, [GUARD], {
      encoding: 'utf8',
      env: { ...process.env, ZERO_SUBDOMAIN_BASE_SHA: '' },
      timeout: 60000,
    });
    const output = String(result.stdout || '') + String(result.stderr || '');
    assert.match(output, /커밋되지 않은 변경/,
      '작업 트리가 더러운데 알림이 나오지 않았다 — 통과만 읽고 덮게 된다');
    assert.ok(output.includes(probe),
      '알림이 검사되지 않은 파일을 이름으로 밝혀야 한다');
  } finally {
    fs.rmSync(probe, { force: true });
  }
});
