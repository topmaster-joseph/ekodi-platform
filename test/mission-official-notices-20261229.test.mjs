import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handleSiteBoardRequest} from '../site-board-control.js';
import {SHARE_PUBLIC_BASE} from '../board-post-share.js';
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
  const rows=()=>sql.prepare("SELECT p.*,c.category_id FROM ekodi_board_posts p LEFT JOIN ekodi_board_post_categories c ON c.board_id=p.board_id AND c.post_id=p.id WHERE p.author_person_id='system:mission-official-notice:prayer-letter-2027-01-02'").all();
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
  assert.equal(f.sql.prepare("SELECT COUNT(*) AS n FROM ekodi_board_audit WHERE action='post.auto.create' AND actor_person_id LIKE '%:prayer-letter-2027-01-02'").get().n,1);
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
  for(const notice of MISSION_OFFICIAL_NOTICES)assert.doesNotMatch(notice.body.replace('ekodichurch@gmail.com',''),/\d{2,3}-\d{3,4}-\d{4}|@|계좌/);
});

const api=async(f,path,{method='GET',token='',body}={})=>{
  const r=await handleSiteBoardRequest(new Request('https://ekodi.kr/ekodimission/board'+path,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),f.env);
  const text=await r.text();let data=null;try{data=JSON.parse(text)}catch{}
  return{status:r.status,text,data,headers:r.headers};
};
const makeOwner=f=>f.sql.prepare("INSERT INTO ekodi_board_memberships(board_id,person_id,role,status,created_at,updated_at) VALUES('site:ekodimission:main','admin:reader@example.org','owner','active','t','t')").run();
const letterFrom=async f=>(await api(f,'/api/posts?category=mission-notice',{token:'reader'})).data.items.find(i=>i.title===LETTER.title);

test('the letter opens for guests through its share link, with photos and link-preview tags',async()=>{
  const f=fixture();
  const page=await api(f,'/share/'+LETTER.shareToken);
  assert.equal(page.status,200);
  assert.match(page.text,/<h1>2027년 1~2월 기도편지<\/h1>/);
  assert.match(page.text,/property="og:image" content="https:\/\/ekodi\.kr\/mission\/assets\/christmas-2026-prep-26\.jpg"/);
  assert.equal((page.text.match(/<figure>/g)||[]).length,2);
  assert.match(page.text,/<p>■ 이웃에게 연탄을 전했습니다<br>12월 5일/,'line breaks are real elements');
  assert.match(page.headers.get('x-robots-tag'),/noindex/);
  assert.doesNotMatch(page.text,/system:mission|@example/);
  const item=await letterFrom(f);
  assert.equal(item.photos.length,2);
  assert.equal(item.shareUrl,SHARE_PUBLIC_BASE+LETTER.shareToken);
  assert.equal(item.canShare,false,'a reader may pass on the link but not control it');
});

test('unshared posts stay private; only a manager or the author can share, and stopping kills the link',async()=>{
  const f=fixture();
  await api(f,'/api/posts',{token:'reader'});
  f.sql.prepare("INSERT INTO ekodi_board_posts(board_id,author_person_id,title,body,status,created_at,updated_at) VALUES('site:ekodimission:main','someone','비공개 글 <b>','내용','published','2026-12-29T00:00:00Z','2026-12-29T00:00:00Z')").run();
  const id=f.sql.prepare("SELECT id FROM ekodi_board_posts WHERE author_person_id='someone'").get().id;
  assert.equal((await api(f,'/api/posts/'+id+'/share',{method:'POST'})).status,401);
  assert.equal((await api(f,'/api/posts/'+id+'/share',{method:'POST',token:'reader'})).status,403);
  assert.equal((await api(f,'/share/'+'0'.repeat(32))).status,404);
  makeOwner(f);
  const made=await api(f,'/api/posts/'+id+'/share',{method:'POST',token:'reader'});
  assert.equal(made.status,200);
  const path=made.data.shareUrl.replace('https://ekodi.kr/mission/board','');
  assert.match(path,/^\/share\/[0-9a-f]{32}$/);
  const page=await api(f,path);
  assert.equal(page.status,200);assert.match(page.text,/비공개 글 &lt;b&gt;/);
  assert.equal((await api(f,'/api/posts/'+id+'/share',{method:'POST',token:'reader'})).data.shareUrl,made.data.shareUrl,'sharing twice keeps one link');
  await api(f,'/api/posts/'+id+'/share',{method:'DELETE',token:'reader'});
  assert.equal((await api(f,path)).status,404);
  const again=await api(f,'/api/posts/'+id+'/share',{method:'POST',token:'reader'});
  assert.notEqual(again.data.shareUrl,made.data.shareUrl);
  assert.equal((await api(f,path)).status,404,'a stopped link never revives');
  f.sql.prepare("UPDATE ekodi_board_posts SET status='deleted' WHERE id=?").run(id);
  assert.equal((await api(f,again.data.shareUrl.replace('https://ekodi.kr/mission/board',''))).status,404);
});

test('a removed photo or stopped letter link is not restored by a later sync',async()=>{
  const f=fixture();await f.call('/api/health');makeOwner(f);
  const item=await letterFrom(f);
  await api(f,'/api/posts/'+item.id+'/share',{method:'DELETE',token:'reader'});
  f.sql.prepare("UPDATE ekodi_board_attachments SET status='deleted' WHERE url LIKE '%prep-34.jpg'").run();
  const instance=f.sql.prepare("SELECT * FROM ekodi_board_instances WHERE site_id='ekodimission'").get();
  await syncMissionOfficialNotices({DB:database(f.sql)},instance);
  assert.equal((await api(f,'/share/'+LETTER.shareToken)).status,404);
  assert.equal((await letterFrom(f)).photos.length,1);
});

test('a letter published before photos existed gains them without touching its text',async()=>{
  const f=fixture();await f.call('/api/health');
  const instance=f.sql.prepare("SELECT * FROM ekodi_board_instances WHERE site_id='ekodimission'").get();
  const {photos,shareToken,...old}=LETTER;
  await syncMissionOfficialNotices({DB:database(f.sql)},instance,new Date(),[old]);
  await syncMissionOfficialNotices({DB:database(f.sql)},instance);
  assert.equal(f.rows().length,1);
  assert.equal((await letterFrom(f)).photos.length,2);
});

test('an already published letter gets the corrected trip dates; the rest of a manager edit survives',async()=>{
  const f=fixture();await f.call('/api/health');
  const instance=f.sql.prepare("SELECT * FROM ekodi_board_instances WHERE site_id='ekodimission'").get();
  const [fix]=LETTER.corrections;
  const old={...LETTER,corrections:[],body:LETTER.body.replace(fix.to,fix.from)+'\n관리자가 더한 줄'};
  await syncMissionOfficialNotices({DB:database(f.sql)},instance,new Date(),[old]);
  await syncMissionOfficialNotices({DB:database(f.sql)},instance);
  const body=f.rows()[0].body;
  assert.match(body,/1월 17일 주일 저녁에 떠나 20일에 돌아오는/);assert.doesNotMatch(body,/21일까지/);assert.match(body,/관리자가 더한 줄$/);
});

test('the Church supporter letter lives on the Church board only and opens through its own link',async()=>{
  const f=fixture();
  const church=async(path,opt={})=>{
    const r=await handleSiteBoardRequest(new Request('https://ekodi.kr/ekodichurch/board'+path,{method:opt.method||'GET',headers:opt.token?{authorization:'Bearer '+opt.token}:{}}),{...f.env,CHURCH_BULLETIN_AUTO:'off'});
    const text=await r.text();let data=null;try{data=JSON.parse(text)}catch{}
    return{status:r.status,text,data};
  };
  const page=await church('/share/supporter-letter-2027-01-02');
  assert.equal(page.status,200);
  assert.match(page.text,/<h1>2027년 1~2월 후원자 기도편지<\/h1>/);
  assert.match(page.text,/og:site_name" content="에코디교회"/);
  assert.doesNotMatch(page.text,/수입·지출 공개/);assert.match(page.text,/<a href="mailto:ekodichurch@gmail\.com">/);
  assert.match(page.text,/<main class="ekodi-board-content"><div data-shared-post>/,'the shared shell must style this page');
  assert.match(page.text,/og:url" content="https:\/\/ekodi\.kr\/ekodichurch\/board\/share\/supporter-letter-2027-01-02"/);
  assert.doesNotMatch(page.text,/· 에코디선교회<\/title>/);
  assert.equal((await api(f,'/share/supporter-letter-2027-01-02')).status,404,'not on the Mission board');
  assert.equal((await church('/share/'+LETTER.shareToken)).status,404);
  const visitor=(await church('/api/posts?category=notice')).data.items.find(i=>/후원자 기도편지/.test(i.title));
  assert.equal(visitor.shareUrl,undefined,'the unlisted link is not handed to visitors');
  // A prayer request can never be shared, not even by a manager.
  f.sql.prepare("INSERT INTO ekodi_board_memberships(board_id,person_id,role,status,created_at,updated_at) VALUES('site:ekodichurch:main','admin:reader@example.org','owner','active','t','t')").run();
  f.sql.prepare("INSERT INTO ekodi_board_posts(id,board_id,author_person_id,title,body,status,created_at,updated_at) VALUES(900,'site:ekodichurch:main','admin:reader@example.org','기도','비밀','published','2027-01-01T00:00:00Z','2027-01-01T00:00:00Z')").run();
  f.sql.prepare("INSERT INTO ekodi_board_post_categories(board_id,post_id,category_id) VALUES('site:ekodichurch:main',900,'prayer')").run();
  assert.equal((await church('/api/posts/900/share',{method:'POST',token:'reader'})).status,403);
  const item=(await church('/api/posts?category=notice',{token:'reader'})).data.items.find(i=>/후원자 기도편지/.test(i.title));
  assert.equal(item.canShare,true);assert.match(item.shareUrl,/ekodichurch\/board\/share/);assert.equal(item.photos.length,2);
});

test('the already published supporter letter loses only its accounting line',async()=>{
  const f=fixture();await handleSiteBoardRequest(new Request('https://ekodi.kr/ekodichurch/board/api/health'),f.env);
  const instance=f.sql.prepare("SELECT * FROM ekodi_board_instances WHERE site_id='ekodichurch'").get();
  const letter=MISSION_OFFICIAL_NOTICES.find(item=>item.site==='ekodichurch'),[fix]=letter.corrections;
  const at=new Date('2027-01-02T00:00:00Z');
  await syncMissionOfficialNotices({DB:database(f.sql)},instance,at,[{...letter,corrections:[],body:letter.body+fix.from}]);
  await syncMissionOfficialNotices({DB:database(f.sql)},instance,at);
  assert.equal(f.sql.prepare("SELECT body FROM ekodi_board_posts WHERE author_person_id LIKE 'system:church-official-letter:%'").get().body,letter.body);
});

test('both 2027 new-year messages publish in one isolate, each on its own board and link',async()=>{
  const f=fixture();
  assert.equal(new Set(MISSION_OFFICIAL_NOTICES.map(item=>item.key)).size,MISSION_OFFICIAL_NOTICES.length,'keys are remembered per database, so they must be unique across sites');
  const open=async(site,path)=>{
    const r=await handleSiteBoardRequest(new Request('https://ekodi.kr/'+site+'/board'+path),{...f.env,CHURCH_BULLETIN_AUTO:'off'});
    return{status:r.status,text:await r.text()};
  };
  const church=await open('ekodichurch','/share/new-year-2027-church'),mission=await open('ekodimission','/share/new-year-2027-mission');
  assert.equal(church.status,200);assert.match(church.text,/작심삼일이면/);assert.match(church.text,/에코디교회 정찬균 목사 드림/);
  assert.equal(mission.status,200);assert.match(mission.text,/여권보다 먼저/);assert.match(mission.text,/에코디선교회 정찬균 목사 드림/);
  assert.equal((await open('ekodimission','/share/new-year-2027-church')).status,404);
  assert.equal((await open('ekodichurch','/share/new-year-2027-mission')).status,404);
});
