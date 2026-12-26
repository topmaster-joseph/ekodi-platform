import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {agencyApi,agencyStore} from '../ekodibiz-ai-agency.js';
import {accountFetcher} from './helpers/ekodibiz-agency-accounts.mjs';

const OLD_KEY='retired-shared-key-32-characters-minimum';
function setup(){
  const values=new Map();
  const storage={get:async k=>structuredClone(values.get(k)),put:async(k,v)=>{values.set(k,structuredClone(v));},
    list:async({prefix})=>new Map([...values].filter(([k])=>k.startsWith(prefix)))};
  const env={AGENCY_ADMIN_KEY:OLD_KEY,REVENUE_STORE:{idFromName:n=>n,get:()=>({fetch:(u,i)=>agencyStore(new Request(u,i),storage)})}};
  const call=async(path,body={},headers={},fetcher=accountFetcher)=>{
    const url=new URL('https://ekodi.kr/ekodibiz/api/agency'+path);
    const r=await agencyApi(new Request(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)}),url,env,undefined,{fetcher});
    return {status:r.status,body:await r.json()};
  };
  return {values,call};
}
const as=name=>({authorization:'Bearer '+name+'-token'});
const paths=['me','readiness','list','find','quote','activate','record-cycle','stop-renewal','settlement'];

test('no account, wrong account, unconfirmed e-mail, the retired key and an identity outage are all denied',async()=>{
  const {call}=setup();
  for(const p of paths){
    for(const h of [{},as('member'),as('other-site'),as('unconfirmed'),as('forged'),{'x-ekodibiz-agency-admin':OLD_KEY},{authorization:'Bearer '+OLD_KEY}])
      assert.deepEqual(await call('/admin/'+p,{},h),{status:403,body:{ok:false,error:'admin_access_denied'}},p);
    assert.equal((await call('/admin/'+p,{},as('owner'),async()=>{throw Error('down');})).status,403);
  }
});
test('site manager reviews, quotes and activates; settlement records stay with the super admin',async()=>{
  const {call,values}=setup();
  const a=(await call('/apply',{type:'individual',months:2,provider:'Example AI',service:'Plan',customer:'Test',email:'t@example.test',organization:'',description:'x',consent:true,terms:true})).body;
  assert.deepEqual((await call('/admin/me',{},as('manager'))).body.account,{email:'ekodibiz@gmail.com',role:'manager'});
  assert.equal((await call('/admin/me',{},as('owner'))).body.account.role,'superadmin');
  assert.equal((await call('/admin/list',{},as('manager'))).body.items.length,1);
  assert.equal((await call('/admin/quote',{id:a.id,feeAmount:1000,supplierAmount:0,actor:'spoofed@example.test'},as('manager'))).status,200);
  for(const p of ['settlement','record-cycle','stop-renewal'])
    assert.deepEqual(await call('/admin/'+p,{id:a.id,confirmed:true},as('manager')),{status:403,body:{ok:false,error:'superadmin_required'}});
  assert.equal((await call('/admin/settlement',{id:a.id},as('owner'))).status,200);
  const saved=values.get('agency:'+a.id);
  assert.equal(saved.audit.at(-1).by,'ekodibiz@gmail.com');
  assert.doesNotMatch(JSON.stringify((await call('/admin/list',{},as('manager'))).body),/audit|tokenHash|"by"/);
});
test('only the operator page may reach the login server',async()=>{
  const w=await readFile(new URL('../ekodibiz-worker.js',import.meta.url),'utf8');
  assert.match(w,/startsWith\('\/ai-agency\/admin'\)\)\n\s+headers\.set\('content-security-policy'[^\n]+connect-src 'self' https:\/\/renzehysxirjilvdxacv\.supabase\.co/);
});
