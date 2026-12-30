import test from 'node:test';
import assert from 'node:assert/strict';
import { CARE_STARTERS, splitSuggestions, talkStarters } from '../bible/talk-starters.js';
import { buildBiblePrompt } from '../bible-worker.js';

const say = (...lines) => lines.map((content, i) => ({ role: i % 2 ? 'assistant' : 'user', content }));

test('starters fit the topic, the picked verse and the conversation', () => {
  assert.ok(talkStarters({ topic: '감사' }).includes('감사할 게 없는 날엔요?'));
  assert.ok(talkStarters({ verse: 6, label: '역대하 35' }).every(t => t.startsWith('6절')));
  assert.ok(talkStarters({ topic: '감사', verse: 18 }).every(t => t.startsWith('18절')));
  assert.equal(talkStarters({ label: '역대하 35' })[0], '역대하 35의 핵심은요?');
  const first = talkStarters({ topic: '감사', history: say('친구가 미워요', '마음이 무거우셨겠어요.') });
  assert.ok(first.some(t => /용서|상처|마음부터/.test(t)));
  const later = talkStarters({ topic: '감사', history: say('친구가 미워요', '네.', first[0], '함께 기도해요.') });
  assert.notDeepEqual(later, first);
  assert.ok(!later.includes(first[0]), 'an asked question is not offered again');
  for (const list of [first, later]) { assert.equal(list.length, 4); assert.ok(list.every(t => t.length <= 24)); }
  assert.equal(talkStarters({ history: say('안녕', '네'), suggested: ['친구에게 뭐라고 할까요?'] })[0], '친구에게 뭐라고 할까요?');
});

test('someone in danger is offered help, not prompts', () => {
  assert.deepEqual(talkStarters({ topic: '실패', history: say('죽고 싶어요', '곁에 있겠습니다.'), suggested: ['다른 질문 할까요?'] }), [...CARE_STARTERS]);
  const base = { topic: '믿음', scriptureRef: '마가복음 9:24', scriptureText: '본문', history: [] };
  assert.doesNotMatch(buildBiblePrompt({ ...base, message: '죽고 싶어요' }), /이어서:/);
  assert.match(buildBiblePrompt({ ...base, message: '의심이 들어요' }), /이어서:/);
});

test('suggestions leave the reply clean, and cut or odd ones are dropped', () => {
  const out = splitSuggestions('염려를 내려놓아 보세요. 무엇이 떠오르나요?\n이어서: 염려를 어떻게 적을까요? | 1. 오늘 줄일 걱정은요? | 마태복음 6:25은 뭔가요? | 내일의 걱정을 어떻');
  assert.equal(out.reply, '염려를 내려놓아 보세요. 무엇이 떠오르나요?');
  assert.deepEqual(out.suggestions, ['염려를 어떻게 적을까요?', '오늘 줄일 걱정은요?']);
  assert.deepEqual(splitSuggestions('그냥 답입니다.'), { reply: '그냥 답입니다.', suggestions: [] });
});
