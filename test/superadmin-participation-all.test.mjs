import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleCgmaCheckin } from '../cgma-checkin-api.js';
import { manageHtml, SUPERADMIN_PARTICIPATION_LINKS, CHECKIN_MANAGE_JS } from '../checkin-route.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261226030000_superadmin_participation_all.sql');

test('EKODI-PARTICIPATION-SUPERADMIN-002: 모든 쓰기 함수는 최고관리자 확인이 첫 문장이고 비로그인은 부를 수 없다',()=>{
  const fns=['cgma_assembly_2026_attendance_delete','organization_participation_superadmin','mnubiz_yeosu_rsvp_superadmin','activity_superadmin_delete_participation'];
  for(const fn of fns){
    const body=sql.slice(sql.indexOf('function public.'+fn+'('));
    assert.match(body.slice(body.indexOf('\nbegin\n')),/^\nbegin\n  if not coalesce\(presence_private\.superadmin_allowed\(auth\.uid\(\)\),false\) then raise exception 'superadmin_required'/,fn);
  }
  for(const fn of [...fns,'superadmin_participation_me']){
    assert.match(sql,new RegExp('revoke all on function public\\.'+fn+'\\([^)]*\\) from public,anon;'));
    assert.match(sql,new RegExp('grant execute on function public\\.'+fn+'\\([^)]*\\) to authenticated;'));
  }
  assert.doesNotMatch(sql,/create table|drop |gmail\.com/i);
  assert.match(sql,/PAYMENT_RECORDED/);
  const lane=read('.github/workflows/deploy-presence.yml');
  const loops=lane.split('\n').filter(l=>l.includes('for migration in'));
  assert.equal(loops.length,2);for(const l of loops)assert.match(l,/20261226010000_presence_superadmin_manage\.sql supabase\/migrations\/20261226030000_superadmin_participation_all\.sql; do/);
});

function world(){
  const raw=new DatabaseSync(':memory:');
  const st=(q,p=[])=>({bind:(...a)=>st(q,a),async first(){return raw.prepare(q).get(...p)??null},async all(){return {results:raw.prepare(q).all(...p)}},async run(){const r=raw.prepare(q).run(...p);return {meta:{changes:Number(r.changes)}}}});
  const env={DB:{prepare:q=>st(q),batch:async l=>{for(const s of l)await s.run()}}};
  const call=async(email,path,method='GET',body)=>{
    const json=(d,status=200)=>new Response(JSON.stringify(d),{status,headers:{'content-type':'application/json'}});
    const r=await handleCgmaCheckin(new Request('https://ekodi.kr/s/cgma-checkin'+path,{method,body:body?JSON.stringify(body):undefined}),env,{base:'/s',json,rosterSource:async()=>({members:[{no:1,store:'청계식당',name:'홍길동',phone:'010-1111-2222'}],stores:[]}),
      adminSession:async()=>email?{session:{email}}:{response:json({authenticated:false},401)}});
    return {status:r.status,...await r.json()};
  };
  return {raw,call};
}
test('상인회 행사 출석: 최고관리자는 명단 밖 등록·수정·행사 삭제, 상인회 관리자는 거절',async()=>{
  const {call,raw}=world(),boss='joseph@ekodi.kr',staff='staff@example.kr',E='/events/assembly-2026';
  assert.equal((await call(staff,'/events')).superadmin,false);assert.equal((await call(boss,'/events')).superadmin,true);
  for(const [p,m] of [[E+'/people','POST'],[E,'DELETE']]){assert.equal((await call(staff,p,m,m==='POST'?{name:'손님'}:undefined)).code,'CGMA_CHECKIN_SUPERADMIN_REQUIRED');assert.equal((await call('',p,m,m==='POST'?{name:'손님'}:undefined)).status,401)}
  assert.equal((await call(boss,E+'/people','POST',{store:'새가게',name:'손님'})).result,'checked','마감된 행사에도 등록');
  assert.equal((await call(boss,E+'/people','POST',{store:'새 가게',name:'손님'})).result,'already');
  assert.equal((await call(boss,E+'/people','POST',{name:'<b>'})).status,400);
  await call(boss,E+'/people','POST',{store:'옆가게',name:'이웃'});await call(boss,E+'/manual','POST',{memberNo:1});
  let rec=(await call(boss,E+'/records')).records;const guest=rec.find(r=>r.name==='손님'),member=rec.find(r=>r.kind==='member');
  assert.equal((await call(staff,E+'/records/'+guest.id,'POST',{name:'변경'})).status,403);
  assert.equal((await call(boss,E+'/records/'+guest.id,'POST',{store:'옆가게',name:'이웃'})).status,409);
  assert.equal((await call(boss,E+'/records/'+guest.id,'POST',{store:'새가게',name:'고친손님'})).status,200);
  assert.equal((await call(boss,E+'/records/'+member.id,'POST',{store:'청계식당 2호',name:'홍길동'})).status,200);
  assert.equal((await call(boss,E+'/manual','POST',{memberNo:1})).result,'already','정회원 중복 방지는 그대로');
  assert.equal((await call(boss,E,'DELETE')).status,200);
  assert.equal((await call(boss,'/events')).events.length,0);assert.equal((await call('',E)).status,404);
  assert.equal(raw.prepare('SELECT COUNT(*) n FROM cgma_checkin_records').get().n,0);
  const again=await world().call(boss,'/events');assert.equal(again.events.length,1);
  assert.equal((await call(boss,'/events','POST',{slug:'assembly-2026',title:'다시',startsAt:'2027-01-01T10:00'})).status,200);
  assert.equal((await call(boss,'/events')).events[0].title,'다시');
});
test('관리 화면: 최고관리자에게만 보이는 전체 참여 링크와 수정 버튼',()=>{
  const html=manageHtml();
  assert.match(html,/id="ckAll" class="ck-admin" hidden/);assert.match(CHECKIN_MANAGE_JS,/\$\('ckAll'\)\.hidden=!superadmin/);
  assert.ok(SUPERADMIN_PARTICIPATION_LINKS[0][0].includes('총회'));
  for(const [,href] of SUPERADMIN_PARTICIPATION_LINKS){assert.match(href,/^\//);assert.ok(html.includes('href="'+href+'"'))}
  assert.match(read('prototypes/cgma-checkin-admin.html'),/id="delEvent" hidden/);assert.match(read('prototypes/cgma-checkin-admin.html'),/id="addPerson" class="row noprint" hidden/);
  assert.match(read('workspace-admin-page.js'),/data-activity-delete hidden/);
  assert.match(read('organization-admin-page.js'),/if\(!ok\|\|section!=='attendance'\)return/);
  assert.match(read('space-worker.js'),/'superadmin_participation_me','activity_superadmin_delete_participation'/);
});
