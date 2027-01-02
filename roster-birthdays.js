// CONTACTS-ROSTER-BIRTHDAY-002 · 교인·회원 생일을 주소록 「기념일」과 아침 알림에 전하는 내부 RPC(서비스 바인딩 전용, 공개 주소 없음).
// 원본은 각 기관 명부 구글시트다. 이름·연락처·생년월일만 보내고, 별세·이명·탈퇴한 분과 생년월일이 없는 분은 보내지 않는다.
import { SHEET_LEDGERS, readLedger, checkBirthDate } from './sheet-ledger-admin.js';

export const ROSTER_BIRTHDAY_SOURCES = Object.freeze([
  { site: 'church', key: 'roster/ekodichurch', unit: '교인' },
  { site: 'mission', key: 'roster/ekodimission', unit: '회원' },
]);
const GONE = new Set(['별세', '이명', '탈퇴']);

// 행 번호는 시트에서 바뀌므로 이름·생년월일로 만든 고정 번호를 쓴다(알림 중복 방지·보낸 이력용).
async function personId(site, name, birth) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${site}|${name}|${birth}`));
  return `roster:${site}:${[...new Uint8Array(hash)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('')}`;
}

export async function listRosterBirthdays(access, fetcher = fetch) {
  const people = [], failed = [];
  await Promise.all(ROSTER_BIRTHDAY_SOURCES.map(async ({ site, key, unit }) => {
    try {
      for (const { values } of (await readLedger(access, SHEET_LEDGERS[key], fetcher)).rows) {
        let birth = ''; try { birth = checkBirthDate(values.생년월일); } catch { /* 시트에 잘못 적힌 날짜는 건너뛴다 */ }
        if (!values.이름 || !birth || GONE.has(values.상태)) continue;
        people.push({ id: await personId(site, values.이름, birth), site, unit, name: values.이름, phone: values.연락처, birth });
      }
    } catch (error) { console.error('Roster birthdays unavailable', site, error?.code || 'error'); failed.push(site); }
  }));
  return { people, failed };
}
