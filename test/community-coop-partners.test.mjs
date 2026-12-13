import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {execFileSync} from 'node:child_process';
import {renderCooperationPage} from '../christmas-2026-cooperation-hub.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const MIG='supabase/migrations/20261213120000_community_coop_partners.sql';
const sql=read(MIG);
test('partner tables are private, RLS-on and reachable only through checked functions',()=>{
 assert.match(sql,/create table if not exists private\.community_coop_partners/);
 assert.match(sql,/alter table private\.community_coop_partners enable row level security/);
 assert.match(sql,/revoke all on private\.community_coop_partners from public,anon,authenticated/);
 assert.match(sql,/revoke all on private\.community_coop_partner_events from public,anon,authenticated/);
 for(const fn of ['community_coop_admin_partners','community_coop_admin_save_partner']){
  const body=sql.slice(sql.indexOf('function public.'+fn+'('));
  assert.match(body.slice(0,900),/activity_is_workspace_operator\(tenant\) is not true then raise exception 'COOP_ADMIN_FORBIDDEN'/,fn+' fails closed');
  assert.match(sql,new RegExp('grant execute on function public\\.'+fn+'\\([^)]*\\) to authenticated;'));
  assert.doesNotMatch(sql,new RegExp('grant execute on function public\\.'+fn+'\\([^)]*\\) to anon'));
 }
 assert.match(sql,/grant execute on function public\.community_coop_public_partners\(text\) to anon,authenticated/);
});
test('public list = confirmed/active/completed AND consented, without internal notes',()=>{
 const pub=sql.slice(sql.indexOf('function public.community_coop_public_partners'),sql.indexOf('revoke all on function public.community_coop_public_partners'));
 assert.match(pub,/p\.public_consent and p\.status in \('confirmed','active','completed'\)/);
 assert.doesNotMatch(pub,/internal_note|consent_recorded_at|source/);
});
test('nine cooperation statuses and audited saves',()=>{
 for(const s of ['candidate','invite_ready','invited','negotiating','confirmed','active','completed','on_hold','cancelled'])assert.ok(sql.includes("'"+s+"'"),s);
 assert.match(sql,/insert into private\.community_coop_partner_events/);
 assert.match(sql,/consent_recorded_at=case when coalesce\(p_public_consent,false\) and not old\.public_consent then now\(\)/);
});
test('seeded plan candidates stay internal',()=>{
 const seed=sql.slice(sql.indexOf('-- Internal candidate list'));
 for(const n of ['청계제일교회','청계중앙교회','엘림전원교회','글로벌교회','빈들에세운교회','전원교회','도림교회','신성교회'])assert.ok(seed.includes("'"+n+"'"));
 assert.match(seed,/insert into private\.community_coop_partners\(workspace_tenant_id,program_key,org_name,org_type,area,source\)/,'no status/consent columns: defaults candidate + false');
 assert.match(seed,/on conflict \(workspace_tenant_id,program_key,org_name\) do nothing/);
});
test('deploy chain pins the reviewed migration blob in script and workflow',()=>{
 const blob=execFileSync('git',['hash-object',MIG]).toString().trim();
 assert.ok(read('scripts/deploy-community-coop-partners-schema.sh').includes("= '"+blob+"'"));
 const wf=read('.github/workflows/deploy-community-coop-partners-schema.yml');
 assert.ok(wf.includes("'"+blob+"'"));assert.ok(wf.includes('environment: production'));assert.ok(wf.includes('--release'));
 assert.ok(wf.indexOf('lxcxwbdwwojjkgybbqii')<wf.indexOf('renzehysxirjilvdxacv'),'dev before prod');
});
test('mission gateway allows only the two admin partner RPCs; hub fetches the public list',()=>{
 const w=read('space-worker.js');
 assert.ok(w.includes("'ekodi_points_operator_award_attendance','community_coop_admin_partners','community_coop_admin_save_partner']);"));
 assert.ok(w.includes("missionSupabaseRpc(env,'community_coop_public_partners',{p_program_key:'christmas-2026'})"));
 const a=read('workspace-admin-page.js');
 assert.ok(a.includes("activityRpc('community_coop_admin_partners'"));assert.ok(a.includes("activityRpc('community_coop_admin_save_partner'"));
});
test('hub renders only what the server returned, escaped; absent list renders nothing',()=>{
 const none=renderCooperationPage({activities:[]},{});assert.ok(!none.includes('data-coop-partners'));
 const empty=renderCooperationPage({activities:[]},{partners:[]});assert.ok(empty.includes('data-coop-partners="0"'));assert.ok(empty.includes('첫 번째 동역자'));
 const html=renderCooperationPage({activities:[]},{partners:[{name:'<b>교회</b>',type:'church',area:'청계면',note:'성탄 찬양'}]});
 assert.ok(html.includes('&lt;b&gt;교회&lt;/b&gt;'));assert.ok(html.includes('교회 · 청계면'));assert.ok(html.includes('data-coop-partners="1"'));
});
