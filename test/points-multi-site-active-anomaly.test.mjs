import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('multi-site activity-time anomaly is detection-only and labelled for super admins',()=>{
  const sql=read('supabase/migrations/20261208120000_ekodi_points_multi_site_active_anomaly.sql');
  assert.match(sql,/'multi_site_active'\)\);/);
  assert.match(sql,/l\.rule_id='active' and l\.created_at>=v_today/);
  assert.match(sql,/having count\(distinct l\.site_id\)>=4/);
  assert.match(sql,/'multi_site_active:'\|\|r\.user_id::text\|\|':'\|\|v_day/);
  for(const k of ['cap_streak','referral_cluster','claim_rejections','ledger_drift','audit_chain'])assert.match(sql,new RegExp(`flag_anomaly\\('${k}'`));
  assert.doesNotMatch(sql,/insert into public\.ekodi_point_ledger|update public\.ekodi_point_wallets/);
  assert.match(read('points-governance-admin.js'),/multi_site_active:'하루 여러 사이트 활동시간 적립'/);
});
