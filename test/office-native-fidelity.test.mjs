import test from 'node:test';
import assert from 'node:assert/strict';
import {renderNativePages,compareRenderedPages} from '../office-desktop/native-fidelity.mjs';

const bytes=new Uint8Array([80,75,3,4,0,0,0,0]);
const page=v=>({width:1,height:1,rgba:new Uint8Array([v,0,0,255])});
test('native renderer adapter forwards a copy and frees the mock engine',()=>{
 let freed=0;
 class MockEngine{
 constructor(input){assert.notEqual(input,bytes);assert.deepEqual(input,bytes)}
 pageCount(){return 1}
 renderPageSvg(i){assert.equal(i,0);return '<svg></svg>'}
 free(){freed++}
 }
 assert.equal(renderNativePages(MockEngine,bytes,'hwpx').pages.length,1);
 assert.equal(freed,1);
 assert.throws(()=>renderNativePages(null,bytes,'hwpx'),/engine unavailable/);
 assert.throws(()=>renderNativePages(MockEngine,bytes,'hwp'),/format/);
});
test('render comparison counts changed pixels and rejects incomplete evidence',()=>{
 assert.equal(compareRenderedPages([page(0)],[page(0)]).equal,true);
 const difference=compareRenderedPages([page(0)],[page(1)]);
 assert.equal(difference.equal,false);assert.equal(difference.changedPixels,1);
 assert.throws(()=>compareRenderedPages([page(0)],[]),/page count/);
 assert.throws(()=>compareRenderedPages([page(0)],[{...page(0),width:2}]),/dimensions/);
 assert.throws(()=>compareRenderedPages([page(0)],[{...page(0),rgba:new Uint8Array(3)}]),/pixel buffer/);
});
