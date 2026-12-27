import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStaffPayroll } from '../store-staff-admin.js';
import { storeAdminScript, storeAdminCss, storeAdminPage, storeAdminCanAccess, storeAdminSlug } from '../store-admin-engine.js';
import { siteAdminHubMenuForSite } from '../site-member-menu.js';
const P = createStaffPayroll();
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const staff = (over = {}) => ({ id: 'a', wages: [{ from: '2026-01-01', wage: 10320 }], shifts: {}, months: {}, weekly_hours: null, weekly_holiday_pay: true, deduction_rate: 0, ...over });

test('hours, wage change inside a month and adjustment are added up', () => {
  const m = P.month(staff({ weekly_holiday_pay: false, wages: [{ from: '2026-12-16', wage: 11000 }, { from: '2026-01-01', wage: 10320 }],
    shifts: { '2026-12-15': 5, '2026-12-16': 4.5 }, months: { '2026-12': { adjust_hours: 4, adjust_amount: -1000 } } }), 2026, 12);
  assert.equal(m.basePay, 5 * 10320 + 4.5 * 11000);
  assert.equal(m.adjustPay, 43000);
  assert.equal(m.totalHours, 13.5);
  assert.equal(m.gross, m.basePay + 43000);
});

test('weekly holiday pay: 15 hours boundary, proportional, 8 hour cap, week belongs to its Sunday month', () => {
  const week = (h) => ({ '2026-12-07': h, '2026-12-08': h, '2026-12-09': h });
  assert.equal(P.month(staff({ shifts: week(5) }), 2026, 12).holidayPay, 30960); // 15/40*8*10,320
  assert.equal(P.month(staff({ shifts: week(4.9) }), 2026, 12).holidayPay, 0);
  assert.equal(P.month(staff({ shifts: week(15) }), 2026, 12).holidayPay, 82560);
  assert.equal(P.month(staff({ shifts: week(5), weekly_holiday_pay: false }), 2026, 12).holidayPay, 0);
  const cross = staff({ wages: [{ from: '2026-01-01', wage: 10320 }, { from: '2027-01-01', wage: 10700 }], shifts: { '2026-12-30': 8, '2027-01-02': 8 } });
  assert.equal(P.month(cross, 2026, 12).holidayPay, 0);
  assert.equal(P.month(cross, 2027, 1).holidayPay, Math.round(16 / 40 * 8 * 10700));
});

test('contracted weekly hours decide eligibility, and a short week is flagged', () => {
  const m = P.month(staff({ weekly_hours: 20, shifts: { '2026-12-07': 10 } }), 2026, 12);
  assert.equal(m.holidayHours, 4); assert.equal(m.checkWeeks, 1);
  assert.equal(P.month(staff({ weekly_hours: 12, shifts: { '2026-12-07': 20 } }), 2026, 12).holidayPay, 0);
});

test('missing wage and below-minimum wage are flagged, deduction is cut to 10 won', () => {
  assert.equal(P.month(staff({ wages: [], shifts: { '2026-12-01': 5 } }), 2026, 12).noWage, true);
  assert.equal(P.MIN_WAGE[2027], 10700);
  assert.equal(P.month(staff(), 2027, 1).belowMinimum, true);
  const m = P.month(staff({ deduction_rate: 3.3, shifts: { '2026-12-01': 5 } }), 2026, 12);
  assert.equal(m.deduction, 1700); assert.equal(m.net, 51600 - 1700);
});

const sheetMonth = (y, mo, hours, tail = '') => {
  const rows = [mo + '월\t자링', '월\t시간\t화\t시간\t수\t시간\t목\t시간\t금\t시간\t토\t시간\t일\t시간']; let row = Array(14).fill('');
  for (let d = 1; d <= P.daysIn(y, mo); d++) { const w = P.weekday(P.iso(y, mo, d)); row[w * 2] = String(d); row[w * 2 + 1] = String(hours); if (w === 6 || d === P.daysIn(y, mo)) { rows.push(row.join('\t')); row = Array(14).fill(''); } }
  rows.push('합계\t25\t\t25' + tail); return rows.join('\n');
};
test('sheet paste: year is found from weekdays, totals are skipped, extra hours become an adjustment', () => {
  const out = P.parseSheet(sheetMonth(2024, 4, 5) + '\n\n' + sheetMonth(2026, 5, 6, '\t136\t4시간 더해서 140'));
  assert.deepEqual(out.map((b) => [b.year, b.month, b.entries.length, b.hours, b.adjustHours]), [[2024, 4, 30, 150, 0], [2026, 5, 31, 186, 4]]);
  assert.equal(out[0].entries.find((e) => e.date === '2024-04-01').hours, 5);
});
test('sheet paste: wrong weekday or non-numeric hours is never imported silently', () => {
  assert.equal(P.parseSheet('4월\n월\t시간\t화\t시간\n1\t5\t10\t5')[0].year, null);
  assert.equal(P.parseSheet(sheetMonth(2024, 4, 5).replace('1\t5', '1\t휴무'))[0].bad, 1);
  assert.deepEqual(P.parseSheet('아무 글'), []);
});

test('menu appears only for BBQ and Pizzamaru managers; the page route and serialised script are valid', async () => {
  const keys = (subject, role) => (siteAdminHubMenuForSite(subject, { role, canManage: true, adminRoot: '/' + subject + '/admin' })?.groups || []).flatMap((g) => g.items.map((i) => i.key));
  assert.ok(keys('bbqcg', 'tenant_admin').includes('staff'));
  assert.ok(!keys('bbqcg', 'store_staff').includes('staff'));
  assert.ok(keys('pizzamaru', 'tenant_admin').includes('staff'));
  assert.ok(!keys('yogurt', 'tenant_admin').includes('staff'));
  assert.equal(storeAdminSlug('/bbqcg/admin/staff'), 'bbqcg');
  for (const role of ['store_staff', 'accountant', 'viewer', 'member']) assert.equal(storeAdminCanAccess(role, 'staff'), false, role);
  const script = await storeAdminScript().text(); new Function(script);
  assert.match(script, /store_staff_year_snapshot/);
  assert.match(await storeAdminCss().text(), /\.staff-cal/);
  assert.match(await storeAdminPage({ slug: 'bbqcg', name: 'BBQ', pathname: '/bbqcg/admin/staff' }).text(), /직원 · 급여/);
  assert.doesNotMatch(read('store-staff-admin.js'), /style="/); // CSP style-src 'self'
});

test('schema stays closed and holds no personal account data', () => {
  const sql = read('supabase/migrations/20261228010000_store_staff_payroll.sql');
  assert.equal((sql.match(/enable row level security/g) || []).length, 6);
  assert.match(sql, /from public, anon, authenticated, service_role;/);
  assert.doesNotMatch(sql, /grant\s+(select|insert|update|all)/i);
  assert.doesNotMatch(sql, /to anon|@gmail\.com/i);
  for (const fn of ['store_staff_year_snapshot', 'store_staff_save', 'store_staff_shifts_save', 'store_staff_month_save', 'store_labor_sales_save'])
    assert.match(sql.slice(sql.indexOf('function public.' + fn)), /store_staff_require_store\(p_slug\)/);
});
