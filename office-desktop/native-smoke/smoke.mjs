import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {initSync,HwpDocument} from '@rhwp/core';
import {renderNativePages} from '../native-fidelity.mjs';

const wasm=readFileSync(new URL('./node_modules/@rhwp/core/rhwp_bg.wasm',import.meta.url));
initSync({module:wasm});
const fixture=readFileSync(new URL('../../my/docs/Skeleton.hwpx',import.meta.url));
const blobSha=createHash('sha1').update('blob '+fixture.length+'\0').update(fixture).digest('hex');
assert.equal(blobSha,'e7585d9ec570a2569b5b62bdc0d9213f560154dc','review a changed synthetic fixture before retesting');
const label='EKODI TEST 123';
const results=[];
function check(name,fn){
  try{results.push({name,pass:true,...fn()})}
  catch(error){results.push({name,pass:false,error:String(error).slice(0,400)})}
}
function roundtrip(format,bytes,expected){
  const input=Uint8Array.from(bytes),before=input.slice();
  const doc=new HwpDocument(input);
  try{
    assert.equal(doc.getTextRange(0,0,0,expected.length),expected);
    assert.ok(renderNativePages(HwpDocument,input,format).pages.length>0);
    doc.insertText(0,0,expected.length,' OK');
    const out=format==='hwp'?doc.exportHwp():doc.exportHwpx();
    const reopened=new HwpDocument(out);
    try{
      assert.equal(reopened.getTextRange(0,0,0,expected.length+3),expected+' OK');
      const rendered=renderNativePages(HwpDocument,out,format);
      assert.deepEqual(input,before);
      return {pages:rendered.pages.length,bytes:out.length};
    }finally{reopened.free()}
  }finally{doc.free()}
}
check('hwp-create-edit-reopen',()=>{
  const doc=HwpDocument.createEmpty();
  try{doc.insertText(0,0,0,label);return roundtrip('hwp',doc.exportHwp(),label)}
  finally{doc.free()}
});
check('existing-hwpx-template-edit-reopen',()=>{
  const doc=new HwpDocument(Uint8Array.from(fixture));
  try{assert.ok(renderNativePages(HwpDocument,Uint8Array.from(fixture),'hwpx').pages.length>0);doc.insertText(0,0,0,label);return roundtrip('hwpx',doc.exportHwpx(),label)}
  finally{doc.free()}
});
check('blank-hwpx-create-edit-reopen',()=>{
  const doc=HwpDocument.createEmpty();
  try{doc.insertText(0,0,0,label);return roundtrip('hwpx',doc.exportHwpx(),label)}
  finally{doc.free()}
});
console.log(JSON.stringify({contract:'ekodi.office.native-smoke.v1',engine:'@rhwp/core@0.9.1',platform:process.platform,syntheticOnly:true,hancomCompared:false,results},null,2));
if(results.some(r=>!r.pass))process.exitCode=1;
