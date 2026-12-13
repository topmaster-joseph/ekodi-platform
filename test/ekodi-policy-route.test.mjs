import test from 'node:test';
import assert from 'node:assert/strict';
import {POLICY_SOURCES,POLICY_EXAMPLE,POLICY_TABS,POLICY_STAGES,POLICY_PILOTS,POLICY_PARTNERS,projectCabinet,routeEkodiPolicy,isEkodiPolicyPath,policyHtml,sourceSummary,filterSources} from '../ekodi-policy-route.js';
const req=(path,method='GET')=>new Request('https://ekodi.kr'+path,{method});
test('policy portal uses canonical scope and source-only initial evidence',()=>{
 assert.equal(isEkodiPolicyPath('/policy'),true);
 assert.equal(isEkodiPolicyPath('/policy-other'),false);
 assert.equal(new Set(POLICY_SOURCES.map(x=>x.id)).size,POLICY_SOURCES.length);
 assert.ok(POLICY_SOURCES.every(x=>new URL(x.url).protocol==='https:'));
 assert.equal(POLICY_EXAMPLE.actualImplementationVerified,false);
 assert.equal(POLICY_EXAMPLE.applicationEligibilityVerified,false);
 assert.equal(POLICY_EXAMPLE.videoVerification,'user_supplied_link');
});
test('cabinet projection excludes unknown hosts, nonbriefings and unverified dates',()=>{
 const item={kind:'briefing',title:'회의',date:'2026-12-10',url:'https://www.korea.kr/briefing/stateCouncilView.do?newsId=123'};
 const p=projectCabinet({ok:true,fetchedAt:'2026-12-12T00:00:00Z',items:[item,{...item,url:'https://evil.example/briefing/stateCouncilView.do'},{...item,kind:'sign'},{...item,date:'unknown'}]});
 assert.equal(p.status,'source_loaded');assert.equal(p.items.length,2);assert.equal(p.items[1].publishedDate,null);
 assert.ok(p.items.every(x=>x.actualImplementationVerified===false));
 assert.equal(projectCabinet({ok:true,stale:true,items:[item]}).status,'delayed');
 assert.equal(projectCabinet({ok:false,items:[]}).status,'unavailable');
});
test('public read-only candidate has accessible wrapped navigation and honest failure',async()=>{
 const r=await routeEkodiPolicy(req('/policy'),{},null,{loadCabinet:async()=>{throw Error('offline')}});
 assert.equal(r.status,200);assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 const page=await r.text();assert.match(page,/정부 공식 홈페이지 아님/);assert.doesNotMatch(page,/<header/);assert.match(page,/수집 확인 필요/);
 assert.match(page,/aria-current="page"/);assert.match(page,/QqhKk7GjR00/);
 const css=await routeEkodiPolicy(req('/policy/app.css'));assert.match(await css.text(),/flex-wrap:wrap/);
 const sources=await routeEkodiPolicy(req('/policy/api/sources'));assert.deepEqual((await sources.json()).automaticCollection,['cabinet']);
 assert.equal((await routeEkodiPolicy(req('/policy','POST'))).status,405);
 assert.equal((await routeEkodiPolicy(req('/policy/admin'))).status,404);
 const h=await routeEkodiPolicy(req('/policy/','HEAD'));assert.equal(await h.text(),'');
 const api=await routeEkodiPolicy(req('/policy/api/cabinet'),{},null,{loadCabinet:async()=>{throw Error('offline')}});assert.equal(api.status,503);
 assert.match(policyHtml('internal'),/권한 확인 후에만 제공/);
});
test('malicious briefing text is escaped',()=>{
 const h=policyHtml('government',{status:'delayed',items:[{title:'<script>alert(1)</script>',sourceUrl:'https://www.korea.kr/briefing/stateCouncilView.do'}]});
 assert.doesNotMatch(h,/<script>/);assert.match(h,/&lt;script&gt;/);
});

test('thirteen top menus in the approved order, each rendering without fabricated progress',()=>{
 assert.deepEqual(POLICY_TABS.map(t=>t.label),['종합 대시보드','대통령·정부','국회·법령','국가정책','지역정책','국제정책','정책연구','정책제안 스튜디오','지원사업','정책실행','정책평가','에코디정책','마이페이지']);
 for(const t of POLICY_TABS){const h=policyHtml(t.id);assert.match(h,new RegExp('aria-current="page">'+t.label));assert.doesNotMatch(h,/\d+\s*%/,t.id+' must not show percentage progress');}
 assert.match(policyHtml('action'),/확인된 실행과제 0건/);
 assert.match(policyHtml('evaluation'),/평가값을 표시하지 않습니다/);
 assert.match(policyHtml('nope'),/aria-current="page">종합 대시보드/);
});
test('only adapters that actually fetch are labelled automatic; cabinet degrades honestly',()=>{
 assert.deepEqual(POLICY_SOURCES.filter(s=>s.status==='auto_collected').map(s=>s.id),['cabinet']);
 assert.ok(POLICY_SOURCES.filter(s=>s.status==='link_only').every(s=>s.checkedDate===null));
 const live=sourceSummary('source_loaded');assert.equal(live.auto_collected,1);
 const down=sourceSummary('unavailable');assert.equal(down.auto_collected,0);assert.ok(down.rows.find(s=>s.id==='cabinet').degraded);
 assert.equal(live.total,live.auto_collected+live.directory_checked+live.link_only);
});
test('stages separate statement, plan, budget, law, implementation, notice, outcome and EKODI proposal',()=>{
 for(const id of ['announcement','review','plan','budget','legislation','implementation','application','outcome','ekodi_proposal'])assert.ok(POLICY_STAGES.some(s=>s.id===id),id);
 assert.equal(new Set(POLICY_STAGES.map(s=>s.evidence)).size,POLICY_STAGES.length);
 const h=policyHtml('overview');for(const label of ['원출처','발행','수집','검증','상태','정정'])assert.match(h,new RegExp(label));
});
test('search and group filter work server-side and escape the query',()=>{
 const rows=sourceSummary('source_loaded').rows;
 assert.deepEqual(filterSources(rows,{q:'법령'}).map(s=>s.id),['law']);
 assert.ok(filterSources(rows,{group:'지역'}).every(s=>s.group==='지역'));
 const h=policyHtml('overview',{status:'unavailable',items:[]},{q:'"><script>x</script>',group:'bogus'});
 assert.doesNotMatch(h,/<script>x/);assert.match(h,/조건에 맞는 정보원이 없습니다/);
 assert.match(h,/action="\/policy"/);
});
test('pilots and partners point only at EKODI paths and never claim results',()=>{
 for(const p of [...POLICY_PILOTS,...POLICY_PARTNERS])assert.match(p.path,/^\/[a-z]/);
 assert.ok(POLICY_PILOTS.every(p=>p.state==='pilot_preparing'));
 assert.deepEqual(POLICY_PILOTS.map(p=>p.id),['cheonggye-regen','edu','biz']);
 assert.match(policyHtml('overview'),/실행 결과 미확인/);
});
test('status API reports counts, zero verified tasks and no fabricated progress',async()=>{
 const item={kind:'briefing',title:'회의',date:'2026-12-10',url:'https://www.korea.kr/briefing/stateCouncilView.do?newsId=1'};
 const r=await routeEkodiPolicy(req('/policy/api/status'),{},null,{loadCabinet:async()=>({ok:true,fetchedAt:'2026-12-12T00:00:00Z',items:[item]}),now:()=>new Date('2026-12-13T00:00:00Z')});
 const j=await r.json();assert.equal(r.status,200);assert.equal(j.cabinet.status,'source_loaded');assert.equal(j.sources.auto_collected,1);
 assert.equal(j.verifiedExecutionTasks,0);assert.equal(j.progressFabricated,false);assert.equal(j.generatedAt,'2026-12-13T00:00:00.000Z');
 const r2=await routeEkodiPolicy(req('/policy?tab=studio'),{},null,{loadCabinet:async()=>{throw Error('must not load')}});
 assert.match(await r2.text(),/제안서 작업실 열기/);
 assert.match(r2.headers.get('content-security-policy'),/form-action 'self'/);
});
test('public and internal policy are kept apart; no political targeting copy',()=>{
 const h=policyHtml('internal');assert.match(h,/저장구조·권한을 분리/);assert.match(h,/외부 정책의 사실 분석과 구분/);
 for(const t of POLICY_TABS)assert.doesNotMatch(policyHtml(t.id),/지지\s*정당|투표하세요|정치성향 분석/);
});

test('all thirteen panels ship in one page; only the selected one is visible and app.js switches in place',async()=>{
 const h=policyHtml('local');
 assert.equal((h.match(/data-panel="/g)||[]).length,13);assert.doesNotMatch(h,/role="tab(list|panel)?"/);
 assert.match(h,/id="ep-panel-local"[^>]*data-panel="local">/);
 assert.equal((h.match(/data-panel="[a-z]+" hidden>/g)||[]).length,12);
 assert.match(h,/aria-current="page">지역정책/);assert.equal((h.match(/aria-current="page"/g)||[]).length,1);
 assert.match(h,/<script src="\/policy\/app.js" defer><\/script>/);
 const js=await routeEkodiPolicy(req('/policy/app.js'));assert.equal(js.status,200);assert.match(js.headers.get('content-type'),/javascript/);
 const code=await js.text();assert.match(code,/history.pushState/);assert.match(code,/popstate/);assert.match(code,/preventDefault/);assert.match(code,/aria-current/);
 assert.doesNotMatch(code,/innerHTML|eval\(|fetch\(/);
 const css=await (await routeEkodiPolicy(req('/policy/app.css'))).text();
 assert.match(css,/\.ep-tabs\{position:sticky/);assert.match(css,/\.ep-rows li\{display:flex/);assert.doesNotMatch(css,/text-overflow:ellipsis/);
});
