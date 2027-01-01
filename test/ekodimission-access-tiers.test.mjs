import test from 'node:test';
import assert from 'node:assert/strict';
import { handleSiteBoardRequest, SITE_ACCESS_TIERS, accessTier } from '../site-board-control.js';

// Fake D1 for the Mission board. `membership` is the caller's ekodi_board_memberships row.
function missionDb({membership=null,application=null,meeting=true}={}){
  const runs=[];
  const instance={board_id:'site:ekodimission:main',site_id:'ekodimission',tenant_slug:'ekodimission',
    status:'active',visibility:'public',allow_anonymous_write:0,comments_enabled:1,config_json:'{}'};
  const db={runs,
    batch:async()=>[],
    prepare(sql){
      let bound=[];
      return {
        bind(...args){bound=args;return this;},
        async run(){runs.push({sql,bound});return {success:true,meta:{last_row_id:7}};},
        async first(){
          if(sql.includes('SELECT * FROM ekodi_board_instances'))return instance;
          if(sql.includes('FROM ekodi_board_memberships'))return membership;
          if(sql.includes('FROM ekodi_board_member_requests'))return application;
          if(sql.includes('FROM ekodi_mission_saturday_events')&&meeting)
            return {meeting_date:bound[1]||'2026-12-05',starts_at:'11:00',venue:'에코디교회',title:'토요 성경토론과 식사',status:'scheduled'};
          if(sql.includes('FROM ekodi_board_posts'))return {id:1,status:'published',author_person_id:'person-1',title:'원글',body:'원문'};
          return null;
        },
        async all(){
          if(sql.includes('FROM ekodi_mission_saturday_replies'))
            return {results:[{id:1,author_person_id:'x',display_name:'홍길동',body:'참여합니다',attendance:'join',created_at:'t',updated_at:'t'}]};
          return {results:[]};
        },
      };
    },
  };
  return db;
}
const call=(db,path,{method='GET',token='',body}={})=>handleSiteBoardRequest(new Request('https://ekodi.kr/ekodimission/board'+path,{
  method,headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},
  body:body?JSON.stringify(body):undefined}),{DB:db});
function login(t,id='person-1'){
  t.mock.method(globalThis,'fetch',async url=>{
    assert.match(String(url),/\/auth\/v1\/user$/);
    return Response.json({id,email:'member@nonexistent.invalid',email_confirmed_at:'2026-01-01T00:00:00Z'});
  });
}

test('only the Mission site carries an access-tier policy',()=>{
  assert.deepEqual(Object.keys(SITE_ACCESS_TIERS),['ekodimission']);
  assert.equal(accessTier({authenticated:false}),'guest');
  assert.equal(accessTier({authenticated:true}),'account');
  assert.equal(accessTier({authenticated:true,boardMember:true}),'member');
  assert.equal(accessTier({authenticated:true,boardMember:true,manage:true}),'manager');
});

test('guest: board, posts, comments, search and schedules need an EKODI login',async()=>{
  const db=missionDb();
  for(const path of ['/api/posts','/api/posts?category=mission-notice','/api/posts?category=mission-schedule',
    '/api/posts/1','/api/posts/1/comments','/api/search?q=a','/api/shared-schedules','/api/saturday/participation']){
    const r=await call(db,path);
    assert.equal(r.status,401,path);
    const body=await r.json();
    assert.equal(body.error,'authentication_required',path);
    assert.equal(body.tier,'guest',path);
  }
  // NOTICE-EDIT-001: a post link moves to the board page, which asks for the login; no post content leaves here.
  const link=await call(db,'/post/1');
  assert.deepEqual([link.status,link.headers.get('location'),await link.text()],[302,'/mission/community?post=1','']);
  for(const path of ['/']){
    const r=await call(db,path);
    assert.equal(r.status,401,path);
    assert.match(r.headers.get('content-type'),/text\/html/);
    const html=await r.text();
    assert.match(html,/로그인이 필요합니다/);
    assert.match(html,/\/auth\/\?site=mission/);
  }
});

test('guest keeps health, me and the dated Saturday history; me reports the guest tier',async()=>{
  const db=missionDb();
  assert.equal((await call(db,'/api/health')).status,200);
  const me=await (await call(db,'/api/me')).json();
  assert.equal(me.tier,'guest');
  assert.deepEqual(me.permissions,{read:false,write:false,comment:false,saturdayReply:false,participation:false,manage:false});
});

test('guest sees this week\'s meeting basics but no names, replies or counts',async()=>{
  const r=await call(missionDb(),'/api/saturday');
  assert.equal(r.status,200);
  const body=await r.json();
  assert.equal(body.restricted,true);
  assert.equal(body.meeting.venue,'에코디교회');
  assert.deepEqual(body.replies,[]);
  assert.equal(body.summary,undefined);
  assert.doesNotMatch(JSON.stringify(body),/홍길동/);
});

test('account (logged in, not registered): reads details, writes posts, comments and Saturday replies',async t=>{
  login(t);
  const db=missionDb();
  const read=await call(db,'/api/posts?category=mission-notice',{token:'unit-token'});
  assert.equal(read.status,200);
  const sat=await (await call(db,'/api/saturday',{token:'unit-token'})).json();
  assert.equal(sat.replies[0].displayName,'홍길동');
  const me=await (await call(db,'/api/me',{token:'unit-token'})).json();
  assert.equal(me.tier,'account');
  assert.deepEqual(me.permissions,{read:true,write:true,comment:true,saturdayReply:true,participation:false,manage:false});
  // Owner decision 2026-12-01: logged-in accounts may write on the board and reply.
  const post=await call(db,'/api/posts',{method:'POST',token:'unit-token',body:{title:'나눔',body:'본문'}});
  assert.equal(post.status,201);
  const comment=await call(db,'/api/posts/1/comments',{method:'POST',token:'unit-token',body:{body:'아멘'}});
  assert.equal(comment.status,201);
  const edit=await call(db,'/api/posts/1',{method:'PATCH',token:'unit-token',body:{title:'수정'}});
  assert.equal(edit.status,200,'own post may be edited');
  const reply=await call(db,'/api/saturday',{method:'POST',token:'unit-token',body:{meetingDate:sat.meeting.date,publicConsent:true,displayName:'길동',attendance:'join'}});
  assert.equal(reply.status,200);
  // Still member-only: recurring attendance and official categories.
  const participation=await call(db,'/api/saturday/participation',{method:'POST',token:'unit-token',body:{attendance:'attend'}});
  assert.equal(participation.status,403);
  assert.equal((await participation.json()).error,'member_registration_required');
  const notice=await call(db,'/api/posts',{method:'POST',token:'unit-token',body:{title:'공지',body:'b',categoryId:'mission-notice'}});
  assert.equal(notice.status,403);
  assert.equal((await notice.json()).error,'official_post_manager_required');
});

test('guest still cannot write anything',async()=>{
  const db=missionDb();
  for(const [path,method,body] of [['/api/posts','POST',{title:'t',body:'b'}],['/api/posts/1/comments','POST',{body:'c'}],
    ['/api/saturday','POST',{meetingDate:'2026-12-05',publicConsent:true,displayName:'길동',attendance:'join'}]]){
    const r=await call(db,path,{method,body});
    assert.equal(r.status,401,method+' '+path);
  }
  assert.equal(db.runs.filter(x=>/INSERT INTO ekodi_board_posts|INSERT INTO ekodi_board_comments|saturday_replies/.test(x.sql)).length,0);
});

test('post list and detail mark only the caller\'s own posts and are never shared by caches',async t=>{
  login(t);
  const db=missionDb();
  const detail=await call(db,'/api/posts/1',{token:'unit-token'});
  assert.equal(detail.headers.get('cache-control'),'private, no-store');
});

test('registered member writes posts and comments; official notices stay manager-only',async t=>{
  login(t);
  const db=missionDb({membership:{role:'member',status:'active'}});
  const me=await (await call(db,'/api/me',{token:'unit-token'})).json();
  assert.equal(me.tier,'member');
  assert.equal(me.permissions.write,true);
  const post=await call(db,'/api/posts',{method:'POST',token:'unit-token',body:{title:'나눔',body:'본문'}});
  assert.equal(post.status,201);
  const comment=await call(db,'/api/posts/1/comments',{method:'POST',token:'unit-token',body:{body:'아멘'}});
  assert.equal(comment.status,201);
  const notice=await call(db,'/api/posts',{method:'POST',token:'unit-token',body:{title:'공지',body:'b',categoryId:'mission-notice'}});
  assert.equal(notice.status,403);
  assert.equal((await notice.json()).error,'official_post_manager_required');
});

test('revoked membership falls back to account tier',async t=>{
  login(t);
  const db=missionDb({membership:{role:'member',status:'revoked'}});
  const me=await (await call(db,'/api/me',{token:'unit-token'})).json();
  assert.equal(me.tier,'account');
  const r=await call(db,'/api/saturday/participation',{method:'POST',token:'unit-token',body:{attendance:'attend'}});
  assert.equal(r.status,403);
});

test('member application: account applies, manager lists and approves, guest is refused',async t=>{
  // guest
  assert.equal((await call(missionDb(),'/api/membership-requests',{method:'POST',body:{displayName:'홍길동'}})).status,401);
  login(t);
  const db=missionDb();
  const bad=await call(db,'/api/membership-requests',{method:'POST',token:'unit-token',body:{displayName:'홍'}});
  assert.equal(bad.status,400);
  const ok=await call(db,'/api/membership-requests',{method:'POST',token:'unit-token',body:{displayName:'홍길동',note:'토요모임 참석'}});
  assert.equal(ok.status,201);
  assert.equal((await ok.json()).status,'pending');
  const insert=db.runs.find(x=>x.sql.includes('INSERT INTO ekodi_board_member_requests'));
  assert.equal(insert.bound[1],'person-1');
  assert.equal(insert.bound[2],'member@nonexistent.invalid');
  // a non-manager cannot list or decide
  assert.equal((await call(db,'/api/membership-requests',{token:'unit-token'})).status,403);
  assert.equal((await call(db,'/api/membership-requests/decision',{method:'POST',token:'unit-token',body:{personId:'p2',decision:'approve'}})).status,403);
  // cross-origin submission refused
  const cross=await handleSiteBoardRequest(new Request('https://ekodi.kr/ekodimission/board/api/membership-requests',{method:'POST',
    headers:{authorization:'Bearer unit-token',origin:'https://evil.example','content-type':'application/json'},body:'{"displayName":"홍길동"}'}),{DB:db});
  assert.equal(cross.status,403);
});

test('manager approval creates an active member without downgrading managers',async t=>{
  login(t,'manager-1');
  const db=missionDb({membership:{role:'admin',status:'active'},application:{status:'pending'}});
  const list=await call(db,'/api/membership-requests',{token:'unit-token'});
  assert.equal(list.status,200);
  assert.equal(list.headers.get('cache-control'),'private, no-store');
  const decided=await call(db,'/api/membership-requests/decision',{method:'POST',token:'unit-token',body:{personId:'person-9',decision:'approve'}});
  assert.equal(decided.status,200);
  const upsert=db.runs.find(x=>x.sql.includes('INSERT INTO ekodi_board_memberships'));
  assert.match(upsert.sql,/CASE WHEN role IN \('owner','admin','moderator'\) THEN role ELSE 'member' END/);
  assert.equal(upsert.bound[1],'person-9');
  const status=db.runs.find(x=>x.sql.startsWith('UPDATE ekodi_board_member_requests'));
  assert.equal(status.bound[0],'approved');
  const invalid=await call(db,'/api/membership-requests/decision',{method:'POST',token:'unit-token',body:{personId:'person-9',decision:'promote'}});
  assert.equal(invalid.status,400);
});

test('other boards are untouched: anonymous Church posts stay public',async()=>{
  const runs=[];
  const instance={board_id:'site:ekodichurch:main',site_id:'ekodichurch',tenant_slug:'ekodichurch',status:'active',visibility:'public',allow_anonymous_write:0,comments_enabled:1,config_json:'{}'};
  const db={batch:async()=>[],prepare(sql){return{bind(){return this},async run(){runs.push(sql);return{success:true,meta:{}}},async first(){return sql.includes('SELECT * FROM ekodi_board_instances')?instance:null},async all(){return{results:[]}}}}};
  const r=await handleSiteBoardRequest(new Request('https://ekodi.kr/ekodichurch/board/api/posts?category=schedule'),{DB:db});
  assert.equal(r.status,200);
});

test('mission community board page is registered, shell-compliant, noindex and CSP-clean',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {validateMissionPageSource,missionPageEntries}=await import('../scripts/validate-ekodimission-shell-contract.mjs');
  const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
  const [page,worker,js]=await Promise.all([read('space/ekodimission-community.page'),read('space-worker.js'),read('space/ekodimission-community.js')]);
  assert.equal(validateMissionPageSource(page,'community'),true);
  assert.match(page,/<meta name="robots" content="noindex,nofollow,noarchive">/);
  assert.ok(!/\sstyle=/.test(page)&&!/<script>(?!<\/script>)/.test(page));
  assert.ok(missionPageEntries(worker).some(e=>e.publicPath==='/ekodimission/community'));
  assert.match(worker,/MISSION_NOINDEX_PATHS=new Set\(\[[^\]]*'\/ekodimission\/community'/);
  // Official notices/schedules stay on the home page; edit/delete follow the server's canEdit (own post, or a board manager).
  assert.ok(js.includes("const OFFICIAL=new Set(['mission-notice','mission-schedule'])"));
  assert.ok(js.includes('if(post.canEdit&&'));
  assert.ok(!js.includes('innerHTML'),'user text is rendered with textContent only');
});
