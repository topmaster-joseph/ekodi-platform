import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { handleSiteBoardRequest, churchAccessTier, churchVisitorPost, churchCanSeePost, churchMemberOnlyCategory } from '../site-board-control.js';

// Church access tiers on the real handler with in-memory SQL only (no production data):
// 방문자(visitor) → 홈페이지 회원(user) → 교회 등록회원(member) → 사역자(minister).
function isolatedEnvironment() {
  const db = new DatabaseSync(':memory:');
  function statement(sql, args = []) {
    return {
      bind(...next) { return statement(sql, next); },
      async first() { return db.prepare(sql).get(...args) ?? null; },
      async all() { return { results: db.prepare(sql).all(...args) }; },
      async run() {
        const result = db.prepare(sql).run(...args);
        return { success: true, meta: { last_row_id: Number(result.lastInsertRowid), changes: result.changes } };
      },
    };
  }
  const calls = [];
  const env = {
    DB: {
      prepare: sql => statement(sql),
      async batch(statements) {
        const results = [];
        for (const s of statements) results.push(await s.run());
        return results;
      },
    },
    CONTROL_API: {
      async fetch(request) {
        const path = new URL(request.url).pathname;
        const auth = request.headers.get('authorization') || '';
        if (path === '/api/session') {
          calls.push({path, method:request.method});
          const identity = ({'Bearer local-owner-fixture':'owner@example.invalid','Bearer local-user-fixture':'user@example.invalid','Bearer local-member-fixture':'member@example.invalid'})[auth] || '';
          return identity
            ? Response.json({authenticated:true,email:identity,role:identity==='owner@example.invalid'?'super_admin':'admin'})
            : Response.json({authenticated:false}, {status:401});
        }
        if (path === '/api/reauth/verify') {
          calls.push({path, method:request.method});
          const body = await request.json();
          const valid = request.headers.get('x-ekodi-reauth-proof') === 'local-reauth-fixture'
            && body.scope === 'board.membership.bootstrap'
            && body.resource === 'site:ekodichurch:main';
          return valid
            ? Response.json({verified:true,actor:'admin:owner@example.invalid'})
            : Response.json({verified:false,error:'reauth_failed'}, {status:403});
        }
        throw new Error('Unexpected CONTROL_API route: ' + path);
      },
    },
  };
  async function request(path, {method='GET', identity='', body, reauth=''} = {}) {
    const headers = new Headers();
    if (identity) headers.set('authorization', 'Bearer local-' + identity + '-fixture');
    if (reauth) headers.set('x-ekodi-reauth-proof', reauth);
    if (body !== undefined) headers.set('content-type', 'application/json');
    const response = await handleSiteBoardRequest(new Request('https://ekodi.kr' + path, {
      method, headers,
      ...(body === undefined ? {} : {body:JSON.stringify(body)}),
    }), env);
    assert.ok(response, 'Independent site board route must be handled');
    if (response.headers.get('content-type')?.includes('application/json')) {
      assert.equal(response.headers.get('x-ekodi-board-independent'), 'true');
      assert.equal(response.headers.get('x-ekodi-board-id'),'site:ekodichurch:main');
    }
    return {status:response.status, data:response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text()};
  }
  return {db,env,request,calls};
}


test('tier names follow the server identity, never a client claim', () => {
  assert.equal(churchAccessTier({authenticated:false}),'visitor');
  assert.equal(churchAccessTier({authenticated:true}),'user');
  assert.equal(churchAccessTier({authenticated:true,boardMember:true}),'member');
  assert.equal(churchAccessTier({authenticated:true,boardMember:true,manage:true}),'minister');
  assert.deepEqual(churchVisitorPost({id:1,title:'T',body:'secret',categoryId:'notice'}),{id:1,title:'T',body:'',categoryId:'notice',locked:true});
  const sched=churchVisitorPost({id:2,title:'S',categoryId:'schedule',body:JSON.stringify({date:'2026-12-27',time:'12:30',venue:'예배실',description:'상세'})});
  assert.deepEqual(JSON.parse(sched.body),{date:'2026-12-27',time:'12:30',venue:'예배실',description:''});
  assert.equal(sched.locked,true);
  const assembly={id:3,title:'A',body:'{"x":1}',categoryId:'assembly'};
  assert.equal(churchVisitorPost(assembly),assembly);
});

test('Church board: visitors see titles, signed-in users read, registered members write, ministers approve', async () => {
  const {db,request} = isolatedEnvironment();
  const root='/ekodichurch/board';
  try {
    assert.equal((await request(root+'/api/memberships/bootstrap',{identity:'owner',method:'POST',reauth:'local-reauth-fixture'})).status,201);
    const notice=await request(root+'/api/posts',{identity:'owner',method:'POST',body:{title:'공지 제목',body:'공지 본문 비공개',categoryId:'notice'}});
    assert.equal(notice.status,201);
    const sched=await request(root+'/api/posts',{identity:'owner',method:'POST',body:{title:'제3회 공동의회',categoryId:'schedule',body:JSON.stringify({date:'2026-12-27',time:'12:30',venue:'예배실',description:'안건 상세'})}});
    const assembly=await request(root+'/api/posts',{identity:'owner',method:'POST',body:{title:'공동의회 자료',categoryId:'assembly',body:'{"assemblyId":"2026-3"}'}});
    assert.equal(sched.status,201);assert.equal(assembly.status,201);

    // 방문자: list keeps titles and schedule date/time/venue, no bodies; details need sign-in.
    const list=await request(root+'/api/posts');
    assert.equal(list.status,200);
    assert.equal(list.data.access,'visitor');
    const byTitle=Object.fromEntries(list.data.items.map(x=>[x.title,x]));
    assert.equal(byTitle['공지 제목'].body,'');
    assert.equal(byTitle['공지 제목'].locked,true);
    assert.equal(JSON.parse(byTitle['제3회 공동의회'].body).description,'');
    assert.equal(JSON.parse(byTitle['제3회 공동의회'].body).time,'12:30');
    assert.equal(byTitle['공동의회 자료'].body,'{"assemblyId":"2026-3"}');
    assert.doesNotMatch(JSON.stringify(list.data),/공지 본문 비공개|안건 상세/);
    assert.equal((await request(root+'/api/posts/'+notice.data.id)).status,401);
    assert.equal((await request(root+'/api/posts/'+notice.data.id)).data.error,'login_required');
    assert.equal((await request(root+'/api/posts/'+assembly.data.id)).status,200);
    assert.equal((await request(root+'/api/search?q=공지')).status,401);
    assert.equal((await request(root+'/api/posts/'+notice.data.id+'/comments')).status,401);
    const page=await request(root+'/post/'+notice.data.id);
    assert.equal(page.status,401);
    assert.match(page.data,/로그인이 필요합니다/);
    assert.doesNotMatch(page.data,/공지 본문 비공개/);
    const index=await request(root+'/');
    assert.doesNotMatch(index.data,/공지 본문 비공개/);
    assert.equal((await request(root+'/api/posts',{method:'POST',body:{title:'x',body:'y'}})).status,401);
    assert.equal((await request(root+'/api/membership-requests',{method:'POST',body:{displayName:'익명'}})).status,401);
    assert.equal((await request(root+'/api/me')).data.tier,'visitor');

    // 홈페이지 회원: full detail, but no writing; may ask to register.
    const userList=await request(root+'/api/posts',{identity:'user'});
    assert.equal(userList.data.access,'user');
    assert.ok(userList.data.items.some(x=>x.body==='공지 본문 비공개'));
    assert.equal((await request(root+'/api/posts/'+notice.data.id,{identity:'user'})).data.body,'공지 본문 비공개');
    assert.equal((await request(root+'/api/search?q=공지',{identity:'user'})).status,200);
    const denied=await request(root+'/api/posts',{identity:'user',method:'POST',body:{title:'회원 글',body:'본문'}});
    assert.equal(denied.status,403);
    assert.equal(denied.data.error,'church_member_required');
    assert.equal((await request(root+'/api/posts/'+notice.data.id+'/comments',{identity:'user',method:'POST',body:{body:'댓글'}})).status,403);
    assert.equal((await request(root+'/api/membership-requests',{identity:'user'})).status,403);
    assert.equal((await request(root+'/api/membership-requests',{identity:'member',method:'POST',body:{displayName:''}})).status,400);
    const asked=await request(root+'/api/membership-requests',{identity:'member',method:'POST',body:{displayName:'김교인',note:'주일모임 출석'}});
    assert.equal(asked.status,201);
    const me=await request(root+'/api/me',{identity:'member'});
    assert.equal(me.data.tier,'user');
    assert.equal(me.data.membershipRequest.status,'pending');
    // A pending request grants nothing yet.
    assert.equal((await request(root+'/api/posts',{identity:'member',method:'POST',body:{title:'x',body:'y'}})).status,403);
    // Only a minister may decide.
    assert.equal((await request(root+'/api/membership-requests/decision',{identity:'user',method:'POST',body:{personId:'admin:member@example.invalid',decision:'approve'}})).status,403);

    // 사역자: sees the pending request and approves it.
    const queue=await request(root+'/api/membership-requests',{identity:'owner'});
    assert.equal(queue.status,200);
    assert.equal(queue.data.pending.length,1);
    assert.equal(queue.data.pending[0].displayName,'김교인');
    const personId=queue.data.pending[0].personId;
    const approved=await request(root+'/api/membership-requests/decision',{identity:'owner',method:'POST',body:{personId,decision:'approve'}});
    assert.equal(approved.status,200);
    assert.equal((await request(root+'/api/membership-requests/decision',{identity:'owner',method:'POST',body:{personId,decision:'approve'}})).status,404);
    const after=await request(root+'/api/membership-requests',{identity:'owner'});
    assert.equal(after.data.pending.length,0);
    assert.ok(after.data.members.some(m=>m.personId===personId&&m.role==='member'&&m.displayName==='김교인'));

    // 교회 등록회원: writes and comments in general categories, edits only own posts, never official ones.
    assert.equal((await request(root+'/api/me',{identity:'member'})).data.tier,'member');
    const post=await request(root+'/api/posts',{identity:'member',method:'POST',body:{title:'교인 나눔',body:'은혜 나눔'}});
    assert.equal(post.status,201);
    assert.equal((await request(root+'/api/posts/'+notice.data.id+'/comments',{identity:'member',method:'POST',body:{body:'아멘'}})).status,201);
    assert.equal((await request(root+'/api/posts',{identity:'member',method:'POST',body:{title:'가짜 공지',body:'x',categoryId:'notice'}})).status,403);
    assert.equal((await request(root+'/api/posts/'+notice.data.id,{identity:'member',method:'PATCH',body:{title:'변조',body:'변조'}})).status,403);
    assert.equal((await request(root+'/api/posts/'+post.data.id,{identity:'member',method:'PATCH',body:{title:'교인 나눔(수정)',body:'은혜 나눔'}})).status,200);
    const ownList=(await request(root+'/api/posts',{identity:'member'})).data.items;
    assert.equal(ownList.find(x=>x.id===post.data.id).own,true);
    assert.equal(ownList.find(x=>x.id===notice.data.id).own,undefined);
    assert.ok(!JSON.stringify(ownList).includes('member@example.invalid'),'no author identity in list');
    assert.equal((await request(root+'/api/membership-requests',{identity:'member',method:'POST',body:{displayName:'김교인'}})).status,409);

    // Revoking membership removes write access again.
    assert.equal((await request(root+'/api/memberships',{identity:'owner',method:'DELETE',body:{personId}})).status,200);
    assert.equal((await request(root+'/api/posts',{identity:'member',method:'POST',body:{title:'x',body:'y'}})).status,403);
    assert.equal((await request(root+'/api/me',{identity:'member'})).data.tier,'user');

    const actions=db.prepare("SELECT action FROM ekodi_board_audit WHERE board_id='site:ekodichurch:main' ORDER BY id").all().map(r=>r.action);
    assert.ok(actions.includes('membership.request'));
    assert.ok(actions.includes('membership.request.approve'));
  } finally { db.close(); }
});

test('prayer (기도제목) is a member-only category: invisible to visitors and plain users, titles included', async () => {
  assert.equal(churchMemberOnlyCategory('ekodichurch','prayer'),true);
  assert.equal(churchMemberOnlyCategory('ekodimission','prayer'),false);
  assert.equal(churchCanSeePost({boardMember:false},{categoryId:'prayer'}),false);
  assert.equal(churchCanSeePost({boardMember:true},{categoryId:'prayer'}),true);
  assert.equal(churchCanSeePost({boardMember:false},{categoryId:null}),true);

  const {db,request} = isolatedEnvironment();
  const root='/ekodichurch/board';
  try {
    assert.equal((await request(root+'/api/memberships/bootstrap',{identity:'owner',method:'POST',reauth:'local-reauth-fixture'})).status,201);
    // Make 'member' a registered church member through the normal request/approve flow.
    await request(root+'/api/membership-requests',{identity:'member',method:'POST',body:{displayName:'김교인'}});
    const personId=(await request(root+'/api/membership-requests',{identity:'owner'})).data.pending[0].personId;
    assert.equal((await request(root+'/api/membership-requests/decision',{identity:'owner',method:'POST',body:{personId,decision:'approve'}})).status,200);

    // Members post a prayer request (tag is kept even without a category row) and a general post.
    assert.equal((await request(root+'/api/posts',{identity:'user',method:'POST',body:{title:'x',body:'y',categoryId:'prayer'}})).status,403);
    const prayer=await request(root+'/api/posts',{identity:'member',method:'POST',body:{title:'어머니 수술 기도',body:'수요일 수술',categoryId:'prayer'}});
    assert.equal(prayer.status,201);
    assert.equal(prayer.data.categoryId,'prayer');
    const share=await request(root+'/api/posts',{identity:'member',method:'POST',body:{title:'주일 나눔',body:'은혜'}});
    const id=prayer.data.id;
    assert.equal(db.prepare('SELECT category_id FROM ekodi_board_post_categories WHERE post_id=?').get(id).category_id,'prayer');

    const leaks=json=>/어머니 수술 기도|수요일 수술/.test(JSON.stringify(json));
    for (const who of ['', 'user']) {
      const label=who||'visitor';
      const list=await request(root+'/api/posts',who?{identity:who}:{});
      assert.equal(leaks(list.data),false,label+' list');
      assert.ok(list.data.items.some(x=>x.id===share.data.id),label+' still sees general posts');
      const scoped=await request(root+'/api/posts?category=prayer',who?{identity:who}:{});
      assert.equal(scoped.status,200);assert.deepEqual(scoped.data.items,[],label+' scoped');
      assert.equal(leaks((await request(root+'/',who?{identity:who}:{})).data),false,label+' html index');
    }
    // Detail routes answer 404 for a signed-in non-member (a visitor is stopped at the sign-in gate first).
    for (const path of ['/api/posts/'+id,'/api/posts/'+id+'/comments','/api/posts/'+id+'/attachments','/post/'+id]) {
      const r=await request(root+path,{identity:'user'});
      assert.equal(r.status,404,path);
      assert.equal(leaks(r.data),false,path);
      assert.ok([401,404].includes((await request(root+path)).status),'visitor '+path);
    }
    assert.equal(leaks((await request(root+'/api/search?q='+encodeURIComponent('기도'),{identity:'user'})).data),false,'search');

    // Members and ministers see it everywhere.
    for (const who of ['member','owner']) {
      const list=await request(root+'/api/posts',{identity:who});
      assert.ok(list.data.items.some(x=>x.id===id&&x.categoryId==='prayer'),who+' list');
      const scoped=await request(root+'/api/posts?category=prayer',{identity:who});
      assert.deepEqual(scoped.data.items.map(x=>x.id),[id],who+' scoped');
      assert.equal((await request(root+'/api/posts/'+id,{identity:who})).data.body,'수요일 수술');
      assert.ok((await request(root+'/api/search?q='+encodeURIComponent('기도'),{identity:who})).data.items.some(x=>x.id===id));
    }
    assert.equal((await request(root+'/api/posts/'+id+'/comments',{identity:'member',method:'POST',body:{body:'함께 기도합니다'}})).status,201);

    // Releasing membership hides it again.
    assert.equal((await request(root+'/api/memberships',{identity:'owner',method:'DELETE',body:{personId}})).status,200);
    assert.equal((await request(root+'/api/posts/'+id,{identity:'member'})).status,404);
    assert.equal(leaks((await request(root+'/api/posts',{identity:'member'})).data),false);
  } finally { db.close(); }
});

test("prayer '응답됨': only the author or a minister may set or clear it; only members ever see it", async () => {
  const {db,request} = isolatedEnvironment();
  const root='/ekodichurch/board';
  try {
    assert.equal((await request(root+'/api/memberships/bootstrap',{identity:'owner',method:'POST',reauth:'local-reauth-fixture'})).status,201);
    for (const identity of ['member','user']) {
      await request(root+'/api/membership-requests',{identity,method:'POST',body:{displayName:identity}});
    }
    for (const p of (await request(root+'/api/membership-requests',{identity:'owner'})).data.pending) {
      assert.equal((await request(root+'/api/membership-requests/decision',{identity:'owner',method:'POST',body:{personId:p.personId,decision:'approve'}})).status,200);
    }
    const prayer=(await request(root+'/api/posts',{identity:'member',method:'POST',body:{title:'취업 기도',body:'면접',categoryId:'prayer'}})).data.id;
    const share=(await request(root+'/api/posts',{identity:'member',method:'POST',body:{title:'나눔',body:'은혜'}})).data.id;
    const mark=(identity,id,answered)=>request(root+'/api/posts/'+id+'/answered',{identity,method:'POST',body:{answered}});

    // Visitors and other members cannot change it; non-prayer posts and bad input are refused.
    assert.equal((await request(root+'/api/posts/'+prayer+'/answered',{method:'POST',body:{answered:true}})).status,401);
    assert.equal((await mark('user',prayer,true)).status,403);
    assert.equal((await mark('user',prayer,true)).data.error,'author_or_minister_required');
    assert.equal((await mark('member',share,true)).status,409);
    assert.equal((await request(root+'/api/posts/'+prayer+'/answered',{identity:'member',method:'POST',body:{answered:'yes'}})).status,400);
    assert.equal((await request(root+'/api/posts/'+prayer+'/answered',{identity:'member'})).status,405);
    assert.equal((await mark('member',999999,true)).status,404);

    // The author marks it answered; members see it in the list and the detail.
    const set=await mark('member',prayer,true);
    assert.equal(set.status,200);assert.equal(set.data.answered,true);assert.ok(set.data.answeredAt);
    const seen=(await request(root+'/api/posts',{identity:'user'})).data.items.find(x=>x.id===prayer);
    assert.equal(seen.answered,true);
    assert.ok(seen.answeredAt);
    assert.equal((await request(root+'/api/posts/'+prayer,{identity:'member'})).data.answered,true);
    assert.equal((await request(root+'/api/posts/'+prayer,{identity:'member'})).data.own,true);
    assert.equal((await request(root+'/api/posts/'+prayer,{identity:'user'})).data.own,false);

    // A minister may clear it; the author may set it again.
    assert.equal((await mark('owner',prayer,false)).data.answered,false);
    assert.equal((await request(root+'/api/posts',{identity:'member'})).data.items.find(x=>x.id===prayer).answered,false);
    assert.equal((await mark('member',prayer,true)).status,200);

    // Once the author's membership is released, they can no longer change it.
    const memberId=(await request(root+'/api/membership-requests',{identity:'owner'})).data.members.find(m=>m.displayName==='member').personId;
    assert.equal((await request(root+'/api/memberships',{identity:'owner',method:'DELETE',body:{personId:memberId}})).status,200);
    assert.equal((await mark('member',prayer,false)).status,403);

    const actions=db.prepare("SELECT action FROM ekodi_board_audit WHERE board_id='site:ekodichurch:main' AND action LIKE 'prayer.%' ORDER BY id").all().map(r=>r.action);
    assert.deepEqual(actions,['prayer.answered','prayer.unanswered','prayer.answered']);
  } finally { db.close(); }
});
