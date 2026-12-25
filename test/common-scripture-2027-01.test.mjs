import test from 'node:test';
import assert from 'node:assert/strict';
import {commonScriptureSnapshot,resolveCommonScripture,handlePublicCommonScripture,registeredCommonScriptureMonths} from '../common-scripture-registry.js';
import {parseScriptureReference} from '../bible-core.js';

const LAST={1:53,2:46,3:28,4:34,5:18,6:38,7:51,8:66};

test('January 2027 common scripture is approved, 31 days, registered',()=>{
  const plan=commonScriptureSnapshot('2027-01');
  assert.equal(plan.status,'approved');
  assert.equal(plan.continuesFrom,'ekodi-common-scripture-2026-12');
  assert.equal(plan.readings.length,31);
  assert.equal(plan.titles.length,31);
  assert.ok(plan.titles.every(t=>typeof t==='string'&&t.length>1));
  assert.deepEqual(registeredCommonScriptureMonths(),['2026-10','2026-11','2026-12','2027-01']);
  assert.equal(resolveCommonScripture('2027-01-03').passage,'열왕기상 1:22-31');
  assert.equal(resolveCommonScripture('2027-01-31').passage,'열왕기상 8:62-66');
});

test('January readings cover 1 Kings 1-8 without a gap; only 1:31 repeats, as the pastor scheduled',()=>{
  let c=1,v=0;const repeats=[];
  for(const {passage} of commonScriptureSnapshot('2027-01').readings){
    const m=passage.match(/^열왕기상 (\d+):(\d+)-(\d+)$/);assert.ok(m,passage);
    const [ch,from,to]=m.slice(1).map(Number);
    if(v===LAST[c]){c+=1;v=0;}
    assert.equal(ch,c,passage);
    if(from===v)repeats.push(`${ch}:${from}`);else assert.equal(from,v+1,passage);
    assert.ok(to>from&&to<=LAST[ch],passage);
    v=to;
    assert.deepEqual(parseScriptureReference(passage),{bookId:'1KI',chapter:ch,verseStart:from,verseEnd:to});
  }
  assert.deepEqual([c,v],[8,66]);
  assert.deepEqual(repeats,['1:31']);
});

test('January Sundays carry a Sunday name and the public API serves the month',async()=>{
  const plan=commonScriptureSnapshot('2027-01');
  const sundays=plan.readings.map(r=>r.date).filter(d=>new Date(d+'T00:00:00Z').getUTCDay()===0);
  assert.deepEqual(sundays,['2027-01-03','2027-01-10','2027-01-17','2027-01-24','2027-01-31']);
  for(const d of sundays)assert.match(plan.observances.find(o=>o.date===d)?.nameKo||'',/주일$/);
  const res=await handlePublicCommonScripture(new Request('https://ekodi.kr/api/public/scripture/common?date=2027-01-03'));
  assert.equal(res.status,200);
});
