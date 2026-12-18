import test from 'node:test';import assert from 'node:assert/strict';import {courses,schedule,lessonText,workbookText,practicePrompts,sessionMode} from '../education/pro/pro.js';import {readFileSync} from 'node:fs';
test('professional education catalog has distinct practical modules',()=>{assert.equal(courses.length,16);assert.equal(new Set(courses.map(c=>c.id)).size,courses.length);for(const c of courses)assert.ok(c.output&&c.exercise)});
test('all course durations reconcile exactly',()=>{for(const m of [60,120,180,360,720,1440])assert.equal(schedule(m).flatMap(s=>s.items).reduce((a,b)=>a+b.minutes,0),m);assert.throws(()=>schedule(123));});
test('draft includes learning outputs and safety',()=>{const s=lessonText(courses[0],'공무원·공공기관','입문',120);for(const x of ['120분','실습','결과물','개인정보','평가'])assert.ok(s.includes(x))});
test('page has explicit draft boundary and no inline scripts',()=>{const s=readFileSync(new URL('../education/pro/index.html',import.meta.url),'utf8');assert.match(s,/자동 게시하지 않습니다/);assert.match(s,/서버에 전송하지 않습니다/);assert.doesNotMatch(s,/<script(?![^>]*src=)[^>]*>/);for(const id of ['designer','instructor','document','growth','inquiry'])assert.ok(s.includes('id="'+id+'"'))});
test('every topic has its own safe example and evaluation rubric',()=>{assert.equal(Object.keys(practicePrompts).length,16);for(const c of courses){const s=workbookText(c,'공무원·공공기관','입문',120);assert.ok(s.includes(practicePrompts[c.id][0]));assert.ok(s.includes('강사 평가'));assert.ok(s.includes(c.output));}});

test('landing panels start closed; authenticated and public CTAs are separate',()=>{
 const s=readFileSync(new URL('../education/pro/index.html',import.meta.url),'utf8');
 for(const id of ['institution','designer','instructor','growth','inquiry'])assert.match(s,new RegExp('<section id="'+id+'" role="tabpanel"[^>]* hidden>'));
 assert.match(s,/data-role-view="public" hidden>교육·출강 요청/);
 assert.match(s,/data-role-view="instructor" hidden>받은 교육·출강 요청/);
 assert.equal(sessionMode({instructor:true}),'instructor');
 assert.equal(sessionMode({instructor:false}),'public');
 for(const v of [null,{}, {instructor:"true"}, {role:"super_admin"}])assert.equal(sessionMode(v),'unknown');
});
