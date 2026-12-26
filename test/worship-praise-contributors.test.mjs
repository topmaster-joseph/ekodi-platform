// EKODI-PRAISE-CONTRIBUTOR-004 (2026-12-27 소유자 지시): 찬양 담당자는 찬양 칸만 입력한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261227010000_worship_praise_contributors.sql');
const yml=read('.github/workflows/deploy-worship-praise-contributors.yml');
const fn=name=>{const i=sql.indexOf('function public.'+name+'(');return sql.slice(i,sql.indexOf('\nrevoke all on function',i));};
test('담당자 명단은 비공개이고 저장소에 주소를 적지 않는다',()=>{
  assert.match(sql,/revoke all on public\.church_praise_contributors from public, anon, authenticated, service_role;/);
  assert.doesNotMatch(sql+yml,/[a-z0-9._-]+@[a-z0-9-]+\.[a-z]/i);
});
test('확인된 로그인만 담당자로 인정한다',()=>{
  assert.match(fn('worship_praise_can_edit'),/email_confirmed_at is not null/);
  assert.match(fn('worship_praise_can_edit'),/to_jsonb\(v\)->>'email_verified'='true'/);
});
test('반영은 찬양 칸만 바꾸고 공개 여부를 바꾸지 않는다',()=>{
  const body=fn('worship_praise_apply'),update=body.slice(body.indexOf('update public.church_worship_materials'),body.indexOf('returning m.is_published'));
  assert.match(body,/if not public\.worship_praise_can_edit\(p_service_type\) then raise exception 'forbidden'/);
  assert.doesNotMatch(update,/is_published|title|scripture|sermon/);
});
test('새 링크로 바꾸기는 운영관리자만, 모든 함수는 비로그인 차단',()=>{
  assert.match(fn('worship_praise_issue_link'),/case when p_rotate then public\.worship_praise_is_admin/);
  for(const f of ['can_edit(text)','dates(text)','apply(text,date,text)','issue_link(text,date,boolean)'])assert.ok(sql.includes(`revoke all on function public.worship_praise_${f} from public, anon;`),f);
});
test('교회와 선교회 명단은 따로이고 그 사이트 운영관리자만 고친다',()=>{
  assert.match(sql,/primary key \(email, service_type\)/);
  assert.match(fn('worship_praise_set_contributor'),/if not public\.worship_praise_is_admin\(p_service_type\) then raise exception 'forbidden'/);
  assert.match(fn('worship_praise_dates'),/if v_admin then/);
});
test('개발 확인 뒤 운영, 공식 릴리스에서만',()=>{
  assert.match(yml,/for ref in "\$STAGING_PROJECT_REF" "\$PRODUCTION_PROJECT_REF"/);
  assert.match(yml,/validate-ekodi-ai-change-orchestration\.mjs --release/);
});
