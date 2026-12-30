import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EKODIAN_VALUES, chooseGrounds, ekodianInstructions, keepVerifiedReferences } from '../bible-ekodian-voice.js';
import { readBibleReference } from '../bible-core.js';

const env = { ASSETS: { fetch: async request => new Response(fs.readFileSync(new URL(`../bible${new URL(request.url).pathname}`, import.meta.url))) } };

test('the four values are the root and every registered ground is a real KRV1961 verse', async () => {
  assert.deepEqual(EKODIAN_VALUES.map(v => v.name), ['에클레시아', '코이노니아', '디아스포라', '희년']);
  for (const value of EKODIAN_VALUES) for (const ref of value.refs) {
    const verse = await readBibleReference(new Request('https://ekodi.kr/bible/'), env, ref);
    assert.ok(verse.ok && verse.verses.length && verse.citation === ref, ref);
  }
  const text = ekodianInstructions([{ ref: '마태복음 11:28', value: '희년', text: '본문' }]);
  for (const value of EKODIAN_VALUES) assert.ok(text.includes(`${value.name}: ${value.meaning}`));
  assert.match(text, /마태복음 11:28 \(희년\) 본문/);
});

test('grounds follow the story and change as the talk goes on', () => {
  assert.equal(chooseGrounds({ message: '돈 걱정으로 지쳤어요', topic: '돈' })[0].value, '희년');
  assert.equal(chooseGrounds({ message: '가족과 갈등이 있어요' })[0].value, '코이노니아');
  assert.equal(chooseGrounds({ message: '오늘 할 수 있는 작은 실천은?' })[0].value, '디아스포라');
  const first = chooseGrounds({ message: '빚 때문에 불안해요', turn: 0 })[0].ref;
  assert.notEqual(first, chooseGrounds({ message: '빚 때문에 불안해요', turn: 1 })[0].ref);
  assert.ok(chooseGrounds({ message: '지쳤어요', scriptureRef: '마태복음 11:25-30' }).every(g => !g.ref.startsWith('마태복음 11:')));
});

test('a sentence that cites an unverified verse never reaches the member', () => {
  const allowed = ['마태복음 6:25-34', '레위기 25:10'];
  assert.equal(keepVerifiedReferences('염려를 내려놓으라 하십니다(마태복음 6:33). 희년은 자유를 알립니다(레위기 25:10).', allowed), '염려를 내려놓으라 하십니다(마태복음 6:33). 희년은 자유를 알립니다(레위기 25:10).');
  assert.equal(keepVerifiedReferences('쉬어도 됩니다(시편 200:3). 무엇이 무거우신가요?', allowed), '쉬어도 됩니다. 무엇이 무거우신가요?');
  assert.equal(keepVerifiedReferences('빌립보서 4장 6절은 염려하지 말라고 합니다. 함께 기도할까요?', allowed), '함께 기도할까요?');
  assert.equal(keepVerifiedReferences('마태복음 6:12도 그렇습니다. 어떠신가요?', allowed), '어떠신가요?');
  assert.equal(keepVerifiedReferences('역대하 34:3에서 요시야는 어렸습니다.', ['역대하 34']), '역대하 34:3에서 요시야는 어렸습니다.');
});
