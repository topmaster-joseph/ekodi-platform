import test from 'node:test';
import assert from 'node:assert/strict';
import {christmasPublicScheduleItems} from '../site-board-control.js';
const row=(activity_key,starts_at,title='성탄행사')=>({activity_key,starts_at,title,venue:'에코디교회',summary:'private-marker',person_id:'private-id',remaining:3});
test('one public Christmas schedule projection includes all 16 sessions and excludes cooperation',()=>{
 const rows=[row('261225-christmas-worship','2026-12-25T11:00:00+09:00'),row('261225-christmas-open-table','2026-12-25T15:00:00+09:00'),row('261225-christmas-cooperation','2026-12-25T15:00:00+09:00')];
 for(let d=18;d<=24;d++)for(const [slot,time] of [['am','10:00'],['pm','14:00']])rows.push(row('2612'+d+'-christmas-outreach-'+slot,'2026-12-'+d+'T'+time+':00+09:00'));
 const items=christmasPublicScheduleItems({ok:true,activities:[...rows,rows[0]]},'2026-12-01');
 assert.equal(items.length,16);assert.equal(new Set(items.map(i=>i.id)).size,16);
 assert.equal(items[0].date,'2026-12-18');assert.equal(items[0].time,'10:00');assert.equal(items[1].time,'14:00');
 assert.equal(items.at(-2).time,'11:00');assert.equal(items.at(-1).time,'15:00');
 assert.ok(items.every(i=>i.kind==='christmas-activity'));
 const worship=items.find(i=>i.id==='261225-christmas-worship'),meal=items.find(i=>i.id==='261225-christmas-open-table');
 assert.deepEqual([worship.source,worship.sourceLabel,worship.title,worship.url],['ekodichurch','에코디교회','2026 성탄축하예배 (언약교회 연합)','/ekodimission/christmas/2026#event-guide']);
 assert.deepEqual([meal.source,meal.title,meal.url],['ekodimission','성탄 축하모임 · 기념식사','/ekodimission/christmas/2026']);
 assert.ok(items.filter(i=>/outreach/.test(i.id)).every(i=>i.source==='ekodimission'&&i.url==='/ekodimission/christmas/2026'));
 assert.doesNotMatch(JSON.stringify(items),/private-marker|private-id|remaining|cooperation/);
});
test('projection fails closed, excludes past and foreign activity keys',()=>{
 assert.deepEqual(christmasPublicScheduleItems(null,'2026-12-01'),[]);
 assert.deepEqual(christmasPublicScheduleItems({ok:false,activities:[row('261225-christmas-worship','2026-12-25T11:00:00+09:00')]},'2026-12-01'),[]);
 assert.deepEqual(christmasPublicScheduleItems({ok:true,activities:[row('261218-christmas-outreach-am','2026-12-18T10:00:00+09:00'),row('other','2026-12-25T11:00:00+09:00')]},'2026-12-25'),[]);
});
