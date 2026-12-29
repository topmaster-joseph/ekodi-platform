import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
// 화면 스크립트는 불러오는 즉시 브라우저를 쓰므로 문안 부분만 떼어 검사한다.
const source = await readFile(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
const from = source.indexOf('export const DRAFT_KINDS'), to = source.indexOf('function storeDraft(');
assert.ok(from > 0 && to > from);
const { DRAFT_KINDS, DRAFT_TONES, DRAFT_TOPICS, buildDraft, draftFocus } = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(source.slice(from, to)));

test('무료 한도는 짧은 문구 5회, 게시글 3회, 쇼츠 기획 1회다', () => {
  assert.deepEqual(Object.values(DRAFT_KINDS).map(k => k.free), [5, 3, 1]);
});
test('말투와 주제의 모든 조합이 가게 이름과 내용을 담은 글을 만든다', () => {
  const topics = DRAFT_TOPICS.flatMap(g => g.items);
  assert.equal(new Set(topics.map(t => t.key)).size, topics.length);
  assert.ok(Object.keys(DRAFT_TONES).length >= 10 && topics.length >= 20);
  for (const kind of Object.keys(DRAFT_KINDS)) for (const tone of Object.keys(DRAFT_TONES)) for (const t of topics) for (const detail of ['', t.hint]) {
    const text = buildDraft(kind, '청계가게', draftFocus(t.key, detail), tone, t.key);
    assert.match(text, /청계가게/);
    assert.doesNotMatch(text, /undefined|소식 소식|(인사|안내)을|이야기을/, `${kind}/${tone}/${t.key}`);
  }
  const outs = new Set(Object.keys(DRAFT_TONES).map(tone => buildDraft('caption', '청계가게', '신메뉴 출시', tone, 'new-menu')));
  assert.equal(outs.size, Object.keys(DRAFT_TONES).length);
});
test('자세한 내용은 주제 앞에 붙고, 직접 입력은 적은 그대로 쓴다', () => {
  assert.equal(draftFocus('new-menu', ' 매콤  양념치킨 '), '매콤 양념치킨 신메뉴 출시');
  assert.equal(draftFocus('closed', ''), '휴무 안내');
  assert.equal(draftFocus('season', '겨울 한정 음료'), '겨울 한정 음료 계절 메뉴');
  assert.equal(draftFocus('custom', '겨울 세트 할인'), '겨울 세트 할인');
  assert.equal(draftFocus('custom', ''), '');
  assert.match(buildDraft('caption', 'A가게', '할인', 'none'), /A가게/);
});
test('말투를 직접 적으면 첫인사로 그대로 쓰고, 비우면 기본 말투로 쓴다', () => {
  const text = buildDraft('caption', 'A가게', '휴무 안내', 'custom', 'closed', ' 오메,  반갑소잉! ');
  assert.ok(text.startsWith('오메, 반갑소잉!\nA가게에서 휴무 안내를 전합니다.'));
  assert.match(buildDraft('shorts', 'A가게', '할인', 'custom', '', '오메!'), /첫 3초: 오메! \(A가게 · 할인\)/);
  assert.equal(buildDraft('caption', 'A가게', '할인', 'custom', '', ' '), buildDraft('caption', 'A가게', '할인', 'warm'));
});
