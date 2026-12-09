import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const source=readFileSync(new URL('business-card-studio/cards.js',root),'utf8');
const html=readFileSync(new URL('business-card-studio/index.html',root),'utf8');
const build=readFileSync(new URL('scripts/build.mjs',root),'utf8');
const biz=readFileSync(new URL('ekodibiz/index.html',root),'utf8');
test('EKODI card studio ships at canonical original path and is linked from EKODIBIZ',()=>{
 assert.match(build,/business-card-studio.*ekodibiz\/cards/);
 assert.match(biz,/href="\/print\/"/);
 assert.match(html,/<script defer src="\/o2o-qr-vendor\.js"/);
 assert.match(html,/id="approve"/);assert.match(html,/id="download" disabled/);
 assert.match(html,/id="request" disabled/);assert.match(html,/aria-disabled="true"/);
 assert.doesNotMatch(html,/<script>(?!<\/script>)/);
});
test('latest approved card content retained without image-generated invented numbers',()=>{
 for(const value of ['비비큐 무안청계점','피자마루 목포대점','청계면상인회','박은희','061 453 8295','신한 110 248 100718','정찬균','010 3501 8542','ekodi.kr/mission','cgma4989@gmail.com','신한 100 037 318876','국민 782301-01-666597','에코디비즈','정경탁','기획팀장','무안하다 미술관','010 6659 0691','전시기획자','비비큐치킨&피자마루','케이뱅크 700 151 290001','ekodibiz@gmail.com'])assert.ok(source.includes(value),value);
 assert.match(source,/https:\/\/ekodi\.kr\/bbqcg/);
 assert.match(source,/https:\/\/ekodi\.kr\/pizzamaru/);
 assert.doesNotMatch(source,/pizzamaru\.ekodi\.kr|ekodi\.kr\/bbq'/);
 assert.match(source,/QR 목적지/);
 assert.doesNotMatch(source,/txt\(70,229,'상호'/); // 매장 앞면의 작은 '상호' 행 제거
 assert.doesNotMatch(source,/자담치킨&피자마루/);
 assert.match(html,/data-card="cgmajk"/);
 assert.match(source,/missionQrData/);
 assert.match(source,/backUrl:'https:\/\/ekodibiz\.kr'/);
 assert.match(source,/backBank/);
 assert.doesNotMatch(source,/founder-face\.webp|founder-character|founderChar|photoClip/); // 인물 대신 선교회 로고
 assert.ok(source.indexOf("'성명',26")<source.indexOf("'전화번호',26")); // 매장 앞면 성명이 첫 행
 assert.match(source,/new QRCode/);
 assert.match(source,/qrData/);
});
test('worker asset path, print geometry and explicit handoff keep printing separate from payment',()=>{
 new vm.Script(source,{filename:'cards.js'});
 assert.match(source,/94\*72\/25\.4/);
 assert.match(source,/54\*72\/25\.4/);
 assert.match(source,/new Blob\(\[bytes\],\{type:'application\/pdf'\}\)/);
 assert.match(source,/mailto:ekodibiz@gmail\.com/);
 assert.match(html,/에코디인쇄 주문<\/strong>에서 자동 견적·카드결제로 주문/);
 // Never store PII or submit orders as a hidden request: the only network write is the member's explicit
 // '내 시안에 저장' click into their own RLS-scoped library row and private storage object.
 assert.equal(source.match(/fetch\(/g).length,1,'single fetch, inside sbReq');
 assert.match(source,/const sbReq=\(a,path,o=\{\}\)=>fetch\(SB\.api\+path/);
 const paths=[...source.matchAll(/sbReq\(a,'([^']+)'/g)].map(m=>m[1]);
 assert.ok(paths.length>=3&&paths.every(p=>p.startsWith('/rest/v1/print_design_library')||p.startsWith('/storage/v1/object/ekodi-print-designs/')),paths.join(','));
 assert.match(source,/\$\('saveDesign'\)\.addEventListener\('click',saveDesign\)/);
 assert.doesNotMatch(source,/print_requests|sendBeacon|XMLHttpRequest/);
});
test('PDF assembler builds a valid two-page xref structure',()=>{
 const first=source.indexOf('function pdfBytes(images,small){'),last=source.indexOf('\nasync function download(){',first);
 assert.ok(first>=0&&last>first);
 const sandbox={TextEncoder,Uint8Array,String};
 const assemble=new vm.Script(source.slice(first,last)+'\npdfBytes;',{filename:'pdf-assembler.js'}).runInNewContext(sandbox);
 const jpg=Uint8Array.from([0xff,0xd8,0xff,0xdb,0x00,0x04,0x00,0x00,0xff,0xd9]);
 const result=assemble([jpg,jpg]);const txt=new TextDecoder('latin1').decode(result);
 assert.match(txt,/^%PDF-1\.4/);
 assert.match(txt,/\/Count 2/);
 assert.match(txt,/\/MediaBox \[0 0 266\.45669 153\.07087\]/);
 assert.equal((txt.match(/\/Subtype \/Image/g)||[]).length,2);
 assert.equal((txt.match(/\/Type \/Page /g)||[]).length,2);
 const m=txt.match(/startxref\n(\d+)\n%%EOF/);assert.ok(m);
 assert.equal(txt.indexOf('xref\n0 9\n'),Number(m[1]));
 const small=new TextDecoder('latin1').decode(assemble([jpg,jpg],true));
 assert.match(small,/\/MediaBox \[0 0 260\.78740 147\.40157\]/); // 사방 1mm 업체 규격
});
test('print spec is EKODI Print basic only (no outside printers shown), live review enforces minimum quantity',()=>{
 for(const v of ['에코디인쇄','스노우 250g 무코팅','minQty','liveReview'])assert.ok(source.includes(v),v);
 for(const v of ['애즈랜드','성원애드피아','레드프린팅','오프린트미','adsland','swadpia','redprinting','ohprint'])assert.ok(!source.includes(v)&&!html.includes(v),v);
 assert.match(html,/<a id="vendor" href="\/print\/orders\/"/);
 assert.match(html,/id="printVendor"/);assert.match(html,/id="liveReview"/);assert.match(html,/id="bleed"/);
 assert.match(source,/Number\(\$\('quantity'\)\.value\)>=vendor\(\)\.minQty/);
});

test('combined BBQ + Pizzamaru card keeps both stores and the mission back',()=>{
 assert.match(html,/data-card="combo"/);assert.match(html,/data-card="bbq"/);assert.match(html,/data-card="pizza"/);
 for(const v of ['comboFront','comboQrData','https://ekodi.kr/pizzamaru','비비큐 QR','피자마루 QR'])assert.ok(source.includes(v),v);
});

test('studio is organised as five tabs: card, vendor, print type, info review, proof',()=>{
 for(const t of ['design','vendor','type','info','proof']){assert.match(html,new RegExp('id="t-'+t+'"'));assert.match(html,new RegExp('id="tab-'+t+'"'));}
 for(const l of ['명함 선택','인쇄 사양','인쇄 종류','정보 검토','시안'])assert.ok(html.includes(l),l);
 assert.match(html,/role="tablist"/);assert.match(source,/function showTab\(/);
});

test('EKODI Church evangelism card: church front, gospel message back',()=>{
 assert.match(html,/data-card="church"/);
 for(const v of ['churchFront','gospelBack','https://ekodi.kr/ekodichurch/','요한복음 3:16 (개역한글)','주일예배 · 매주 일요일 오전 11시','백련동1길 17-4'])assert.ok(source.includes(v),v);
});
