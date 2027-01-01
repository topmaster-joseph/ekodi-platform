import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../space/ekodimission-post-share.js',import.meta.url),'utf8');
const TITLE='2027년 신년 메시지: 여권보다 먼저 현관문을',URL_='https://ekodi.kr/mission/board/share/new-year-2027-mission';
async function press(navigator){
  let click;const status={textContent:''};
  const nodes={'[data-shared-share]':{addEventListener:(_,fn)=>{click=fn}},'[data-shared-post] h1':{textContent:TITLE},'link[rel="canonical"]':{href:URL_},'[data-shared-status]':status};
  vm.runInNewContext(source,{window:{},navigator,location:{href:URL_},document:{title:TITLE,querySelector:q=>nodes[q]||null}});
  click();await new Promise(r=>setImmediate(r));
  return status.textContent;
}

test('the share sheet gets the title, then the link on the next line, as one text',async()=>{
  const sent=[];
  await press({share:async data=>{sent.push({...data})}});
  assert.deepEqual(sent,[{text:TITLE+'\n'+URL_}]);
});

test('without a share sheet the same two lines are copied; closing the sheet copies nothing',async()=>{
  const copied=[],clipboard={writeText:async t=>{copied.push(t)}};
  assert.match(await press({clipboard}),/복사했습니다/);
  assert.deepEqual(copied,[TITLE+'\n'+URL_]);
  await press({clipboard,share:async()=>{throw Object.assign(new Error(),{name:'AbortError'})}});
  assert.equal(copied.length,1);
});
