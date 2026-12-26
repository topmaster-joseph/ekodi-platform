import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../auth-site/client-auth.js',import.meta.url),'utf8');
const start=src.indexOf('const SHARED_RETURN_WAIT_MS'),mid=src.indexOf('let awaitingAccountChoice');
const body=src.slice(src.indexOf('    const direct=sharedSessionTarget();'),src.indexOf('    routeTarget(proof);\n    return true;'));
async function run({site='mission',href='https://ekodi.kr/ekodimission/my/?tab=site&admin=saturday',identity,wait=30}){
  const went=[];
  const location={origin:'https://ekodi.kr',assign:u=>went.push(u)};
  const timeout=(p,ms,l)=>Promise.race([p,new Promise((_,r)=>setTimeout(()=>r(new Error(l)),ms))]);
  const code=src.slice(start,mid).replace('4000',String(wait))+`\nreturn (async()=>{${body.replace('12000','60')}\nreturn proof;})();`;
  const result=await new Function('site','location','timeout','identity','PREVIOUS_PAGE_ONLY','postLoginTarget','console','s',code)(site,location,timeout,identity,new Set(),()=>new URL(href),{warn(){}},{});
  return {result,went};
}
const never=()=>new Promise(()=>{});
test('an unanswered handoff returns to the exact page with the shared login',async()=>{
  const r=await run({identity:never});
  assert.deepEqual(r.went,['https://ekodi.kr/ekodimission/my/?tab=site&admin=saturday']);
});
test('a network failure returns too, a normal answer keeps the token path',async()=>{
  assert.equal((await run({identity:async()=>{throw new TypeError('Failed to fetch')}})).went.length,1);
  const ok=await run({identity:async()=>({tokenHash:'t'})});
  assert.deepEqual(ok.went,[]);assert.equal(ok.result.tokenHash,'t');
});
test('a server refusal still goes to session recovery',async()=>{
  await assert.rejects(run({identity:async()=>{throw Object.assign(new Error('x'),{status:401})}}),{message:'x'});
});
test('other origins and other sites never return without a token',async()=>{
  await assert.rejects(run({href:'https://example.org/x',identity:never}),/handoff_timeout/);
  await assert.rejects(run({site:'funding',identity:never}),/handoff_timeout/);
});
