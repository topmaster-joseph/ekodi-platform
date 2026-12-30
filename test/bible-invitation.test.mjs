import test from 'node:test';
import assert from 'node:assert/strict';
import { GATHERING_CONTACT, invitationCard, invitationInstruction, invitationKind } from '../bible-invitation.js';
import { CONTACT } from '../ministry-news-core.js';

test('introduces the gatherings only when community is needed, and not again soon', () => {
  for (const text of ['요즘 너무 외로워요', '말씀을 나눌 사람이 없어요', '교회를 쉬고 있는데 마음이 허전해요', '혼자 성경 읽기가 어려워요']) {
    assert.equal(invitationKind(text), 'intro', text);
    assert.equal(invitationKind(text, { invited: true }), '', text);
  }
  for (const text of ['쉽게 풀어 주세요', '배경이 궁금해요', '오늘 할 수 있는 작은 실천은?', '제 마음을 먼저 들어 주세요', '돈 걱정이 많아요', '내 삶에 어떻게 이어질까요?', '이 말씀으로 기도하고 싶어요', '우리 교회 공동체를 위해 기도해요', '초대교회는 어떤 곳이었나요?']) assert.equal(invitationKind(text), '', text);
});

test('someone who wants to join always gets the homepage and contact', () => {
  for (const text of ['모임에 참여하고 싶어요', '토요모임은 언제 하나요?', '교회에 가고 싶은데 어디 있나요', '저도 함께할 수 있나요?', '목사님 연락처 알려 주세요']) assert.equal(invitationKind(text, { invited: true }), 'join', text);
  const card = invitationCard('join');
  assert.deepEqual(card.gatherings.map(g => g.url), ['https://ekodi.kr/mission', 'https://ekodi.kr/church']);
  assert.equal(card.contact.phone, CONTACT.phone);
  assert.equal(GATHERING_CONTACT.name, CONTACT.name);
  const intro = JSON.stringify(invitationCard('intro'));
  assert.ok(!intro.includes(CONTACT.phone) && !intro.includes('https://'), 'contact details wait until they are wanted');
});

test('never presses the unwilling or uses a crisis to invite', () => {
  assert.equal(invitationKind('모임에 참여하고 싶지 않아요'), '');
  assert.equal(invitationKind('외로워서 죽고 싶어요'), '');
  assert.match(invitationInstruction(''), /권하지 않는다/);
  assert.match(invitationInstruction('join'), /연락처는 직접 적지 않는다/);
});
