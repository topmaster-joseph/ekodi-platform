import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('CAFE-RELEASE-LANE-001: 카페 변경은 병합 뒤 배포로 이어지고, 옛 서브도메인은 다시 등록하지 않는다', () => {
  const converge = read('scripts/converge-orchestrated-pr-merge.mjs'), workflow = read('.github/workflows/deploy-ekodi-cafe.yml');
  assert.match(converge, /const cafeSiteTouched=[^\n]*sites\/ekodi-cafe\//); assert.match(converge, /actions\/workflows\/deploy-ekodi-cafe\.yml\/dispatches/);
  assert.match(workflow, /release_branch_ref:[\s\S]*release_task_id:/); assert.match(workflow, /PUBLIC_URL: https:\/\/ekodi\.kr\/cafe\n/);
  assert.doesNotMatch(workflow, /dns_records|PUBLIC_HOST/);
});
test('카페 머리말의 이름은 카페 첫 화면으로 이어져 공용 정리 규칙에 지워지지 않는다', () => {
  assert.match(read('sites/ekodi-cafe/index.html'), /class="brand" href="https:\/\/ekodi\.kr\/cafe\/"/);
});
