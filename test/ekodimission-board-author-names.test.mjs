import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handleSiteBoardRequest,validDisplayName} from '../site-board-control.js';

function fixture(){
  const sql=new DatabaseSync(':memory:');
  const DB={prepare(source){let a=[];return{bind(...v){a=v;return this},
    async run(){const x=sql.prepare(source).run(...a);return{success:true,meta:{last_row_id:Number(x.lastInsertRowid||0)}}},
    async first(){return sql.prepare(source).get(...a)||null},async all(){return{results:sql.prepare(source).all(...a)}}}},
    async batch(s){for(const x of s)await x.run()}};
  const EMAIL={'tok-a':'alice@example.org','tok-b':'bob@example.org'};
  const env={DB,CONTROL_API:{async fetch(req){const t=(req.headers.get('authorization')||'').slice(7);
    return EMAIL[t]?Response.json({authenticated:true,role:'admin',email:EMAIL[t]}):new Response('{}',{status:401});}}};
  const call=async(path,{method='GET',token='',body,origin}={})=>{
    const r=await handleSiteBoardRequest(new Request('https://ekodi.kr/ekodimission/board'+path,{method,
      headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{}),...(origin?{origin}:{})},
      body:body?JSON.stringify(body):undefined}),env);
    const text=await r.text();let data;try{data=JSON.parse(text)}catch{data=text}
    return {status:r.status,data,text};
  };
  return {sql,call};
}

test('display names reject contact details and enforce length',()=>{
  assert.equal(validDisplayName('홍길동'),'홍길동');
  assert.equal(validDisplayName('김'),'');
  assert.equal(validDisplayName('alice@example.org'),'');
  assert.equal(validDisplayName('010-1234-5678'),'');
  assert.equal(validDisplayName('가'.repeat(30)).length,20);
});

test('posts and comments show the author display name, never an email',async()=>{
  const f=fixture();try{
    // No name yet: falls back to 회원.
    const post=await f.call('/api/posts',{method:'POST',token:'tok-a',body:{title:'기도제목',body:'연탄 봉사를 위해'}});
    assert.equal(post.status,201);
    let list=await f.call('/api/posts',{token:'tok-b'});
    assert.equal(list.data.items[0].authorName,'회원');
    // Alice sets her board display name; existing posts pick it up.
    assert.equal((await f.call('/api/profile',{method:'PUT',token:'tok-a',body:{displayName:'홍길동'}})).status,200);
    assert.equal((await f.call('/api/profile',{token:'tok-a'})).data.displayName,'홍길동');
    list=await f.call('/api/posts',{token:'tok-b'});
    assert.equal(list.data.items[0].authorName,'홍길동');
    // Bob comments under his membership-request name (no profile name set).
    f.sql.prepare("INSERT INTO ekodi_board_member_requests(board_id,person_id,email,display_name,note,status,decided_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)")
      .run('site:ekodimission:main','admin:bob@example.org','bob@example.org','김요셉','','pending','','t','t');
    assert.equal((await f.call('/api/posts/'+post.data.id+'/comments',{method:'POST',token:'tok-b',body:{body:'함께 기도합니다'}})).status,201);
    const detail=await f.call('/api/posts/'+post.data.id,{token:'tok-b'});
    assert.equal(detail.data.authorName,'홍길동');
    assert.equal(detail.data.comments[0].authorName,'김요셉');
    assert.equal(detail.data.own,false);
    for(const response of [list,detail])assert.doesNotMatch(response.text,/@example\.org/);
  }finally{f.sql.close();}
});

test('profile requires login, a valid name and the same origin',async()=>{
  const f=fixture();try{
    assert.equal((await f.call('/api/profile')).status,401);
    assert.equal((await f.call('/api/profile',{method:'PUT',body:{displayName:'홍길동'}})).status,401);
    const bad=await f.call('/api/profile',{method:'PUT',token:'tok-a',body:{displayName:'alice@example.org'}});
    assert.equal(bad.status,400);
    assert.equal(bad.data.error,'invalid_display_name');
    const cross=await f.call('/api/profile',{method:'PUT',token:'tok-a',origin:'https://evil.example',body:{displayName:'홍길동'}});
    assert.equal(cross.status,403);
  }finally{f.sql.close();}
});
