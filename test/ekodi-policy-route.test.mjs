import test from 'node:test';
import assert from 'node:assert/strict';
import {POLICY_SOURCES,POLICY_EXAMPLE,projectCabinet,routeEkodiPolicy,isEkodiPolicyPath,policyHtml} from '../ekodi-policy-route.js';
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
 const page=await r.text();assert.match(page,/정부 공식 홈페이지가 아닙니다/);assert.match(page,/수집 상태 확인 필요/);
 assert.match(page,/aria-current="page"/);assert.match(page,/QqhKk7GjR00/);
 const css=await routeEkodiPolicy(req('/policy/app.css'));assert.match(await css.text(),/flex-wrap:wrap/);
 const sources=await routeEkodiPolicy(req('/policy/api/sources'));assert.equal((await sources.json()).automaticCollection,false);
 assert.equal((await routeEkodiPolicy(req('/policy','POST'))).status,405);
 assert.equal((await routeEkodiPolicy(req('/policy/admin'))).status,404);
 const h=await routeEkodiPolicy(req('/policy/','HEAD'));assert.equal(await h.text(),'');
 const api=await routeEkodiPolicy(req('/policy/api/cabinet'),{},null,{loadCabinet:async()=>{throw Error('offline')}});assert.equal(api.status,503);
 assert.match(policyHtml('internal'),/권한을 확인한 후/);
});
test('malicious briefing text is escaped',()=>{
 const h=policyHtml('government',{status:'delayed',items:[{title:'<script>alert(1)</script>',sourceUrl:'https://www.korea.kr/briefing/stateCouncilView.do'}]});
 assert.doesNotMatch(h,/<script>/);assert.match(h,/&lt;script&gt;/);
});
