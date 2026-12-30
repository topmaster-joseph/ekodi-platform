import test from 'node:test';
import assert from 'node:assert/strict';
import {boardReadableBody,page,postPage} from '../site-board-control.js';

const route={siteId:'ekodichurch',basePath:'/ekodichurch/board'};
const body=JSON.stringify({date:'2026-12-27',time:'12:30',venue:'에코디교회 예배실',description:''});
test('a schedule post reads as a sentence, never as raw JSON',async()=>{
  assert.equal(boardReadableBody({body}),'일시 2026년 12월 27일(일) 12:30\n장소 에코디교회 예배실');
  assert.equal(boardReadableBody({body:JSON.stringify({date:'2026-12-24',description:'<b>안내</b>'})}),'일시 2026년 12월 24일(목)\n<b>안내</b>');
  const post={id:21,title:'공동의회',body,categoryId:'schedule',createdAt:'2026-12-22',comments:[]};
  for(const html of [await page(route,[post]).text(),await postPage(route,post).text()]){
    assert.match(html,/일시 2026년 12월 27일\(일\) 12:30/);
    assert.doesNotMatch(html,/&quot;date&quot;/);
  }
});
test('ordinary text, broken JSON and markup stay exact and escaped',async()=>{
  for(const raw of ['그냥 글','{깨진 자료','{"a":1}'])assert.equal(boardReadableBody({body:raw}),raw);
  const html=await page(route,[{id:1,title:'t',body:'<script>x</script>',createdAt:'2026-12-22'},{id:2,title:'빈 글',body:'',createdAt:'2026-12-22'}]).text();
  assert.match(html,/&lt;script&gt;x/);assert.doesNotMatch(html,/<p><\/p>/);
});
test('the Church board loads the shared desktop header styles and the 1120px width; Mission is untouched',async()=>{
  const church=await page(route,[]).text(),mission=await page({siteId:'ekodimission',basePath:'/ekodimission/board'},[]).text();
  assert.match(church,/church-compact-navigation\.css"><link rel="stylesheet" href="\/ekodichurch\/church-account-header\.css"><link rel="stylesheet" href="\/ekodichurch\/church-site-shell\.css"/);
  assert.match(church,/width:min\(1120px,calc\(100% - 2\*var\(--board-gutter\)\)\)/);
  assert.doesNotMatch(mission,/church-site-shell|1120px/);
});
