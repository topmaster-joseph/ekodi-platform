import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const js = readFileSync(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../prototypes/cgma-my.html', import.meta.url), 'utf8');
// 화면 스크립트는 불러오면 바로 실행되므로, 브라우저가 필요 없는 함수만 떼어 시험한다.
const from = js.indexOf('export function minutesBrief('), to = js.indexOf('const PDF_STYLE=');
const { minutesBrief, minutesPdfBlocks, wrapText, imagePdf } = new Function('STATE_LABEL', 'dateLabel',
  js.slice(from, to).replaceAll('export function', 'function') + ';return {minutesBrief,minutesPdfBlocks,wrapText,imagePdf}')({ draft:'작성중', approved:'승인·공개' }, d => d);

test('회의별 요약: 공개 요약이 있으면 그것을, 없으면 회의 내용 앞부분만 쓴다', () => {
  assert.equal(minutesBrief({ summary:' 요약 ', body:'본문' }), '요약');
  const brief = minutesBrief({ body:Array.from({ length:50 }, (_, i) => `- ${i}번째 줄 내용입니다`).join('\n') });
  assert.ok(brief.length <= 425 && brief.endsWith('…'));
});
test('정회원 PDF에는 참석자·상태가 들어가지 않고, 임원 PDF는 안건을 상태별로 나눈다', () => {
  const m = { title:'회의', meetingDate:'2026-12-28', kind:'임원회의', state:'draft', attendees:'회장', summary:'요약', decisions:[{ text:'가', status:'agreed' }, { text:'나', status:'deferred' }] };
  const text = o => minutesPdfBlocks(m, o).map(b => b.text).join('|');
  assert.match(text({ officer:true }), /참석  회장.*작성중 \(확정 전\).*결정 사항\|가\|보류\|나/);
  assert.doesNotMatch(text({ officer:false }), /참석|확정 전/);
  assert.match(minutesPdfBlocks({ title:'공개', decisions:['결정 하나'] }).map(b => b.text).join('|'), /결정 사항\|결정 하나/);
  assert.match(js, /editor\(m,\{[^\n]*\{officer:true\}\);/);
  assert.match(js, /\},\{officer:false\}\)\);/);
});
test('긴 줄은 폭 안에서 바뀌고 글자가 빠지지 않는다', () => {
  const lines = wrapText('가나다 라마바사아자차카타파하 끝', 5, t => t.length);
  assert.ok(lines.every(l => l.length <= 5));
  assert.equal(lines.join('').replaceAll(' ', ''), '가나다라마바사아자차카타파하끝');
});
test('PDF 구조: 쪽 수와 xref 위치가 맞다', () => {
  const page = { width:10, height:10, jpeg:new Uint8Array([255, 216, 255, 217]) };
  const pdf = Buffer.from(imagePdf([page, page])).toString('latin1');
  assert.match(pdf, /^%PDF-1\.4/); assert.match(pdf, /\/Count 2 /);
  const start = Number(pdf.match(/startxref\n(\d+)/)[1]); assert.equal(pdf.slice(start, start + 4), 'xref');
  [...pdf.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].forEach((x, i) => assert.ok(pdf.slice(Number(x[1])).startsWith(`${i + 1} 0 obj`)));
});
test('상인회 바닥글은 새 주소 파일을 쓴다', () => assert.match(html, /site-shell\.js\?v=20261228-address2/));
