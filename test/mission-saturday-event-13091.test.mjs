import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {handleSiteBoardRequest} from '../site-board-control.js';
import {eventCode,eventName,eventPhone,eventSummary} from '../mission-saturday-event.js';
import {MISSION_SHARE_SEEDS,REPLACED_SHARE_SECTIONS,shareAutoOpen} from '../mission-saturday-event-share.js';
import {siteAdminHubMenu} from '../site-member-menu.js';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const BASE='https://ekodi.kr/mission/board/api/saturday/event',CODE_A='ABCDE23456',CODE_B='FGHJK23456';
// The real SQL runs against SQLite, the same engine D1 uses.
function sqliteD1(){
  const raw=new DatabaseSync(':memory:');
  const prepare=sql=>{let args=[];const st={bind(...v){args=v.map(x=>x===undefined?null:x);return st},
    async run(){const r=raw.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)}}},
    async first(){return raw.prepare(sql).get(...args)??null},async all(){return {results:raw.prepare(sql).all(...args)}}};return st};
  return {raw,prepare,async batch(list){raw.exec('BEGIN');try{const out=[];for(const s of list)out.push(await s.run());raw.exec('COMMIT');return out}catch(e){raw.exec('ROLLBACK');throw e}}};
}
function world(){
  const db=sqliteD1();
  db.raw.exec("CREATE TABLE admins(email TEXT,role TEXT);CREATE TABLE admin_google_accounts(email TEXT,role TEXT,status TEXT)");
  const env={DB:db,CONTROL_API:{async fetch(req){
    const role={'Bearer boss':'super_admin','Bearer member':'admin','Bearer other':'admin'}[req.headers.get('authorization')];
    return role?Response.json({authenticated:true,role,email:req.headers.get('authorization').slice(7)+'@example.org'}):new Response('{}',{status:401});
  }}};
  const call=async(method='GET',{path='',code='',as='',body,origin='https://ekodi.kr'}={})=>{
    const r=await handleSiteBoardRequest(new Request(BASE+path+(path.includes('?')?'&':'?')+'date=2026-12-26',{method,headers:{...(method==='GET'?{}:{origin}),...(code?{'x-ekodi-rsvp-code':code}:{}),...(as?{authorization:'Bearer '+as}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);
    return {status:r.status,data:await r.json(),headers:r.headers};
  };
  return {db,env,call};
}
const form=(name,extra={})=>({name,phone:'010-1234-5678',attendance:'join',companions:0,mealNote:'',privacyConsent:true,...extra});
const setup=t=>{t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-23T10:00:00Z')});return world()};

test('the Saturday ledger row is the one source: event, calendar and notices read the same title, venue and time',async t=>{
  const {call,env}=setup(t);
  const {data}=await call();
  assert.deepEqual([data.event.title,data.event.venue,data.event.time,data.event.endsAt,data.event.registrationOpen],['성탄·송년 토요모임','채선당 목포남악점','17:00','20:00',true]);
  assert.equal(data.event.venueNote,'');assert.match(data.event.afterPlace,/추후 확정/);
  const original=globalThis.fetch;globalThis.fetch=async()=>new Response('[]');
  try{
    const calendar=await (await handleSiteBoardRequest(new Request('https://ekodi.kr/ekodichurch/board/api/shared-schedules'),env)).json();
    const item=calendar.items.find(x=>x.date==='2026-12-26'&&x.kind==='recurring-meeting');
    assert.deepEqual([item.title,item.venue,item.time,item.url],['성탄·송년 토요모임','채선당 목포남악점','17:00','/ekodimission/saturday/2026-12-26']);
  }finally{globalThis.fetch=original}
  const edited=await call('PUT',{path:'/admin',as:'boss',body:{...data.event,time:'17:30',venue:'다른 식당',expected:8,budget:1000,mealPrice:null,cafePrice:null,registrationOpen:true}});
  assert.equal(edited.status,200);
  const saturday=await (await handleSiteBoardRequest(new Request('https://ekodi.kr/mission/board/api/saturday'),env)).json();
  assert.deepEqual([saturday.meeting.time,saturday.meeting.venue],['17:30','다른 식당']);
  assert.equal(saturday.restricted,true);
});

test('a guest applies, resends without duplicating, edits and cancels with the confirmation code only',async t=>{
  const {call,db}=setup(t);
  const first=await call('POST',{code:CODE_A,body:form('홍길동',{companions:2,mealNote:'어린이 의자',mealConsent:true})});
  assert.equal(first.status,201);assert.equal(first.data.own.companions,2);
  const again=await call('POST',{code:CODE_A,body:form('홍길동',{companions:2})});
  assert.equal(again.status,200);assert.equal(again.data.created,false);
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM ekodi_mission_saturday_event_rsvps').get().n,1);
  assert.equal((await call()).data.own,null,'no code, no personal data');
  assert.equal((await call('GET',{code:CODE_B})).data.codeFound,false);
  assert.equal((await call('GET',{code:CODE_A})).data.own.name,'홍길동');
  assert.equal((await call('POST',{code:CODE_A,body:form('홍길동',{attendance:'cancel',companions:5})})).data.own.companions,0);
  assert.equal((await call('DELETE',{code:CODE_B})).status,404);
  assert.equal((await call('DELETE',{code:CODE_A})).status,200);
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM ekodi_mission_saturday_event_rsvps').get().n,0);
  assert.doesNotMatch(JSON.stringify(db.raw.prepare('SELECT * FROM ekodi_board_audit').all()),/홍길동|어린이|ABCDE|1234-5678/);
});

test('the same name needs an explicit confirmation, and the code itself is stored only as a hash',async t=>{
  const {call,db}=setup(t);
  await call('POST',{code:CODE_A,body:form('홍 길동')});
  const dup=await call('POST',{code:CODE_B,body:form('홍길동')});
  assert.deepEqual([dup.status,dup.data.error],[409,'duplicate_application'],'same name and phone is the same person');
  assert.equal((await call('POST',{code:CODE_B,body:form('홍길동',{sameNameConfirmed:true})})).status,409);
  assert.equal((await call('POST',{code:CODE_B,body:form('홍길동',{phone:'010-9999-8888'})})).status,201,'a different phone is another person');
  assert.doesNotMatch(JSON.stringify(db.raw.prepare('SELECT * FROM ekodi_mission_saturday_event_rsvps').all()),new RegExp(CODE_A));
  const admin=await call('GET',{path:'/admin',as:'boss'});
  assert.ok(admin.data.applicants.every(a=>a.sameName));
});

test('a signed-in account keeps one application, absorbs its guest one and mirrors the Saturday attendance',async t=>{
  const {call,db}=setup(t);
  await call('POST',{code:CODE_A,body:form('김하늘')});
  const linked=await call('POST',{code:CODE_A,as:'member',body:form('김하늘',{companions:1})});
  assert.equal(linked.data.own.linked,true);
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM ekodi_mission_saturday_event_rsvps').get().n,1);
  assert.equal((await call('GET',{as:'member'})).data.own.companions,1,'my page reads it without a code');
  assert.equal((await call('GET',{code:CODE_A})).data.own,null,'an account application never opens by code alone');
  assert.equal((await call('GET',{as:'other'})).data.own,null);
  assert.equal(db.raw.prepare('SELECT attendance FROM ekodi_mission_saturday_private_rsvp').get().attendance,'join');
  await call('DELETE',{as:'member'});
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM ekodi_mission_saturday_private_rsvp').get().n,0);
});

test('names, meal requests and the budget are for managers only',async t=>{
  const {call}=setup(t);
  await call('POST',{code:CODE_A,body:form('박나무',{companions:1,mealNote:'국물 덜 맵게',mealConsent:true})});
  for(const [as,status] of [['',401],['member',403]]){
    for(const [method,path] of [['GET','/admin'],['PUT','/admin'],['DELETE','/admin?id=1'],['PUT','/photo'],['DELETE','/photo']])
      assert.equal((await call(method,{path,as,body:method==='PUT'?{}:undefined})).status,status,method+path+as);
  }
  const open=JSON.stringify((await call()).data);
  assert.doesNotMatch(open,/박나무|국물|1234-5678|budget|expected|mealPrice/);
  const boss=(await call('GET',{path:'/admin',as:'boss'})).data;
  assert.equal(boss.applicants[0].mealNote,'국물 덜 맵게');assert.equal(boss.summary.headcount,2);assert.equal(boss.private.budget,null);
  assert.doesNotMatch(await read('mission-saturday-event.js'),/240[,_]?000/,'the internal budget is not in this public repository');
});

test('a manager photo is stored only with confirmed rights and as a real JPEG, then served publicly',async t=>{
  const {call,env}=setup(t),image='data:image/jpeg;base64,'+Buffer.from([255,216,255,224,1,2,3,4,5]).toString('base64');
  assert.equal((await call('PUT',{path:'/photo',as:'boss',body:{image}})).data.error,'photo_rights_required');
  assert.equal((await call('PUT',{path:'/photo',as:'boss',body:{image:'data:image/jpeg;base64,PHNjcmlwdD4=',rightsConfirmed:true}})).data.error,'invalid_photo');
  assert.equal((await call('PUT',{path:'/photo',as:'boss',body:{image,rightsConfirmed:true}})).status,200);
  const url=(await call()).data.event.photoUrl;assert.match(url,/^\/mission\/board\/api\/saturday\/event\/photo\?date=2026-12-26&v=/);
  const photo=await handleSiteBoardRequest(new Request('https://ekodi.kr'+url),env);
  assert.equal(photo.headers.get('content-type'),'image/jpeg');assert.equal((await photo.arrayBuffer()).byteLength,9);
});

test('applications received before the phone became required survive the upgrade and can add one',async t=>{
  const {call,db}=setup(t);
  // the table exactly as production created it on 2026-12-23
  db.raw.exec(`CREATE TABLE ekodi_mission_saturday_event_rsvps (id INTEGER PRIMARY KEY AUTOINCREMENT, board_id TEXT NOT NULL, meeting_date TEXT NOT NULL,
    person_id TEXT, code_hash TEXT, name TEXT NOT NULL, name_key TEXT NOT NULL, attendance TEXT NOT NULL, companions INTEGER NOT NULL DEFAULT 0,
    meal_note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(board_id,meeting_date,person_id), UNIQUE(board_id,meeting_date,code_hash))`);
  const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('ekodi-mission-event:2026-12-26:'+CODE_A))).toString('hex');
  await call();
  const board=db.raw.prepare('SELECT board_id FROM ekodi_mission_saturday_event_details').get().board_id;
  db.raw.prepare("INSERT INTO ekodi_mission_saturday_event_rsvps(board_id,meeting_date,code_hash,name,name_key,attendance,created_at,updated_at) VALUES (?,'2026-12-26',?,'먼저온이','먼저온이','join','2026-12-23T09:59:00Z','2026-12-23T09:59:00Z')").run(board,hash);
  assert.deepEqual([(await call('GET',{code:CODE_A})).data.own.name,(await call('GET',{code:CODE_A})).data.own.phone],['먼저온이','']);
  assert.equal((await call('POST',{code:CODE_B,body:form('먼저온이')})).data.error,'duplicate_name');
  assert.equal((await call('POST',{code:CODE_A,body:form('먼저온이',{phone:'01012345678'})})).data.own.phone,'010-1234-5678');
  assert.equal((await call('GET',{path:'/admin',as:'boss'})).data.applicants[0].phone,'010-1234-5678');
});

test('phone numbers are normalized and foreign numbers need a country code',()=>{
  for(const [input,output] of [['01012345678','010-1234-5678'],['+82 10-1234-5678','010-1234-5678'],['061 284 8299','061-284-8299'],['02-123-4567','02-123-4567'],['+977 9812345678','+9779812345678'],['9812345678',''],['0101234',''],['전화',''],['010-1234-5678;x','']])
    assert.equal(eventPhone(input),output,input);
});

test('the sharing guide stays a manager-only draft until it is opened, and quotes the platform Bible exactly',async t=>{
  const {call}=setup(t);
  assert.deepEqual([(await call('GET',{path:'/share'})).data.error,(await call('GET',{path:'/share',as:'member'})).data.error,(await call()).data.event.shareOpen],['share_not_open','share_not_open',false]);
  const draft=(await call('GET',{path:'/share',as:'boss'})).data.share;
  assert.equal(draft.open,false);
  const john=JSON.parse(await read('bible/data/krv/1JN.json')).chapters.find(c=>c.chapter===4).verses,text=draft.sections.map(s=>s.body).join('\n');
  for(const {verse,text:line} of john.filter(v=>v.verse>=14&&v.verse<=21))assert.ok(text.includes('\n'+verse+' '+line),String(verse));
  assert.equal((await call('PUT',{path:'/share',body:{open:true,sections:draft.sections}})).status,401);
  assert.equal((await call('PUT',{path:'/share',as:'member',body:{open:true,sections:draft.sections}})).status,403);
  assert.equal((await call('PUT',{path:'/share',as:'boss',body:{open:true,sections:[{title:'',time:'',body:'x'}]}})).data.error,'invalid_share');
  const edited=draft.sections.map((s,i)=>i?s:{...s,title:'환영'});
  assert.equal((await call('PUT',{path:'/share',as:'boss',body:{open:true,sections:edited}})).status,200);
  const open=await call('GET',{path:'/share'});
  assert.equal(open.data.share.sections[0].title,'환영');assert.equal((await call()).data.event.shareOpen,true);
});

test('closing stops new and changed applications but still allows withdrawal; start time closes by itself',async t=>{
  const {call}=setup(t);
  await call('POST',{code:CODE_A,body:form('이새벽')});
  const {data}=await call();
  await call('PUT',{path:'/admin',as:'boss',body:{...data.event,expected:null,budget:null,mealPrice:null,cafePrice:null,registrationOpen:false}});
  assert.equal((await call('POST',{code:CODE_B,body:form('최저녁')})).data.error,'registration_closed');
  assert.equal((await call('DELETE',{code:CODE_A})).status,200);
  await call('PUT',{path:'/admin',as:'boss',body:{...data.event,expected:null,budget:null,mealPrice:null,cafePrice:null,registrationOpen:true}});
  t.mock.timers.setTime(Date.parse('2026-12-26T08:00:00Z'));
  assert.equal((await call('POST',{code:CODE_B,body:form('최저녁')})).data.error,'registration_closed');
});

test('invalid input, other origins, spam bursts and expired data are handled',async t=>{
  const {call,db,env}=setup(t);
  assert.equal((await call('POST',{code:CODE_A,body:form('가'),origin:'https://evil.example'})).status,403);
  for(const [body,error] of [[form(''),'invalid_name'],[form('ㅈㅓㅇ'),'invalid_name'],[form('010-1234-5678'),'invalid_name'],[form('가',{phone:''}),'invalid_phone'],[form('가',{phone:undefined}),'invalid_phone'],[form('가',{phone:'12345'}),'invalid_phone'],[form('가',{attendance:'x'}),'invalid_attendance'],[form('가',{companions:11}),'invalid_companions'],
    [form('가',{companions:'1'}),'invalid_companions'],[form('가',{privacyConsent:false}),'privacy_consent_required'],[form('가',{mealNote:'땅콩'}),'meal_consent_required'],[form('가',{website:'x'}),'invalid_request']])
    assert.equal((await call('POST',{code:CODE_A,body})).data.error,error);
  assert.equal((await call('POST',{body:form('가')})).data.error,'confirmation_code_required');
  const letters='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let limited=0;for(let i=0;i<31;i++)if((await call('POST',{code:'ABCDEFGH'+letters[i%31]+'2',body:form('사람'+i)})).status===429)limited++;
  assert.equal(limited,1);
  t.mock.timers.setTime(Date.parse('2027-01-26T03:00:00Z'));
  await handleSiteBoardRequest(new Request('https://ekodi.kr/mission/board/api/saturday'),env);
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM ekodi_mission_saturday_event_rsvps').get().n,0,'names are deleted 30 days after the event');
});

test('decomposed Korean is stored composed; codes accept either spelling; costs need both prices',()=>{
  assert.equal(eventName('정찬균'.normalize('NFD')),'정찬균');
  assert.equal(eventCode('abcde-23456'),CODE_A);assert.equal(eventCode('ABCDE'),'');
  const rows=[{attendance:'join',companions:2},{attendance:'maybe',companions:1},{attendance:'cancel',companions:0}];
  assert.equal(eventSummary(rows,{}).cost.total,null);
  const s=eventSummary(rows,{mealPrice:20000,cafePrice:5000,budget:100000});
  assert.deepEqual([s.headcount,s.maybeHeadcount,s.companions,s.cost.total,s.costWithMaybe.total,s.budgetLeft],[3,2,2,75000,125000,25000]);
});

test('pages, home notice, my page and site management link to the same event',async()=>{
  const worker=await read('space-worker.js');
  assert.match(worker,/MISSION_SATURDAY_EVENT_PATH='\/ekodimission\/saturday\/2026-12-26'/);assert.match(worker,/frame-ancestors 'self'/);
  const page=await read('space/ekodimission-saturday-event.page'),client=await read('space/ekodimission-saturday-event.js');
  for(const field of ['name="name"','name="phone"','name="attendance"','name="companions"','name="mealNote"'])assert.ok(page.includes(field),field);
  assert.doesNotMatch(page,/style="|<script>(?!<)/,'strict CSP: no inline style or script');
  assert.match(client,/isComposing/);assert.match(client,/compositionend/);
  assert.match(await read('space/ekodimission-saturday-event-admin.page'),/noindex,nofollow,noarchive/);
  assert.match(await read('space/ekodimission-saturday.js'),/'2026-12-26':Object\.freeze\(\{tag:/);
  assert.equal((await read('space/ekodimission-my.page')).split('data-my-event').length,3);
  const hub=siteAdminHubMenu('ekodimission',{platformAdmin:true});
  assert.ok(hub.groups.flatMap(g=>g.items).some(i=>i.key==='yearend'&&i.href==='/ekodimission/saturday/2026-12-26/manage?embed=my'&&!i.top));
});

test('the 4:20 church departure is added once to the live row and stays under the manager\'s control',async t=>{
  const {call,db,env}=setup(t);
  await call();
  // the row exactly as production has it: every field except the later departure line, with a manager edit
  db.raw.prepare("UPDATE ekodi_mission_saturday_event_details SET public_json=json_set(json_remove(public_json,'$.departure'),'$.theme','고친 주제')").run();
  const next=()=>{const DB={raw:db.raw,prepare:db.prepare,batch:db.batch};env.DB=DB}; // a fresh isolate
  next();
  let event=(await call()).data.event;
  assert.deepEqual([event.departure,event.theme],['에코디교회에서 오후 4시 20분 출발','고친 주제']);
  assert.equal((await call('PUT',{path:'/admin',as:'boss',body:{...event,departure:'',expected:null,budget:null,mealPrice:null,cafePrice:null,registrationOpen:true}})).status,200);
  next();
  assert.equal((await call()).data.event.departure,'','a cleared line is not refilled');
});

test('logged-out visitors see apply and share on the home card and event page, and a clear returning-applicant label',async()=>{
  const home=await read('space/ekodimission-saturday.js'),shell=await read('space/ekodimission-shell.js'),page=await read('space/ekodimission-saturday-event.page');
  assert.match(home,/label:'신청하기',event:true/);assert.match(home,/special\.event\?'#apply':''/);
  for(const field of ['departure','address','mapUrl'])assert.ok(home.includes('data.event.'+field),field);
  assert.match(shell,/\[data-mission-saturday-actions\]\[data-event-href\]/);assert.match(shell,/\[data-saturday-event\] \[data-se-share-slot\]/);
  assert.match(page,/data-se-share-slot/);assert.match(page,/data-se="departure"/);
  assert.doesNotMatch(page,/다른 기기에서 신청했습니다/);assert.match(page,/이미 신청하셨나요\? 내 신청 확인·수정/);
});

test('the public applicant list is masked, omits declines, and only counts people who applied before the notice',async t=>{
  const {call}=setup(t);
  await call('POST',{code:CODE_A,body:form('먼저온이')});
  await call('POST',{code:CODE_B,body:form('홍길동',{phone:'010-9876-4321',mealNote:'땅콩 제외',mealConsent:true,listNotice:true})});
  await call('POST',{code:'KMNPQ23456',body:form('못가요',{phone:'010-1111-2222',attendance:'cancel',listNotice:true})});
  const {status,data,headers}=await call('GET',{path:'/applicants'});
  assert.equal(status,200);assert.match(headers.get('x-robots-tag'),/noindex/);
  assert.deepEqual(data,{ok:true,total:2,unnamed:1,rows:[{no:1,name:'홍○동',phone:'010-****-***1'}]});
  assert.doesNotMatch(JSON.stringify(data),/길|9876|땅콩|먼저/);
  // saving again on the page that carries the notice adds the earlier applicant
  await call('POST',{code:CODE_A,body:form('먼저온이',{listNotice:true})});
  assert.deepEqual((await call('GET',{path:'/applicants'})).data.rows.map(r=>r.name),['먼○○이','홍○동']);
  assert.equal((await call('POST',{path:'/applicants',body:{}})).status,405);
  const page=await read('space/ekodimission-saturday-event.page');
  assert.match(page,/data-se-tab="status"/);assert.match(page,/신청현황에는 이름과 연락처 일부를 가려/);
});

test('the confirmed restaurant clears only the original unconfirmed notice',async t=>{
  const {call,db,env}=setup(t);await call();
  const set=note=>{db.raw.prepare("UPDATE ekodi_mission_saturday_event_details SET public_json=json_set(public_json,'$.venueNote',?)").run(note);env.DB={raw:db.raw,prepare:db.prepare,batch:db.batch}};
  set('식당 예약은 확정 전입니다. 장소가 바뀌면 이 페이지에서 바로 안내합니다.');
  assert.equal((await call()).data.event.venueNote,'');
  set('주차는 건물 뒤편입니다.');
  assert.equal((await call()).data.event.venueNote,'주차는 건물 뒤편입니다.');
});

test('an application made before the list notice is named (masked) for the signed-in operator only',async t=>{
  const {call}=setup(t);
  await call('POST',{code:CODE_A,body:form('먼저온이')});
  const pub=(await call('GET',{path:'/applicants'})).data;
  assert.deepEqual([pub.total,pub.unnamed,pub.rows],[1,1,[]]);
  const boss=(await call('GET',{path:'/applicants',as:'boss'})).data;
  assert.equal(boss.unnamed,0);assert.equal(boss.rows[0].name,'먼○○이');assert.equal(boss.rows[0].operatorOnly,true);
  assert.match(boss.rows[0].phone,/^010-\*{4}-\*{3}\d$/);
});

test('운영자는 마감 뒤에도 신청을 대신 등록·수정하고, 감사 기록에는 이름을 남기지 않는다',async t=>{
  const {call,db}=setup(t);
  const {data}=await call();
  await call('PUT',{path:'/admin',as:'boss',body:{...data.event,expected:null,budget:null,mealPrice:null,cafePrice:null,registrationOpen:false}});
  const row={name:'새손님',phone:'010-1234-5678',attendance:'join',companions:1};
  assert.ok([401,403].includes((await call('POST',{path:'/admin',as:'member',body:row})).status));
  const added=await call('POST',{path:'/admin',as:'boss',body:row});assert.equal(added.status,200);
  const id=added.data.applicants[0].id;assert.equal(added.data.summary.headcount,2);
  for(const phone of ['','123',undefined])assert.equal((await call('POST',{path:'/admin',as:'boss',body:{...row,phone}})).data.error,'invalid_phone');
  assert.equal((await call('POST',{path:'/admin',as:'boss',body:{...row,name:''}})).status,400);
  assert.equal((await call('POST',{path:'/admin',as:'boss',body:{...row,companions:11}})).status,400);
  assert.equal((await call('POST',{path:'/admin',as:'boss',body:{...row,id:99999}})).status,404);
  const edited=await call('POST',{path:'/admin',as:'boss',body:{id,name:'고친이름',phone:'010-1234-5678',attendance:'cancel',companions:3}});
  assert.deepEqual([edited.data.applicants.length,edited.data.applicants[0].name,edited.data.applicants[0].attendance,edited.data.applicants[0].companions],[1,'고친이름','cancel',0]);
  assert.doesNotMatch(JSON.stringify(db.raw.prepare('SELECT * FROM ekodi_board_audit').all()),/새손님|고친이름|1234-5678/);
});

test('the scripture follows the common scripture of the day; only untouched seed text is replaced',async t=>{
  const {call,db,env}=setup(t);
  const plan=JSON.stringify(JSON.parse(await read('config/devotional-activities/2026-12.json')).days.find(d=>d.day===26).passage);
  assert.equal((await call()).data.event.scripture.replace('~','-'),JSON.parse(plan));
  const seed=MISSION_SHARE_SEEDS['2026-12-26'],reset=()=>{env.DB={raw:db.raw,prepare:db.prepare,batch:db.batch}};
  const stored=(sections,open,scripture)=>{
    db.raw.prepare('UPDATE ekodi_mission_saturday_event_share SET sections_json=?,is_open=?').run(JSON.stringify(sections),open);
    db.raw.prepare("UPDATE ekodi_mission_saturday_event_details SET public_json=json_set(public_json,'$.scripture',?)").run(scripture);reset();
  };
  const share=async()=>(await call('GET',{path:'/share',as:'boss'})).data;
  const old=seed.map((s,i)=>i===3||i===4?REPLACED_SHARE_SECTIONS[i-3]:s);
  stored(old,0,'사도행전 2:46~47');
  let data=await share();
  assert.equal(data.event.scripture,'요한일서 4:14~21');assert.deepEqual(data.share.sections,seed);assert.equal(data.share.open,false);
  const edited=old.map((s,i)=>i===4?{...s,body:'관리자가 쓴 묵상'}:s);
  stored(edited,1,'시편 23편');
  data=await share();
  assert.equal(data.event.scripture,'시편 23편');assert.equal(data.share.open,true);
  assert.equal(data.share.sections[3].body,seed[3].body);assert.equal(data.share.sections[4].body,'관리자가 쓴 묵상');
});

test('2026-12-27: 순서지는 시작 1시간 전 자동 공개되고 지난 모임도 열리며, 취소와 이후의 비공개 결정은 지킨다',async t=>{
  const row={meeting_date:'2026-12-26',starts_at:'17:00',status:'completed'},ms=v=>Date.parse(v);
  assert.equal(shareAutoOpen(row,'2026-12-26T07:10:00Z',ms('2026-12-26T06:59:00Z')),false);
  assert.equal(shareAutoOpen(row,'2026-12-26T07:10:00Z',ms('2026-12-27T15:30:00Z')),true);
  assert.equal(shareAutoOpen(row,'2026-12-28T00:00:00Z',ms('2026-12-28T01:00:00Z')),false);
  assert.equal(shareAutoOpen({...row,status:'cancelled'},'2026-12-23T00:00:00Z',ms('2026-12-28T01:00:00Z')),false);
  const {call}=setup(t);
  assert.equal((await call('GET',{path:'/share'})).status,403);
  t.mock.timers.setTime(ms('2026-12-28T00:00:00Z'));
  assert.equal((await call('GET',{path:'/share'})).status,200);
  assert.equal((await call()).data.event.shareOpen,true);
});
