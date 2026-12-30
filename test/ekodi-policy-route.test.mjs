import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyTopic,agendaKind,lawName,projectContents,topicCounts,loadContents,loadContentsCached,readContentsSnapshot,resetPolicySnapshotForTest,CONTENTS_SNAPSHOT_SCHEMA,POLICY_TOPICS,POLICY_SOURCES,POLICY_EXAMPLE,POLICY_TABS,POLICY_STAGES,POLICY_PILOTS,POLICY_PARTNERS,projectCabinet,routeEkodiPolicy,isEkodiPolicyPath,policyHtml,sourceSummary,filterSources} from '../ekodi-policy-route.js';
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

test('approved top menus (plus 정책 내용) in order, each rendering without fabricated progress',()=>{
 assert.deepEqual(POLICY_TABS.map(t=>t.label),['종합 대시보드','정책 내용','대통령·정부','국회·법령','국가정책','지역정책','국제정책','정책연구','정책제안 스튜디오','지원사업','정책실행','정책평가','에코디정책','마이페이지']);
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
 assert.equal((h.match(/data-panel="/g)||[]).length,POLICY_TABS.length);assert.doesNotMatch(h,/role="tab(list|panel)?"/);
 assert.match(h,/id="ep-panel-local"[^>]*data-panel="local">/);
 assert.equal((h.match(/data-panel="[a-z_]+" hidden>/g)||[]).length,POLICY_TABS.length-1);
 assert.match(h,/aria-current="page">지역정책/);assert.equal((h.match(/aria-current="page"/g)||[]).length,1);
 assert.match(h,/<script src="\/policy\/app.js" defer><\/script>/);
 const js=await routeEkodiPolicy(req('/policy/app.js'));assert.equal(js.status,200);assert.match(js.headers.get('content-type'),/javascript/);
 const code=await js.text();assert.match(code,/history.pushState/);assert.match(code,/popstate/);assert.match(code,/preventDefault/);assert.match(code,/aria-current/);
 assert.doesNotMatch(code,/innerHTML|eval\(|fetch\(/);
 const css=await (await routeEkodiPolicy(req('/policy/app.css'))).text();
 assert.match(css,/\.ep-tabs\{position:sticky/);assert.match(css,/\.ep-rows li\{display:flex/);assert.doesNotMatch(css,/text-overflow:ellipsis/);
});

const DETAIL={ok:true,id:'148977478',url:'https://www.korea.kr/briefing/stateCouncilView.do?newsId=148977478',fetchedAt:'2026-12-13T06:24:36.600Z',title:'제52회 국무회의 브리핑',date:'2026-12-08',
 summary:'대통령 주재로 오늘(12.8) 제52회 국무회의를 개최하였습니다. △법률안 1건을 심의·의결 하였습니다. 또한, △촉법소년 연령 하향 논의 경과 및 추진방안(법무부), △벤처투자 활성화를 위한 모태펀드 성과확산 방안(중기부), △그냥드림 1주년 추진성과 보고(복지부)에 대한 부처보고를 진행하였습니다.',
 reports:[{title:'그냥드림 1주년 추진성과 보고',ministry:'복지부'}],
 agenda:['선박의 입항 및 출항 등에 관한 법률 일부개정법률안','전기사업법 시행령 일부개정령안\u2024분산에너지 활성화 특별법 시행령 일부개정령안','농지법 시행령 일부개정령안','국군부대의 소말리아 아덴만 해역 파견연장 동의안','분류 규칙에 없는 시험 안건']};
test('policy contents: each agenda item is classified by field and kind with its official source and law lookup',()=>{
 assert.equal(classifyTopic('벤처투자 활성화를 위한 모태펀드 성과확산 방안'),'sme');
 assert.equal(classifyTopic('전기사업법 시행령 일부개정령안'),'energy');
 assert.equal(classifyTopic('알 수 없는 제목'),'etc');
 assert.equal(agendaKind('어느 법 시행규칙 일부개정령안'),'대통령령안');assert.equal(agendaKind('총리 소관 총리령안'),'총리령안');assert.equal(agendaKind('어떤 법률 공포안'),'법률공포안');
 assert.equal(lawName('민주유공자 예우에 관한 법률 공포안'),'민주유공자 예우에 관한 법률');
 assert.equal(lawName('풍수해·지진재해보험법 일부개정법률안'),'풍수해·지진재해보험법');
 assert.equal(lawName('전기사업법 시행령 일부개정령안\u2024분산에너지'),'전기사업법 시행령');
 const items=projectContents([DETAIL,{ok:false},{...DETAIL,url:'https://evil.example/x'}]);
 assert.deepEqual(items.filter(x=>x.kind==='부처보고').map(x=>x.ministry),['법무부','중기부','복지부']);
 assert.equal(items.length,8);
 for(const it of items){assert.equal(it.sourceUrl,DETAIL.url);assert.equal(it.publishedDate,'2026-12-08');assert.equal(it.verification,'official_source_auto');assert.equal(it.actualImplementationVerified,false);assert.ok(POLICY_TOPICS.some(t=>t.id===it.topic)||it.topic==='etc')}
 assert.match(items.find(x=>x.kind==='법률안').lawSearchUrl,/^https:\/\/www\.law\.go\.kr\/LSW\/lsSc\.do\?menuId=1&query=/);
 assert.equal(items.find(x=>x.kind==='부처보고').lawSearchUrl,null);
 assert.equal(items.find(x=>/파견/.test(x.title)).topic,'foreign');
 assert.ok(topicCounts(items).some(c=>c.id==='etc'&&c.label==='기타·확인필요'));
});
test('policy contents tab renders rows with source links, filters by topic, and keeps the agency/source structure',async()=>{
 const listRaw={ok:true,fetchedAt:'2026-12-13T00:00:00Z',items:[{kind:'briefing',id:'148977478',detail:true,title:'제52회 국무회의 브리핑',date:'2026-12-08',url:DETAIL.url}]};
 const r=await routeEkodiPolicy(req('/policy?tab=contents&topic=energy'),{},null,{loadCabinet:async()=>listRaw,loadItem:async()=>DETAIL});
 const h=await r.text();
 assert.match(h,/aria-current="page">정책 내용/);
 assert.match(h,/data-topic-filter="energy" aria-current="true">에너지·환경·기후 1/);
 assert.match(h,/<li data-topic="energy">/);assert.match(h,/<li data-topic="land" hidden>/);
 assert.match(h,/href="https:\/\/www\.korea\.kr\/briefing\/stateCouncilView\.do\?newsId=148977478"/);
 assert.match(h,/정책 내용 한눈에/);assert.match(h,/id="ep-panel-government"/);assert.match(h,/정책정보원/);
 const api=await routeEkodiPolicy(req('/policy/api/contents'),{},null,{loadCabinet:async()=>listRaw,loadItem:async()=>DETAIL});
 const j=await api.json();assert.equal(api.status,200);assert.equal(j.status,'source_loaded');assert.equal(j.items.length,8);assert.equal(j.classification,'keyword_rule_on_agenda_title');
 const down=await routeEkodiPolicy(req('/policy/api/contents'),{},null,{loadCabinet:async()=>{throw Error('x')}});assert.equal(down.status,503);
});
test('slow agenda loads never block the page past the budget',async()=>{
 const listRaw={items:[{kind:'briefing',id:'148977478'},{kind:'briefing',id:'148976917'}]};
 const t0=Date.now();
 const c=await loadContents(listRaw,{loadItem:async id=>id==='148977478'?DETAIL:new Promise(()=>{}),budgetMs:50});
 assert.ok(Date.now()-t0<1000);assert.equal(c.status,'partial');assert.equal(c.rounds,1);assert.ok(c.items.length>0);
 const none=await loadContents({items:[]});assert.equal(none.status,'unavailable');
});

function memCache(){const m=new Map();return {m,async match(k){const v=m.get(k);return v?new Response(v):undefined},async put(k,r){m.set(k,await r.text())}}}
test('complete contents are snapshotted; same rounds are served without reloading korea.kr',async()=>{
 const raw={items:[{kind:'briefing',id:'148977478'}]};const cache=memCache();let calls=0;let clock=1_000_000;
 const loadItem=async()=>{calls++;return DETAIL};
 const a=await loadContentsCached(raw,{cache,loadItem,now:()=>clock});assert.equal(a.cache,'miss');assert.equal(a.status,'source_loaded');assert.equal(calls,1);
 clock+=60_000;const b=await loadContentsCached(raw,{cache,loadItem,now:()=>clock});assert.equal(b.cache,'hit');assert.equal(calls,1);assert.equal(b.items.length,a.items.length);
 clock+=31*60_000;const c=await loadContentsCached(raw,{cache,loadItem,now:()=>clock});assert.equal(c.cache,'miss');assert.equal(calls,2);
});
test('an incomplete fresh load never replaces the last complete list, and says so',async()=>{
 const cache=memCache();let clock=5_000_000;
 const raw1={items:[{kind:'briefing',id:'148977478'},{kind:'briefing',id:'148976917'}]};
 await loadContentsCached(raw1,{cache,loadItem:async()=>DETAIL,now:()=>clock});
 const raw2={items:[{kind:'briefing',id:'148978000'},...raw1.items]};clock+=10_000;
 const r=await loadContentsCached(raw2,{cache,budgetMs:30,now:()=>clock,loadItem:async id=>id==='148978000'?new Promise(()=>{}):null});
 assert.equal(r.cache,'last_complete');assert.equal(r.stale,true);assert.equal(r.status,'source_loaded');assert.equal(r.freshAttempt.status,'unavailable');
 const h=policyHtml('contents',{status:'unavailable',items:[]},{contents:r});assert.match(h,/새 회차 수집 지연, 마지막 완전 수집 1970-01-01 01:23 UTC/);
 const empty=await loadContentsCached(raw2,{cache:memCache(),budgetMs:30,loadItem:async()=>null});assert.equal(empty.cache,'none');assert.equal(empty.status,'unavailable');
 const broken={async match(){throw Error('x')},async put(){throw Error('y')}};
 const ok=await loadContentsCached(raw1,{cache:broken,loadItem:async()=>DETAIL});assert.equal(ok.status,'source_loaded');
});

const SNAP=(over={})=>({schema:CONTENTS_SNAPSHOT_SCHEMA,generatedAt:'2026-12-14T20:47:30.000Z',ids:['148977478'],rounds:1,status:'source_loaded',items:projectContents([DETAIL]).map((it,i)=>i===3?{...it,law:{name:'선박입출항법',effectiveDate:'2026-06-01',detailUrl:'https://www.law.go.kr/%EB%B2%95%EB%A0%B9/x'}}:it),lawApi:{status:'ok',matched:1,looked:3},...over});
test('scheduled R2 snapshot is served when it covers the current rounds, with its time and law facts',async()=>{
 const raw={items:[{kind:'briefing',id:'148977478'}]};let loads=0;
 const r=await loadContentsCached(raw,{snapshot:SNAP(),cache:memCache(),loadItem:async()=>{loads++;return DETAIL}});
 assert.equal(r.cache,'snapshot');assert.equal(loads,0);assert.equal(r.status,'source_loaded');
 const h=policyHtml('contents',{status:'unavailable',items:[]},{contents:r});
 assert.match(h,/정기 수집 2026-12-14 20:47 UTC/);assert.match(h,/>현행법령<\/a> <small title=\"[^\"]*개정안 시행일 아님[^\"]*\">현행 시행 2026-06-01<\/small>/);
 const newer={items:[{kind:'briefing',id:'148978000'},{kind:'briefing',id:'148977478'}]};
 const live=await loadContentsCached(newer,{snapshot:SNAP(),cache:memCache(),loadItem:async()=>DETAIL});assert.equal(live.cache,'miss');
 const slow=await loadContentsCached(newer,{snapshot:SNAP(),cache:memCache(),budgetMs:20,loadItem:async()=>new Promise(()=>{})});
 assert.equal(slow.cache,'last_complete');assert.equal(slow.stale,true);assert.equal(slow.items.length,SNAP().items.length);
});
test('only a valid, complete, recent snapshot is trusted from R2',async()=>{
 const env=v=>({TREND_SNAPSHOTS:{async get(k){assert.equal(k,'policy/contents-snapshot.json');return v===undefined?null:{json:async()=>v}}}});
 const now=Date.parse('2026-12-15T00:00:00Z');
 resetPolicySnapshotForTest();assert.equal((await readContentsSnapshot(env(SNAP()),now)).rounds,1);
 resetPolicySnapshotForTest();assert.equal(await readContentsSnapshot(env(SNAP({status:'partial'})),now),null);
 resetPolicySnapshotForTest();assert.equal(await readContentsSnapshot(env(SNAP({schema:'x'})),now),null);
 resetPolicySnapshotForTest();assert.equal(await readContentsSnapshot(env(SNAP({generatedAt:'2026-12-10T00:00:00Z'})),now),null);
 resetPolicySnapshotForTest();assert.equal(await readContentsSnapshot({},now),null);
 resetPolicySnapshotForTest();
});
