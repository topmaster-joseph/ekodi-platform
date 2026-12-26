import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../church-statistics-ui.js', import.meta.url), 'utf8');
const block = source.slice(source.indexOf('const NETWORK='), source.indexOf('async function load(){'));

// 화면 코드의 저장 구간만 떼어 가짜 원장·가짜 통신으로 돌린다.
function harness(plan) {
  const ledger = { input: null, writes: 0, puts: 0 };
  const reply = (status, data) => ({ ok: status < 400, status, json: async () => data });
  const fetch = async (url, init = {}) => {
    const put = init.method === 'PUT', step = put ? plan[ledger.puts++] : plan.get;
    if (step === 'drop') throw new TypeError('Failed to fetch');
    if (!put) return reply(200, { ok: true, input: ledger.input });
    const { values, expect } = JSON.parse(init.body);
    if ((expect?.최종수정 || null) !== (ledger.input?.최종수정 || null)) return reply(409, { ok: false, code: 'SHEET_LEDGER_CONFLICT', error: '원장이 그사이 바뀌었습니다.' });
    ledger.writes++; ledger.input = { ...values, 최종수정: `t${ledger.writes}` };
    if (step === 'lost') throw new TypeError('Failed to fetch');
    return reply(200, { ok: true, input: ledger.input });
  };
  const save = new Function('fetch', 'setTimeout', 'token', 'API', 'state', 'say', `${block}\nreturn saveInput;`)(fetch, done => done(), () => 'token', '/api', { year: 2026 }, () => {});
  return { ledger, save };
}
const values = { 교회명: '에코디교회', '수입 결산액': '1,000' };

test('연결이 한 번 끊기면 다시 보내 저장한다', async () => {
  const { ledger, save } = harness(['drop', 'ok']);
  assert.equal((await save(values, null)).input.교회명, '에코디교회');
  assert.equal(ledger.writes, 1);
});
test('저장은 됐는데 응답만 끊기면 다시 쓰지 않는다', async () => {
  const { ledger, save } = harness(['lost', 'ok']);
  await save(values, null);
  assert.deepEqual([ledger.puts, ledger.writes], [1, 1]);
});
test('끊긴 뒤 다시 저장을 눌러도 같은 내용이면 충돌로 보이지 않는다', async () => {
  const { ledger, save } = harness(['ok']);
  ledger.input = { ...values, 최종수정: 't0' };
  assert.equal((await save(values, null)).input.최종수정, 't0');
  assert.equal(ledger.writes, 0);
});
test('다른 사람이 바꾼 내용은 덮어쓰지 않고 충돌로 알린다', async () => {
  const { ledger, save } = harness(['drop', 'ok', 'ok']);
  ledger.input = { 교회명: '다른 값', 최종수정: 't0' };
  await assert.rejects(save(values, null), { code: 'SHEET_LEDGER_CONFLICT' });
  assert.equal(ledger.writes, 0);
});
test('계속 끊기면 한국어로 알리고 멈춘다', async () => {
  const plan = Object.assign(['drop', 'drop', 'drop'], { get: 'drop' });
  await assert.rejects(harness(plan).save(values, null), /입력한 내용은 그대로 있으니/);
});
test('명부·수입지출 화면도 브라우저 영어 오류 대신 한국어로 알린다', async () => {
  assert.match(await readFile(new URL('../sheet-ledger-admin-ui.js', import.meta.url), 'utf8'), /인터넷 연결이 끊겨 저장 결과를 받지 못했습니다/);
});
