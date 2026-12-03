import test from 'node:test';
import assert from 'node:assert/strict';
import { routeMerit, isMeritPath, meritCore, MERIT_JS, MERIT_CSS } from '../merit-route.js';
import { RESERVED_WORKSPACE_SLUGS } from '../workspace-route-policy.js';

const get=(path,method='GET')=>routeMerit(new Request('https://ekodi.kr'+path,{method}));

test('merit route claims only /merit paths and the slug is reserved', ()=>{
  assert.equal(isMeritPath('/merit'),true);
  assert.equal(isMeritPath('/merit/app.js'),true);
  assert.equal(isMeritPath('/meritx'),false);
  assert.equal(isMeritPath('/admin'),false);
  assert.equal(RESERVED_WORKSPACE_SLUGS.has('merit'),true);
});

test('page is served with strict headers, no inline script or style, and a consent step', async ()=>{
  const res=await get('/merit/');
  assert.equal(res.status,200);
  assert.match(res.headers.get('content-security-policy'),/script-src 'self'/);
  assert.match(res.headers.get('content-security-policy'),/style-src 'self'/);
  assert.equal(res.headers.get('cache-control'),'no-store');
  const html=await res.text();
  assert.match(html,/<script src="\/merit\/app\.js" defer><\/script>/);
  assert.doesNotMatch(html,/<script>(?!<\/script>)/,'no inline script');
  assert.doesNotMatch(html,/<style>/,'no inline style block');
  assert.match(html,/id="mrConsent"/);
  assert.doesNotMatch(html,/주민등록번호<input|계좌번호<input/,'no RRN or account input fields');
});

test('assets are served and the client script parses without inline style attributes', async ()=>{
  const js=await get('/merit/app.js');
  assert.equal(js.status,200);
  assert.match(js.headers.get('content-type'),/javascript/);
  assert.doesNotThrow(()=>new Function(MERIT_JS));
  assert.doesNotMatch(MERIT_JS,/\sstyle="/,'CSP blocks inline style attributes (HWPX dropcapstyle is not an HTML attribute)');
  assert.doesNotMatch(MERIT_JS,/fetch\(|XMLHttpRequest|sendBeacon/,'input never leaves the browser');
  const css=await get('/merit/app.css');
  assert.equal(css.status,200);
  assert.ok(MERIT_CSS.includes('@media print'));
});

test('non-GET is rejected and unknown subpaths go back to the start page', async ()=>{
  assert.equal((await get('/merit/','POST')).status,405);
  const res=await get('/merit/unknown');
  assert.equal(res.status,302);
  assert.equal(res.headers.get('location'),'https://ekodi.kr/merit/');
  assert.equal((await get('/merit/','HEAD')).status,200);
});

test('resident registration numbers are masked before analysis', ()=>{
  assert.equal(meritCore.maskSensitive('주민번호 771019-1234567 입니다'),'주민번호 [주민번호 가림] 입니다');
  const items=meritCore.extract('2024 상인회 활동, 주민번호 771019-1234567');
  assert.ok(items.every(item=>!/\d{6}-\d{7}/.test(item.text)));
});

test('activities are classified by field with period and evidence level', ()=>{
  const items=meritCore.extract([
    '2023 ~ 현재 청계면상인회 회장으로 상권 활성화와 소상공인 지원',
    '2026. 11. 16. 국립목포대 교직원 AI 활용 교육 6차수 진행 (결과보고)',
    '외국인 유학생 돌봄 활동',
    '2023 ~ 현재 청계면상인회 회장으로 상권 활성화와 소상공인 지원',
  ].join('\n'));
  assert.equal(items.length,3,'duplicates removed');
  assert.equal(items[0].field,'economy');
  assert.equal(items[0].period,'2023 ~ 현재');
  assert.equal(items[0].evidence,'확인필요');
  assert.equal(items[1].field,'digital');
  assert.equal(items[1].evidence,'증빙 있음');
  assert.equal(items[2].field,'care');
});

test('build produces summary, grouped sections, effects table rows and flags unverified items', ()=>{
  const items=meritCore.extract('2023 ~ 현재 청계면상인회 회장으로 상권 활성화\n2026. 11. 교직원 AI 교육 (결과보고)');
  const result=meritCore.build({person:{name:'정찬균',org:'에코디'},items});
  assert.match(result.summary,/정찬균\(에코디\)/);
  assert.equal(result.groups.length,2);
  assert.equal(result.effects.length,2);
  assert.ok(result.effects.every(row=>row.label&&row.main&&row.strength&&row.improve));
  assert.equal(result.unverified,1);
  assert.ok(result.warnings.some(w=>w.includes('확인필요')));
  const empty=meritCore.build({person:{},items:[]});
  assert.equal(empty.groups.length,0);
  assert.ok(empty.warnings.length>=2);
});

test('list markers are stripped but leading dates are kept', ()=>{
  const items=meritCore.extract('1. 2024. 3. 마을 봉사활동 참여\n• 2025 ~ 현재 협동조합 이사');
  assert.equal(items[0].text,'2024. 3. 마을 봉사활동 참여');
  assert.equal(items[0].period,'2024. 3.');
  assert.equal(items[1].text,'2025 ~ 현재 협동조합 이사');
  assert.equal(items[1].field,'social-economy');
});

test('a paragraph is split at Korean sentence endings, not at date dots', ()=>{
  const items=meritCore.extract('2026. 12. 3. 소상공인 AI 교육을 운영함. 2025. 5. 마을 축제를 지원하였음.');
  assert.equal(items.length,2);
  assert.equal(items[0].period,'2026. 12. 3.');
  assert.equal(items[1].period,'2025. 5.');
});

test('client defines __name before any serialized function (bundler keepNames regression)', async ()=>{
  const { MERIT_NAME_PRELUDE } = await import('../merit-route.js');
  const preludeAt=MERIT_JS.indexOf(MERIT_NAME_PRELUDE);
  assert.ok(preludeAt>0,'prelude present');
  assert.ok(preludeAt<MERIT_JS.indexOf('function meritMaskSensitive'),'prelude precedes serialized functions');
  // Simulate what wrangler/esbuild keepNames does to the serialized client code.
  const bundled=MERIT_JS.replace('const $=id=>document.getElementById(id);','const $=__name(id=>document.getElementById(id),"$");');
  assert.notEqual(bundled,MERIT_JS,'simulation applied');
  const calls=[];
  const fakeDocument={getElementById:()=>{calls.push('get');throw new Error('stop-after-name-helper')},querySelectorAll:()=>[],querySelector:()=>null};
  assert.throws(()=>new Function('document','localStorage',bundled)(fakeDocument,{getItem:()=>null,setItem(){}}),/stop-after-name-helper/,'runs past __name without ReferenceError');
  assert.ok(calls.length>0);
});

test('zip writer: CRC-32 check value, stored entries, mimetype first, valid end record', ()=>{
  assert.equal(meritCore.crc32(new TextEncoder().encode('123456789')),0xCBF43926);
  const zip=meritCore.zip([{name:'mimetype',data:'application/hwp+zip'},{name:'a/b.txt',data:'가나다'}]);
  const dv=new DataView(zip.buffer);
  assert.equal(dv.getUint32(0,true),0x04034b50,'local header first');
  assert.equal(dv.getUint16(8,true),0,'mimetype stored (no compression)');
  assert.equal(new TextDecoder().decode(zip.slice(30,38)),'mimetype');
  assert.equal(new TextDecoder().decode(zip.slice(38,57)),'application/hwp+zip','mimetype payload directly after its name');
  const end=zip.length-22;
  assert.equal(dv.getUint32(end,true),0x06054b50);
  assert.equal(dv.getUint16(end+10,true),2,'two entries');
  const cdOffset=dv.getUint32(end+16,true);
  assert.equal(dv.getUint32(cdOffset,true),0x02014b50,'central directory where the end record says');
});

test('HWPX: header style counts match their itemCnt and renderer ids exist', async ()=>{
  const { MERIT_HWPX_HEADER:h } = await import('../merit-hwpx-template.js');
  for(const [list,item] of [['charProperties','charPr'],['paraProperties','paraPr'],['borderFills','borderFill']]){
    const declared=Number(h.match(new RegExp(`<hh:${list} itemCnt="(\\d+)"`))[1]);
    const actual=(h.match(new RegExp(`<hh:${item} id="`,'g'))||[]).length;
    assert.equal(actual,declared,`${list} itemCnt`);
  }
  for(const id of [0,7,8,9,10,11])assert.match(h,new RegExp(`<hh:charPr id="${id}"`));
  for(const id of [0,20,21])assert.match(h,new RegExp(`<hh:paraPr id="${id}"`));
  for(const id of [3,4])assert.match(h,new RegExp(`<hh:borderFill id="${id}"`));
});

test('HWPX: document model renders escaped text, tables and 확인필요 runs into one section', ()=>{
  const items=meritCore.extract('2023 ~ 현재 상인회 회장 & <대표> "활동"\n2026. 11. 교직원 AI 교육 (결과보고)');
  const blocks=meritCore.docBlocks(meritCore.build({person:{name:'정찬균',award:'standard'},items}),{name:'정찬균',award:'standard'},2026);
  const xml=meritCore.hwpxSection(blocks);
  assert.match(xml,/^<\?xml/);
  assert.ok(xml.endsWith('</hs:sec>'));
  assert.equal((xml.match(/<hp:secPr /g)||[]).length,1,'exactly one section definition');
  assert.match(xml,/<hp:run charPrIDRef="7"><hp:t>공 적 조 서<\/hp:t>/);
  assert.match(xml,/&amp; &lt;대표&gt; "활동"/,'XML-escaped text');
  assert.doesNotMatch(xml,/<대표>/);
  assert.equal((xml.match(/<hp:tbl /g)||[]).length,2,'personal info + effects tables');
  assert.match(xml,/rowCnt="3" colCnt="4"/);
  assert.match(xml,/<hp:run charPrIDRef="9"><hp:t>확인필요<\/hp:t>/,'missing personal fields flagged');
  assert.match(xml,/<hp:run charPrIDRef="9"><hp:t> \(확인필요\)<\/hp:t>/,'unverified activity flagged');
  const ids=[...xml.matchAll(/<hp:p id="(\d+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length,'paragraph ids are unique');
  const brief=meritCore.hwpxSection(meritCore.docBlocks(meritCore.build({person:{name:'가',award:'brief'},items}),{name:'가',award:'brief'},2026));
  assert.equal((brief.match(/<hp:tbl /g)||[]).length,1,'brief form omits the effects table');
});

test('HWPX: package lists every part and fills title/date placeholders', ()=>{
  const blocks=meritCore.docBlocks(meritCore.build({person:{name:'정찬균'},items:meritCore.extract('2024 마을 봉사활동 참여')}),{name:'정찬균'},2026);
  const files=meritCore.hwpxFiles(blocks,'공적조서 정찬균 & 동료','2026-12-03T09:00:00Z');
  assert.deepEqual(files.map(f=>f.name),['mimetype','version.xml','Contents/header.xml','Contents/section0.xml','Preview/PrvText.txt','settings.xml','META-INF/container.rdf','Contents/content.hpf','META-INF/container.xml','META-INF/manifest.xml']);
  const hpf=files.find(f=>f.name==='Contents/content.hpf').data;
  assert.match(hpf,/<opf:title>공적조서 정찬균 &amp; 동료<\/opf:title>/);
  assert.doesNotMatch(hpf,/\{\{/,'no unfilled placeholders');
  assert.equal((hpf.match(/2026-12-03T09:00:00Z/g)||[]).length,2);
  assert.match(files.find(f=>f.name==='Preview/PrvText.txt').data,/공 적 조 서/);
});
