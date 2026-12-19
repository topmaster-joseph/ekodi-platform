import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261220010000_church_member_self_link.sql');
const fn=name=>sql.slice(sql.indexOf('function '+name),sql.indexOf('$$;',sql.indexOf('function '+name)));

test('CHURCH-MEMBER-LINK-001: self link needs name, phone and the verified account email, then links at once',()=>{
  const link=fn('public.church_member_self_link');
  assert.match(link,/raise exception 'name_required'/);
  assert.match(link,/raise exception 'phone_required'/);
  assert.match(link,/v_email is null then raise exception 'identity_required'/);
  assert.match(link,/auth_user_id is null and lower\(email\)=v_email/,'claims only an unlinked roster card with the same verified email');
  assert.match(link,/'newcomer'/,'otherwise registers as 새가족');
  assert.doesNotMatch(link,/church_office=|\bstatus=v_|registry_note=|joined_on=nullif/,'staff-only fields are never self-edited');
});

test('staff merge moves every record by foreign key and delete refuses cards with records',()=>{
  assert.match(fn('public.church_registry_merge'),/confrelid='church_private\.members'::regclass/);
  assert.match(fn('public.church_registry_merge'),/merge_two_accounts/);
  assert.match(fn('public.church_registry_delete'),/raise exception 'member_has_records'/);
});

test('worship committee roster is service-role only and picks from the member roster',()=>{
  assert.match(sql,/member_id uuid references church_private\.members\(id\) on delete set null/);
  assert.match(sql,/unique \(tenant_id, service_date, role\)/);
  assert.match(sql,/alter table church_private\.worship_committee enable row level security/);
  for(const sig of ['church_member_self_get(text,uuid,text)','church_member_self_link(text,uuid,text,jsonb)','church_registry_merge(text,uuid,uuid,uuid)','church_registry_delete(text,uuid,uuid)','church_worship_committee_list(text,date,date)','church_worship_committee_set(text,jsonb,uuid)'])
    assert.ok(sql.includes(`revoke all on function public.${sig} from public, anon, authenticated;`),sig);
  assert.doesNotMatch(sql,/drop table|truncate/i);
});

test('the church schema lane promotes this migration with a pinned blob and postflight proof',()=>{
  const wf=read('.github/workflows/deploy-church-member-registry-schema.yml'),sh=read('scripts/deploy-church-member-registry-schema.sh'),post=read('scripts/sql/church-member-registry-postflight.sql'),conv=read('scripts/converge-orchestrated-pr-merge.mjs');
  assert.ok(wf.includes("- 'supabase/migrations/20261220010000_church_member_self_link.sql'"));
  assert.match(wf,/git hash-object supabase\/migrations\/20261220010000_church_member_self_link\.sql\)" = '[0-9a-f]{40}'/);
  assert.ok(sh.includes('supabase/migrations/20261220010000_church_member_self_link.sql'));
  assert.match(post,/'self_link'/);assert.match(post,/'committee'/);
  assert.ok(conv.includes("file==='supabase/migrations/20261220010000_church_member_self_link.sql'"));
});
