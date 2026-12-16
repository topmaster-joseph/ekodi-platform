import test from 'node:test';
import assert from 'node:assert/strict';
import platformEntry from '../platform-router-entry-worker.js';
import { RESERVED_WORKSPACE_SLUGS, isWorkspaceSlug } from '../workspace-route-policy.js';

const env={ASSETS:{fetch:async()=>new Response('asset',{status:200})}};
const go=(path,method='GET')=>platformEntry.fetch(new Request(`https://ekodi.kr${path}`,{method}),env,{});

test('ekodi.kr/sms is a short alias of the SMS trigger page, never a workspace page',async()=>{
  for(const [path,expected] of [
    ['/sms','https://ekodi.kr/my/sms/'],
    ['/sms/','https://ekodi.kr/my/sms/'],
    ['/sms/?from=card','https://ekodi.kr/my/sms/?from=card'],
    ['/sms/download/ekodi-sms.apk','https://ekodi.kr/my/sms/download/ekodi-sms.apk'],
  ]){
    const res=await go(path);
    assert.equal(res.status,308,path);
    assert.equal(res.headers.get('location'),expected,path);
    assert.equal(res.headers.get('x-ekodi-route'),'sms-short-alias');
  }
  assert.equal((await go('/sms','HEAD')).status,308);
  assert.equal(RESERVED_WORKSPACE_SLUGS.has('sms'),true);
  assert.equal(isWorkspaceSlug('sms'),false);
});

test('the alias does not capture look-alike paths',async()=>{
  for(const path of ['/smsx','/sms-bridge']){
    const res=await go(path);
    assert.notEqual(res.headers.get('x-ekodi-route'),'sms-short-alias',path);
  }
});
