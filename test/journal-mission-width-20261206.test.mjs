// JOURNAL-MISSION-WIDTH-20261206: 저널 '우리가 존재하는 이유'는 여백이 있으면 한 줄로, 마스트헤드 아래 가운데에.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const css = fs.readFileSync(new URL('../journal/styles.css', import.meta.url), 'utf8');
test('저널 미션 문장은 65ch 상한 대신 문장 길이만큼 넓게, 가운데 정렬', () => {
  assert.match(css, /\.journal-hero \.ekodi-mission-statement\{width:fit-content;max-width:100%;margin-left:auto;margin-right:auto\}/);
});
