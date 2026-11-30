import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isPublicWorkspacePath} from '../workspace-route-policy.js';
import {nativeBrandHomeSpec,routeNativeBrandHome,rewritePilotMallOwnedLinks} from '../brand-short-native-home.js';

const html=owner=>'<html data-ekodi-character-context="church"><head><title>'+owner+'</title><link rel="stylesheet" href="styles.css"></head><body>에코디연구소 · EKODI MALL</body></html>';
const pages=[
  ['/church','church','/ekodichurch','data-ekodi-character-context="church"'],
  ['/lab','lab','/ekodilab','에코디연구소'],
  ['/mall','mall','/ekodimall','EKODI MALL'],
];

test('root ownership: brand short paths never become somebody else\'s customer storefront',()=>{
  for(const path of ['/church','/church/notices','/biz','/biz/admin','/lab','/mall','/mission']){
    assert.equal(isPublicWorkspacePath(path),false,path);
  }
  assert.equal(isPublicWorkspacePath('/yogurt'),true,'existing customer shop remains registered');
  assert.equal(isPublicWorkspacePath('/pizzamaru'),true,'another existing customer shop remains registered');
});

for(const [path,owner,legacy,marker] of pages){
  test(owner+' home is a 200 native page, not a 301/302/307/308, and keeps old assets',async()=>{
    const seen=[];
    const fakeFetch=async (url,options)=>{
      seen.push({url,options});
      return new Response(html(owner),{status:200,headers:{'content-type':'text/html; charset=utf-8','set-cookie':'should-not-leak=1'}});
    };
    const response=await routeNativeBrandHome(new Request('https://ekodi.kr'+path+'/',{
      headers:{cookie:'private=abc',authorization:'Bearer secret'},
    }),fakeFetch);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('location'),null);
    assert.equal(response.headers.get('x-ekodi-owner-brand'),owner);
    assert.equal(response.headers.get('x-ekodi-route'),'brand-short-native-home-pilot');
    assert.equal(response.headers.get('x-robots-tag'),'noindex, follow');
    assert.equal(response.headers.get('set-cookie'),null);
    assert.equal(seen.length,1);
    assert.equal(seen[0].options.redirect,'manual');
    assert.equal(seen[0].options.method,'GET');
    assert.deepEqual(Object.keys(seen[0].options.headers),['accept']);
    const body=await response.text();
    assert.ok(body.includes(marker));
    assert.ok(body.includes('<base href="'+legacy+'/">'));
    assert.ok(body.includes('href="styles.css"'));
    assert.ok(!body.includes('http-equiv="refresh"'));
    assert.equal(nativeBrandHomeSpec(path+'/').owner,owner);
  });
  test(owner+' root supports HEAD without content or a redirect',async()=>{
    const response=await routeNativeBrandHome(new Request('https://ekodi.kr'+path,{method:'HEAD'}),
      async()=>new Response(null,{status:200,headers:{'content-type':'text/html'}}));
    assert.equal(response.status,200);
    assert.equal(response.headers.get('location'),null);
    assert.equal(await response.text(),'');
  });
  test(owner+' root rejects writes and origin redirects without forwarding credentials',async()=>{
    let called=false;
    const post=await routeNativeBrandHome(new Request('https://ekodi.kr'+path,{method:'POST',body:'data'}),
      async()=>{called=true;throw new Error('must not call')});
    assert.equal(post.status,405);
    assert.equal(called,false);
    const redirected=await routeNativeBrandHome(new Request('https://ekodi.kr'+path),
      async()=>new Response(null,{status:308,headers:{location:'https://other.example/private','content-type':'text/html'}}));
    assert.equal(redirected.status,503);
    assert.equal(redirected.headers.get('location'),null);
  });
  test(owner+' root fails closed if upstream brand identity is wrong',async()=>{
    const response=await routeNativeBrandHome(new Request('https://ekodi.kr'+path),
      async()=>new Response('<html><head></head><body>YOGURT PURPLE</body></html>',{status:200,headers:{'content-type':'text/html'}}));
    assert.equal(response.status,502);
    assert.equal(response.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
  });
}

test('only exact branded home paths are piloted; private and payment flows stay at their original owners',async()=>{
  for(const path of ['/church/notices','/church/admin','/lab/activities','/lab/admin','/biz/api/orders','/mall/checkout','/mission/admin']){
    assert.equal(nativeBrandHomeSpec(path),null,path);
  }
  const source=await readFile(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  assert.match(source,/routeNativeBrandHome\(request\)/);
  assert.match(source,/routeEkodiBizPublic\(request,env\)/);
  assert.match(source,/brand-short-native-biz-home-pilot/);
  assert.ok(!source.includes('redirectToChurchShortPath('),'short roots must not be implemented by an HTTP redirect');
});

test('Mall pilot rewrites only owned root-relative HTML links to the existing live site without redirects',async()=>{
  const source='<html><head><link href="/assets/styles.css"><script src="/assets/app.js"></script></head>'+
    '<body><a href="/seller/">Seller</a><a href="/checkout/?from=home&amp;id=1">Checkout</a>'+
    '<a href="/auth/?site=mall">Account</a><a href="/picks">Picks</a><a href="/">Home</a>'+
    '<a href="/ekodimall/existing">Already owned</a><a href="https://ekodi.kr/shell/">Shared</a>'+
    '<a href="//external.example/site">External</a><form action="/api/orders"></form>'+
    '<a href="/ekodimall">Existing root</a><a href="/ekodimall-other">Other path</a>'+
    'EKODI MALL</body></html>';
  const response=await routeNativeBrandHome(new Request('https://ekodi.kr/mall/'),
    async()=>new Response(source,{status:200,headers:{'content-type':'text/html'}}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('location'),null);
  const html=await response.text();
  for(const expected of [
    'href="/ekodimall/assets/styles.css"','src="/ekodimall/assets/app.js"',
    'href="/ekodimall/seller/"','href="/ekodimall/checkout/?from=home&amp;id=1"',
    'href="/ekodimall/auth/?site=mall"','href="/ekodimall/picks"','href="/ekodimall/"',
    'href="/ekodimall/existing"','href="/ekodimall"','href="/ekodimall/ekodimall-other"',
    'href="https://ekodi.kr/shell/"','href="//external.example/site"',
    'action="/ekodimall/api/orders"',
  ])assert.ok(html.includes(expected),expected);
  assert.doesNotMatch(html,/href="\/(?:seller|checkout|picks)\//);
  assert.doesNotMatch(html,/src="\/assets\//);
  assert.equal(rewritePilotMallOwnedLinks(html),html,'idempotent on already-owned links');
});

test('Mall link rewriting is restricted to markup attributes, not arbitrary scripts, other brands or tenant keys',async()=>{
  const input='<div data-workspace="/seller/">'+
    '<script>const api="/api/orders";const workspace="ekodimall";</script>'+
    '<a href="/seller/">Seller</a></div>';
  const result=rewritePilotMallOwnedLinks(input);
  assert.match(result,/href="\/ekodimall\/seller\/"/);
  assert.match(result,/data-workspace="\/seller\/"/);
  assert.match(result,/const api="\/api\/orders"/);
  assert.match(result,/const workspace="ekodimall"/);
  assert.throws(()=>rewritePilotMallOwnedLinks(input,'/other-tenant'),/Mall owner prefix mismatch/);
  const church=await routeNativeBrandHome(new Request('https://ekodi.kr/church'),async()=>new Response(
    '<html data-ekodi-character-context="church"><head></head><body><a href="/church-sessions/">One</a></body></html>',
    {status:200,headers:{'content-type':'text/html'}}));
  assert.match(await church.text(),/href="\/church-sessions\/"/);
});
