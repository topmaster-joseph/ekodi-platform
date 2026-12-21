import test from 'node:test';
import assert from 'node:assert/strict';
import {changes,project,chapel} from '../chapel-261224-api.js';
import {chapelPage} from '../chapel-261224-page.js';
const row={heading:'01   0:00   시작',script:'비공개 내용',range:{startIndex:100,endIndex:106},note:'01   0:00   시작\n비공개 내용\n\n출처',nid:'private_note',fields:[{id:'words_0a',value:'공개 제목'}]};
test('notes and document content track one another, retaining sources',()=>{
 const diff=changes(row,{script:'수정 내용',fields:['공개 제목']});
 assert.deepEqual(diff.docs[0].deleteContentRange.range,row.range);
 assert.equal(diff.slides[1].insertText.objectId,row.nid);
 assert.equal(diff.slides[1].insertText.text,'01   0:00   시작\n수정 내용\n\n출처');
 assert.deepEqual(project([row]),[['공개 제목']]);
});
test('slide-only mutation targets text and leaves document and photo alone',()=>{
 const diff=changes(row,{script:row.script,fields:['새 제목']});
 assert.equal(diff.docs.length,0);assert.equal(diff.slides.length,2);
 assert.equal(diff.slides[1].insertText.objectId,'words_0a');
 assert.throws(()=>changes(row,{script:'',fields:['']}));
});
test('private state requires actor, and page renders script without embedded notes',async()=>{
 const r=await chapel(new Request('https://ekodi.kr/'),'open',{},()=>{throw Error()});
 assert.equal(r.status,401);
 for(const suffix of ['','presenter/']){
  const html=await chapelPage('/ekodichurch/chapel/261224/'+suffix).text();
  assert.ok(!html.includes('비공개 내용'));
  assert.equal(html.includes('id="script"'),!!suffix);
  new Function(html.split('<script>')[1].split('</script>')[0]);
 }
 assert.equal(chapelPage('/ekodichurch/'),null);
});
test('anonymous presentation projects cursor and deck only',async()=>{
 const env={R2_BUCKET:{get:async k=>({json:async()=>k.endsWith('deck')?project([row]):{index:3,rev:8,private:'hidden'}})}};
 const r=await chapel(new Request('https://ekodi.kr/'),'public',env);
 assert.deepEqual(await r.json(),{index:3,rev:8,deck:[['공개 제목']]});
});