// 2026-12-23(02:03) 회장 지시: 마이페이지 「회원상태」를 맨 앞·기본으로 — 회비 납부 확인 중/완료 안내, 정회원 승인 뒤 나머지 탭이 열린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { handleCgmaMemberStatus, applicationIdentity, matchDues, membershipYearOf, CGMA_MEMBER_STATUS_PATH } from '../cgma-member-status-api.js';

const BASE = '/api/control/storage/google';
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers:{ 'content-type':'application/json' } });
const JWT = 'a.b.c';
function deps({ member = false, role = 'member', requests = [], superAdmin = false, roster = [], stores = [], directory = [] } = {}) {
  const calls = [];
  return { calls, base:BASE, json, workspaceSlugs:new Set(['cgma', 'cheonggye']), adminRoles:new Set(['tenant_admin', 'manager']),
    adminSession:async () => superAdmin ? { session:{ email:'chair@x.kr' } } : { response:json({}, 403) },
    supabaseJson:async (path) => { calls.push(path);
      if (path === '/auth/v1/user') return { id:'u1', email:'Me@X.kr', user_metadata:{ full_name:'홍길동' } };
      if (path.startsWith('/rest/v1/rpc/current_site_activity_contexts')) return member ? [{ tenant:'cheonggye', tenant_id:'t1', authorization_role:role }] : [];
      if (path.startsWith('/rest/v1/site_access_requests')) return requests;
      if (path === '/rest/v1/rpc/current_site_workspaces') return stores;
      throw new Error('unexpected ' + path); },
    rosterRows:async () => roster, storeDirectory:async () => directory };
}
const get = (d, token = JWT) => handleCgmaMemberStatus(new Request(`https://ekodi.kr${BASE}${CGMA_MEMBER_STATUS_PATH}`, { headers:token ? { authorization:'Bearer ' + token } : {} }), {}, d);

test('회비 연도 규칙: 12월 납부는 다음 해 회비(명단 화면과 같은 규칙)', () => {
  assert.equal(membershipYearOf('26.12.05'), '2027');
  assert.equal(membershipYearOf('26.01.05'), '2026');
  assert.equal(membershipYearOf('2025-11-30'), '2025');
  assert.equal(membershipYearOf(''), '');
});

test('본인 신청서의 상호·성명(양식 이름표가 달라도)', () => {
  assert.deepEqual(applicationIdentity({ business_name:'청계 분식', applicant_note:'신청자 성명: 홍길동\n업종: 음식' }), { store:'청계 분식', name:'홍길동' });
  assert.deepEqual(applicationIdentity({ applicant_note:'운영 상가명: 만남게임랜드\n대표자명: 김철수' }), { store:'만남게임랜드', name:'김철수' });
  assert.equal(applicationIdentity({ business_name:'가게', applicant_note:'신청자 성명: 미입력' }), null, '성명이 없으면 맞추지 않는다');
});

test('명단 대조는 상호와 성명이 둘 다 같은 줄만 — 같은 이름 다른 가게는 섞지 않는다', () => {
  const rows = [
    { joinedAt:'26.01.05', store:'청계 분식', name:'홍 길동', amount:60000 },
    { joinedAt:'26.12.10', store:'청계분식', name:'홍길동', amount:60000 },
    { joinedAt:'25.12.20', store:'다른가게', name:'홍길동', amount:60000 },
    { joinedAt:'24.12.01', store:'청계분식', name:'홍길동', amount:110000, archiveYear:'2025' },
  ];
  const dues = matchDues([{ store:'청계 분식', name:'홍길동' }], rows);
  assert.deepEqual(dues.map(d => [d.year, d.paidOn, d.amount]), [['2027', '26.12.10', 60000], ['2026', '26.01.05', 60000], ['2025', '24.12.01', 110000]]);
  assert.ok(!dues.some(d => d.store === '다른가게'));
});

test('정회원: 승인 · 회비 납부 기록(승인된 본인 신청서로만), 다른 탭 열림', async () => {
  const d = deps({ member:true, requests:[{ status:'approved', business_name:'청계분식', applicant_note:'신청자 성명: 홍길동', requested_at:'2026-01-02T00:00:00Z' }],
    roster:[{ joinedAt:'26.01.05', store:'청계분식', name:'홍길동', amount:60000 }] });
  const res = await get(d); const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(body.status, 'approved'); assert.equal(body.member, true); assert.equal(body.unlocked, true);
  assert.equal(body.email, 'me@x.kr');
  assert.deepEqual(body.dues.map(x => x.year), ['2026']);
});

test('정회원이지만 승인 신청서가 없으면 명단을 읽지 않는다(로그인 이름만으로 남의 납부 기록을 보지 않게)', async () => {
  let read = false; const d = deps({ member:true, requests:[{ status:'pending', business_name:'청계분식', applicant_note:'신청자 성명: 홍길동' }] });
  d.rosterRows = async () => { read = true; return [{ joinedAt:'26.01.05', store:'청계분식', name:'홍길동', amount:60000 }]; };
  const body = await (await get(d)).json();
  assert.equal(read, false); assert.deepEqual(body.dues, []);
});

test('신청 접수(승인 전) = 회비 납부 확인 중, 탭 잠김 · 신청 전 = 무료회원', async () => {
  const pending = await (await get(deps({ requests:[{ status:'pending', requested_at:'2026-12-20T03:00:00Z' }] }))).json();
  assert.equal(pending.status, 'pending'); assert.equal(pending.unlocked, false); assert.equal(pending.application.status, 'pending');
  const none = await (await get(deps())).json();
  assert.equal(none.status, 'none'); assert.equal(none.unlocked, false); assert.equal(none.application, null);
});

// 2026-12-23(22:00) 회장 지시: 최고관리자는 정회원 여부와 관계없이 정회원으로 등록, 정회원 수는 사업자번호 있는 내 가게가 연결된 때만.
const STORE = '0f3c1a2b-1111-4222-8333-444455556666';
test('최고관리자 = 정회원 등록(탭 열림) · 내 가게 연결 없으면 정회원 수 제외', async () => {
  const d = deps({ superAdmin:true });
  const body = await (await get(d)).json();
  assert.equal(body.member, true); assert.equal(body.status, 'approved'); assert.equal(body.unlocked, true);
  assert.equal(body.memberVia, 'super_admin');
  assert.deepEqual(body.count, { included:false, storeLinked:false, bizNo:false, stores:[], reason:'no_store' });
  assert.ok(d.calls.includes('/rest/v1/rpc/current_site_workspaces'));
});

test('최고관리자: 내 가게는 있지만 상가명부 사업자번호가 없으면 제외, 둘 다 있으면 정회원 수 포함', async () => {
  const stores = [{ store_id:STORE, workspace_key:`store:${STORE}`, store_name:'에코디비즈' }, { store_id:'x', workspace_key:'tenant:x', store_name:'가짜' }];
  const noBiz = await (await get(deps({ superAdmin:true, stores, directory:[{ store:'에코디 비즈', bizNo:'' }] }))).json();
  assert.equal(noBiz.count.included, false); assert.equal(noBiz.count.storeLinked, true); assert.equal(noBiz.count.reason, 'no_biz_no');
  const other = await (await get(deps({ superAdmin:true, stores, directory:[{ store:'가짜', bizNo:'213-13-01959' }] }))).json();
  assert.equal(other.count.included, false, '본인 계정 가게가 아닌 줄의 사업자번호는 쓰지 않는다');
  const ok = await (await get(deps({ superAdmin:true, stores, directory:[{ store:'에코디비즈', bizNo:'213-13-01959' }] }))).json();
  assert.equal(ok.count.included, true); assert.deepEqual(ok.count.stores, ['에코디비즈']); assert.equal(ok.member, true);
});

test('최고관리자 수 판정이 실패해도 정회원 등록은 그대로, 정회원 수에서는 뺀다 · 일반 정회원은 그대로 포함', async () => {
  const d = deps({ superAdmin:true }); d.storeDirectory = async () => { throw new Error('sheet down'); };
  const body = await (await get(d)).json();
  assert.equal(body.member, true); assert.equal(body.count.included, false); assert.equal(body.count.reason, 'unchecked');
  const plain = await (await get(deps({ member:true }))).json();
  assert.equal(plain.memberVia, 'membership'); assert.deepEqual(plain.count, { included:true, reason:'' });
  const none = await (await get(deps())).json();
  assert.equal(none.memberVia, ''); assert.equal(none.count.included, false);
});

test('로그인 없거나 만료면 401, GET 만', async () => {
  assert.equal((await get(deps(), '')).status, 401);
  assert.equal((await get(deps(), 'opaque')).status, 401);
  const d = deps(); d.supabaseJson = async () => { throw Object.assign(new Error('jwt'), { status:401 }); };
  assert.equal((await get(d)).status, 401);
  const post = await handleCgmaMemberStatus(new Request(`https://ekodi.kr${BASE}${CGMA_MEMBER_STATUS_PATH}`, { method:'POST', headers:{ authorization:'Bearer ' + JWT } }), {}, deps());
  assert.equal(post.status, 405);
  assert.equal(await handleCgmaMemberStatus(new Request(`https://ekodi.kr${BASE}/other`), {}, deps()), null);
});

test('저장소 서버에 연결: 올해·지난 연도 명단을 읽기만(미러 쓰기 없음)', () => {
  const src = readFileSync(new URL('../google-drive-storage-control.js', import.meta.url), 'utf8');
  assert.match(src, /import \{ handleCgmaMemberStatus, CGMA_MEMBER_STATUS_PATH \} from '\.\/cgma-member-status-api\.js';/);
  assert.match(src, /if \(url\.pathname === `\$\{BASE\}\$\{CGMA_MEMBER_STATUS_PATH\}`\) \{\n    return handleCgmaMemberStatus\(request, env, \{/);
  assert.match(src, /rosterRows:async workerEnv => \{ const snapshot = await cheonggyeSnapshot\(workerEnv\); const archive = await cheonggyeArchive\(snapshot\)\.catch\(\(\) => \[\]\); return \[\.\.\.snapshot\.members, \.\.\.archive\.flatMap\(tab => tab\.members\)\]; \}/);
});

// ── 마이페이지 화면 문구·잠금 ──
const src = readFileSync(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
const copySrc = src.slice(src.indexOf('const won=n=>'), src.indexOf('async function memberStatusPanel')).replaceAll('export function', 'function');
const { memberStatusCopy, duesLines } = runInNewContext(copySrc + ';({memberStatusCopy,duesLines})');

test('회원상태 문구: 납부 확인 중 / 납부 확인 완료 / 신청 전 / 반려 / 확인 실패', () => {
  assert.equal(memberStatusCopy({ member:true, status:'approved' }).title, '정회원 승인 완료 · 회비 납부 확인 완료');
  const wait = memberStatusCopy({ status:'pending', application:{ requestedAt:'2026-12-20T03:00:00Z' } });
  assert.equal(wait.title, '회비 납부 확인 중'); assert.equal(wait.badge, '납부 확인 중');
  assert.match(wait.lead, /2026\. 12\. 20\./); assert.match(wait.lead, /임원이 납부를 확인하고 승인하면 나머지 메뉴가 열립니다/);
  assert.equal(memberStatusCopy({ status:'none' }).title, '아직 정회원이 아닙니다');
  assert.equal(memberStatusCopy({ status:'rejected' }).badge, '반려');
  assert.equal(memberStatusCopy({ error:true }).tone, 'warn');
  const sa = memberStatusCopy({ member:true, memberVia:'super_admin', count:{ included:false, reason:'no_store' } });
  assert.equal(sa.badge, '정회원'); assert.equal(sa.title, '정회원 · 최고관리자 등록');
  assert.match(sa.lead, /사업자번호가 있는 내 가게가 연결되지 않아 정회원 수에서는 제외됩니다/);
  assert.match(memberStatusCopy({ member:true, memberVia:'super_admin', count:{ included:false, reason:'no_biz_no' } }).lead, /상가명부에 사업자번호가 없어 정회원 수에서는 제외/);
  assert.match(memberStatusCopy({ member:true, memberVia:'super_admin', count:{ included:true, stores:['에코디비즈'] } }).lead, /정회원 수에 포함됩니다\(내 가게 에코디비즈 · 사업자번호 확인\)/);
});

test('연도별 회비 줄: 12월에는 올해와 다음 해(다음 해는 「납부 전」 안내), 기록이 있으면 납부일·금액', () => {
  const dec = { member:true, today:{ year:2026, month:12 }, dues:[{ year:'2026', paidOn:'26.01.05', amount:60000 }] };
  const lines = duesLines(dec);
  assert.deepEqual(JSON.parse(JSON.stringify(lines.map(l => [l.year, l.paid]))), [[2026, true], [2027, false]]);
  assert.match(lines[0].text, /2026년 회비 — 납부 완료 \(26\.01\.05 · 60,000원\)/);
  assert.match(lines[1].text, /2027년 회비 — 아직 납부 전입니다\. 12월에 내는 회비는 2027년 회비로 처리됩니다\./);
  const paidNext = duesLines({ ...dec, dues:[...dec.dues, { year:'2027', paidOn:'26.12.10', amount:60000 }] });
  assert.equal(paidNext[1].paid, true);
  // 명단에서 본인 줄을 못 찾은 정회원: 승인 때 확인했다는 안내(추정해 미납이라 하지 않는다).
  assert.match(duesLines({ member:true, today:{ year:2026, month:6 }, dues:[] })[0].text, /정회원 승인 때 총무가 납부를 확인했습니다/);
  assert.equal(duesLines({ status:'pending' }).length, 0);
  assert.equal(duesLines({ member:true, memberVia:'super_admin', today:{ year:2026, month:12 }, dues:[] }).length, 0, '최고관리자 등록은 회비 승인을 거치지 않았다 — 「총무가 확인」 문구를 쓰지 않는다');
});

test('정회원 승인 전에는 회원상태 말고 다른 마이페이지 탭을 잠그고, 누르면 회원상태로 안내', () => {
  const lockSrc = src.slice(src.indexOf('export function tabLocked'), src.indexOf('\n', src.indexOf('export function tabLocked'))).replace('export function', 'function');
  const groupSrc = src.slice(src.indexOf('const MY_GROUP='), src.indexOf('\n', src.indexOf('const MY_GROUP=')));
  const tabLocked = runInNewContext('function budgetYear(){return 2027}\n' + groupSrc + '\n' + lockSrc + ';tabLocked');
  const budget = { key:'my-budget' }, status = { key:'my-member', always:true }, site = { key:'accounting' };
  assert.equal(tabLocked(budget, { member:false }), true);
  assert.equal(tabLocked(status, { member:false }), false, '회원상태는 늘 열림');
  assert.equal(tabLocked(budget, { member:true }), false);
  // 2026-12-23 회장 지시: 마이페이지는 회원권한으로 — 잠금은 서버의 member(최고관리자는 서버가 정회원으로 등록해 member:true)만 본다.
  assert.equal(tabLocked(budget, { member:false, superAdmin:true, unlocked:true }), true);
  assert.equal(tabLocked(budget, { member:true, memberVia:'super_admin', superAdmin:true }), false, '최고관리자 = 정회원 등록 → 열림');
  assert.equal(tabLocked(budget, { error:true }), false, '확인 실패 때는 잠그지 않는다(서버가 각 화면에서 다시 확인)');
  assert.equal(tabLocked(site, { member:false }), false, '사이트관리 탭은 이 잠금과 무관');
  assert.match(src, /if\(tabLocked\(item,memberState\)\)\{lockedFrom=item\.label;item=items\.find\(i=>i\.key==='my-member'\)\|\|item\}else lockedFrom='';/);
  assert.match(src, /const \[r,state\]=await Promise\.all\(\[fetch\(ACCESS,/);
});

test('소식지 한 화면: 받기 설정(PUT /api/sosik/my) + 최근 소식지 목록, 예전 주소는 합친 탭으로', () => {
  assert.match(src, /const MY_ALIASES=Object\.freeze\(\{'my-accounting':'my-budget','sosik-my':'my-newsletter','sosik':'my-newsletter','marketing':'publishing'\}\);/);
  assert.match(src, /newsletterCall\('PUT',\{subscribed:!on\}\)/);
  assert.match(src, /el\('h3',\{text:'최근 소식지'\}\)/);
  assert.match(src, /el\('a',\{href:'\/sosik\/cgma',text:'소식지 전체 보기 →'\}\)/);
  const body = src.slice(src.indexOf('async function memberStatusPanel'), src.indexOf('async function officerMinutes'));
  assert.doesNotMatch(body, /innerHTML/, '회원상태·소식지는 textContent 로만 그린다');
});
