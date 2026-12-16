import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {renderMnuBizMembersPage} from '../mnubiz-members-page.js';

const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const MIG='supabase/migrations/20261212220000_ekodi_shared_profile_consent.sql';

test('3A-3 schema: profile vault closed, consent per site and item, audited, sensitive data excluded',async()=>{
  const sql=await read(MIG);
  for(const t of ['ekodi_person_profiles','ekodi_profile_share_sites','ekodi_profile_share_consents','ekodi_profile_share_log']){
    assert.match(sql,new RegExp('alter table public\\.'+t+' enable row level security'));
    assert.match(sql,new RegExp('revoke all on public\\.'+t+' from anon, authenticated, service_role'));
  }
  assert.match(sql,/field in \('name','phone','birth_date','address','region','occupation','company'\)/);
  assert.doesNotMatch(sql,/resident|주민등록번호 text|health|diagnosis/i);
  assert.match(sql,/raise exception 'FIELD_NOT_ALLOWED'/);
  assert.match(sql,/raise exception 'NOTICE_OUTDATED'/);
  assert.match(sql,/action in \('grant','withdraw','sync'\)/);
  // sync only applies consented fields and is never callable by users
  assert.match(sql,/where c\.person_id=p_person and c\.site_key=p_site and c\.withdrawn_at is null/);
  assert.match(sql,/revoke all on function public\.ekodi_profile_sync_site\(uuid,text\) from public, anon, authenticated, service_role/);
  assert.doesNotMatch(sql,/grant execute on function public\.ekodi_profile_sync_site/);
  for(const fn of ['ekodi_profile_me()','ekodi_profile_save(jsonb)','ekodi_profile_share_notice(text)','ekodi_profile_consent(text,text[],text)'])
    assert.ok(sql.includes('grant execute on function public.'+fn+' to authenticated'),fn);
  assert.doesNotMatch(sql,/drop (table|column)|truncate/i);
});

test('3A-3 notice carries the five PIPA §17② items',async()=>{
  const sql=await read(MIG);
  for(const k of ["'recipient'","'purpose'","'items'","'retention'","'refusal'"])assert.ok(sql.includes(k),k);
  const js=await read('space/mnubiz/members/client.js');
  for(const label of ['제공받는 자','이용 목적','제공 항목','보유 기간','거부 권리'])assert.ok(js.includes(label),label);
});

test('mnubiz page offers consent-based quick join, manual path and withdrawal; optional items start unchecked',async()=>{
  const html=await renderMnuBizMembersPage().text();
  assert.match(html,/id="mb-quick" class="mb-block" hidden/);
  assert.match(html,/필수 항목\(이름·휴대폰\) 동의하고 가입/);
  assert.match(html,/동의하지 않고 직접 입력/);
  assert.match(html,/id="mb-share-off"/);
  assert.match(html,/<input type="checkbox" name="save_profile">/);
  const js=await read('space/mnubiz/members/client.js');
  assert.match(js,/rpc\('ekodi_profile_consent'/);
  assert.match(js,/itemRows\(n,\[\],true\)/,'quick join starts with no optional item checked');
  assert.doesNotMatch(js,/\.from\('ekodi_person_profiles'\)/);
});

test('schema ships through the guarded mnubiz lane with a pinned blob',async()=>{
  const wf=await read('.github/workflows/deploy-mnubiz-alumni-members-schema.yml');
  assert.ok(wf.includes(MIG));
  const lane=await read('scripts/deploy-mnubiz-alumni-members-schema.sh');
  assert.ok(lane.includes(MIG));
  const post=await read('scripts/sql/mnubiz-alumni-members-postflight.sql');
  assert.match(post,/'shared_profile'/);
  assert.match(post,/'sync_closed'/);
});
