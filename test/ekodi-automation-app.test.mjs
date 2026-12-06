import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { appJwt, isGetRequest, mintReadToken, READ_ONLY_PERMISSIONS } from '../scripts/lib/github-app-token.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('EKODI-AUTOMATION-APP-001: app JWT is a valid RS256 token for the app id',()=>{
  const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs1',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
  const jwt=appJwt('123456',privateKey,1000);const [h,p,s]=jwt.split('.');
  const v=createVerify('RSA-SHA256');v.update(h+'.'+p);
  assert.ok(v.verify(publicKey,Buffer.from(s.replace(/-/g,'+').replace(/_/g,'/'),'base64')));
  assert.deepEqual(JSON.parse(Buffer.from(p,'base64').toString()),{iat:940,exp:1540,iss:'123456'});
  assert.throws(()=>appJwt('abc',privateKey));assert.throws(()=>appJwt('1','nope'));
});

test('the minted token is read-only and anything missing falls back to GITHUB_TOKEN',async()=>{
  assert.equal(await mintReadToken({}),'');
  assert.ok(Object.values(READ_ONLY_PERMISSIONS).every(v=>v==='read'));
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs1',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
  const calls=[];const fake=async(url,init={})=>{calls.push([url,init]);if(url.endsWith('/installation'))return new Response(JSON.stringify({id:9}),{status:200});return new Response(JSON.stringify({token:'ghs_x'}),{status:201})};
  assert.equal(await mintReadToken({appId:'7',privateKey,repo:'o/r',fetchImpl:fake}),'ghs_x');
  assert.deepEqual(JSON.parse(calls[1][1].body),{repositories:['r'],permissions:READ_ONLY_PERMISSIONS});
  assert.equal(await mintReadToken({appId:'7',privateKey,repo:'o/r',fetchImpl:async()=>new Response('{}',{status:404})}),'');
  assert.ok(isGetRequest({})&&isGetRequest({method:'get'})&&!isGetRequest({method:'POST'})&&!isGetRequest({method:'PUT'}));
});

test('convergence sends only GET traffic through the app and falls back on refusal',()=>{
  const src=read('scripts/converge-orchestrated-pr-merge.mjs');
  assert.match(src,/const useRead=!overrideToken&&readToken&&isGetRequest\(init\);/);
  assert.match(src,/if\(useRead&&!r\.ok&&\[401,403,404,429\]\.includes\(r\.status\)\)\{[\s\S]{0,160}readToken='';/);
  const wf=read('.github/workflows/converge-orchestrated-pr-merge.yml');
  assert.match(wf,/EKODI_AUTOMATION_APP_ID: \$\{\{ secrets\.EKODI_AUTOMATION_APP_ID \}\}/);
});

test('bootstrap stores the key as production secrets and never prints it',()=>{
  const wf=read('.github/workflows/ekodi-automation-app-bootstrap.yml');
  assert.match(wf,/app-manifests\/\$code\/conversions/);
  assert.match(wf,/gh secret set EKODI_AUTOMATION_APP_PRIVATE_KEY --repo "\$GITHUB_REPOSITORY" --env production < "\$RUNNER_TEMP\/app\.pem"/);
  assert.ok(!/echo[^\n]*pem/i.test(wf.replace(/jq -r '\.pem'/,'')));
});
