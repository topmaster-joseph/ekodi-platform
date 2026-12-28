// EKODI-CMD-AUTH-12485 · 주소록 개인별 등록 규칙(순수 함수)
// 개인정보는 이 모듈에서 저장·로그하지 않는다. 입력을 규칙에 맞게 변환하고 중복·동명이인을 판정만 한다.

export const CONTACT_RULE_PRESETS = Object.freeze({
  plain: Object.freeze({ id: 'plain', label: '기본(입력한 이름 그대로)' }),
  'country-name-note': Object.freeze({
    id: 'country-name-note',
    label: '소속 규칙 — 청계면 업체 상인.업체명.이름.직책 · 업체명.이름.직책 · 소속명.이름.직책 · 외국인 국가명.이름.참고사항 · 본인 번호만 · 메모 1줄 이름/2줄 참고/3줄부터 YYMMDD 기록',
  }),
});

export const LOG_KINDS = Object.freeze({ meeting: '만남', contact: '연락', received: '정보접수' });

// 등록 분류. 한국인은 국적 대신 업체·소속명, 외국인은 국가명.
export const CONTACT_CATEGORIES = Object.freeze({ business: '업체', organization: '국내 기관·단체', foreigner: '외국인' });
// 지역별 특별 접두어(확장 가능). 사업장 소재지 기준이며 개인 거주지로 판단하지 않는다.
export const REGION_PREFIXES = Object.freeze([
  Object.freeze({ id: 'cheonggye-merchant', prefix: '상인', label: '전남광주통합특별시 무안군 청계면 소재 업체', match: Object.freeze(['무안', '청계면']) }),
]);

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

export function regionPrefixFor(businessAddress = '') {
  const a = String(businessAddress || '').replace(/\s+/g, '');
  if (!a) return null;
  return REGION_PREFIXES.find(r => r.match.every(m => a.includes(m))) || null;
}

// 반환: { name, warnings }. 확인되지 않은 소속·직책·국적은 비워 두고 추정하지 않는다.
export function formatRegistrationName(input = {}) {
  const warnings = [];
  const n = part(input.name, 40);
  if (!n) return { name: '', warnings };
  const category = CONTACT_CATEGORIES[input.category] ? input.category : (input.country ? 'foreigner' : (input.org ? 'business' : ''));
  let parts;
  if (category === 'foreigner') parts = [part(input.country, 20), n, part(input.note, 30)];
  else if (category === 'business' || category === 'organization') {
    let org = part(input.org, 40);
    const region = category === 'business' ? regionPrefixFor(input.businessAddress) : null;
    for (const r of REGION_PREFIXES) org = org.replace(new RegExp(`^(${r.prefix}[·.\\s]+)+`), '');
    if (category === 'business' && !String(input.businessAddress || '').trim()) warnings.push('BUSINESS_ADDRESS_UNKNOWN_NO_REGION_PREFIX');
    parts = [region ? region.prefix : '', org, n, part(input.title, 30)];
  } else parts = [n, part(input.note, 30)];
  return { name: parts.filter(Boolean).join('.').replace(/\.{2,}/g, '.').slice(0, 80), warnings, category, region: category === 'business' ? regionPrefixFor(input.businessAddress)?.id || null : null };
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
  // 사용자 형식 그대로 「YYMMDD 내용」. 만남·연락·정보접수 구분은 내용 문장으로 남긴다(확인된 사실만).
  return { line: `${date} ${text}` };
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
  const formatted = formatRegistrationName(input);
  const displayName = formatted.name;
  warnings.push(...formatted.warnings);
  if (!displayName) return { entry: null, warnings, errors: ['NAME_REQUIRED'] };
  const phones = [];
  for (const p of phonesIn) {
    const value = normalizePhone(p?.value ?? p);
    if (!value) { warnings.push('PHONE_INVALID_SKIPPED'); continue; }
    // 본인 번호임이 명시된 번호만 등록한다(소개자·기관 등 타인 번호 차단).
    if (p?.owner !== 'self') { warnings.push('NON_SELF_PHONE_EXCLUDED'); continue; }
    if (!phones.some(x => x.value === value)) phones.push({ label: 'mobile', value });
  }
  const emails = (Array.isArray(input.emails) ? input.emails : [input.email]).map(e => clean(e, 120)).filter(e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  const address = clean(input.businessAddress || input.address, 200).replace(/\n/g, ' ');
  // 메모 2줄: 주소·이메일·팩스·인물 정보 등 참고사항(확인된 값만).
  const fax = clean(input.fax, 40) ? `팩스 ${clean(input.fax, 40)}` : '';
  const profile = [address, ...emails, fax, clean(input.profile, 300).replace(/\n/g, ' ')].filter(Boolean).join(', ');
  const { memo, errors } = buildRuleMemo({ displayName, profile, logs: input.logs || [] });
  const extra = { emails: emails.map(value => ({ label: 'work', value })), organization: part(input.org, 80), title: part(input.title, 60), address };
  return { entry: { name: displayName, phones, memo, ...extra }, warnings, errors, category: formatted.category, region: formatted.region };
}

const segments = name => String(name || '').split('.').map(x => x.trim().toLowerCase()).filter(Boolean);

// 중복·동일인·동명이인 판정.
export function classifyDuplicate(entries = [], entry = {}) {
  const phones = new Set((entry.phones || []).map(p => normalizePhone(p.value)).filter(Boolean));
  const samePhone = entries.filter(e => (e.phones || []).some(p => phones.has(normalizePhone(p.value))));
  // 같은 번호라도 동일인인지 사람이 확인하기 전에는 합치지 않는다.
  if (samePhone.length) return { decision: 'NEEDS_CONFIRMATION', reason: samePhone.length > 1 ? 'PHONE_MATCHES_MULTIPLE' : 'SAME_PHONE', candidates: samePhone.map(e => e.id) };
  const full = String(entry.name || '').trim().toLowerCase();
  const exactName = entries.filter(e => String(e.name || '').trim().toLowerCase() === full);
  if (exactName.length) return { decision: 'NEEDS_CONFIRMATION', reason: phones.size ? 'SAME_NAME_DIFFERENT_PHONE' : 'SAME_NAME', candidates: exactName.map(e => e.id) };
  const person = String(entry.personName || '').trim().toLowerCase();
  const similar = person ? entries.filter(e => segments(e.name).includes(person)) : [];
  if (similar.length) return { decision: 'NEEDS_CONFIRMATION', reason: 'POSSIBLE_HOMONYM', candidates: similar.map(e => e.id) };
  return { decision: 'NEW', candidates: [] };
}
