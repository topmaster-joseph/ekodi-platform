import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {routeTravel} from '../travel-hub.js';
import {routePass} from '../cgma-pass.js';
const env={ASSETS:{fetch:async req=>new Response(await readFile(new URL('../space'+new URL(req.url).pathname,import.meta.url)))}};
const travel=(path,method='GET')=>routeTravel(new Request('https://ekodi.kr/travel'+path,{method}),env,{withHeaders:(_,r)=>r,json:(_,d,status)=>Response.json(d,{status})});
test('Muan is public, read only, and links to the existing travel and coupon tabs',async()=>{
  assert.match(await (await travel('')).text(),/href="\/travel\/muan"/);
  for(const path of ['/muan','/muan/','/muan?org=test']){
    const page=await travel(path);
    assert.equal(page.status,200);
    const html=await page.text();
    for(const value of ['https://ekodi.kr/travel/muan','2026년 모집 마감','https://cgma.or.kr/travel','https://cgma.or.kr/pass'])assert.ok(html.includes(value));
  }
  assert.equal((await travel('/muan','HEAD')).body,null);
  assert.equal((await travel('/muan','POST')).status,405);
  assert.equal((await travel('/muan/private')).status,404);
  const js=await routePass(new Request('https://cgma.or.kr/cgma/my/pass/app.js'),{});
  assert.match(await js.text(),/https:\/\/ekodi\.kr\/travel\/muan/);
});
