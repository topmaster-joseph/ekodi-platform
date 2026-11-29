import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commonScriptureSnapshot,resolveCommonScripture,handlePublicCommonScripture,registeredCommonScriptureMonths} from '../common-scripture-registry.js';
import {parseScriptureReference} from '../bible-core.js';
import {passageParts} from '../devotional-activities.js';

const LAST={
  '고린도전서':{15:58,16:24},
  '예레미야애가':{1:22,2:22,3:66,4:22,5:22},
  '요한일서':{1:10,2:29,3:24,4:21,5:21},
  '요한이서':{1:13},
  '요한삼서':{1:15},
};
const BOOK_ORDER=['고린도전서','예레미야애가','요한일서','요한이서','요한삼서'];
function parse(p){
  const m=p.match(/^(\S+) (\d+):(\d+)(a|b)?-(?:(\d+):)?(\d+)(a|b)?$/u);assert.ok(m,p);
  return {book:m[1],c1:+m[2],v1:+m[3],h1:m[4]||'',c2:m[5]?+m[5]:+m[2],v2:+m[6],h2:m[7]||''};
}

test('December 2026 common scripture is approved, 31 days, registered',()=>{
  const plan=commonScriptureSnapshot('2026-12');
  assert.equal(plan.id,'ekodi-common-scripture-2026-12');
  assert.equal(plan.status,'approved');
  assert.equal(plan.continuesFrom,'ekodi-common-scripture-2026-11');
  assert.equal(plan.readings.length,31);
  assert.equal(plan.titles.length,31);
  assert.ok(plan.titles.every(t=>typeof t==='string'&&t.length>1));
  assert.deepEqual(registeredCommonScriptureMonths(),['2026-10','2026-11','2026-12']);
  assert.equal(resolveCommonScripture('2026-12-01').passage,'고린도전서 15:23-34');
  assert.equal(resolveCommonScripture('2026-12-06').passage,'예레미야애가 1:1-9a');
  assert.equal(resolveCommonScripture('2026-12-07').passage,'예레미야애가 1:9b-15');
  assert.equal(resolveCommonScripture('2026-12-18').passage,'요한일서 1:1-10');
  assert.equal(resolveCommonScripture('2026-12-25').passage,'요한일서 4:7-13');
  assert.equal(resolveCommonScripture('2026-12-30').passage,'요한이서 1:1-13');
  assert.equal(resolveCommonScripture('2026-12-31').passage,'요한삼서 1:1-15');
  assert.equal(resolveCommonScripture('2026-12-32').found,false);
});

test('December readings are contiguous, continue November 15:22, and end each book at its last verse',()=>{
  assert.equal(commonScriptureSnapshot('2026-11').readings.at(-1).passage,'고린도전서 15:12-22');
  let prev={book:'고린도전서',c:15,v:22,h:''};
  for(const {passage} of commonScriptureSnapshot('2026-12').readings){
    const r=parse(passage);
    assert.ok(r.v2<=LAST[r.book][r.c2],`${passage} beyond chapter end`);
    if(r.book!==prev.book){
      assert.equal(BOOK_ORDER.indexOf(r.book),BOOK_ORDER.indexOf(prev.book)+1,passage);
      assert.equal(prev.v,LAST[prev.book][prev.c],`${prev.book} not finished`);
      assert.equal(prev.c,Math.max(...Object.keys(LAST[prev.book]).map(Number)),`${prev.book} not finished`);
      assert.deepEqual({c:r.c1,v:r.v1},{c:1,v:1},passage);
    }else if(prev.h==='a'){
      assert.deepEqual({c:r.c1,v:r.v1,h:r.h1},{c:prev.c,v:prev.v,h:'b'},passage);
    }else{
      const exp=prev.v===LAST[prev.book][prev.c]?{c:prev.c+1,v:1}:{c:prev.c,v:prev.v+1};
      assert.deepEqual({c:r.c1,v:r.v1},exp,passage);
    }
    prev={book:r.book,c:r.c2,v:r.v2,h:r.h2};
  }
  assert.deepEqual(prev,{book:'요한삼서',c:1,v:15,h:''});
});

test('December Sundays and Saturdays fall on the expected dates',()=>{
  const rs=commonScriptureSnapshot('2026-12').readings;
  const dow=x=>new Date(x.date+'T12:00:00+09:00').getUTCDay();
  assert.deepEqual(rs.filter(x=>dow(x)===0).map(x=>x.day),[6,13,20,27]);
  assert.deepEqual(rs.filter(x=>dow(x)===6).map(x=>x.day),[5,12,19,26]);
  const obs=commonScriptureSnapshot('2026-12').observances.map(o=>o.date);
  assert.ok(obs.includes('2026-12-25'));
});

test('half-verse references (9a/9b) and cross-chapter passages resolve for the Bible reader',()=>{
  assert.deepEqual(parseScriptureReference('예레미야애가 1:1-9a'),{bookId:'LAM',chapter:1,verseStart:1,verseEnd:9});
  assert.deepEqual(parseScriptureReference('예레미야애가 1:9b-15'),{bookId:'LAM',chapter:1,verseStart:9,verseEnd:15});
  assert.deepEqual(parseScriptureReference('요한일서 4:7'),{bookId:'1JN',chapter:4,verseStart:7,verseEnd:7});
  assert.deepEqual(passageParts('요한일서 2:28-3:10'),['요한일서 2:28-999','요한일서 3:1-10']);
  for(const {passage} of commonScriptureSnapshot('2026-12').readings){
    for(const part of passageParts(passage))assert.ok(parseScriptureReference(part),part);
  }
});

test('public API serves December by month and by date',async()=>{
  const res=await handlePublicCommonScripture(new Request('https://ekodi.kr/api/public/scripture/common?month=2026-12'));
  assert.equal(res.status,200);
  assert.equal((await res.json()).readings.length,31);
  const day=await handlePublicCommonScripture(new Request('https://ekodi.kr/api/public/scripture/common?date=2026-12-25'));
  assert.equal((await day.json()).title,'독생자를 세상에 보내신 사랑');
});

test('December registry JSON is valid UTF-8 JSON with the shared schema',()=>{
  const raw=JSON.parse(readFileSync(new URL('../config/common-scripture/2026-12.json',import.meta.url),'utf8'));
  assert.equal(raw.schema,'ekodi.common-scripture.v1');
  assert.equal(raw.timezone,'Asia/Seoul');
});
