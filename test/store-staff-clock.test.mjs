import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStaffPayroll } from '../store-staff-admin.js';
import { createStaffContract } from '../store-staff-contract.js';
import { isStoreClockPath, routeStoreClock, STORE_CLOCK_JS } from '../store-clock-route.js';
import { storeAdminScript, storeAdminPage } from '../store-admin-engine.js';
import { edocProfile } from '../workspace-edoc-profiles.js';
import { defaultSitePlan } from '../site-subscription-plans.js';
import { validateDraft } from '../cgma-edoc-api.js';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const C = createStaffContract(createStaffPayroll().MIN_WAGE);
const base = (over = {}) => ({ employer_name: '시험매장', employer_rep: '사업주', employer_address: '주소', worker_name: '직원가', start: '2027-01-02', place: '매장', duty: '홀', wage: '10700', pay_day: '10', holiday: '일',
  days: [{ start: '17:00', end: '22:30', rest: '30' }, { start: '17:00', end: '22:30', rest: '30' }, { start: '17:00', end: '22:30', rest: '30' }, {}, {}, {}, {}], ...over });

test('clock page: phone page, script and alias; the QR value leaves the address once recorded', async () => {
  for (const p of ['/bbqcg/clock', '/bbqcg/clock/', '/bbqcg/clock/app.js', '/pizzamaru/clock']) assert.equal(isStoreClockPath(p), true, p);
  for (const p of ['/bbqcg', '/bbqcg/clocks', '/bbqcg/admin/staff']) assert.equal(isStoreClockPath(p), false, p);
  const page = routeStoreClock(new Request('https://ekodi.kr/bbqcg/clock?k=1'));
  assert.equal(page.status, 200); assert.match(page.headers.get('content-security-policy'), /script-src 'self'/); assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.equal(routeStoreClock(new Request('https://ekodi.kr/pizzamaru/clock?k=ab')).headers.get('location'), 'https://ekodi.kr/bbqcg/clock?k=ab');
  assert.equal(routeStoreClock(new Request('https://ekodi.kr/bbqcg/clock', { method: 'POST' })).status, 405);
  assert.match(STORE_CLOCK_JS, /history\.replaceState\(null,'',location\.pathname\)/);
  new Function(STORE_CLOCK_JS.replace(/^import .*$/m, ''));
});

test('contract text carries every required term and both signers', () => {
  const out = C.build(base());
  assert.deepEqual(out.errors, []); assert.equal(out.weekly, 15);
  for (const t of ['근로계약기간', '근무 장소', '맡은 일', '근로일과 근로일별 근로시간', '월요일  17:00 ~ 22:30', '휴게 30분', '주휴일', '유급', '시급 10,700원', '임금 지급일: 매월 10일', '지급 방법', '연차유급휴가', '교부']) assert.ok(out.text.includes(t), t);
  assert.deepEqual(out.signers.map((s) => s.role_title), ['근로자', '사업주']);
  const draft = validateDraft({ title: out.title, category: '근로계약서', summary: out.summary, content_kind: 'text', body_text: out.text, signers: out.signers }, edocProfile('bbqcg').categories);
  assert.equal(draft.ok, true);
  assert.equal(defaultSitePlan('bbqcg'), 'premium');
});

test('contract stops below-minimum wages, missing terms and unlawful minor schedules', () => {
  assert.match(C.build(base({ wage: '10320' })).errors.join(), /2027년 최저시급 10,700원/);
  assert.deepEqual(C.build(base({ wage: '10320', start: '2026-12-28' })).errors, []);
  assert.match(C.build(base({ days: [] })).errors.join(), /요일/);
  assert.match(C.build(base({ pay_day: '' })).errors.join(), /지급일/);
  const minor = C.build(base({ minor: true, guardian_name: '보호자', guardian_relation: '어머니' }));
  assert.match(minor.errors.join(), /밤 10시/);
  const ok = C.build(base({ minor: true, guardian_name: '보호자', guardian_relation: '어머니', days: [{ start: '16:00', end: '21:00', rest: '30' }] }));
  assert.deepEqual(ok.signers.map((s) => s.role_title), ['근로자', '보호자', '사업주']);
  assert.match(ok.text, /주휴수당은 발생하지 않는다/);
  assert.match(C.build(base({ days: [{ start: '18:00', end: '23:00', rest: '0' }] })).warnings.join(), /쉬는 시간/);
  assert.equal(C.build(base({ days: [{ start: '20:00', end: '02:00', rest: '30' }] })).weekly, 5.5);
});

test('both stores open the same roster screen and the serialised script is valid', async () => {
  const script = await storeAdminScript().text(); new Function(script);
  for (const t of ['store_clock_admin_snapshot', '최저시급', '/api/workspace-edocs/bbqcg']) assert.ok(script.includes(t), t);
  assert.match(await storeAdminPage({ slug: 'pizzamaru', name: '피자마루', pathname: '/pizzamaru/admin/staff' }).text(), /직원 · 급여/);
  assert.match(read('platform-router-entry-worker.js'), /isStoreClockPath\(url\.pathname\)\)return routeStoreClock/);
});

test('clock schema stays closed; the roster owner decides who may manage', () => {
  const sql = read('supabase/migrations/20261228040000_store_staff_qr_clock.sql');
  assert.equal((sql.match(/enable row level security/g) || []).length, 4);
  assert.doesNotMatch(sql, /grant\s+(select|insert|update|all)|to anon|@gmail\.com/i);
  assert.match(sql, /can_manage_store_user_site\(v_store\)/);
  for (const fn of ['store_clock_admin_snapshot', 'store_clock_qr_rotate', 'store_clock_link_set', 'store_clock_fix']) assert.match(sql.slice(sql.indexOf('function public.' + fn)), /store_staff_require_store\(p_slug\)/);
});

test('employer: same owner, separate business numbers; contract names the chosen business', () => {
  const out = C.build(base({ employer_name: '피자마루 목포대점', employer_biz_no: '123-45-67891' }));
  assert.match(out.text, /피자마루 목포대점 대표/); assert.match(out.text, /사업자등록번호 123-45-67891/); assert.deepEqual(out.warnings, []);
  assert.match(C.build(base()).warnings.join(), /사업자번호가 비어/);
  const sql = read('supabase/migrations/20261228060000_store_staff_employers.sql');
  assert.doesNotMatch(sql, /\d{3}-\d{2}-\d{5}/);
  for (const fn of ['store_employers_snapshot', 'store_employer_save', 'store_staff_save']) assert.match(sql.slice(sql.indexOf('function public.' + fn)), /store_staff_require_store\(p_slug\)/);
});
