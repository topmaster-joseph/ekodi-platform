import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cheonggyeStoreList, cheonggyeStoreUpdate, cheonggyeStoreAppend, cheonggyeStoreClear, normalizeStoreRecord, CHEONGGYE_STORE_STATUSES } from '../google-drive-storage-control.js';

function fakeSheet(rows) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url:String(url), init });
    if ((init.method||'GET') === 'GET') return new Response(JSON.stringify({ values:rows }), { status:200 });
    const body = JSON.parse(init.body);
    for (const item of body.data) { const m = item.range.match(/!([A-Z])(\d+):N\d+$/); const r = Number(m[2]) - 2; const start = m[1]==='A'?0:1; rows[r] = rows[r] || []; item.values[0].forEach((v,i) => { rows[r][start+i] = v; }); }
    return new Response('{}', { status:200 });
  };
  return calls;
}

test('상가명부: 읽기·수정·추가는 상가명부 탭 B~L(수정)·A~L(추가)만 쓰고, 보증금·건의사항 칸은 없다', async () => {
  const rows = [['1','정회원','일오삼','김영준','010-1','','','음식점','','1','',''],['2','가입대상','하마복사']];
  const calls = fakeSheet(rows);
  const list = await cheonggyeStoreList('tok');
  assert.equal(list.length, 2); assert.deepEqual([list[0].row, list[0].store, list[0].memberNo, list[1].status], [2,'일오삼','1','가입대상']);
  assert.match(decodeURIComponent(calls[0].url), /'상가명부'!A2:N1000/);
  const rec = normalizeStoreRecord({ status:'가입거절', store:' 하마복사 ', rep:'<b>홍</b>', memo:'두 번 방문' });
  assert.equal(rec.rep, 'b홍/b'); assert.equal(rec.store, '하마복사');
  assert.equal(await cheonggyeStoreUpdate('tok', 3, rec), true);
  assert.equal(rows[1][1], '가입거절'); assert.equal(rows[1][0], '2', '번호(A열)는 그대로');
  assert.equal(await cheonggyeStoreUpdate('tok', 9, rec), false, '없는 줄은 404');
  const added = await cheonggyeStoreAppend('tok', normalizeStoreRecord({ status:'가입대상', store:'새가게' }));
  assert.deepEqual(added, { row:4, no:3 }); assert.equal(rows[2][2], '새가게');
  assert.equal(normalizeStoreRecord({ status:'모름', store:'x' }), null); assert.equal(normalizeStoreRecord({ status:'정회원', store:'' }), null);
  assert.deepEqual(CHEONGGYE_STORE_STATUSES, ['정회원','준회원','비회원','빈점포','폐업','미가입(설문응답)','가입대상','가입거절']);
});

test('상가명부 경로는 상인회 관리자 인증 뒤에 있고 감사 기록을 남긴다', () => {
  const src = readFileSync(new URL('../google-drive-storage-control.js', import.meta.url), 'utf8');
  const authAt = src.indexOf("auth=isCheonggyeRoute ? await cheonggyeAdminSession(request,env)");
  for (const marker of ["`${BASE}/cheonggye-members/stores` && request.method === 'GET'", "`${BASE}/cheonggye-members/stores` && request.method === 'POST'", 'cheonggyeStoreMatch && request.method'])
    assert.ok(src.indexOf(marker) > authAt, marker);
  assert.match(src, /'store-update'/); assert.match(src, /'store-create'/);
});

test('2026-12-20 명단별 삭제: 그 줄(A~L)만 비우고 다른 줄 번호는 그대로, 지운 내용은 감사 기록에', async () => {
  const rows = [['1','정회원','일오삼','김영준','010-1','','','음식점','','1','',''],['2','가입대상','하마복사','홍','','','','','','','',''],['3','빈점포','옛가게']];
  fakeSheet(rows);
  const removed = await cheonggyeStoreClear('tok', 3);
  assert.equal(removed.store, '하마복사');
  assert.deepEqual(rows[1], Array(14).fill(''), '3행 A~N 비움');
  assert.equal(rows[2][2], '옛가게'); assert.equal(rows[2][0], '3', '아래 줄 번호 그대로');
  assert.deepEqual((await cheonggyeStoreList('tok')).map(r => r.row), [2, 4], '목록에서 빠진다');
  assert.equal(await cheonggyeStoreClear('tok', 3), null, '이미 빈 줄은 404');
  const src = readFileSync(new URL('../google-drive-storage-control.js', import.meta.url), 'utf8');
  const authAt = src.indexOf("auth=isCheonggyeRoute ? await cheonggyeAdminSession(request,env)");
  assert.ok(src.indexOf("cheonggyeStoreMatch && request.method === 'DELETE'") > authAt, '관리자 인증 뒤');
  assert.match(src, /'store-delete',null,`row \$\{row\} \$\{JSON\.stringify/);
});

test('2026-12-20 상가명부 화면: 수정은 표 폭 카드(오른쪽 끝까지 한 화면), 줄마다 두 번 눌러 삭제', () => {
  const js = readFileSync(new URL('../cgma-member-admin.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../cgma-member-admin.css', import.meta.url), 'utf8');
  assert.match(js, /<td colspan="\$\{STORE_LIST_COLS\.length\+2\}"><div class="store-edit">/);
  assert.match(js, /data-store-delete="\$\{esc\(s\.row\)\}" aria-label="\$\{esc\(s\.store\)\} 삭제"/);
  assert.match(js, /b\.textContent='삭제 확인'/);
  assert.match(js, /request\(`\/stores\/\$\{row\}`,\{method:'DELETE'\}\)/);
  assert.match(css, /\.cgma-store \.store-edit-grid\{display:grid;grid-template-columns:repeat\(auto-fill,minmax\(150px,1fr\)\)/);
  assert.match(css, /\.cgma-store \.store-edit\{position:sticky;left:0;max-width:min\(100%,calc\(100vw - 32px\)\)/);
});

test('2026-12-20 상가명부 목록: 가로 스크롤 없이 핵심 칸만(구분·상호·대표자·연락처·업종), 자세한 내용은 ✎ 카드', () => {
  const js = readFileSync(new URL('../cgma-member-admin.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../cgma-member-admin.css', import.meta.url), 'utf8');
  assert.match(js, /const STORE_LIST_COLS=\['status','store','rep','phone','category'\];/);
  assert.match(js, /<table class="cgma-store-table compact"><colgroup>/);
  assert.doesNotMatch(js, /<td>\$\{esc\(s\.address\)\}<\/td>/, '주소는 목록에 없다(수정 카드·말풍선)');
  assert.match(js, /<input name="\$\{k\}"/, '수정 카드에는 모든 칸');
  assert.match(css, /\.cgma-store \.table-wrap\{overflow-x:visible\}/);
  assert.match(css, /\.cgma-store-table\.compact\{table-layout:fixed;width:100%\}/);
});

test('준회원 상가를 수정·추가해도 구분이 그대로 저장된다(정회원으로 바뀌지 않음)', async () => {
  assert.equal(normalizeStoreRecord({ status:'준회원', store:'가게' }).status, '준회원');
  const { readFile } = await import('node:fs/promises');
  const ui = await readFile(new URL('../cgma-member-admin.js', import.meta.url), 'utf8');
  assert.match(ui, /const STORE_STATUSES=\['정회원','준회원','비회원','빈점포'\]/);
});

test('폐업·거절 기록은 수정해도 남고, 영업상태만 바꿀 수 있다', async () => {
  const rows = [['1','비회원','청와','','','승달산1길 6','','음식점','','','','','가입거절','']];
  fakeSheet(rows);
  await cheonggyeStoreUpdate('tok', 2, normalizeStoreRecord({ status:'비회원', store:'청와', memo:'확인' }));
  assert.equal(rows[0][12], '가입거절'); assert.equal(rows[0][11], '확인');
  await cheonggyeStoreUpdate('tok', 2, normalizeStoreRecord({ status:'비회원', store:'청와', state:'폐업' }));
  assert.equal(rows[0][13], '폐업'); assert.equal(rows[0][12], '가입거절');
  await cheonggyeStoreUpdate('tok', 2, normalizeStoreRecord({ status:'비회원', store:'청와', state:'' }));
  assert.equal(rows[0][13], '');
});
