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
  assert.doesNotMatch(MERIT_JS,/style="/,'CSP blocks inline style attributes');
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
