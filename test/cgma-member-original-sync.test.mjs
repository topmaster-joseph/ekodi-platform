import test from 'node:test';
import assert from 'node:assert/strict';
import { cheonggyeMemberSheetOps as ops } from '../google-drive-storage-control.js';

// 가짜 Google Sheets: '26년'(원본, 5~124행 연번 고정) + '웹관리'(업종 사본). batchGet / values:batchUpdate만 흉내 낸다.
function fakeSheets() {
  const tabs = { '25년': [], '26년': [], '웹관리': [['연번','가입일','업종','상호','성명','비고']] };
  for (let r = 5; r <= 124; r++) tabs['26년'][r-1] = [String(r-4)];
  const put = (tab, row, col, values) => { const t = tabs[tab]; t[row-1] = t[row-1] || []; values.forEach((v,i) => { t[row-1][col+i] = v === '' ? '' : String(v); }); };
  const seed = [['25.12.26','일오삼','김영준','60,000',''],['25.12.28','자담치킨','박은희','60,000',''],['  26.08.12','BHC치킨','서양숙','110,000','가입비포함']];
  seed.forEach((v,i) => put('26년', 5+i, 1, v));
  put('웹관리', 2, 0, ['1','25.12.26','음식점','일오삼','김영준','']);
  put('웹관리', 3, 0, ['2','25.12.28','음식점','자담치킨','박은희','']);
  const parse = a1 => { const m = /^'(.+)'!([A-Z])(\d+):([A-Z])(\d*)$/.exec(a1); return { tab:m[1].replaceAll("''","'"), c0:m[2].charCodeAt(0)-65, r0:+m[3], c1:m[4].charCodeAt(0)-65, r1:m[5]?+m[5]:null }; };
  const writes = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/values:batchGet')) {
      const valueRanges = u.searchParams.getAll('ranges').map(a1 => { const r = parse(a1); const rows = []; const last = r.r1 ?? tabs[r.tab].length;
        for (let i = r.r0; i <= last; i++) { const row = (tabs[r.tab][i-1]||[]).slice(r.c0, r.c1+1); while (row.length && (row[row.length-1]===''||row[row.length-1]==null)) row.pop(); rows.push(row); }
        while (rows.length && !rows[rows.length-1].length) rows.pop(); return { range:a1, values:rows }; });
      return new Response(JSON.stringify({ valueRanges }), { status:200 });
    }
    if (u.pathname.endsWith('/values:batchUpdate')) {
      const body = JSON.parse(init.body); assert.equal(body.valueInputOption, 'RAW'); writes.push(body);
      for (const d of body.data) { const r = parse(d.range); d.values.forEach((row,i) => put(r.tab, r.r0+i, r.c0, row)); }
      return new Response('{}', { status:200 });
    }
    if (u.searchParams.get('fields')) return new Response(JSON.stringify({ sheets:Object.keys(tabs).map((title,i) => ({ properties:{ sheetId:i+1, title } })) }), { status:200 });
    throw new Error('unexpected '+url);
  };
  return { tabs, writes };
}
const view = tabs => tabs['26년'].slice(4, 12).map(r => (r||[]).slice(0,6).join('|'));

test('관리자 명단은 최신 연도 원본 탭을 읽고, 웹관리 사본을 원본에 맞춘다', async () => {
  const { tabs } = fakeSheets();
  const list = await ops.list({}, 'token');
  assert.deepEqual(list.map(m => [m.no, m.store, m.name, m.amount, m.category, m.sheet]), [[1,'일오삼','김영준',60000,'음식점','26년'],[2,'자담치킨','박은희',60000,'음식점','26년'],[3,'BHC치킨','서양숙',110000,'','26년']]);
  assert.equal(list[2].joinedAt, '26.08.12', '공백 정리');
  assert.deepEqual(tabs['웹관리'][3], ['3','26.08.12','','BHC치킨','서양숙','가입비포함','','',''], '원본에만 있던 회원이 사본에 추가');
});

test('등록은 원본의 첫 빈 연번 줄에, 업종은 사본에 함께 저장하고 연번·소계 수식은 건드리지 않는다', async () => {
  const { tabs, writes } = fakeSheets();
  const no = await ops.create({}, { joinedAt:'26.12.04', category:'카페', store:'새가게', name:'홍길동', amount:110000, note:'가입비포함' }, 'token');
  assert.equal(no, 4);
  assert.deepEqual(tabs['26년'][7], ['4','26.12.04','새가게','홍길동','110000','가입비포함']);
  assert.ok(writes.at(-1).data.every(d => !/!A[1-4]:|!A\d+:A/.test(d.range) || d.range.startsWith("'웹관리'")), '원본 A열·소계 행 미변경');
  assert.equal(typeof writes.at(-1).data[0].values[0][3], 'number', '금액은 숫자로 기록(소계 sum 유지)');
  assert.deepEqual(tabs['웹관리'][4], ['4','26.12.04','카페','새가게','홍길동','가입비포함','','','']);
});

test('수정은 해당 연번 줄만 바꾸고, 삭제는 아래 회원을 한 칸씩 올린다', async () => {
  const { tabs } = fakeSheets();
  assert.equal(await ops.update({}, 2, { joinedAt:'25.12.28', category:'치킨', store:'자담치킨', name:'박은희', amount:70000, note:'' }, 'token'), true);
  assert.equal(tabs['26년'][5][4], '70000');
  assert.equal(tabs['웹관리'][2][2], '치킨');
  assert.equal(await ops.remove({}, 1, 'token'), true);
  assert.deepEqual(view(tabs).slice(0,4), ['1|25.12.28|자담치킨|박은희|70000|','2|26.08.12|BHC치킨|서양숙|110000|가입비포함','3|||||','4']);
  const list = await ops.list({}, 'token');
  assert.deepEqual(list.map(m => [m.no, m.store, m.category]), [[1,'자담치킨','치킨'],[2,'BHC치킨','']]);
  assert.equal(tabs['웹관리'][3].join(''), '', '사본의 남는 줄은 비움');
  assert.equal(await ops.update({}, 9, { store:'x', name:'y' }, 'token'), false);
});

test('가입연도는 직접 입력하면 웹관리 G열에 저장되고, 비우면 납부일자로 자동', async () => {
  const { cheonggyeYear } = await import('../google-drive-storage-control.js');
  assert.equal(cheonggyeYear('2026'), '2026');
  assert.equal(cheonggyeYear('2026년'), '2026');
  assert.equal(cheonggyeYear(''), '');
  assert.equal(cheonggyeYear('26'), '');
  const { effectiveYear } = await import('../cgma-member-admin.js');
  assert.equal(effectiveYear({ joinedAt:'26.12.09' }), '2027');
  assert.equal(effectiveYear({ joinedAt:'26.12.09', year:'2026' }), '2026');
});

test('웹관리 G~I열(상태·연락처·확인메모)은 회원을 따라다니고, 연락처는 명단 응답에 실린다', async () => {
  const { tabs } = fakeSheets();
  tabs['웹관리'][1] = ['1','25.12.26','음식점','일오삼','김영준','','active','010-1111-1111','확인'];
  tabs['웹관리'][2] = ['2','25.12.28','음식점','자담치킨','박은희','','active','010-2222-2222','확정'];
  const list = await ops.list({}, 'token');
  assert.deepEqual(list.map(m => m.phone), ['010-1111-1111','010-2222-2222','']);
  // 첫 회원 삭제 → 아래 회원이 한 줄 올라가도 연락처·상태·메모가 그 회원과 함께 올라간다.
  assert.equal(await ops.remove({}, 1, 'token'), true);
  assert.deepEqual(tabs['웹관리'][1].slice(3), ['자담치킨','박은희','','active','010-2222-2222','확정']);
  assert.deepEqual(tabs['웹관리'][2].slice(3,9), ['BHC치킨','서양숙','가입비포함','','','']);
  // 상호를 고쳐도(키가 바뀌어도) 같은 연번의 연락처가 유지된다.
  assert.equal(await ops.update({}, 1, { joinedAt:'25.12.28', category:'음식점', store:'자담치킨 청계점', name:'박은희', amount:60000, note:'' }, 'token'), true);
  assert.deepEqual(tabs['웹관리'][1].slice(3), ['자담치킨 청계점','박은희','','active','010-2222-2222','확정']);
  // 가입연도를 직접 고치면 G열에 연도, 지우면 원래 값 없이 빈칸.
  assert.equal(await ops.update({}, 1, { joinedAt:'25.12.28', category:'음식점', store:'자담치킨 청계점', name:'박은희', amount:60000, note:'', year:'2025' }, 'token'), true);
  assert.equal(tabs['웹관리'][1][6], '2025'); assert.equal(tabs['웹관리'][1][7], '010-2222-2222');
});

test('연락처는 수정 요청에 phone 을 보낼 때만 웹관리 H열에 반영되고, 안 보내면 그대로', async () => {
  const { tabs } = fakeSheets();
  tabs['웹관리'][1] = ['1','25.12.26','음식점','일오삼','김영준','','active','010-1111-1111','확인'];
  await ops.list({}, 'token');
  const base = { joinedAt:'25.12.26', category:'음식점', store:'일오삼', name:'김영준', amount:60000, note:'' };
  assert.equal(await ops.update({}, 1, ops.normalize({ ...base, phone:'010-9999-0000' }), 'token'), true);
  assert.equal(tabs['웹관리'][1][7], '010-9999-0000'); assert.equal(tabs['웹관리'][1][8], '확인');
  assert.equal(await ops.update({}, 1, ops.normalize({ ...base, note:'메모' }), 'token'), true);
  assert.equal(tabs['웹관리'][1][7], '010-9999-0000', 'phone kept when not sent');
});
