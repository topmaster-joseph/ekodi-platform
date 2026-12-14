// EKODI-CMD-AUTH-12485 · 주소록 개인별 등록 규칙(순수 함수)
// 개인정보는 이 모듈에서 저장·로그하지 않는다. 입력을 규칙에 맞게 변환하고 중복·동명이인을 판정만 한다.

export const CONTACT_RULE_PRESETS = Object.freeze({
  plain: Object.freeze({ id: 'plain', label: '기본(입력한 이름 그대로)' }),
  'country-name-note': Object.freeze({
    id: 'country-name-note',
    label: '국가명.이름.참고사항 · 본인 번호만 · 메모 1줄 이름/2줄 인물정보/3줄부터 YYMMDD 기록',
  }),
});

export const LOG_KINDS = Object.freeze({ meeting: '만남', contact: '연락', received: '정보접수' });

const clean = (v, max = 200) => String(v ?? '').replace(/[\0\r]/g, '').trim().slice(0, max);
// 이름 구성 요소 안의 점은 구분자와 섞이지 않도록 가운뎃점으로 바꾼다.
const part = (v, max) => clean(v, max).replace(/\n/g, ' ').replace(/\./g, '·').replace(/\s+/g, ' ').trim();

export function isYYMMDD(value) {
  const s = String(value ?? '');
  if (!/^\d{6}$/.test(s)) return false;
  const y = 2000 + Number(s.slice(0, 2)), m = Number(s.slice(2, 4)), d = Number(s.slice(4, 6));
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function formatRegistrationName({ country = '', name = '', note = '' } = {}) {
  const n = part(name, 40);
  if (!n) return '';
  return [part(country, 20), n, part(note, 30)].filter(Boolean).join('.').slice(0, 80);
}

export function normalizePhone(value) {
  let d = String(value ?? '').replace(/[^\d+]/g, '');
  if (d.startsWith('+82')) d = '0' + d.slice(3).replace(/^0/, '');
  d = d.replace(/\+/g, '');
  return d.length >= 8 && d.length <= 15 ? d : '';
}

export function formatLogLine(log = {}) {
  const date = String(log.date ?? '');
  if (!isYYMMDD(date)) return { error: 'INVALID_LOG_DATE' };
  const text = clean(log.text, 300).replace(/\n/g, ' ');
  if (!text) return { error: 'EMPTY_LOG_TEXT' };
  const kind = LOG_KINDS[log.kind] ? log.kind : 'received';
  // 실제 만남과 단순 정보 접수를 구분할 수 있게 종류를 줄에 남긴다.
  return { line: `${date} [${LOG_KINDS[kind]}] ${text}` };
}

export function buildRuleMemo({ displayName = '', profile = '', logs = [] } = {}) {
  const errors = [];
  const lines = [displayName, clean(profile, 300).replace(/\n/g, ' ')];
  for (const log of logs) { const r = formatLogLine(log); if (r.error) errors.push(r.error); else lines.push(r.line); }
  return { memo: lines.join('\n').slice(0, 1000), errors };
}

// 기존 메모에 날짜 기록을 덧붙인다. 기존 줄은 바꾸지 않고, 같은 줄은 중복 추가하지 않는다.
export function appendLogLines(memo = '', logs = []) {
  const existing = String(memo ?? '').split('\n');
  const have = new Set(existing.map(l => l.trim()));
  const errors = [];
  const added = [];
  for (const log of logs) {
    const r = formatLogLine(log);
    if (r.error) { errors.push(r.error); continue; }
    if (!have.has(r.line)) { added.push(r.line); have.add(r.line); }
  }
  const base = String(memo ?? '');
  const next = !added.length ? base : (base ? `${base}\n${added.join('\n')}` : added.join('\n'));
  if (next.length > 1000) return { memo, added: [], errors: [...errors, 'MEMO_TOO_LONG'] };
  return { memo: next, added, errors };
}

// 입력: { country, name, note, profile, phones:[{value, owner:'self'|'other'}], logs:[...] }
export function applyContactRule(preset = 'plain', input = {}) {
  const warnings = [];
  const phonesIn = Array.isArray(input.phones) ? input.phones : [];
  if (preset !== 'country-name-note') {
    const name = clean(input.name, 80);
    return { entry: name ? { name, phones: phonesIn.map(p => ({ label: 'mobile', value: normalizePhone(p.value ?? p) })).filter(p => p.value), memo: clean(input.memo, 1000) } : null, warnings, errors: name ? [] : ['NAME_REQUIRED'] };
  }
  const displayName = formatRegistrationName(input);
  if (!displayName) return { entry: null, warnings, errors: ['NAME_REQUIRED'] };
  const phones = [];
  for (const p of phonesIn) {
    const value = normalizePhone(p?.value ?? p);
    if (!value) { warnings.push('PHONE_INVALID_SKIPPED'); continue; }
    // 본인 번호임이 명시된 번호만 등록한다(소개자·기관 등 타인 번호 차단).
    if (p?.owner !== 'self') { warnings.push('NON_SELF_PHONE_EXCLUDED'); continue; }
    if (!phones.some(x => x.value === value)) phones.push({ label: 'mobile', value });
  }
  const { memo, errors } = buildRuleMemo({ displayName, profile: input.profile, logs: input.logs || [] });
  return { entry: { name: displayName, phones, memo }, warnings, errors };
}

const middleName = name => { const s = String(name || '').split('.'); return (s.length >= 2 ? s[1] : s[0]).trim().toLowerCase(); };

// 중복·동일인·동명이인 판정.
export function classifyDuplicate(entries = [], entry = {}) {
  const phones = new Set((entry.phones || []).map(p => normalizePhone(p.value)).filter(Boolean));
  const samePhone = entries.filter(e => (e.phones || []).some(p => phones.has(normalizePhone(p.value))));
  if (samePhone.length === 1) return { decision: 'SAME_PERSON', candidates: samePhone.map(e => e.id) };
  if (samePhone.length > 1) return { decision: 'NEEDS_CONFIRMATION', reason: 'PHONE_MATCHES_MULTIPLE', candidates: samePhone.map(e => e.id) };
  const full = String(entry.name || '').trim().toLowerCase();
  const exactName = entries.filter(e => String(e.name || '').trim().toLowerCase() === full);
  if (exactName.length) return { decision: 'NEEDS_CONFIRMATION', reason: phones.size ? 'SAME_NAME_DIFFERENT_PHONE' : 'SAME_NAME', candidates: exactName.map(e => e.id) };
  const mid = middleName(entry.name);
  const similar = mid ? entries.filter(e => middleName(e.name) === mid) : [];
  if (similar.length) return { decision: 'NEEDS_CONFIRMATION', reason: 'POSSIBLE_HOMONYM', candidates: similar.map(e => e.id) };
  return { decision: 'NEW', candidates: [] };
}
