import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handleSiteBoardRequest} from '../site-board-control.js';
import {MISSION_OFFICIAL_NOTICES,syncMissionOfficialNotices} from '../mission-official-notices.js';

const LETTER=MISSION_OFFICIAL_NOTICES[0];
function database(sql){
  return{
    prepare(source){let bound=[];return{
      bind(...args){bound=args;return this},
      async run(){const r=sql.prepare(source).run(...bound);return{success:true,meta:{changes:Number(r.changes||0),last_row_id:Number(r.lastInsertRowid||0)}}},
      async first(){return sql.prepare(source).get(...bound)||null},
      async all(){return{results:sql.prepare(source).all(...bound)}}}},
    async batch(list){for(const s of list)await s.run()}
  };
}
function fixture(){
  const sql=new DatabaseSync(':memory:');
  const env={DB:database(sql),CONTROL_API:{async fetch(request){
    if(request.headers.get('authorization')!=='Bearer reader')return new Response('{}',{status:401});
    return new Response(JSON.stringify({authenticated:true,role:'admin',email:'reader@example.org'}),{headers:{'content-type':'application/json'}});
  }}};
  const call=async(path,token,site='ekodimission')=>{
    const r=await handleSiteBoardRequest(new Request('https://ekodi.kr/'+site+'/board'+path,{headers:token?{authorization:'Bearer '+token}:{}}),env);
    return{status:r.status,text:await r.text()};
  };
  const rows=()=>sql.prepare("SELECT p.*,c.category_id FROM ekodi_board_posts p LEFT JOIN ekodi_board_post_categories c ON c.board_id=p.board_id AND c.post_id=p.id WHERE p.author_person_id LIKE 'system:mission-official-notice:%'").all();
  return{sql,env,call,rows};
}

test('the prayer letter is stored once as a Mission notice and only logged-in readers see it',async()=>{
  const f=fixture();
  const guest=await f.call('/api/posts?category=mission-notice');
  assert.equal(guest.status,401);
  assert.doesNotMatch(guest.text,/기도편지/);
  const reader=await f.call('/api/posts?category=mission-notice','reader');
  assert.equal(reader.status,200);
  const items=JSON.parse(reader.text).items.filter(item=>item.title===LETTER.title);
  assert.equal(items.length,1);
  assert.equal(items[0].body,LETTER.body);
  assert.equal(f.rows().length,1);
  assert.equal(f.rows()[0].category_id,'mission-notice');
  assert.equal(f.sql.prepare("SELECT COUNT(*) AS n FROM ekodi_board_audit WHERE action='post.auto.create'").get().n,1);
});

test('a manager deletion or edit is never reversed, even by a fresh isolate',async()=>{
  const f=fixture();
  await f.call('/api/posts','reader');
  const instance=f.sql.prepare("SELECT * FROM ekodi_board_instances WHERE site_id='ekodimission'").get();
  f.sql.prepare("UPDATE ekodi_board_posts SET body='수정본' WHERE id=?").run(f.rows()[0].id);
  assert.deepEqual(await syncMissionOfficialNotices({DB:database(f.sql)},instance),{published:0});
  assert.equal(f.rows()[0].body,'수정본');
  f.sql.prepare("UPDATE ekodi_board_posts SET status='deleted' WHERE id=?").run(f.rows()[0].id);
  assert.deepEqual(await syncMissionOfficialNotices({DB:database(f.sql)},instance),{published:0});
  assert.equal(f.rows().length,1);
  assert.equal(f.rows()[0].status,'deleted');
});

test('other sites never receive it and the public source holds no phone, e-mail or account number',async()=>{
  const f=fixture();
  await f.call('/api/health',undefined,'ekodichurch');
  assert.equal(f.rows().length,0);
  for(const notice of MISSION_OFFICIAL_NOTICES)assert.doesNotMatch(notice.body,/\d{2,3}-\d{3,4}-\d{4}|@|계좌/);
});
