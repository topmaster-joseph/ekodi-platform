// BIBLE-TALK-STARTERS-001 (최고관리자 지시 2026-12-30) — 말씀대화 추천 문구
// 펼친 본문·주제·방금 나눈 이야기에 맞춰 짧고 구체적인 질문을 고른다. AI가 이어서 제안한 질문이 있으면 그것을 먼저 쓴다.
export const STARTER_COUNT = 4;
const MAX_LENGTH = 24;

const TOPIC = {
  관계: ['먼저 다가가기가 어려워요', '용서가 안 될 땐 어떡하죠?', '거리를 두어도 괜찮을까요?', '사과는 어떻게 꺼낼까요?'],
  가족: ['가족에게 자꾸 화를 내요', '대화가 끊긴 지 오래됐어요', '가족을 위해 뭘 기도할까요?', '오늘 건넬 한마디는요?'],
  돈: ['돈 걱정에 잠이 안 와요', '염려를 어떻게 내려놓죠?', '나누며 살 여유가 없어요', '욕심과 필요는 어떻게 달라요?'],
  일: ['일에서 보람을 못 느껴요', '일터에서 어떻게 살까요?', '쉬는 게 불안해요', '인정받지 못해 속상해요'],
  진로: ['무엇을 선택할지 막막해요', '하나님 뜻은 어떻게 알죠?', '늦은 것 같아 조급해요', '지금 할 한 걸음은요?'],
  외로움: ['아무도 저를 모르는 것 같아요', '혼자인 밤이 힘들어요', '누구에게 먼저 연락할까요?', '하나님도 멀게 느껴져요'],
  실패: ['다시 시작할 힘이 없어요', '제 탓만 하게 돼요', '실패에도 뜻이 있을까요?', '작게 다시 해 볼 일은요?'],
  분노: ['화가 가라앉지 않아요', '화내는 것도 죄인가요?', '화를 어떻게 말로 풀까요?', '억울함은 어디에 두나요?'],
  감사: ['감사할 게 없는 날엔요?', '힘들 때도 감사해야 하나요?', '감사를 누구에게 전할까요?', '오늘 감사 세 가지 찾기'],
  믿음: ['의심이 들 때가 많아요', '믿음이 약해진 것 같아요', '기도해도 답이 없어요', '믿는다는 건 어떤 건가요?'],
};
// 방금 나눈 말에서 실마리를 찾는다. 위에 있을수록 먼저 고른다.
const THREADS = [
  [/(용서|미움|미워|상처|갈등|다퉜|싸웠)/, ['용서하면 다 잊어야 하나요?', '상처가 자꾸 떠올라요', '제 마음부터 돌보고 싶어요']],
  [/(불안|걱정|염려|두려|막막)/, ['불안할 때 붙들 한 구절은요?', '걱정을 기도로 바꾸려면요?', '제가 할 수 있는 건 뭘까요?']],
  [/(지치|지친|피곤|힘들|쉼|번아웃)/, ['쉬어도 괜찮을까요?', '무엇부터 내려놓을까요?', '지친 날 드릴 짧은 기도는요?']],
  [/(외로|혼자|고립)/, ['함께할 사람을 찾고 싶어요', '혼자 있을 때 드릴 기도는요?', '먼저 손 내밀 방법은요?']],
  [/(기도)/, ['짧은 기도문으로 써 주세요', '기도가 막힐 땐 어떡하죠?', '누구를 위해 기도할까요?']],
  [/(감사|기쁨|기뻐)/, ['작은 감사부터 찾고 싶어요', '이 기쁨을 어떻게 나눌까요?', '감사가 식을 땐 어떡하죠?']],
  [/(돈|빚|재물|가난)/, ['돈보다 먼저 볼 것은요?', '오늘 줄일 염려 하나는요?', '적어도 나눌 수 있을까요?']],
  [/(죄|회개|잘못|후회)/, ['저도 용서받을 수 있나요?', '후회를 어떻게 풀까요?', '돌이키는 첫걸음은요?']],
  [/(실천|행동|오늘 할)/, ['십 분 안에 할 일로 줄여 줘요', '작심삼일을 넘기려면요?', '내일도 이어 갈 방법은요?']],
  [/(배경|당시|시대|역사)/, ['처음 들은 이들은 어땠을까요?', '지금과 무엇이 다른가요?', '바로 앞 이야기가 궁금해요']],
];
const DEEPER = ['한 문장으로 줄이면요?', '쉬운 예를 들어 주세요', '제 삶에선 어떤 모습일까요?', '반대로 생각하면 어떨까요?', '이 말씀으로 짧게 기도해요', '오늘 해 볼 작은 실천은요?', '제 이야기를 더 하고 싶어요'];
export const CARE_STARTERS = Object.freeze(['지금 도움받을 곳을 알려 주세요', '제 이야기를 더 하고 싶어요']);
export const CRISIS = /(죽고\s*싶|자살|자해|학대|폭행|폭력|맞았|때려|때렸|위협)/;

function rotate(list, by) { const at = list.length ? by % list.length : 0; return [...list.slice(at), ...list.slice(0, at)]; }

function opening({ topic, verse, label }) {
  const feelings = TOPIC[topic] || TOPIC.믿음;
  if (topic && !verse) return [...feelings.slice(0, 3), '이 말씀, 쉽게 풀어 주세요', ...feelings.slice(3)];
  if (verse) return [`${verse}절은 무슨 뜻인가요?`, `${verse}절, 앞뒤 상황은요?`, `${verse}절을 오늘 어떻게 살까요?`, `${verse}절로 기도하고 싶어요`];
  return [label ? `${label}의 핵심은요?` : '이 본문의 핵심은요?', '누가 누구에게 한 말인가요?', '당시 배경이 궁금해요', '오늘 제게 닿는 말씀은요?', '이해하기 어려운 곳이 있어요'];
}

/** history: [{ role, content }] · suggested: AI가 이어서 제안한 질문 */
export function talkStarters({ topic = '', verse = 0, label = '', history = [], suggested = [] } = {}) {
  const mine = history.filter(item => item.role === 'user').map(item => String(item.content || ''));
  if (CRISIS.test(mine.slice(-2).join(' '))) return [...CARE_STARTERS];
  const turn = mine.length;
  let pool;
  if (!turn) pool = opening({ topic, verse, label });
  else {
    const reply = [...history].reverse().find(item => item.role === 'assistant')?.content || '';
    const threads = [mine.at(-1), reply].flatMap(text => THREADS.filter(([pattern]) => pattern.test(text)).slice(0, 1).flatMap(([, list]) => rotate(list, turn - 1).slice(0, 2)));
    pool = [...suggested, ...threads, ...rotate(DEEPER, turn * 2), ...(TOPIC[topic] || [])];
  }
  const fresh = [...new Set(pool)].filter(text => !mine.includes(text));
  return fresh.slice(0, STARTER_COUNT);
}

export const SUGGESTION_INSTRUCTION = '답을 모두 마친 뒤 마지막 줄에 "이어서:"를 쓰고, 사용자가 이어서 물어볼 만한 서로 다른 질문 세 개를 사용자의 말투로 적어 " | "로 나눈다. 질문은 저마다 18자 이내로 짧게 쓰되, 방금 나눈 이야기에 나온 구체적인 낱말을 담는다. 이 줄에는 성경 장절을 적지 않는다.';

/** AI 답에서 '이어서:' 줄을 떼어 낸다. 잘리거나 길거나 한국어가 아닌 제안은 버린다. */
export function splitSuggestions(text) {
  const match = String(text ?? '').match(/(?:^|\s)이어서\s*:\s*([\s\S]*)$/);
  if (!match) return { reply: String(text ?? '').trim(), suggestions: [] };
  const suggestions = [...new Set(match[1].split(/[|\n]/).map(item => item.replace(/^[\s\d.)\-·"“]+|[\s"”]+$/g, '')))]
    .filter(item => item.length >= 5 && item.length <= MAX_LENGTH && /[?요다까]$/.test(item) && /^[가-힣0-9 ,.?!~]+$/.test(item) && !/\d+\s*(?:장|절|:)/.test(item) && !CRISIS.test(item))
    .slice(0, 3);
  return { reply: String(text).slice(0, match.index).trim(), suggestions };
}
