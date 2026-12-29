// 청계면상인회 상권지도용 회원연도(2026-12-29 회장 승인): 회비 명단(원본 구글시트)에서 상호와 납부한 회원연도만 공개한다.
// 성명·연락처·금액·납부일자는 내보내지 않는다. 같은 상호가 둘 이상일 때만 구분용으로 상가명부의 사업장 주소를 붙인다.
import { membershipYearOf } from './cgma-member-status-api.js';

export const CGMA_MEMBERSHIP_PUBLIC_PATH = '/cheonggye-members/public-status';
const TTL_MS = 5 * 60 * 1000;
const norm = value => String(value ?? '').replace(/\s+/g, '').toLowerCase();

export function publicMembership(rows, directory = []) {
  const people = new Map();
  for (const row of rows || []) {
    const store = String(row?.store || '').trim();
    const year = Number(String(row?.year || '') || membershipYearOf(row?.joinedAt) || row?.archiveYear || 0);
    if (!store || !year) continue;
    const key = `${norm(store)}|${norm(row.name)}`;
    const item = people.get(key) || { store, name:String(row.name || ''), years:new Set() };
    item.years.add(year);
    people.set(key, item);
  }
  const list = [...people.values()];
  const count = new Map();
  for (const item of list) count.set(norm(item.store), (count.get(norm(item.store)) || 0) + 1);
  return list.map(item => {
    const out = { store:item.store, years:[...item.years].sort() };
    if (count.get(norm(item.store)) > 1) {
      out.address = String((directory || []).find(row => norm(row?.store) === norm(item.store) && norm(row?.rep) === norm(item.name))?.address || '').trim();
    }
    return out;
  });
}

let cached = null;
export function resetMembershipPublicCache() { cached = null; }
export async function handleCgmaMembershipPublic(request, deps, now = Date.now()) {
  if (request.method !== 'GET') return deps.json({ ok:false, error:'GET only', code:'CGMA_MEMBERSHIP_METHOD' }, 405);
  try {
    if (!cached || now - cached.at > TTL_MS) {
      // 지난 연도 탭이나 상가명부를 못 읽으면 일부만 내보내지 않고 실패로 답한다(받는 쪽은 마지막 정상 자료를 유지).
      const { rows, directory } = await deps.source();
      const stores = publicMembership(rows, directory);
      if (!stores.length) throw new Error('CGMA_MEMBERSHIP_EMPTY');
      cached = { at:now, body:{ ok:true, stores, checkedAt:new Date(now).toISOString() } };
    }
    const response = deps.json(cached.body, 200);
    response.headers.set('cache-control', 'public, max-age=300');
    return response;
  } catch (error) {
    console.error('CGMA public membership failed', error?.message || error);
    return deps.json({ ok:false, error:'회원 명단을 읽을 수 없습니다.', code:'CGMA_MEMBERSHIP_UNAVAILABLE' }, 503);
  }
}
