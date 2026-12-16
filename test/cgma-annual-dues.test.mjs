import test from 'node:test';
import assert from 'node:assert/strict';
import {annualDuesYear,parseAnnualDues,gradeForDues,rosterDuesGrade} from '../cgma-annual-dues.mjs';
const source=[
 ['상인회 정회원 현황(회비납부순)'],[],
 ['연번','일자','상호','이름','금액','비고(특이사항)'],
 [null,'26.12.16','(소계)','2','60,000'],
 ['1','25.12.26','점포 A','회원 A','60,000'],
 ['2','26.12.16','점포 B','회원 A',null,'납부 미확인'],
 ['3']
];
test('a payment for one shop cannot confer regular membership on a separately registered shop',()=>{
 const d=parseAnnualDues(source,2026);
 assert.equal(gradeForDues(d,{store:'점포 A',name:'회원 A'}),'regular');
 assert.equal(gradeForDues(d,{store:'점포 B',name:'회원 A'}),'associate');
 assert.equal(gradeForDues(d,{store:'점포 C',name:'회원 A'}),'associate');
 assert.equal(rosterDuesGrade(d,{store:'점포 A',name:'회원 A',status:'active'}),'regular');
 assert.equal(rosterDuesGrade(d,{store:'점포 A',name:'회원 A',status:''}),'review_required');
});
test('incomplete or corrupt source cannot trigger mass conversion',()=>{
 assert.throws(()=>parseAnnualDues(source.slice(0,4),2026));
 const bad=structuredClone(source);bad[3][4]='120,000';assert.throws(()=>parseAnnualDues(bad,2026));
 assert.equal(gradeForDues(null,{store:'점포 A',name:'회원 A'}),'review_required');
});
test('current dues year uses Seoul calendar boundary',()=>{
 assert.equal(annualDuesYear(Date.parse('2026-12-31T14:59:59Z')),2026);
 assert.equal(annualDuesYear(Date.parse('2026-12-31T15:00:00Z')),2027);
});
