import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isMnuBizYeosuPath,renderMnuBizYeosuPage,mnubizYeosuNews,YEOSU_BASE,YEOSU_RSVP} from '../mnubiz-yeosu-page.js';
import {renderMnuBizPublicPage} from '../mnubiz-public-page.js';
import {normalizeResponse} from '../space/mnubiz/seminars/yeosu-2027/client.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('canonical routes and published homepage registration',async()=>{
 for(const p of [YEOSU_BASE,YEOSU_BASE+'/',YEOSU_RSVP,YEOSU_RSVP+'/'])assert.ok(isMnuBizYeosuPath(p));
 for(const p of ['/mnubiz/seminars/yeosu-2027/other','/cgma/seminars/yeosu-2027',YEOSU_BASE+'/client.js'])assert.equal(isMnuBizYeosuPath(p),false);
 const html=await renderMnuBizPublicPage().text();assert.ok(html.includes(mnubizYeosuNews()));assert.ok(html.includes(YEOSU_RSVP));assert.ok(html.includes('/mnubiz/seminars/suncheon-2026'));
 const page=await renderMnuBizYeosuPage(YEOSU_BASE).text();for(const value of ['2027. 1. 7.(목)~9.(토)','소노캄 여수','블루이코노미 산업 활성화','12월 24일(목)',YEOSU_RSVP])assert.ok(page.includes(value),value);
 assert.doesNotMatch(page,/1인|예산|3,390,400/);
});
test('RSVP initial state is private, no roster in HTML, login returns to page',async()=>{
 const res=renderMnuBizYeosuPage(YEOSU_RSVP);const html=await res.text();
 assert.equal(res.headers.get('cache-control'),'no-store');assert.equal(res.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
 assert.match(html,/id="rsvp-form" hidden/);assert.match(html,/id="rsvp-admin" hidden/);
 const js=await read('space/mnubiz/seminars/yeosu-2027/client.js');
 assert.match(js,/getUser\(\)/);assert.match(js,/return_to/);assert.match(js,/mnubiz_alumni_me/);
 assert.match(js,/mnubiz_yeosu_rsvp_save/);assert.doesNotMatch(js,/service_role|secret_key|localStorage/);
 assert.match(js,/\.textContent=v/);
});
test('choices and date bitmasks validation',()=>{
 assert.deepEqual(normalizeResponse('full',[]),{choice:'full',mask:7});
 assert.deepEqual(normalizeResponse('declined',[1]),{choice:'declined',mask:0});
 assert.deepEqual(normalizeResponse('partial',[1,4,1]),{choice:'partial',mask:5});
 for(const args of [['partial',[]],['partial',[8]],['unknown',[1]],['partial',['1']]])assert.throws(()=>normalizeResponse(...args));
});
test('schema is event-scoped, private, deduplicated, deadline and officer protected',async()=>{
 const sql=await read('supabase/migrations/20261221140000_mnubiz_yeosu_rsvp.sql');
 for(const pattern of [/primary key \(event_key,member_id\)/,/enable row level security/,/revoke all on table public\.mnubiz_event_rsvp from public,anon,authenticated,service_role/,/user_id=uid and not is_system/,/RSVP_CLOSED/,/2026-12-25 00:00:00\+09/,/on conflict\(event_key,member_id\) do update/,/not public\.mnubiz_alumni_is_officer\(\)/,/where not m\.is_system/])assert.match(sql,pattern);
 const worker=await read('space-worker.js');assert.match(worker,/isMnuBizYeosuPath\(url.pathname\)/);assert.match(worker,/YEOSU_BASE\+'\/client.js'/);
 const lane=await read('scripts/deploy-mnubiz-alumni-members-schema.sh');assert.match(lane,/git hash-object supabase\/migrations\/20261221140000_mnubiz_yeosu_rsvp.sql/);
 const post=await read('scripts/sql/mnubiz-alumni-members-postflight.sql');assert.match(post,/'rsvp_direct_access_closed'/);
});

test('final plan dates, hosts and full timetable are consistent on both public and RSVP pages',async()=>{
 for(const path of [YEOSU_BASE,YEOSU_RSVP]){
  const html=await renderMnuBizYeosuPage(path).text();
  for(const v of ['<b>주관</b> 국립목포대학교 경영학과','<b>주최</b> 글로컬대학추진단','12월 21일 최종 계획','19:40~20:30','12:00~13:30','17:40~','08:00~09:30','12:00~12:50','12:50~'])assert.ok(html.includes(v),v);
  assert.doesNotMatch(html,/3,987,400|2,167,400|1,080,000|440,000|300,000/);
 }
 assert.match(mnubizYeosuNews(),/최종 계획/);
});
