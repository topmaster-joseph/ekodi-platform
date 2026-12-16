import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// EKODI-PRAISE-COLLAB-001: 찬양 담당자 전용 링크의 데이터베이스 경계.
const sql=readFileSync(new URL('../supabase/migrations/20261214120000_worship_praise_collab.sql',import.meta.url),'utf8');
const fn=name=>sql.match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\n\\$\\$;`))?.[0]||'';

test('praise tables are RLS-closed; only managers read, nobody writes directly',()=>{
  assert.match(sql,/alter table public\.church_worship_praise enable row level security;/);
  assert.match(sql,/alter table public\.church_worship_praise_tokens enable row level security;/);
  assert.match(sql,/revoke all on public\.church_worship_praise from anon, authenticated;/);
  assert.match(sql,/revoke all on public\.church_worship_praise_tokens from anon, authenticated, service_role;/);
  assert.doesNotMatch(sql,/grant (insert|update|delete|all)[^;]*on public\.church_worship_praise/i);
  assert.doesNotMatch(sql,/grant [^;]*on public\.church_worship_praise_tokens/i);
});

test('only the site manager of that meeting type can issue, rotate or revoke a link',()=>{
  assert.match(fn('worship_praise_is_admin'),/when 'sunday' then 'church' when 'saturday' then 'mission'/);
  for(const name of ['worship_praise_issue_link','worship_praise_revoke_link']){
    assert.match(fn(name),/if not public\.worship_praise_is_admin\(p_service_type\) then raise exception 'forbidden'/,name);
    assert.match(sql,new RegExp(`revoke all on function public\\.${name}\\([^)]*\\) from public, anon;`),name);
  }
  assert.match(fn('worship_praise_issue_link'),/encode\(extensions\.gen_random_bytes\(20\),'hex'\)/);
  assert.match(fn('worship_praise_issue_link'),/set revoked_at=now\(\)/);
});

test('link submissions never publish and never touch published rows or other meetings',()=>{
  const submit=fn('worship_praise_submit');
  assert.match(submit,/worship_praise_token_ok\(p_token\)/);
  assert.match(submit,/where service_type=t\.service_type and service_date=t\.service_date and is_published=false;/);
  assert.doesNotMatch(submit,/is_published\s*=\s*true|set is_published/);
  assert.match(submit,/jsonb_array_length\(p_items\) > 20/);
  assert.match(submit,/\^https:\/\/\(docs\|drive\)\\\.google\\\.com\//);
  assert.match(submit,/x\.service_type=t\.service_type and x\.service_date=t\.service_date/);
});

test('song images live in a private, size- and type-limited bucket gated by the live token',()=>{
  assert.match(sql,/values \('worship-praise','worship-praise', false, 5242880, array\['image\/jpeg','image\/png','image\/webp'\]\)/);
  assert.match(sql,/for insert to anon, authenticated\s+with check \(\s+bucket_id='worship-praise'[\s\S]*worship_praise_upload_ok/);
  assert.match(fn('worship_praise_upload_ok'),/< 40/);
  assert.doesNotMatch(sql,/on storage\.objects for (update|delete)/);
});

test('link holders can never list or read the bucket (folder names are live tokens)',()=>{
  assert.match(sql,/create policy "worship praise read" on storage\.objects for select to authenticated\n/);
  const read=fn('worship_praise_folder_readable');
  assert.doesNotMatch(read,/worship_praise_token_ok/);
  assert.match(read,/worship_praise_is_admin\(t\.service_type\)/);
  assert.match(sql,/revoke all on function public\.worship_praise_folder_readable\(text\) from public, anon;/);
});

test('praise link returns only its own meeting songs so fixed hymns are kept on save (ORDER-002)',()=>{
  const g=readFileSync(new URL('../supabase/migrations/20261215120000_worship_praise_get_songs.sql',import.meta.url),'utf8');
  assert.match(g,/select service_name, title, scripture, songs, is_published into m from public\.church_worship_materials\s+where service_type=t\.service_type and service_date=t\.service_date;/);
  assert.match(g,/'songs', coalesce\(m\.songs,''\)/);
  assert.match(g,/not public\.worship_praise_token_ok\(p_token\)/);
  assert.match(g,/grant execute on function public\.worship_praise_get\(text\) to anon, authenticated;/);
});
