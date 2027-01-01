// NOTICE-EDIT-001 (2027-01-01 소유자 지시): 에코디선교회·에코디교회 공지 글의 수정·삭제 버튼.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {handleSiteBoardRequest} from '../site-board-control.js';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
function world(){
  const raw=new DatabaseSync(':memory:');
  const prepare=sql=>{let args=[];const st={bind(...v){args=v.map(x=>x===undefined?null:x);return st},
    async run(){const r=raw.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)}}},
    async first(){return raw.prepare(sql).get(...args)??null},async all(){return {results:raw.prepare(sql).all(...args)}}};return st};
  const DB={prepare,async batch(list){const out=[];for(const s of list)out.push(await s.run());return out}};
  raw.exec('CREATE TABLE admins(email TEXT,role TEXT);CREATE TABLE admin_google_accounts(email TEXT,role TEXT,status TEXT)');
  const env={DB,CONTROL_API:{async fetch(req){const role={'Bearer boss':'super_admin','Bearer member':'admin'}[req.headers.get('authorization')];
    return role?Response.json({authenticated:true,role,email:req.headers.get('authorization').slice(7)+'@example.org'}):new Response('{}',{status:401})}}};
  return async(method,path,{as='',body}={})=>handleSiteBoardRequest(new Request('https://ekodi.kr'+path,{method,
    headers:{origin:'https://ekodi.kr',...(as?{authorization:'Bearer '+as}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);
}
test('공지는 관리자만 고치고 지우며, 글 응답이 버튼 표시 여부를 알려 준다',async()=>{
  const call=world();
  for(const [base,categoryId] of [['/mission/board','mission-notice'],['/ekodichurch/board','notice']]){
    const made=await(await call('POST',base+'/api/posts',{as:'boss',body:{title:'공지',body:'내용',categoryId}})).json();
    assert.ok(made.id,base);
    const post=base+'/api/posts/'+made.id;
    assert.equal((await(await call('GET',post,{as:'boss'})).json()).canEdit,true);
    assert.equal((await(await call('GET',post,{as:'member'})).json()).canEdit,false);
    assert.equal((await call('PATCH',post,{as:'member',body:{title:'x',body:'y'}})).status,403);
    assert.equal((await call('DELETE',post,{as:'member'})).status,403);
    assert.equal((await call('PATCH',post,{as:'boss',body:{title:'고친 공지',body:'고친 내용'}})).status,200);
    const edited=await(await call('GET',post,{as:'boss'})).json();
    assert.deepEqual([edited.title,edited.categoryId],['고친 공지',categoryId],'분류는 그대로 남는다');
    assert.equal((await call('DELETE',post,{as:'boss'})).status,200);
    assert.equal((await call('GET',post,{as:'boss'})).status,404);
  }
});
test('선교회 글 링크는 로그인 정보를 보낼 수 있는 게시판 화면으로 열린다',async()=>{
  const call=world(),moved=await call('GET','/mission/board/post/12');
  assert.deepEqual([moved.status,moved.headers.get('location')],[302,'/mission/community?post=12']);
  assert.equal((await call('GET','/mission/board/api/posts/12')).status,401,'글 내용은 계속 로그인해야 본다');
});
test('화면: 선교회 글에는 수정·삭제, 마이페이지에는 관리자용 링크만 있다',async()=>{
  const [board,my]=await Promise.all([read('space/ekodimission-community.js'),read('space/ekodimission-my.js')]);
  assert.match(board,/if\(post\.canEdit&&post\.categoryId!=='mission-schedule'\)/);
  assert.match(my,/p\.canShare\?node\('a','my-notice-edit','수정 · 삭제'\)/);
  assert.doesNotMatch(my,/method:'(?:PATCH|DELETE)'/);
});
