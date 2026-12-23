import test from 'node:test';
import assert from 'node:assert/strict';
import {isStaleOrderDoc,parseOrderDocHtml,loadOrderSheets,ORDER_SHEETS,renderOrderSheets} from '../christmas-2026-order-sheets.js';
const p=t=>'<p class="c1"><span class="c2">'+t+'</span></p>';
const gdoc=(title,extra='')=>'<html><head><style>.c1{x}</style></head><body class="doc">'+p('에코디교회 · EKODI CHURCH')+p(title)+p('Christmas Worship · 2026. 12. 25. (금) 오전 11:00')+
 '<p class="c1"><span class="c3">일시&nbsp;&nbsp;</span><span>2026년 12월 25일(금) 오전 11시</span></p>'+p('협조  목포 언약교회')+p('')+
 '<table class="c9"><tr><td><p><span>순서</span></p></td><td><p><span>내용</span></p></td><td><p><span>담당</span></p></td></tr>'+
 '<tr><td><p><span>대표기도</span></p></td><td><p><span></span></p></td><td><p><span>언약교회 홍길동 집사</span></p></td></tr>'+
 '<tr><td><p><span>송영 &middot; 축도</span></p></td><td><p></p></td><td><p><span>언약교회 정상록 목사</span></p></td></tr></table>'+
 p('함께 드리는 성탄의 고백')+'<p><span>인도&nbsp; </span><span>큰 빛이 비치었습니다.</span></p>'+p('다같이  아멘.')+p('안내')+p('· 누구나 환영 &amp; 무료')+extra+p('에코디교회 · 문의 010-3501-8542')+'</body></html>';
test('Google Docs export of an original is parsed into the web sheet (edits in the original reach the web)',()=>{
 const s=parseOrderDocHtml(gdoc('2026 성탄축하예배 (수정)'),ORDER_SHEETS[0]);
 assert.equal(s.source,'google-doc');assert.equal(s.title,'2026 성탄축하예배 (수정)');
 assert.deepEqual(s.info,[['일시','2026년 12월 25일(금) 오전 11시'],['협조','목포 언약교회']]);
 assert.deepEqual(s.rows[0],['대표기도','','언약교회 홍길동 집사']);
 assert.deepEqual(s.confession,[['인도','큰 빛이 비치었습니다.'],['다같이','아멘.']]);
 assert.deepEqual(s.notes,['누구나 환영 & 무료']);assert.equal(s.foot,'에코디교회 · 문의 010-3501-8542');
 const html=renderOrderSheets(false,[s,ORDER_SHEETS[1]]);
 assert.match(html,/data-order-source="google-doc"/);assert.match(html,/언약교회 홍길동 집사/);
});
test('script-like text in the original is escaped, broken structure falls back to built-in',async()=>{
 const s=parseOrderDocHtml(gdoc('&lt;img src=x onerror=alert(1)&gt;'),ORDER_SHEETS[0]);
 assert.doesNotMatch(renderOrderSheets(false,[s,ORDER_SHEETS[1]]),/<img src=x/);
 assert.equal(parseOrderDocHtml('<html><body><p>x</p></body></html>',ORDER_SHEETS[0]),null);
 const sheets=await loadOrderSheets(async()=>new Response('denied',{status:401,headers:{'content-type':'text/html'}}));
 assert.deepEqual(sheets.map(x=>x.source||'builtin'),['builtin','builtin']);
 const thrown=await loadOrderSheets(async()=>{throw new Error('offline')});assert.equal(thrown[0],ORDER_SHEETS[0]);
});
test('built-in worship order carries the Christmas confessions, 언약교회 roles and no tentative venue',()=>{
 const w=ORDER_SHEETS[0],m=ORDER_SHEETS[1];
 assert.ok(w.rows.some(r=>r[0]==='대표기도'&&r[2]==='언약교회 배인석 집사'));
 assert.ok(w.rows.some(r=>r[0]==='성경봉독'&&r[2]==='정성 자매'));
 // 2026-12-22: 세 순서와 16:40 순서 삭제, 담당 확정(빈 담당 없음)
 assert.ok(!w.rows.some(r=>['신앙고백','특별찬양','감사의 예물'].includes(r[0])));
 assert.ok(!m.rows.some(r=>r[0]==='16:40'));
 assert.ok(m.rows.some(r=>r[0]==='15:30'&&r[2]==='박은희 권사')&&m.rows.some(r=>r[0]==='15:55'&&r[2]==='언약교회 마신명 집사'));
 assert.doesNotMatch(JSON.stringify(ORDER_SHEETS),/ㅇㅇㅇ|담당자/);
 assert.ok(w.rows.some(r=>r[0]==='송영 · 축도'&&r[2]==='언약교회 정상록 목사'));
 assert.ok(w.rows.some(r=>r[0]==='성탄의 고백')&&w.rows.some(r=>r[0]==='파송의 고백')&&w.confession.length>=6);
 assert.deepEqual(w.info.map(r=>r[0]),['일시','장소']);assert.deepEqual(m.info[2],['대상','누구나 환영 · 무료']);
 // 2026-12-23: 축하모임 순서지는 일시·장소·대상만, 가면 문구 삭제
 assert.deepEqual(m.info.map(r=>r[0]),['일시','장소','대상']);
 assert.doesNotMatch(JSON.stringify(ORDER_SHEETS),/가면/);
 // 2026-12-21: 공동체 나눔(나에게 성탄은?, 정찬균) → 공동체 게임 → 16:00 식사, 마침 기도 생략
 assert.ok(!m.rows.some(r=>/젠가/.test(r[1])));
 const at=t=>m.rows.findIndex(r=>r[0]===t);
 assert.ok(m.rows.some(r=>/나에게 성탄은\?/.test(r[1])&&r[2]==='정찬균 목사'));
 assert.ok(m.rows.findIndex(r=>/나에게 성탄은/.test(r[1]))<m.rows.findIndex(r=>/공동체 게임/.test(r[1])));
 assert.ok(m.rows.findIndex(r=>/공동체 게임/.test(r[1]))<at('16:00'));
 assert.ok(!m.rows.some(r=>/마침 기도/.test(r[1])));
 assert.ok(m.rows.some(r=>r[0]==='16:00'&&/기념식사/.test(r[1])));
 assert.doesNotMatch(JSON.stringify(ORDER_SHEETS),/예정/);
});
test('worship and meal pre-registration closes after 2026-12-23 KST, cancellations and outreach stay open',async()=>{
 const {christmasMainRegistrationClosed}=await import('../space-worker.js');
 const before=Date.parse('2026-12-23T23:59:00+09:00'),after=Date.parse('2026-12-24T00:00:01+09:00');
 assert.equal(christmasMainRegistrationClosed(['261225-christmas-worship'],false,before),false);
 assert.equal(christmasMainRegistrationClosed(['261225-christmas-open-table'],false,after),true);
 assert.equal(christmasMainRegistrationClosed(['261225-christmas-open-table'],true,after),false);
 assert.equal(christmasMainRegistrationClosed(['261224-christmas-outreach-am'],false,after),false);
});
test('cute pre-registration guide shows schedule, 50 incl. helpers, 12/23 deadline and what to bring',async()=>{
 const {renderPreregCard}=await import('../christmas-2026-prereg-card.js');
 const {renderMissionChristmas2026}=await import('../mission-christmas-2026-page.js');
 const card=renderPreregCard();
 // 2026-12-20: 15:00 축하모임 · 16:00 기념식사, 젠가 놀이마당 문구 삭제
 assert.ok(!card.includes('젠가'));
 for(const s of ['11:00','15:00','16:00','축하모임','기념식사','준비 인원 포함 총 50명','12월 23일(수)까지 접수','없어도 괜찮아요'])assert.ok(card.includes(s),s);
 assert.doesNotMatch(card,/가면/);
 const r=renderMissionChristmas2026({activities:[{activity_key:'261225-christmas-worship',starts_at:'2099-12-25T02:00:00Z',registration_open:true}]});
 const html=typeof r==='string'?r:await r.text();
 assert.ok(html.indexOf('data-christmas-prereg')>html.indexOf('id="apply"')&&html.indexOf('data-christmas-prereg')<html.indexOf('christmas-apply-simple'));
});
test('Google Docs named entities (&middot; &ndash; &mdash;) are decoded, not shown literally',()=>{
 const h='<body><p>org</p><p>성탄 축하모임 &middot; 기념식사</p><p>15:00&ndash;17:00</p><p>준비  치킨 &mdash; 피자</p><table><tr><td>시간</td><td>내용</td><td>담당</td></tr><tr><td>14:30</td><td>a &middot; b</td><td>c</td></tr><tr><td>15:00</td><td>d</td><td>e</td></tr></table><p>안내</p><p>&middot; 준비물</p></body>';
 const s=parseOrderDocHtml(h,ORDER_SHEETS[1]);
 assert.equal(s.title,'성탄 축하모임 · 기념식사');assert.equal(s.sub,'15:00–17:00');assert.deepEqual(s.info,[['준비','치킨 — 피자']]);assert.deepEqual(s.notes,['준비물']);
 assert.doesNotMatch(renderOrderSheets(false,[ORDER_SHEETS[0],s]),/&amp;middot;|&amp;ndash;|&amp;mdash;/);
});
test('My registrations returns to the Christmas page after login (short /mission and /church paths accepted, panel via ?open=apply)',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {christmasLoginPath}=await import('../christmas-2026-campaign.js');
 assert.equal(christmasLoginPath('mission'),'/auth/?site=mission&return_to='+encodeURIComponent('https://ekodi.kr/mission/christmas/2026?open=apply'));
 assert.equal(christmasLoginPath('church',true),'/auth/?site=church&return_to='+encodeURIComponent('https://ekodi.kr/church/christmas/2026?lang=en&open=apply'));
 const auth=await readFile(new URL('../auth-site/client-auth.js',import.meta.url),'utf8');
 assert.match(auth,/const missionShort=config\.kind==='mission'&&target\.origin==='https:\/\/ekodi\.kr'&&\(target\.pathname==='\/mission'\|\|target\.pathname\.startsWith\('\/mission\/'\)\)/);
 assert.match(auth,/const churchShort=config\.kind==='church'/);
 const js=await readFile(new URL('../space/ekodimission-christmas-2026.js',import.meta.url),'utf8');
 assert.match(js,/get\('open'\)/);
});
test('2026-12-22: originals link automatically — an outdated original keeps the built-in order, an updated one is followed',async()=>{
 const {loadOrderSheets,renderOrderSheets}=await import('../christmas-2026-order-sheets.js');
 const page=(who)=>new Response(gdoc('2026 성탄축하예배').replace('언약교회 홍길동 집사',who),{status:200,headers:{'content-type':'text/html'}});
 const stale=await loadOrderSheets(async()=>page('언약교회 ㅇㅇㅇ 집사'));assert.equal(stale[0],ORDER_SHEETS[0]);
 const stale2=await loadOrderSheets(async()=>page('(담당자)'));assert.deepEqual(stale2,[ORDER_SHEETS[0],ORDER_SHEETS[1]]);
 const fresh=await loadOrderSheets(async()=>page('언약교회 배인석 집사'));assert.equal(fresh[0].source,'google-doc');assert.equal(fresh[0].rows[0][2],'언약교회 배인석 집사');
 const html=renderOrderSheets(false);
 assert.match(html,/공동체 나눔<span class="christmas-order-detail">나에게 성탄은\?<\/span>/);
 assert.doesNotMatch(html,/식사 준비 — 목포 언약교회|장소 제공/);
 assert.equal(isStaleOrderDoc({id:'order-meal',info:[],rows:[],notes:['준비물: 가면무도회 가면']}),true);
});
test('2026-12-23: 기쁨의 응답 no longer mentions holding candles, and an original that still does is not followed',()=>{
 assert.deepEqual(ORDER_SHEETS[0].rows.find(r=>r[0]==='기쁨의 응답'),['기쁨의 응답','새찬송가 109장 「고요한 밤 거룩한 밤」','다같이']);
 assert.doesNotMatch(renderOrderSheets(false),/촛불을 들고/);
 assert.equal(isStaleOrderDoc({id:'order-worship',info:[],rows:[['기쁨의 응답','새찬송가 109장 (촛불을 들고)','다같이']]}),true);
});
test('responsive reading alternates 인도 · 회중 on the sheet and the screen, ending in unison',async()=>{
 const {buildSlides,worshipSheet}=await import('../christmas-261225-deck.js');
 assert.deepEqual(ORDER_SHEETS[0].confession.map(([w])=>w),['인도','회중','인도','회중','인도','회중','다같이']);
 const lines=buildSlides({sheet:worshipSheet()}).flatMap(s=>s.lines);
 assert.equal(lines.filter(l=>l.startsWith('회중  ')).length,3);assert.equal(lines.filter(l=>l.startsWith('다같이  ')).length,1);
});
