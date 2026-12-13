// EKODI-CONTACTS-BOOK-017: 중복 연락처 찾기·합치기 (화면 전용 순수 함수 — 테스트에서 그대로 불러 쓴다)
// 같은 휴대폰 번호(+82·하이픈 차이 무시) 또는 같은 이름이면 한 묶음으로 본다.
export function normPhone(v) {
  let d = String(v || '').replace(/[^0-9]/g, '');
  if (d.startsWith('82') && d.length >= 11) d = '0' + d.slice(2);
  // 1588·1644 같은 대표번호(8자리)는 지역번호를 붙여 써도 같은 번호로 본다.
  if (/^0\d{1,2}1[5-9]\d{6}$/.test(d)) d = d.replace(/^0\d{1,2}(?=1[5-9]\d{6}$)/, '');
  if (/^1[5-9]\d{6}$/.test(d)) return d;
  return d.length >= 9 ? d : '';
}
const normName = n => String(n || '').replace(/\s+/g, '').toLowerCase();
// 정보가 많은 연락처일수록 남길 후보로 먼저 고른다.
export function richness(e) {
  return (e.events?.length || 0) * 3 + (e.phones?.length || 0) + (e.emails?.length || 0) + (e.memo ? 2 : 0) + (e.organization ? 1 : 0) + (e.address ? 1 : 0) + (e.google?.linked ? 1 : 0);
}
export function findDuplicates(entries) {
  const parent = new Map();
  const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  const byKey = new Map();
  const reasons = new Map();
  for (const e of entries) parent.set(e.id, e.id);
  for (const e of entries) {
    const keys = [...new Set((e.phones || []).map(p => normPhone(p.value)).filter(Boolean))].map(k => 'p:' + k);
    if (normName(e.name)) keys.push('n:' + normName(e.name));
    for (const k of keys) {
      if (byKey.has(k)) { union(e.id, byKey.get(k)); reasons.set(k, true); } else byKey.set(k, e.id);
    }
  }
  const groups = new Map();
  for (const e of entries) { const r = find(e.id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(e); }
  return [...groups.values()].filter(g => g.length > 1).map(g => {
    const sorted = [...g].sort((a, b) => richness(b) - richness(a) || String(a.updatedAt || '').localeCompare(String(b.updatedAt || '')));
    const phones = new Set(), names = new Set();
    for (const e of g) { (e.phones || []).forEach(p => { const n = normPhone(p.value); if (n) phones.add(n); }); names.add(normName(e.name)); }
    const samePhone = g.some((e, i) => g.some((o, j) => j > i && (e.phones || []).some(p => normPhone(p.value) && (o.phones || []).some(q => normPhone(q.value) === normPhone(p.value)))));
    const counts = new Map();
    for (const e of g) for (const n of new Set((e.phones || []).map(p => normPhone(p.value)).filter(Boolean))) counts.set(n, (counts.get(n) || 0) + 1);
    const shared = [...counts].filter(([, c]) => c > 1).map(([n]) => n);
    return { keepId: sorted[0].id, entries: sorted, reason: samePhone ? 'phone' : 'name', shared };
  }).sort((a, b) => (a.reason === b.reason ? 0 : a.reason === 'phone' ? -1 : 1) || a.entries[0].name.localeCompare(b.entries[0].name, 'ko'));
}
const evKey = e => [e.kind, e.calendar, e.month, e.day, e.leap ? 1 : 0].join('|');
// 남길 연락처에 나머지의 번호·메일·기념일·메모를 빠짐없이 모은다(같은 것은 한 번만).
export function mergeEntries(keep, others) {
  const uniq = (lists, key) => { const seen = new Set(), out = []; for (const x of lists.flat()) { const k = key(x); if (!k || seen.has(k)) continue; seen.add(k); out.push(x); } return out; };
  const all = [keep, ...others];
  const events = uniq(all.map(e => e.events || []), evKey).slice(0, 12).map(({ id, ...ev }) => ev);
  const memos = [...new Set(all.map(e => String(e.memo || '').trim()).filter(Boolean))];
  const pick = f => keep[f] || others.map(o => o[f]).find(Boolean) || '';
  return {
    name: keep.name,
    phones: uniq(all.map(e => e.phones || []), p => normPhone(p.value) || String(p.value || '').trim()),
    emails: uniq(all.map(e => e.emails || []), m => String(m.value || '').trim().toLowerCase()),
    organization: pick('organization'), title: pick('title'), address: pick('address'),
    memo: memos.join('\n').slice(0, 1000),
    events,
  };
}
