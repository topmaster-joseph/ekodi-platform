// SATURDAY-GUEST-RSVP-001: 평소 토요모임도 로그인 없이 이름·연락처 필수로 신청한다. 실제 SQL을 SQLite(D1과 같은 엔진)로 실행한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {handleSiteBoardRequest} from '../site-board-control.js';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const API='https://ekodi.kr/mission/board/api/saturday',DATE='2027-01-02',CODE='ABCDE23456',OTHER='FGHJK23456';
function world(t){
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-28T03:00:00Z')});
  const raw=new DatabaseSync(':memory:');
  const prepare=sql=>{let args=[];const st={bind(...v){args=v.map(x=>x===undefined?null:x);return st},
    async run(){const r=raw.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)}}},
    async first(){return raw.prepare(sql).get(...args)??null},async all(){return {results:raw.prepare(sql).all(...args)}}};return st};
  const DB={prepare,async batch(list){raw.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());raw.exec('COMMIT');return out}catch(e){raw.exec('ROLLBACK');throw e}}};
  raw.exec("CREATE TABLE admins(email TEXT,role TEXT);CREATE TABLE admin_google_accounts(email TEXT,role TEXT,status TEXT)");
  const env={DB,CONTROL_API:{async fetch(req){const role={'Bearer boss':'super_admin','Bearer member':'admin','Bearer other':'admin'}[req.headers.get('authorization')];
    return role?Response.json({authenticated:true,role,email:req.headers.get('authorization').slice(7)+'@example.org'}):new Response('{}',{status:401})}}};
  const call=async(method='GET',{path='/event',date=DATE,code='',as='',body,origin='https://ekodi.kr'}={})=>{
    const r=await handleSiteBoardRequest(new Request(API+path+(path.startsWith('/event')?(path.includes('?')?'&':'?')+'date='+date:''),{method,
      headers:{...(method==='GET'?{}:{origin}),...(code?{'x-ekodi-rsvp-code':code}:{}),...(as?{authorization:'Bearer '+as}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);
    return {status:r.status,data:await r.json()};
  };
  return {raw,call};
}
const form=(extra={})=>({name:'홍길동',phone:'01012345678',attendance:'join',companions:0,mealNote:'',privacyConsent:true,...extra});

test('비로그인 신청: 이름·연락처·동의 필수, 같은 기기에서만 조회·수정·취소',async t=>{
  const {raw,call}=world(t);
  const first=await call();
  assert.deepEqual([first.status,first.data.event.regular,first.data.event.registrationOpen,first.data.event.date],[200,true,true,DATE]);
  for(const [change,error] of [[{name:''},'invalid_name'],[{phone:''},'invalid_phone'],[{phone:'123'},'invalid_phone'],[{privacyConsent:false},'privacy_consent_required']]){
    const r=await call('POST',{code:CODE,body:form(change)});assert.deepEqual([r.status,r.data.error],[400,error]);
  }
  assert.equal((await call('POST',{body:form()})).data.error,'confirmation_code_required');
  assert.equal((await call('POST',{code:CODE,body:form(),origin:'https://evil.example'})).status,403);
  assert.equal((await call('POST',{code:CODE,body:form({website:'spam'})})).status,400);
  const saved=await call('POST',{code:CODE,body:form()});
  assert.deepEqual([saved.status,saved.data.own.phone],[201,'010-1234-5678']);
  assert.equal((await call('POST',{code:CODE,body:form({attendance:'maybe'})})).data.created,false);
  assert.equal((await call('POST',{code:OTHER,body:form()})).data.error,'duplicate_application');
  assert.equal((await call()).data.own,null);
  assert.equal((await call('GET',{code:CODE})).data.own.attendance,'maybe');
  assert.equal((await call('DELETE',{code:OTHER})).status,404);
  assert.equal((await call('DELETE',{code:CODE})).status,200);
  assert.equal(raw.prepare('SELECT COUNT(*) n FROM ekodi_mission_saturday_event_rsvps').get().n,0);
  assert.doesNotMatch(JSON.stringify(raw.prepare('SELECT * FROM ekodi_board_audit').all()),/홍길동|1234-?5678/);
});

test('인원에는 비로그인 신청과 회원 신청이 한 번씩만 더해지고, 명단은 운영자만 본다',async t=>{
  const {call}=world(t);
  await call('POST',{code:CODE,body:form()});
  await call('POST',{code:OTHER,body:form({name:'김불참',attendance:'cancel'})});
  await call('POST',{as:'member',body:form({name:'이회원',phone:'010-9999-8888'})});
  const home=await call('GET',{path:'',as:'other'});
  assert.equal(home.data.summary.plannedJoin,2);
  assert.doesNotMatch(JSON.stringify(home.data),/홍길동|이회원|1234|9999/);
  const guest=await call('GET',{path:''});
  assert.equal(guest.data.restricted,true);assert.equal(guest.data.summary,undefined);
  assert.equal((await call('GET',{path:'/participation',as:'boss'})).data.managerSummary.privatePlannedJoin,2);
  assert.equal((await call('GET',{path:'/event/admin'})).status,401);
  assert.equal((await call('GET',{path:'/event/admin',as:'member'})).status,403);
  const admin=await call('GET',{path:'/event/admin',as:'boss'});
  assert.deepEqual(admin.data.applicants.map(a=>[a.name,a.member]),[['홍길동',false],['이회원',true],['김불참',false]]);
  assert.equal((await call('PUT',{path:'/event/admin',as:'boss',body:{title:'x'}})).status,409);
  assert.equal((await call('GET',{path:'/event/applicants'})).status,404);
  assert.equal((await call('DELETE',{path:'/event/admin?id='+admin.data.applicants[0].id,as:'boss'})).status,200);
  assert.equal((await call('GET',{path:'',as:'other'})).data.summary.plannedJoin,1);
});

test('참여 명단: 로그인한 사람은 누구나 참여자 전원을 가려서 본다 (SATURDAY-ROSTER-001)',async t=>{
  const {raw,call}=world(t);
  await call('POST',{code:CODE,body:form()});
  await call('POST',{code:OTHER,body:form({name:'김불참',phone:'010-2222-3333',attendance:'cancel'})});
  await call('POST',{as:'member',body:form({name:'이회원',phone:'010-9999-8888'})});
  const turned=await call('POST',{path:'/participation',as:'boss',body:{kind:'recurring',enabled:true}});
  assert.equal(turned.data.named,false);
  const view=async as=>(await call('GET',{path:'',as})).data;
  const seen=await view('other');
  const two=[{name:'홍○동',phone:'010-****-***8'},{name:'이○원',phone:'010-****-***8'}];
  assert.equal(seen.summary.plannedJoin,2,'이름 없는 정기참여 회원은 명단과 인원에서 뺀다');
  assert.equal(raw.prepare('SELECT enabled FROM ekodi_mission_recurring_participation').get().enabled,1,'정기참여 기록은 남는다');
  assert.deepEqual(seen.roster,{join:{total:2,unnamed:0,rows:two},cancel:{total:1,unnamed:1,rows:[]}});
  assert.deepEqual((await view('boss')).roster,seen.roster,'운영자와 회원이 같은 명단을 본다');
  assert.doesNotMatch(JSON.stringify(seen),/홍길동|이회원|김불참|김○참|1234|9999|operatorOnly/);
  assert.equal((await call('GET',{path:''})).data.roster,undefined,'로그인 전에는 명단도 인원도 주지 않는다');
  // 정기참여자의 이름은 표시 이름에서 가져오고, 없으면 지난 공개 답글 이름을 쓴다.
  const boss=raw.prepare('SELECT board_id,person_id FROM ekodi_mission_recurring_participation').get();
  raw.prepare("INSERT INTO ekodi_mission_saturday_replies(board_id,meeting_date,author_person_id,display_name,body,attendance,status,created_at,updated_at) VALUES(?,'2026-12-19',?,'최지난','','join','published','2026-12-18','2026-12-18')").run(boss.board_id,boss.person_id);
  const back=await view('other');
  assert.deepEqual([back.summary.plannedJoin,back.roster.join.rows[2]],[3,{name:'최○난',phone:'***-****-****'}]);
  assert.equal((await call('GET',{path:'/participation',as:'boss'})).data.named,true);
  raw.prepare('INSERT INTO ekodi_board_display_names(board_id,person_id,display_name,updated_at) VALUES(?,?,?,?)').run(boss.board_id,boss.person_id,'박정기','2026-12-28');
  assert.deepEqual((await view('other')).roster.join.rows[2],{name:'박○기',phone:'***-****-****'});
  // 신청서를 함께 내도 한 번만 나오고, 이번 주 불참이면 빠진다.
  await call('POST',{as:'boss',body:form({name:'박정기',phone:'010-7777-6666'})});
  assert.deepEqual((await view('other')).roster.join,{total:3,unnamed:0,rows:[...two,{name:'박○기',phone:'010-****-***6'}]});
  await call('POST',{as:'boss',body:form({name:'박정기',phone:'010-7777-6666',attendance:'cancel'})});
  assert.deepEqual((await view('other')).roster.join,{total:2,unnamed:0,rows:two});
  // 공개 답글을 함께 남긴 사람은 한 번만 나온다.
  await call('POST',{path:'',as:'member',body:{meetingDate:DATE,displayName:'회원이',attendance:'join',body:'',publicConsent:true}});
  assert.deepEqual((await view('other')).roster.join,{total:2,unnamed:0,rows:[{name:'회원이',phone:'***-****-****'},two[0]]});
});

test('로그인하면 다음 모임에 본인의 지난 이름·연락처만 자동 입력용으로 돌아온다',async t=>{
  const {call}=world(t);
  await call('POST',{as:'member',body:form({name:'이회원',phone:'010-9999-8888'})});
  t.mock.timers.setTime(Date.parse('2027-01-04T03:00:00Z'));
  assert.deepEqual((await call('GET',{date:'2027-01-09',as:'member'})).data.me.lastContact,{name:'이회원',phone:'010-9999-8888'});
  assert.equal((await call('GET',{date:'2027-01-09',as:'other'})).data.me.lastContact,undefined);
  assert.equal((await call('GET',{date:'2027-01-09'})).data.me.lastContact,undefined);
  assert.equal((await call()).status,404,'지난 정기모임은 닫힌다');
  assert.equal((await call('GET',{date:'2027-01-16'})).status,404,'다다음 모임은 아직 열지 않는다');
});

test('모임이 시작되면 신청을 닫는다',async t=>{
  const {call}=world(t);
  t.mock.timers.setTime(Date.parse('2027-01-02T02:00:01Z'));
  assert.equal((await call('POST',{code:CODE,body:form()})).data.error,'registration_closed');
});

test('화면: 신청서는 하나이고 이름·연락처가 필수이며 로그인 정보로 빈칸만 채운다',async()=>{
  const [html,js,shell,worker]=await Promise.all(['space/ekodimission.page','space/ekodimission-saturday-rsvp.js','space/ekodimission-shell.js','space-worker.js'].map(read));
  const rsvp=html.match(/<form class="mission-rsvp-form"[\s\S]*?<\/form>/)[0];
  assert.match(rsvp,/name="name"[^>]*required/);assert.match(rsvp,/name="phone"[^>]*required/);assert.match(rsvp,/name="privacyConsent" required/);
  assert.doesNotMatch(html,/data-mission-rsvp="/);
  assert.match(html,/assets\/saturday-rsvp\.js/);assert.match(worker,/'saturday-rsvp\.js'/);
  assert.match(js,/listNotice:true/);assert.match(rsvp,/「참여 명단」에 이름과 연락처 일부를 가려 표시합니다/);
  assert.match(js,/!form\.elements\[name\]\.value/);assert.doesNotMatch(js,/innerHTML/);
  assert.match(shell,/getSelf\('ekodi_profile_me'\)/);
});
