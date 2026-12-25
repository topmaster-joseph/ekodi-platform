import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHECKIN_APP_JS } from '../checkin-route.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const base=read('supabase/migrations/20261213120000_presence_qr_approval.sql');
const next=read('supabase/migrations/20261225130000_presence_checkin_window_6h.sql');
const body=(sql,name)=>{const a=sql.indexOf('create or replace function public.'+name+'(');assert.ok(a>=0,name);return sql.slice(a,sql.indexOf('$$;',a));};

test('EKODI-PRESENCE-WINDOW-001: 출석은 시작 6시간 전 ~ 6시간 후, 나머지 규칙은 그대로',()=>{
  for(const name of ['presence_qr_check_in','presence_open_sessions']){
    const now=body(next,name);
    assert.equal(now,body(base,name).replace("interval '3 hours'","interval '6 hours'").replace("interval '12 hours'","interval '6 hours'"),name);
    assert.equal((now.match(/interval '6 hours'/g)||[]).length,2);
    assert.match(next,new RegExp('revoke all on function public\\.'+name+'\\([^)]*\\) from public,anon,authenticated'));
  }
  assert.doesNotMatch(next,/create table|drop |delete from|alter /i);
  assert.doesNotMatch(CHECKIN_APP_JS,/3시간 전|12시간까지/);
  assert.equal((CHECKIN_APP_JS.match(/6시간 전부터 시작 후 6시간까지/g)||[]).length,2);
});
test('배포 순서: 이전 함수를 다시 적용한 뒤 맨 마지막에 6시간 규칙을 적용한다(스테이징·운영 모두)',()=>{
  const loops=read('.github/workflows/deploy-presence.yml').split('\n').filter(l=>/for migration in /.test(l));
  assert.equal(loops.length,2);
  for(const l of loops)assert.match(l,/20261225130000_presence_checkin_window_6h\.sql supabase\/migrations\/20261226010000_presence_superadmin_manage\.sql supabase\/migrations\/20261226030000_superadmin_participation_all\.sql; do$/);
});
