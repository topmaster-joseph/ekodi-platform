import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
const source=readFileSync(new URL('print-studio/preflight.js',root),'utf8');
const order=readFileSync(new URL('print-studio/orders.js',root),'utf8');
const html=readFileSync(new URL('print-studio/index.html',root),'utf8');
const css=readFileSync(new URL('print-studio/studio.css',root),'utf8');
const context={window:{},Uint8Array,DataView};
vm.runInNewContext(source,context,{filename:'print-studio/preflight.js'});
const p=context.window.EKODIPrintPreflight;
function asFile(bytes,type,name='document'){
  const blob=new Blob([bytes],{type});
  Object.defineProperty(blob,'name',{value:name});
  return blob;
}
function png(width,height){
  const b=new Uint8Array(30);
  b.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
  const v=new DataView(b.buffer);
  v.setUint32(16,width);
  v.setUint32(20,height);
  return b;
}
function jpg(width,height){
  const h=new Uint8Array([255,216,255,224,0,4,0,0,255,192,0,17,8,0,0,0,0,3,1,17,0,2,17,0,3,17,0,255,217]);
  h[13]=height>>8;h[14]=height&255;
  h[15]=width>>8;h[16]=width&255;
  return h;
}

test('safe read-only preflight is shipped after the design editor and before private order intake',()=>{
  new vm.Script(source);
  const refs=['/print/studio.js','/print/preflight.js','/print/orders.js'];
  let last=-1;
  for(const ref of refs){
    const next=html.indexOf('<script defer src="'+ref+'"></script>');
    assert.ok(next>last,ref+' missing or wrong defer order');last=next;
  }
  for(const id of ['printPreflightPanel','printPreflightSummary','printPreflightDetails'])
    assert.ok(html.includes('id="'+id+'"'),id);
  assert.match(css,/\.print-preflight/);
  assert.match(order,/await inspectArtwork\(file\)/);
  assert.match(order,/if\(!report\.allowed\)/);
  assert.match(order,/paintPreflight\(report\)/);
  assert.doesNotMatch(source,/\bfetch\s*\(|\bXMLHttpRequest\b|\blocalStorage\b|\bsessionStorage\b|\bnavigator\.sendBeacon\b/);
});

test('detected file signature rejects disguised or unsupported files before upload',async()=>{
  assert.equal((await p.inspect(asFile(new TextEncoder().encode('<html>evil</html>'),'application/pdf'))).allowed,false);
  assert.equal((await p.inspect(asFile(png(2000,3000),'application/pdf'))).allowed,false);
  assert.equal((await p.inspect(asFile(jpg(1200,1800),'image/png'))).allowed,false);
  assert.equal((await p.inspect(asFile(png(2000,3000),'image/svg+xml'))).allowed,false);
  assert.equal((await p.inspect({type:'image/png',size:20*1024*1024+1,slice(){throw Error('must never read')}})).allowed,false);
});

test('PNG pixel density is evaluated against the actual mm print format',async()=>{
  const good=await p.inspect(asFile(png(2480,3508),'image/png'),{productKey:'flyers',formatLabel:'A4 210×297 mm'});
  assert.equal(good.allowed,true);
  assert.equal(good.dpi>=299,true);
  assert.equal(good.recommendedDpi,300);
  assert.match(good.summary,/PPI/);
  const bad=await p.inspect(asFile(png(500,500),'image/png'),{productKey:'cards',formatLabel:'명함 양면 90×50 mm'});
  assert.equal(bad.allowed,true); // warning, not unconsented failure
  assert.equal(bad.dpi<300,true);
  assert.match(bad.summary,/저해상도 검토 필요/);
});

test('JPEG markers are parsed without loading or decoding the full image',async()=>{
  const out=await p.inspect(asFile(jpg(3000,2000),'image/jpeg'),{productKey:'posters',formatLabel:'A3 297×420 mm'});
  assert.equal(out.allowed,true);
  assert.equal(out.pixels.width,3000);
  assert.equal(out.pixels.height,2000);
  assert.equal(out.recommendedDpi,150);
  assert.ok(out.dpi>100);
});

test('PDF signatures are checked but print certification is explicitly not promised',async()=>{
  const report=await p.inspect(asFile(new TextEncoder().encode('%PDF-1.7\n% art'), 'application/pdf'),{productKey:'booklets',formatLabel:'A5 148×210 mm'});
  assert.equal(report.allowed,true);
  assert.equal(report.dpi,null);
  assert.ok(report.notes.some(note=>note.includes('PDF/X')));
  assert.match(report.summary,/인쇄소/);
});

test('provider-specific banner production limits are never invented',async()=>{
  const report=await p.inspect(asFile(png(3000,900),'image/png'),{productKey:'banners',formatLabel:'3000×900 mm'});
  assert.equal(report.allowed,true);
  assert.equal(report.recommendedDpi,100);
  assert.ok(report.notes.some(note=>note.includes('제작업체 사양')));
  assert.ok(report.dpi<75);
  assert.equal(p.physical('명함 양면 90×50 mm').width,90);
  assert.equal(p.physical('책자 표지 임의크기'),null);
});
