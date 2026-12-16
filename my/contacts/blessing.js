// EKODI-CONTACTS-BOOK-010 · 기념일 축복 문자 초안 (유료 AI 없이 문구 틀 + 짧은 성경 구절)
// 성경 구절은 개역한글판 본문(저작권 보호기간 만료로 자유 이용 가능한 것으로 알려짐, 확인필요)에서 짧게 고른다.

const ROLE_WORDS = ['담임목사', '목사', '전도사', '선교사', '사모', '장로', '권사', '집사', '성도', '간사', '교수', '박사', '선생', '대표', '회장', '총무', '원장', '팀장', '과장', '부장', '이사', '교사'];
const RELATION_WORDS = new Set(['조카', '가족', '처가', '본가', '친척', '이모', '고모', '삼촌', '사촌', '형', '누나', '언니', '오빠', '동생', '아들', '딸', '아내', '남편']);

// 「로뎀.박성관목사.고양순」 → 박성관 목사님, 「가족.조카.김현준.카츠림.큐티」 → 김현준님
export function addressee(fullName) {
  const parts = String(fullName || '').split('.').map(s => s.trim()).filter(Boolean);
  const rest = parts.length > 1 ? parts.slice(1) : parts;
  for (const part of rest) {
    const role = ROLE_WORDS.find(r => part.endsWith(r) && part.length > r.length);
    if (role) {
      const name = part.slice(0, -role.length);
      if (/^[가-힣]{2,4}$/.test(name)) return `${name} ${role}님`;
    }
    if (/^[가-힣]{2,4}$/.test(part) && !RELATION_WORDS.has(part) && !ROLE_WORDS.includes(part)) return `${part}님`;
  }
  const plain = rest.find(p => /[가-힣A-Za-z]/.test(p)) || String(fullName || '');
  return `${plain}님`;
}

const VERSES = {
  birthday: [
    ['여호와는 네게 복을 주시고 너를 지키시기를 원하며', '민수기 6:24'],
    ['너의 길을 여호와께 맡기라 저를 의지하면 저가 이루시고', '시편 37:5'],
    ['여호와께서 너의 출입을 지금부터 영원까지 지키시리로다', '시편 121:8'],
    ['나의 하나님이 그리스도 예수 안에서 영광 가운데 그 풍성한 대로 너희 모든 쓸 것을 채우시리라', '빌립보서 4:19'],
  ],
  anniversary: [
    ['사랑은 오래 참고 사랑은 온유하며', '고린도전서 13:4'],
    ['이러므로 하나님이 짝지어 주신 것을 사람이 나누지 못할지니라', '마태복음 19:6'],
    ['한 겹 줄은 쉽게 끊어지지 아니하느니라', '전도서 4:12'],
  ],
  memorial: [
    ['애통하는 자는 복이 있나니 저희가 위로를 받을 것임이요', '마태복음 5:4'],
    ['나는 부활이요 생명이니 나를 믿는 자는 죽어도 살겠고', '요한복음 11:25'],
    ['모든 눈물을 그 눈에서 씻기시매 다시 사망이 없고', '요한계시록 21:4'],
  ],
  other: [
    ['항상 기뻐하라 쉬지 말고 기도하라 범사에 감사하라', '데살로니가전서 5:16-18'],
    ['여호와는 나의 목자시니 내가 부족함이 없으리로다', '시편 23:1'],
  ],
};

const OPENERS = {
  birthday: [
    (who, n) => `${who}, ${n ? `만 ${n}세 ` : ''}생일을 진심으로 축하드립니다.`,
    (who) => `${who}, 기쁜 생일 아침입니다. 태어나신 날을 하나님께 감사드립니다.`,
    (who) => `${who}의 생일을 축복합니다. 오늘 하루 주님의 사랑이 가득하시길 기도합니다.`,
  ],
  anniversary: [
    (who, n) => `${who}, ${n ? `결혼 ${n}주년` : '결혼기념일'}을 진심으로 축하드립니다.`,
    (who, n) => `${who}, 두 분이 함께 걸어오신 ${n ? `${n}년` : '시간'}을 축복합니다.`,
  ],
  memorial: [
    (who, _n, label) => `${who}, ${label || '기일'}을 맞아 그리운 마음을 함께 나눕니다.`,
    (who, _n, label) => `${who}, ${label || '기일'}을 기억하며 가정에 주님의 위로를 구합니다.`,
  ],
  other: [
    (who, n, label) => `${who}, ${label || '기념일'}${n ? ` ${n}주년` : ''}을 축하드립니다.`,
  ],
};
const CLOSERS = {
  birthday: '올 한 해도 주님 안에서 강건하고 평안하시길 기도합니다.',
  anniversary: '앞으로도 서로 사랑하며 주님 안에서 행복하시길 기도합니다.',
  memorial: '평안을 빕니다.',
  other: '늘 평안하시길 기도합니다.',
};

// event: { name, kind, title, years, label } · variant: 0,1,2… (다른 문구) · signature: 보내는 사람
// footer: 「다른 문구」를 눌러도 바뀌지 않는 고정 문구(홈페이지 주소·구호 등)
export function blessingDraft(event, { variant = 0, signature = '', footer = '' } = {}) {
  const kind = Object.hasOwn(OPENERS, event?.kind) ? event.kind : 'other';
  const who = addressee(event?.name);
  const openers = OPENERS[kind];
  const verses = VERSES[kind];
  const v = Math.abs(Number(variant) || 0);
  const label = kind === 'other' || kind === 'memorial' ? String(event?.label || event?.title || '').replace(/\(음력\)$/, '').trim() : '';
  const opener = openers[v % openers.length](who, Number(event?.years) || 0, label);
  const [text, ref] = verses[v % verses.length];
  const lines = [opener, `"${text}" (${ref})`, CLOSERS[kind]];
  if (signature) lines.push(`- ${signature}`);
  if (String(footer || '').trim()) lines.push(String(footer).trim());
  return lines.join('\n');
}

export function smsHref(phone, body) {
  const num = String(phone || '').replace(/[^0-9+]/g, '');
  if (!num) return '';
  return `sms:${num}?&body=${encodeURIComponent(body)}`;
}

export const SIGNATURE_SUGGESTIONS = Object.freeze(['에코디교회 정찬균 목사', '정찬균 목사 드림', '에코디선교회 정찬균 선교사', '청계면상인회장 정찬균', '정찬균 드림']);
export const FOOTER_SUGGESTIONS = Object.freeze(['에코디교회 https://ekodi.kr/church', '에코디선교회 https://ekodi.kr/mission', '에코디 https://ekodi.kr', '샬롬! 주님 안에서 늘 평안하세요']);
