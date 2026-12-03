import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {APPROVAL,DB_NAME,validateRequest,matchDatabase,ensureDatabase} from '../scripts/provision-guro-private-resource.mjs';
const id='12345678-1234-4234-8234-123456789012';
test('private D1 provisioning requires explicit approval and protected credential context',()=>{
 const good={approval:APPROVAL,accountId:'a'.repeat(32),token:'test-credential-only',output:'test-output'};
 assert.doesNotThrow(()=>validateRequest(good));
 for(const patch of [{approval:''},{accountId:''},{token:''},{output:''}])assert.throws(()=>validateRequest({...good,...patch}));
});
test('private D1 matching never falls back to shared DB',()=>{
 assert.equal(matchDatabase([{name:'ekodi-auth',uuid:id}]),null);
 assert.equal(matchDatabase([{name:DB_NAME,uuid:id}]),id);
 assert.throws(()=>matchDatabase([{name:DB_NAME,uuid:id},{name:DB_NAME,uuid:id}]));
 assert.throws(()=>matchDatabase([{name:DB_NAME,uuid:'invalid'}]));
});
test('private D1 creation is exact, verified and idempotent',async()=>{
 let rows=[],posts=0;
 const call=async(method,path,body)=>{
  if(method==='GET'){assert.match(path,/^d1\/database\?name=ekodi-guro-petition-private/);return {result:rows}}
  assert.equal(method,'POST');assert.equal(path,'d1/database');assert.deepEqual(body,{name:DB_NAME});posts++;rows=[{name:DB_NAME,uuid:id}];return {result:{uuid:id}};
 };
 assert.deepEqual(await ensureDatabase({call}),{id,created:true});
 assert.deepEqual(await ensureDatabase({call}),{id,created:false});
 assert.equal(posts,1);
});
test('private petition schema is isolated and additive',()=>{
 assert.equal(existsSync(new URL('../migrations/202612021530_resident_petition_private.sql',import.meta.url)),false);
 const sql=readFileSync(new URL('../resident-petition/sql/001_private_intake.sql',import.meta.url),'utf8');
 const db=new DatabaseSync(':memory:');db.exec(sql);db.exec(sql);
 const names=db.prepare("select name from sqlite_master where type='table' order by name").all().map(x=>x.name);
 assert.deepEqual(names,['resident_petition_access_audit','resident_petition_audit','resident_petition_rate','resident_petition_records']);
 db.close();
});
