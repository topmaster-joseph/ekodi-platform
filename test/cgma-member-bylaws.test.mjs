import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code=readFileSync(new URL('../prototypes/cgma-my.js',import.meta.url),'utf8');
const panel=()=>({children:[],replaceChildren(){this.children=[]},append(el){this.children.push(el)}});
for(const hostname of ['cgma.or.kr','ekodi.kr']){
 test('bylaws on '+hostname+' uses live text and cancels a stale response',async()=>{
  const calls=[];
  const script=code.slice(code.indexOf('let bylawsRequest;'),code.indexOf('function select(key,'));
  const show=runInNewContext(script+'; Object.assign(displayBylaws,{cancel:()=>bylawsRequest.abort()})',{
   location:{hostname},AbortController,document:{createElement:tag=>({tag})},
   fetch:(url,options)=>new Promise(resolve=>calls.push({url,options,send:body=>resolve({ok:true,json:async()=>({item:{body}})})}))
  });
  const root=panel(),pending=show(root);
  assert.equal(calls[0].url,(hostname==='cgma.or.kr'?'':'/cgma')+'/api/resources?id=bylaws');
  assert.equal(calls[0].options.cache,'no-store');
  calls[0].send('# Title\n<img src=x>');await pending;
  assert.deepEqual(root.children,[{tag:'h3',textContent:'Title'},{tag:'div',textContent:'<img src=x>'}]);
  const late=show(root);calls[1].options.signal.throwIfAborted();
  calls[1].send('stale');
  show.cancel();
  await late;
  assert.equal(root.children[0].textContent,'Title');
 });
}
