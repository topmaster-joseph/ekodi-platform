// CHURCH-WORSHIP-FIXED-SONGS-001 (2026-12-27 소유자 지시): 입례·회개·결단찬송은 매주 같은 곡, 적은 곡은 그대로.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261227120000_church_worship_fixed_songs.sql');
const yml=read('.github/workflows/deploy-church-worship-fixed-songs.yml');
test('세 곡을 주일모임의 다가올 날짜에만 채운다',()=>{
  for(const s of ['예수 우리 왕이여','나 주님의 기쁨되기 원하네','나의 갈 길 다 가도록'])assert.ok(sql.includes(s),s);
  assert.match(sql,/new\.service_type='sunday' and new\.service_date >= \(now\(\) at time zone 'Asia\/Seoul'\)::date/);
  assert.match(sql,/before insert or update of songs on public\.church_worship_materials/);
  assert.doesNotMatch(sql,/is_published|saturday/);
});
test('개발 확인 뒤 운영, 공식 릴리스에서만',()=>{
  assert.match(yml,/for ref in "\$STAGING_PROJECT_REF" "\$PRODUCTION_PROJECT_REF"/);
  assert.match(yml,/validate-ekodi-ai-change-orchestration\.mjs --release/);
  assert.match(yml,/entered song overwritten/);
});
