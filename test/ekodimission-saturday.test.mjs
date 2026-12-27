import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MISSION_COAL_SATURDAY,handleSiteBoardRequest,missionSaturdayFor,missionSaturdayLastPast,missionKstToday,MISSION_SATURDAY_STARTED} from '../site-board-control.js';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const url='https://ekodi.kr/ekodimission/board/api/saturday';
const EVENING=['2026-11-07','2026-12-26']; // one-day 17:00 Saturdays

// member=true: the caller is a registered Mission member (writes allowed under site access tiers).
function fakeDb({member=false}={}){
  const events=new Map(),replies=new Map(),preferences=new Map(),privateResponses=new Map();
  let nextId=1;
  const board={board_id:'site:ekodimission:main',site_id:'ekodimission',tenant_slug:'ekodimission',status:'active',comments_enabled:1};
  return {
    events,replies,preferences,privateResponses,
    async batch() {},
    prepare(sql){
      const statement={
        args:[],
        bind(...args){this.args=args;return this},
        async run(){
          const a=this.args;
          if(sql.includes('INSERT OR IGNORE INTO ekodi_mission_saturday_events')){
            const start=new Date(a[0]+'T00:00:00Z'),until=new Date(a[1]+'T00:00:00Z');
            for(let time=start.getTime();time<=until.getTime();time+=7*86400000){
              const date=new Date(time).toISOString().slice(0,10);
              const key=a[2]+'|'+date;
              if(!events.has(key))events.set(key,{meeting_date:date,starts_at:EVENING.includes(date)?'17:00':'11:00',venue:'에코디교회',title:'토요 성경토론과 함께하는 식사',status:date<a[3]?'completed':'scheduled'});
            }
          }
          if(sql.includes("SET starts_at='17:00'")){
            for(const date of EVENING.filter(d=>sql.includes(d))){
              const item=events.get(a[0]+'|'+date);
              if(item?.starts_at==='11:00'&&item.status==='scheduled'&&
                item.venue==='에코디교회'&&item.title==='토요 성경토론과 함께하는 식사')
                item.starts_at='17:00';
            }
          }
          if(sql.includes("SET starts_at='17:00',venue=?,title=?")){
            const item=events.get(a[2]+'|2026-12-26');
            if(item?.status==='scheduled'&&item.venue==='에코디교회'&&item.title==='토요 성경토론과 함께하는 식사')
              Object.assign(item,{starts_at:'17:00',venue:a[0],title:a[1]});
          }
          if(sql.includes("SET starts_at='09:20',venue=?,title=?")){
            const item=events.get(a[2]+'|2026-12-05');
            if(item?.starts_at==='11:00'&&item.status==='scheduled'&&
              item.venue==='에코디교회'&&item.title==='토요 성경토론과 함께하는 식사')
              Object.assign(item,{starts_at:'09:20',venue:a[0],title:a[1]});
          }
          if(sql.includes("SET starts_at='11:00'")){
            for(const [key,item] of events){
              if(key.startsWith(a[0]+'|')&&item.meeting_date>'2026-11-07'&&!(sql.includes("meeting_date<>'2026-12-26'")&&item.meeting_date==='2026-12-26')&&item.meeting_date>=a[1]&&
                item.starts_at==='17:00'&&item.status==='scheduled'&&
                item.venue==='에코디교회'&&item.title==='토요 성경토론과 함께하는 식사')
                item.starts_at='11:00';
            }
          }
          if(sql.includes("UPDATE ekodi_mission_saturday_events")&&!sql.includes('SET starts_at')){
            for(const item of events.values())if(item.meeting_date<a[1]&&item.status==='scheduled')item.status='completed';
          }
          if(sql.includes('INSERT INTO ekodi_mission_recurring_participation')){
            preferences.set(a[0]+'|'+a[1],{enabled:a[2]});
          }
          if(sql.includes('INSERT INTO ekodi_mission_saturday_private_rsvp')){
            privateResponses.set(a[0]+'|'+a[1]+'|'+a[2],{attendance:a[3]});
          }
          if(sql.includes('DELETE FROM ekodi_mission_saturday_private_rsvp')){
            privateResponses.delete(a[0]+'|'+a[1]+'|'+a[2]);
          }
          if(sql.includes('INSERT INTO ekodi_mission_saturday_replies')){
            const key=a[0]+'|'+a[1]+'|'+a[2],old=replies.get(key);
            replies.set(key,{id:old?.id||nextId++,author_person_id:a[2],display_name:a[3],body:a[4],attendance:a[5],created_at:old?.created_at||a[6],updated_at:a[7],meeting_date:a[1],status:'published'});
          }
          return {success:true};
        },
        async first(){
          if(sql.includes('FROM ekodi_board_instances'))return board;
          if(sql.includes('FROM ekodi_board_memberships'))return member?{role:'member',status:'active'}:null;
          if(sql.includes('FROM ekodi_mission_saturday_events'))return events.get(this.args[0]+'|'+this.args[1])||null;
          if(sql.includes('SELECT enabled FROM ekodi_mission_recurring_participation'))return preferences.get(this.args[0]+'|'+this.args[1])||null;
          if(sql.includes('SELECT attendance FROM ekodi_mission_saturday_private_rsvp'))return privateResponses.get(this.args[0]+'|'+this.args[1]+'|'+this.args[2])||null;
          if(sql.includes('SELECT COUNT(*) AS n FROM ('))return {n:0};
          return null;
        },
        async all(){
          if(sql.includes('FROM ekodi_mission_saturday_events')){
            const a=this.args;
            const items=[...events.values()].filter(x=>x.meeting_date>=a[1]&&x.meeting_date<a[2]&&
              (a[3]==='all'||x.meeting_date.slice(0,4)===a[4])&&
              (a[5]==='all'||x.meeting_date.slice(5,7)===a[6])&&
              x.meeting_date<a[7]&&(a[8]===0||x.title!=='토요 성경토론과 함께하는 식사')).sort((left,right)=>right.meeting_date.localeCompare(left.meeting_date));
            return {results:items.slice(0,a[9])};
          }
          if(sql.includes('FROM ekodi_mission_saturday_replies')){
            return {results:[...replies.values()].filter(item=>item.meeting_date===this.args[1]).sort((a,b)=>a.id-b.id)};
          }
          return {results:[]};
        }
      };
      return statement;
    }
  };
}

function env(db){
  return {
    DB:db,
    CONTROL_API:{
      async fetch(req){
        return new Response(JSON.stringify({authenticated:true,role:'admin',email:'saturday-tester@example.org'}),{status:req.headers.has('authorization')?200:401,headers:{'content-type':'application/json'}});
      }
    }
  };
}

const request=(method='GET',payload=null,auth=false,origin='https://ekodi.kr')=>new Request(url,{
  method,headers:{...(auth?{authorization:'Bearer fake-verified-test-token'}:{}),...(method==='POST'?{'content-type':'application/json',origin}:{})},
  ...(payload?{body:JSON.stringify(payload)}:{})
});

test('a logged-in account that is not a registered member may reply but not set recurring attendance',async()=>{
  const db=fakeDb(),e=env(db);
  const state=await (await handleSiteBoardRequest(request('GET',null,true),e)).json();
  // Owner decision 2026-12-01: any logged-in account may leave a Saturday reply.
  const reply=await handleSiteBoardRequest(request('POST',{meetingDate:state.meeting.date,displayName:'방문자',attendance:'join',body:'참석',publicConsent:true},true),e);
  assert.equal(reply.status,200);
  assert.equal(db.replies.size,1);
  const rsvp=await handleSiteBoardRequest(new Request(url+'/participation',{method:'POST',
    headers:{authorization:'Bearer fake-verified-test-token','content-type':'application/json',origin:'https://ekodi.kr'},
    body:JSON.stringify({attendance:'attend'})}),e);
  assert.equal(rsvp.status,403);
  assert.equal((await rsvp.json()).error,'member_registration_required');
});

test('KST weekly dates always target Saturday with year-end rollover',()=>{
  assert.equal(missionSaturdayFor('2026-10-29'),'2026-10-31');
  assert.equal(missionSaturdayFor('2026-10-31'),'2026-10-31');
  assert.equal(missionSaturdayFor('2026-11-01'),'2026-11-07');
  assert.equal(missionSaturdayFor('2026-12-31'),'2027-01-02');
});

test('KST midnight rolls current Saturday into last history and advances RSVP Sunday',()=>{
  const before=new Date('2026-10-31T14:59:59Z');
  const after=new Date('2026-10-31T15:00:00Z');
  assert.equal(missionKstToday(before),'2026-10-31');
  assert.equal(missionKstToday(after),'2026-11-01');
  assert.equal(missionSaturdayFor(missionKstToday(before)),'2026-10-31');
  assert.equal(missionSaturdayFor(missionKstToday(after)),'2026-11-07');
  assert.equal(missionSaturdayLastPast('2026-10-31'),'2026-10-24');
  assert.equal(missionSaturdayLastPast('2026-11-07'),'2026-10-31');
  assert.equal(MISSION_SATURDAY_STARTED,'2024-02-03');
});

test('anonymous visitors can see a single upcoming weekly meeting but cannot submit a reply',async()=>{
  const db=fakeDb(),e=env(db);
  const one=await handleSiteBoardRequest(request(),e);
  assert.equal(one.status,200);
  const state=await one.json();
  assert.equal(state.ok,true);
  const coal=state.meeting.date===MISSION_COAL_SATURDAY.date;
  assert.equal(state.meeting.venue,coal?MISSION_COAL_SATURDAY.venue:state.meeting.date==='2026-12-26'?'채선당 목포남악점':'에코디교회');
  assert.equal(state.meeting.time,EVENING.includes(state.meeting.date)?'17:00':coal?'09:20':'11:00');
  assert.equal(state.me.authenticated,false);
  assert.equal(state.replies.length,0);
  assert.ok(db.events.size>=151,'All historical Saturdays and eight future dates must be registered');
  assert.equal(db.events.get('site:ekodimission:main|2024-02-03')?.status,'completed');
  const firstCount=db.events.size;
  await handleSiteBoardRequest(request(),e);
  assert.equal(db.events.size,firstCount,'Repeated visits must not create duplicate weekly events');
  const attempt=await handleSiteBoardRequest(request('POST',{meetingDate:state.meeting.date,displayName:'방문자',attendance:'join',body:'참석합니다',publicConsent:true}),e);
  assert.equal(attempt.status,401);
});

test('verified members create or revise one public answer per date; contact details are rejected',async()=>{
  const db=fakeDb({member:true}),e=env(db);
  const first=await (await handleSiteBoardRequest(request(),e)).json();
  const meetingDate=first.meeting.date;
  const payload={meetingDate,displayName:'말씀친구',attendance:'join',body:'이번 주 토요모임에 참여하겠습니다.',publicConsent:true};
  const added=await handleSiteBoardRequest(request('POST',payload,true),e);
  assert.equal(added.status,200);
  const created=await added.json();
  assert.equal(created.me.authenticated,true);
  assert.equal(created.replies.length,1);
  assert.equal(created.replies[0].own,true);
  assert.equal(created.replies[0].body,payload.body);
  const revised=await (await handleSiteBoardRequest(request('POST',{...payload,attendance:'question',body:'식사도 함께하나요?'},true),e)).json();
  assert.equal(revised.replies.length,1);
  assert.equal(revised.replies[0].attendance,'question');
  assert.equal(db.replies.size,1);
  const guest=await (await handleSiteBoardRequest(request(),e)).json();
  // Site access tiers: anonymous visitors see the meeting, never names or replies.
  assert.equal(guest.restricted,true);
  assert.equal(guest.replies.length,0);
  assert.equal(JSON.stringify(guest).includes('말씀친구'),false);
  assert.equal(JSON.stringify(guest).includes('saturday-tester@example.org'),false);
  const privateReply=await handleSiteBoardRequest(request('POST',{...payload,body:'010-1234-5678로 연락주세요'},true),e);
  assert.equal(privateReply.status,400);
  const staleDate=await handleSiteBoardRequest(request('POST',{...payload,meetingDate:'2020-01-01'},true),e);
  assert.equal(staleDate.status,409);
  const crossOrigin=await handleSiteBoardRequest(request('POST',payload,true,'https://example.org'),e);
  assert.equal(crossOrigin.status,403);
});


test('reply is optional for attendance registration and may be added or cleared later',async()=>{
  const db=fakeDb({member:true}),e=env(db);
  const initial=await (await handleSiteBoardRequest(request(),e)).json();
  const base={meetingDate:initial.meeting.date,displayName:'참여자',attendance:'join',publicConsent:true};
  const blank=await handleSiteBoardRequest(request('POST',{...base,body:''},true),e);
  assert.equal(blank.status,200);
  let state=await blank.json();
  assert.equal(state.replies.length,1);
  assert.equal(state.replies[0].body,'');
  assert.equal(state.replies[0].attendance,'join');
  const withReply=await handleSiteBoardRequest(request('POST',{...base,body:'함께하겠습니다.'},true),e);
  assert.equal(withReply.status,200);
  state=await withReply.json();
  assert.equal(state.replies[0].body,'함께하겠습니다.');
  const cleared=await handleSiteBoardRequest(request('POST',{...base,attendance:'question',body:'   '},true),e);
  assert.equal(cleared.status,200);
  state=await cleared.json();
  assert.equal(state.replies[0].body,'');
  assert.equal(state.replies[0].attendance,'question');
  assert.equal(db.replies.size,1,'One person has one editable registration per meeting');
  const omitted=await handleSiteBoardRequest(request('POST',{...base,attendance:'cancel'},true),e);
  assert.equal(omitted.status,200);
  state=await omitted.json();
  assert.equal(state.replies[0].body,'');
  assert.equal(state.replies[0].attendance,'cancel');
  assert.equal((await handleSiteBoardRequest(request('POST',{...base,publicConsent:false},true),e)).status,400);
  assert.equal((await handleSiteBoardRequest(request('POST',{...base,displayName:'가'},true),e)).status,400);
  assert.equal((await handleSiteBoardRequest(request('POST',{...base,attendance:'invalid'},true),e)).status,400);
});

test('registration history includes the first 2024-02-03 Saturday and remains paginated',async()=>{
  const db=fakeDb(),e=env(db);
  const api='https://ekodi.kr/ekodimission/board/api/saturday/history';
  const first=await handleSiteBoardRequest(new Request(api+'?year=2024&limit=24'),e);
  assert.equal(first.status,200);
  const data=await first.json();
  assert.equal(data.ok,true);
  assert.equal(data.startedOn,'2024-02-03');
  assert.equal(data.years.at(-1),'2024');
  assert.equal(data.items.length,24);
  assert.ok(data.items.every(entry=>entry.date.startsWith('2024-')));
  assert.ok(data.nextCursor);
  let cursor=data.nextCursor;
  let all=[...data.items];
  while(cursor){
    const response=await handleSiteBoardRequest(new Request(api+'?year=2024&limit=24&cursor='+cursor),e);
    assert.equal(response.status,200);
    const page=await response.json();
    all.push(...page.items);
    cursor=page.nextCursor;
  }
  assert.equal(all.at(-1).date,'2024-02-03');
  assert.equal(new Set(all.map(item=>item.date)).size,all.length);
  assert.equal(all.length,48,'Saturdays 2024-02-03 through 2024-12-28 inclusive');
  assert.equal(all.at(-1).time,'11:00');
  assert.equal(all.at(-1).venue,'에코디교회');
  const special=await (await handleSiteBoardRequest(new Request(api+'?special=1&limit=24'),e)).json();
  assert.equal(special.special,true);
  assert.ok(special.items.every(item=>item.title!=='토요 성경토론과 함께하는 식사'));
  const october=await (await handleSiteBoardRequest(new Request(api+'?year=2024&month=02'),e)).json();
  assert.equal(october.items.length,4,'February 2024 contains four Saturdays, starting 2024-02-03');
  assert.equal(october.items.at(-1).date,'2024-02-03');
  const invalid=await handleSiteBoardRequest(new Request(api+'?year=2023'),e);
  assert.equal(invalid.status,400);
  const invalidCursor=await handleSiteBoardRequest(new Request(api+'?cursor=INVALID'),e);
  assert.equal(invalidCursor.status,400);
  const repeat=await handleSiteBoardRequest(new Request(api+'?year=2024&limit=1'),e);
  assert.equal(repeat.status,200);
  const size=db.events.size;
  await handleSiteBoardRequest(new Request(api+'?year=2024&limit=1'),e);
  assert.equal(db.events.size,size,'Repeated archive reads are idempotent');
});

test('private recurring RSVP uses explicit opt-in, allows one-off changes, and never marks verified attendance',async()=>{
  const db=fakeDb({member:true}),e=env(db),privateUrl=url+'/participation';
  const call=(method='GET',payload,authenticated=true,origin='https://ekodi.kr')=>handleSiteBoardRequest(
    new Request(privateUrl,{method,headers:{...(authenticated?{authorization:'Bearer fake-verified-test-token'}:{}),...(method==='POST'?{'content-type':'application/json',origin}:{})},
      ...(payload?{body:JSON.stringify(payload)}:{})}),e);
  assert.equal((await call('GET',null,false)).status,401);
  assert.equal((await call('POST',{kind:'recurring',enabled:true},false)).status,401);
  const initial=await (await call()).json();
  assert.equal(initial.recurring,false);
  assert.equal(initial.planned,'maybe');
  assert.equal(initial.actualAttendance,'not_verified');
  assert.equal(initial.managerSummary,undefined);
  assert.equal((await call('POST',{kind:'recurring',enabled:'yes'})).status,400,'explicit boolean consent is required');
  const enabled=await (await call('POST',{kind:'recurring',enabled:true})).json();
  assert.equal(enabled.recurring,true);
  assert.equal(enabled.planned,'join');
  assert.equal(db.preferences.size,1);
  assert.equal(db.replies.size,0,'no automatic public comment or per-event public consent');
  const meetingDate=enabled.meeting.date;
  const absent=await (await call('POST',{kind:'meeting',meetingDate,attendance:'cancel'})).json();
  assert.equal(absent.planned,'cancel');
  assert.equal(absent.override,'cancel');
  assert.equal((await call('POST',{kind:'meeting',meetingDate,attendance:'maybe'})).status,200);
  assert.equal((await (await call()).json()).planned,'maybe');
  assert.equal((await call('POST',{kind:'meeting',meetingDate,attendance:'join'})).status,200);
  assert.equal((await (await call()).json()).planned,'join');
  assert.equal((await call('POST',{kind:'meeting',meetingDate,attendance:'default'})).status,200);
  assert.equal((await (await call()).json()).override,null);
  assert.equal((await (await call()).json()).planned,'join','recurring setting resumes after clearing one-off override');
  assert.equal((await call('POST',{kind:'meeting',meetingDate:'2020-01-01',attendance:'join'})).status,409);
  assert.equal((await call('POST',{kind:'meeting',meetingDate,attendance:'unknown'})).status,400);
  assert.equal((await call('POST',{kind:'recurring',enabled:true},true,'https://other.example')).status,403);
  const ended=await (await call('POST',{kind:'recurring',enabled:false})).json();
  assert.equal(ended.recurring,false);
  assert.equal(ended.planned,'maybe');
  assert.equal(db.privateResponses.size,0);
  assert.equal(db.replies.size,0);
  assert.equal(JSON.stringify(ended).includes('saturday-tester@example.org'),false);
  const meeting=db.events.get('site:ekodimission:main|'+meetingDate);
  meeting.status='cancelled';
  assert.equal((await call('POST',{kind:'meeting',meetingDate,attendance:'join'})).status,409);
});

test('recurring RSVP remains person-private and is not shared across authenticated accounts',async()=>{
  const db=fakeDb({member:true}),e=env(db),privateUrl=url+'/participation';
  e.CONTROL_API.fetch=async request=>{
    const email=String(request.headers.get('authorization')).includes('second')?'second@example.org':'first@example.org';
    return new Response(JSON.stringify({authenticated:true,role:'admin',email}),{status:200});
  };
  const get=key=>handleSiteBoardRequest(new Request(privateUrl,{headers:{authorization:'Bearer '+key}}),e);
  const put=(key,data)=>handleSiteBoardRequest(new Request(privateUrl,{method:'POST',
    headers:{authorization:'Bearer '+key,origin:'https://ekodi.kr','content-type':'application/json'},body:JSON.stringify(data)}),e);
  await put('first',{kind:'recurring',enabled:true});
  const first=await (await get('first')).json(),second=await (await get('second')).json();
  assert.equal(first.recurring,true);
  assert.equal(second.recurring,false);
  assert.equal(second.planned,'maybe');
  assert.equal(db.preferences.size,1);
});

test('Mission landing, login state and image remain first-party and without hardcoded replies',async()=>{
 const [page,client,shell,css,worker]=await Promise.all([
  read('space/ekodimission.page'),read('space/ekodimission-saturday.js'),
  read('space/ekodimission-shell.js'),read('space/ekodimission-shell.css'),read('space-worker.js')
 ]);
 assert.doesNotMatch(page,/open-table-meal-260925.jpg/);
 assert.match(page,/data-mission-public-photo/);
 assert.doesNotMatch(page,/mission-table-hero\.svg/);
 assert.match(page,/data-mission-saturday/);
 assert.match(page,/publicConsent/);
 assert.match(page,/<label>답글 \(선택\)<textarea[^>]+name="body"[^>]*><\/textarea><\/label>/);
 assert.doesNotMatch(page,/<textarea[^>]*name="body"[^>]*required/);
 assert.match(client,/filter\(item=>String\(item\.body\|\|''\)\.trim\(\)\)/);
 assert.match(client,/\bPOST\b|method:'POST'/);
 assert.match(client,/credentials:'same-origin'/);
  const publicRoster=client.slice(client.indexOf('function renderReplies(items){'),client.indexOf('function mountAttendanceTabs(){'));
  assert.ok(publicRoster.includes("row.textContent=item.displayName.trim()"));
  assert.ok(!publicRoster.includes("item.body")&&!publicRoster.includes("createdAt")&&!publicRoster.includes("privateRsvp")&&!publicRoster.includes("innerHTML"));
 assert.match(shell,/\/ekodimission\/board\/api\/me/);
 assert.doesNotMatch(shell,/로그인됨|비로그인|로그인 확인 중/);
 assert.match(shell,/verifiedToken=token;paintMissionAuth\('in',data\.account\)/);
 assert.match(shell,/로그아웃/);
 assert.match(shell,/normalizeMissionFooter/);
 assert.match(css,/\.mission-auth-actions/);
 assert.match(worker,/\/ekodimission\/assets\/saturday.js/);
});

test('Sunday headline, live rollover, history browser and first-party asset remain connected',async()=>{
 const [home,client,history,activities,worker]=await Promise.all([
   read('space/ekodimission.page'),read('space/ekodimission-saturday.js'),
   read('space/ekodimission-saturday-history.js'),read('space/ekodimission-activities.page'),
   read('space-worker.js')
 ]);
 assert.doesNotMatch(home,/2024년 2월 3일부터/);
  assert.ok(home.includes('<section class="mission-home-switcher"'));
  assert.match(home,/<section class="activities mission-home-current"/);
 assert.match(client,/heading\.textContent=day==='Sun'\?'다음 토요모임':'이번 주 토요모임'/);
 assert.match(client,/refreshAfterDayChange/);
 assert.match(history,/data-saturday-history-more/);
 assert.match(activities,/data-mission-saturday-history/);
 assert.doesNotMatch(activities+history,/2024년 2월 3일부터|지난 모임 일정'|일정 기록/,'행마다 같은 문구를 반복하지 않는다');
 assert.match(worker,/\/ekodimission\/assets\/saturday-history.js/);
});

test('2026-11-07 and 2026-12-26 only meet at 17:00, all other Saturdays at 11:00',async()=>{
  const db=fakeDb();
  await handleSiteBoardRequest(request(),env(db));
  assert.equal(db.events.get('site:ekodimission:main|2026-11-07')?.starts_at,'17:00');
  for(const date of ['2026-11-14','2026-11-21','2026-11-28']){
    assert.equal(db.events.get('site:ekodimission:main|'+date)?.starts_at,'11:00');
  }
  assert.equal(db.events.get('site:ekodimission:main|2026-10-31')?.starts_at,'11:00');
  assert.equal(db.events.get('site:ekodimission:main|2026-12-26')?.starts_at,'17:00');
  assert.equal(db.events.get('site:ekodimission:main|2026-12-19')?.starts_at,'11:00');
  const canonical=await read('site-board-control.js');
  assert.match(canonical,/CASE WHEN meeting_date IN \('2026-11-07','2026-12-26'\) THEN '17:00' ELSE '11:00' END/);
  assert.match(canonical,/meeting_date>'2026-11-07' AND meeting_date<>'2026-12-26' AND meeting_date>=\?\s+AND starts_at='17:00'/);
  const display=await read('space/ekodimission-saturday.js');
  assert.match(display,/data\.meeting\.time/);
  const history=await read('space/ekodimission-saturday-history.js');
  assert.match(history,/meeting\.time/);
});

test('existing upcoming defaults are reconciled, custom or cancelled rows and past history are preserved',async()=>{
  const db=fakeDb(),e=env(db),prefix='site:ekodimission:main|';
  await handleSiteBoardRequest(request(),e);
  const next=missionSaturdayFor(missionKstToday());
  const later=weeks=>{
    const at=new Date(next+'T00:00:00Z');
    at.setUTCDate(at.getUTCDate()+weeks*7);
    return at.toISOString().slice(0,10);
  };
  // Seed legacy persisted defaults and independent operator exceptions in upcoming weeks.
  const oldDefault=db.events.get(prefix+later(1));
  oldDefault.starts_at='17:00';
  const customTime=db.events.get(prefix+later(2));
  customTime.starts_at='15:30';
  const customVenue=db.events.get(prefix+later(3));
  customVenue.starts_at='17:00';customVenue.venue='사역지 현장';
  const customTitle=db.events.get(prefix+later(4));
  customTitle.starts_at='17:00';customTitle.title='현장 봉사 활동';
  const cancelled=db.events.get(prefix+later(5));
  cancelled.starts_at='17:00';cancelled.status='cancelled';
  const historical=db.events.get(prefix+'2026-10-31');
  historical.starts_at='11:00';historical.status='completed';
  await handleSiteBoardRequest(request(),e);
  assert.equal(oldDefault.starts_at,'11:00','mistaken future 17:00 default is restored');
  assert.equal(customTime.starts_at,'15:30','custom time is kept');
  assert.equal(customVenue.starts_at,'17:00','custom venue is not rewritten');
  assert.equal(customTitle.starts_at,'17:00','custom title is not rewritten');
  assert.equal(cancelled.starts_at,'17:00','cancelled date is unchanged');
  assert.equal(historical.starts_at,'11:00','past dates are unchanged');
  assert.equal(db.events.get(prefix+'2026-11-07')?.starts_at,'17:00','one-day exception remains');
  await handleSiteBoardRequest(request(),e);
  assert.equal(oldDefault.starts_at,'11:00','reconciliation is idempotent');
});
test('mission public activities have per-activity sharing and a compact navigation',async()=>{
  const shell=await read('space/ekodimission-shell.js');
  for(const term of ['mountMissionShares','mission-activity-row','navigator.share','navigator.clipboard.writeText','mission-nav-more','mission-nav-mobile','meetingDate','meeting=']){
    assert.ok(shell.includes(term),term);
  }
  const css=await read('space/ekodimission-shell.css');
  assert.match(css,/mission-nav-more/);
  const archive=await read('space/ekodimission-saturday-history.js');
  assert.match(archive,/sharedDate/);
});

test('2026-12-05 Saturday becomes the coal-delivery joint meeting without overwriting operator edits',async t=>{
  // 그 토요일 이전 시점으로 고정한다(지난 날짜는 'completed'로 바뀌므로 실제 시계에 기대면 12/6부터 깨진다).
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-01T00:00:00Z')});
  const db=fakeDb(),e=env(db),key='site:ekodimission:main|2026-12-05';
  db.events.set(key,{meeting_date:'2026-12-05',starts_at:'11:00',venue:'에코디교회',title:'토요 성경토론과 함께하는 식사',status:'scheduled'});
  await handleSiteBoardRequest(request(),e);
  // The meeting closes itself once its KST date has passed, so the expected status
  // follows the clock instead of breaking every PR the day after the event.
  const expectedStatus=missionKstToday()>'2026-12-05'?'completed':'scheduled';
  assert.deepEqual({...db.events.get(key)},{meeting_date:'2026-12-05',starts_at:'09:20',venue:'에코디교회 집결 → 목포 서산초등학교 후문',title:'토요모임 · 제12회 사랑의 연탄 배달',status:expectedStatus});
  const edited=fakeDb(),editedKey=key;
  edited.events.set(editedKey,{meeting_date:'2026-12-05',starts_at:'09:30',venue:'운영진 지정 장소',title:'운영진 수정',status:'scheduled'});
  await handleSiteBoardRequest(request(),env(edited));
  assert.equal(edited.events.get(editedKey).starts_at,'09:30');
  assert.equal(edited.events.get(editedKey).venue,'운영진 지정 장소');
  const client=await read('space/ekodimission-saturday.js');
  assert.match(client,/'2026-12-05':Object\.freeze\(\{tag:'토요모임 · 연탄 나눔 봉사',href:'\/volunteer\/activities\/2026-coal-delivery'/);
  assert.match(client,/고전 16:14/);
  assert.match(client,/공동식사와 묵상모임/);
  const list=await read('space/ekodimission-activities.page');
  // 2026-12-05 행사 종료 후 신청 안내는 완료 기록과 현장 사진 링크로 바뀐다.
  assert.match(list,/href="\/volunteer\/activities\/2026-coal-delivery\/photos"/);
  assert.doesNotMatch(list,/11월 27일 낮 12시까지/);
});

test('2026-12-26 already saved at 11:00 moves to 17:00 once, stays there, and the next week keeps 11:00',async t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-23T05:00:00Z')});
  const db=fakeDb(),e=env(db),key='site:ekodimission:main|2026-12-26';
  db.events.set(key,{meeting_date:'2026-12-26',starts_at:'11:00',venue:'에코디교회',title:'토요 성경토론과 함께하는 식사',status:'scheduled'});
  for(let i=0;i<2;i++){
    const state=await (await handleSiteBoardRequest(request(),e)).json();
    assert.equal(state.meeting.date,'2026-12-26');assert.equal(state.meeting.time,'17:00');
  }
  assert.equal(db.events.get('site:ekodimission:main|2027-01-02')?.starts_at,'11:00');
});
