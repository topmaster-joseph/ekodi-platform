import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('../supabase/migrations/20261201113000_mission_christmas_2026_draft_activities.sql',import.meta.url),'utf8');
const seed=JSON.parse(sql.split('$seed$')[1]);
const byKind=k=>seed.filter(r=>r.metadata.session_kind===k);
test('Christmas seed uses the existing tenant-owned Activity ledger, closed by default',()=>{
  assert.match(sql,/select id into strict mission_tenant from public\.tenants where slug='ekodimission'/);
  assert.match(sql,/insert into public\.activities/);
  assert.match(sql,/'draft', 'private', false/);
  assert.match(sql,/on conflict \(workspace_tenant_id, activity_key\) do nothing/);
  assert.doesNotMatch(sql,/create table|insert into public\.activity_participations|update public\.activities|delete from/i);
  assert.match(sql,/CHRISTMAS_ACTIVITY_KEY_COLLISION/);
});
test('16 unique activities; worship starts at 11 without an invented end; table is free with 50 places',()=>{
  assert.equal(seed.length,16);
  assert.equal(new Set(seed.map(r=>r.activity_key)).size,16);
  const [w]=byKind('worship');const [t]=byKind('open_table');
  assert.equal(byKind('worship').length,1);assert.equal(byKind('open_table').length,1);
  assert.equal(w.starts_at,'2026-12-25T11:00:00+09:00');assert.equal(w.ends_at,null);assert.equal(w.venue,'에코디교회');
  assert.equal(t.starts_at,'2026-12-25T15:00:00+09:00');assert.equal(t.ends_at,'2026-12-25T17:00:00+09:00');
  assert.equal(t.capacity,50);assert.equal(t.metadata.venue_tentative,true);
  assert.match(t.venue,/변동 가능/);assert.match(t.summary,/기관, 단체/);
  assert.ok(seed.every(r=>r.metadata.fee_krw===0 && r.metadata.series_key==='2026-christmas'));
});
test('14 outreach sessions with independent five-person caps, exact KST time and two-person safety minimum',()=>{
  const slots=byKind('outreach');assert.equal(slots.length,14);
  for(let day=18;day<=24;day++){
    const daily=slots.filter(r=>r.starts_at.startsWith('2026-12-'+day+'T'));
    assert.equal(daily.length,2);
    assert.deepEqual(daily.map(r=>[r.starts_at.slice(11,16),r.ends_at.slice(11,16)]),[['10:00','12:00'],['14:00','16:00']]);
    assert.ok(daily.every(r=>r.capacity===5&&r.metadata.minimum_team_size===2&&r.metadata.venue_tentative));
  }
  assert.equal(slots.reduce((n,r)=>n+r.capacity,0),70);
});
