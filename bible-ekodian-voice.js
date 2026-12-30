// BIBLE-EKODIAN-VOICE-001 (최고관리자 지시 2026-12-30)
// 에코디언AI 해설의 뿌리: 에클레시아·코이노니아·디아스포라·희년. 뜻은 에코디교회가 공개한 표현을 따른다.
// 근거 구절은 AI가 고르지 않는다. 여기 등록된 구절에서 고르고 본문은 서버가 개역한글 원문에서 읽어 온다.
import { BOOKS } from './bible/books.js';

export const EKODIAN_VALUES = Object.freeze([
  {
    id: 'ecclesia', name: '에클레시아', meaning: '세상에서 부름받아 구별된 하나님의 백성, 말씀과 은혜 앞에 함께 서는 모임',
    match: /(교회|예배|부르|부름|정체성|나는 누구|믿음|의심|기도|말씀|배경|풀어)/,
    refs: ['베드로전서 2:9', '에베소서 2:19', '사도행전 2:42', '마태복음 16:18'],
  },
  {
    id: 'koinonia', name: '코이노니아', meaning: '하나님과 하나 되고 서로 짐을 나누는 사귐',
    match: /(관계|가족|부부|자녀|부모|친구|용서|갈등|외로|혼자|사랑|공동체|함께|상처|들어 주|미움|미워|이웃)/,
    refs: ['갈라디아서 6:2', '요한일서 1:3', '고린도전서 12:26', '히브리서 10:24'],
  },
  {
    id: 'diaspora', name: '디아스포라', meaning: '흩어진 삶의 자리에서 증인으로 살아가는 보냄',
    match: /(일터|직장|직업|일이|학교|사업|장사|이웃|세상|실천|삶|전도|선교|떠나|이사|낯선|오늘 할)/,
    refs: ['마태복음 5:16', '골로새서 3:23', '예레미야 29:7', '사도행전 8:4'],
  },
  {
    id: 'jubilee', name: '희년', meaning: '묶인 것이 풀리고 자유와 회복을 일상과 관계에서 살아 내는 은혜',
    match: /(돈|빚|재물|염려|걱정|불안|두려|지치|지친|피곤|쉼|쉬고|실패|회복|자유|죄책|병|아프|가난|억울|용서|고난|슬|눈물)/,
    refs: ['마태복음 11:28', '누가복음 4:18', '레위기 25:10', '이사야 61:1', '갈라디아서 5:1'],
  },
]);

// 이야기와 가장 가까운 두 가치를 고르고, 대화가 이어질수록 다른 구절이 나오게 한다.
export function chooseGrounds({ message = '', topic = '', scriptureRef = '', turn = 0 } = {}) {
  const scored = EKODIAN_VALUES.map((value, index) => ({
    value,
    score: (value.match.test(message) ? 2 : 0) + (value.match.test(topic) ? 1 : 0),
    order: (index + turn) % EKODIAN_VALUES.length,
  })).sort((a, b) => b.score - a.score || a.order - b.order);
  const chapter = String(scriptureRef).split(':')[0];
  return scored.slice(0, 2).map(({ value }) => {
    const refs = value.refs.filter(ref => ref.split(':')[0] !== chapter);
    return { value: value.name, ref: refs[turn % refs.length] };
  });
}

export function ekodianInstructions(grounds = []) {
  return [
    `너의 이름은 에코디언AI다. 네 가치를 바탕으로 말씀을 본다. ${EKODIAN_VALUES.map(v => `${v.name}: ${v.meaning}`).join(' / ')}.`,
    '네 가치를 모두 나열하지 말고, 본문과 이야기에 맞는 한두 가지만 쉬운 말로 풀어 자연스럽게 녹인다. 본문에 없는 뜻을 가치에 억지로 맞추지 않는다.',
    '왜 그렇게 말하는지 성경 근거를 답 안에 (책 장:절)로 한두 번 밝힌다. 펼친 본문과 아래 근거 말씀만 쓰고, 다른 구절은 적지 않는다.',
    '실천을 물으면 오늘 십 분 안에 할 수 있는 구체적인 행동 하나를 제안한다. 물질의 복이나 성공을 약속하지 않는다.',
    grounds.length ? `근거 말씀:\n${grounds.map(g => `${g.ref} (${g.value}) ${g.text}`).join('\n')}` : '',
  ].filter(Boolean).join('\n');
}

const NAMES = BOOKS.map(book => book.ko).sort((a, b) => b.length - a.length).join('|');
const REFERENCE = new RegExp(`(${NAMES})\\s*(\\d{1,3})\\s*(?::|장\\s*)\\s*(\\d{1,3})?(?:\\s*절)?(?:\\s*[-~–]\\s*(\\d{1,3}))?`, 'g');

function spans(text) {
  return [...String(text).matchAll(REFERENCE)].map(m => ({ book: m[1], chapter: Number(m[2]), from: m[3] ? Number(m[3]) : 0, to: Number(m[4] || m[3] || 0) }));
}

// 허용한 구절 밖의 성경 주소가 들어간 문장은 뺀다. (AI가 구절을 지어내거나 잘못 적는 일을 막는다)
export function keepVerifiedReferences(reply, allowedRefs = []) {
  const allowed = allowedRefs.flatMap(ref => {
    const found = spans(ref);
    if (found.length) return found;
    const whole = String(ref).match(new RegExp(`^(${NAMES})\\s*(\\d{1,3})$`));
    return whole ? [{ book: whole[1], chapter: Number(whole[2]), from: 0, to: 0 }] : [];
  });
  const verified = item => allowed.some(ok => ok.book === item.book && ok.chapter === item.chapter && (!ok.from || !item.from || (item.from >= ok.from && item.to <= ok.to)));
  return String(reply).split('\n').map(line => line
    .replace(new RegExp(`\\s*[(（]([^()（）]*)[)）]`, 'g'), (whole, inner) => (spans(inner).some(item => !verified(item)) ? '' : whole))
    .split(/(?<=[.?!])\s+/).filter(sentence => spans(sentence).every(verified)).join(' '))
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
