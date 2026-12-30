import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isCgmaEdocSignPath, routeCgmaEdocSign } from '../cgma-edoc-sign-route.js';

const base='https://ekodi.kr/cgma/sign';
const files={
  '/cgma/sign/':['prototypes/cgma-edoc-sign.html','text/html; charset=utf-8'],
  '/cgma/sign/app.js':['prototypes/cgma-edoc-sign.js','text/javascript'],
};
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={ASSETS:{async fetch(request){
  const hit=files[new URL(request.url).pathname];
  return hit?new Response(read(hit[0]),{headers:{'content-type':hit[1]}}):new Response('Not Found',{status:404});
}}};

test('path matcher is limited to the signing subtree',()=>{
  assert.equal(isCgmaEdocSignPath('/cgma/sign'),true);
  assert.equal(isCgmaEdocSignPath('/cgma/sign/'),true);
  assert.equal(isCgmaEdocSignPath('/cgma/signup'),false);
  assert.equal(isCgmaEdocSignPath('/cgma/admin/edocs'),false);
});
test('canonical slash redirect, GET only, unknown files 404',async()=>{
  for(const from of ['','/index.html']){
    const r=await routeCgmaEdocSign(new Request(base+from),env);
    assert.equal(r.status,308);assert.equal(r.headers.get('location'),base+'/');
  }
  assert.equal((await routeCgmaEdocSign(new Request(base+'/',{method:'POST'}),env)).status,405);
  assert.equal((await routeCgmaEdocSign(new Request(base+'/secret.json'),env)).status,404);
  assert.equal((await routeCgmaEdocSign(new Request(base+'/'),{})).status,503);
});
test('page carries strict CSP, no-store, noindex and workspace identity',async()=>{
  const r=await routeCgmaEdocSign(new Request(base+'/'),env);
  assert.equal(r.status,200);
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.equal(r.headers.get('x-ekodi-workspace'),'cgma');
  assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
  assert.equal(r.headers.get('referrer-policy'),'no-referrer');
  const csp=r.headers.get('content-security-policy');
  assert.match(csp,/script-src 'self'/);assert.match(csp,/connect-src 'self'/);assert.match(csp,/frame-ancestors 'none'/);
  assert.doesNotMatch(csp,/script-src[^;]*unsafe-inline/);
  const js=await routeCgmaEdocSign(new Request(base+'/app.js'),env);
  assert.equal(js.status,200);assert.match(js.headers.get('content-type'),/javascript/);
});
test('page has no inline script, keeps the token in the fragment and uses only the same-origin API',()=>{
  const html=read('prototypes/cgma-edoc-sign.html');
  assert.doesNotMatch(html,/<script(?![^>]*\bsrc=)[^>]*>/);
  assert.match(html,/<script src="app\.js" type="module">/,'relative: the same page serves /cgma/sign/ and /edocs/sign/');
  const js=read('prototypes/cgma-edoc-sign.js');
  assert.match(js,/const API=SHARED_PAGE\?'\/api\/workspace-edocs\/sign':'\/api\/cgma\/edocs\/sign'/);
  assert.match(js,/location\.hash/);
  assert.match(js,/'x-ekodi-sign-token'/);
  assert.match(js,/'x-ekodi-edoc-request','1'/);
  assert.doesNotMatch(js,/innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
  // 본인 확인 로그인(2026-12-30): 서명 토큰은 로그인하고 돌아올 때까지만 이 탭(sessionStorage)에 두고 바로 지운다.
  // localStorage에는 에코디 공통 로그인 세션만 있고 서명 토큰은 남지 않는다. 바깥 연결은 중앙 인증 하나뿐이다.
  assert.doesNotMatch(js,/document\.cookie/);
  // 로그인하면 지금 화면으로 돌아온다. 돌아올 주소에는 서명 토큰을 넣지 않는다.
  assert.match(js,/'\/auth\/\?direct=1&return_to='\+encodeURIComponent\(location\.origin\+location\.pathname\)/);
  assert.deepEqual([...js.matchAll(/localStorage\.(?:get|set|remove)Item\((\w+)/g)].map(m=>m[1]).filter(k=>k!=='SESSION_KEY'),[]);
  assert.deepEqual([...js.matchAll(/sessionStorage\.(\w+)\((\w+)/g)].map(m=>m[1]+':'+m[2]),['setItem:RETURN_KEY','getItem:RETURN_KEY','removeItem:RETURN_KEY']);
  assert.deepEqual([...new Set(js.match(/https?:\/\/[^\/'"]+/g))].sort(),['http://www.w3.org','https://renzehysxirjilvdxacv.supabase.co']);
});
test('router delegates the signing page before publication guards, and build ships it',()=>{
  const router=read('platform-router-entry-worker.js');
  assert.match(router,/import \{ isCgmaEdocSignPath, routeCgmaEdocSign \} from '\.\/cgma-edoc-sign-route\.js';/);
  assert.match(router,/if\(host===PUBLIC_HOST&&isCgmaEdocSignPath\(url\.pathname\)\)return routeCgmaEdocSign\(request,env\);/);
  const guarded=router.indexOf('isCgmaEdocSignPath(incomingUrl.pathname)');
  assert.ok(guarded>0&&guarded<router.indexOf('const publicationGuard=await sitePublicationGuard'),'must run before the publication guard');
  const build=read('scripts/build.mjs');
  assert.match(build,/cp\(`\$\{root\}prototypes\/cgma-edoc-sign\.html`,`\$\{output\}cgma\/sign\/index\.html`\)/);
  assert.match(build,/cp\(`\$\{root\}prototypes\/cgma-edoc-sign\.js`,`\$\{output\}cgma\/sign\/app\.js`\)/);
  assert.match(build,/cp\(`\$\{root\}prototypes\/cgma-edoc-sign\.js`,`\$\{output\}edocs\/sign\/app\.js`\)/);
  assert.match(build,/`\$\{output\}edocs\/sign\/index\.html`/);
});
test('the shared /edocs/sign/ page serves every other site with the same policy',async()=>{
  assert.equal(isCgmaEdocSignPath('/edocs/sign/'),true);
  assert.equal(isCgmaEdocSignPath('/edocs/signature'),false);
  assert.equal(isCgmaEdocSignPath('/edocs'),false);
  const env={ASSETS:{fetch:async req=>new Response(new URL(req.url).pathname.endsWith('.js')?'export{}':'<!doctype html>',{status:200,headers:{'content-type':new URL(req.url).pathname.endsWith('.js')?'text/javascript':'text/html; charset=utf-8'}})}};
  const page=await routeCgmaEdocSign(new Request('https://ekodi.kr/edocs/sign/'),env);
  assert.equal(page.status,200);
  assert.equal(page.headers.get('x-ekodi-workspace'),'shared');
  assert.match(page.headers.get('content-security-policy'),/script-src 'self'/);
  const redirect=await routeCgmaEdocSign(new Request('https://ekodi.kr/edocs/sign'),env);
  assert.equal(redirect.status,308);
  assert.equal(new URL(redirect.headers.get('location')).pathname,'/edocs/sign/');
});
test('static delivery of /edocs/sign/ carries the same policy as the route (assets answer before the Worker)',()=>{
  const csp=read('cgma-edoc-sign-route.js').match(/const CSP="([^"]+)"/)[1];
  const block=read('_headers').split('\n\n').find(x=>x.split('\n').includes('/edocs/sign/*'));
  assert.ok(block.includes(`  ! Content-Security-Policy\n  Content-Security-Policy: ${csp}\n`));
  assert.ok(block.includes('  ! Cache-Control\n  Cache-Control: no-store'));
});
