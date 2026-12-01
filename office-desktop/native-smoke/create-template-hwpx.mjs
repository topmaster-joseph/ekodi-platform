import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {renderNativePages} from '../native-fidelity.mjs';

const TEMPLATE_SHA='e7585d9ec570a2569b5b62bdc0d9213f560154dc';

// New-document creation only. Never replace an imported original with this template.
export function createNativeHwpxFromTemplate(HwpDocument,template,text){
  if(!(template instanceof Uint8Array)||template.length>20*1024*1024)throw Error('invalid template');
  const sha=createHash('sha1').update('blob '+template.length+'\0').update(template).digest('hex');
  assert.equal(sha,TEMPLATE_SHA,'unreviewed template');
  if(typeof text!=='string'||!text.length||text.length>5000||/[\u0000-\u001F\uFFFE\uFFFF]/u.test(text))throw Error('invalid template text');
  const doc=new HwpDocument(template.slice());
  try{
    doc.insertText(0,0,0,text);
    assert.equal(doc.getTextRange(0,0,0,text.length),text);
    const output=doc.exportHwpx();
    const reopened=new HwpDocument(output);
    try{
      assert.equal(reopened.getTextRange(0,0,0,text.length),text);
      const rendered=renderNativePages(HwpDocument,output,'hwpx');
      return {bytes:Uint8Array.from(output),pages:rendered.pages.length,format:'hwpx',templateBased:true};
    }finally{reopened.free()}
  }finally{doc.free()}
}
