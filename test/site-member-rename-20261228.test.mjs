import test from 'node:test';
import assert from 'node:assert/strict';
import {handleGoogleCustomerPreregistration} from '../customer-google-prereg.js';

const grants={'boss@x.test':{role:'owner',enabled:1},'lead@x.test':{role:'admin',enabled:1,principal_type:'member',capabilities_json:'[]',denied_capabilities_json:'[]',visibility:'private'}};
async function update(actor,body){
  const writes=[];
  const st=(sql,args=[])=>({bind:(...v)=>st(sql,v),
    first:async()=>/FROM customer_tenants WHERE slug/.test(sql)?{id:3,slug:'demo',status:'active',name:'D',domain:'d'}:/FROM customer_access_grants/.test(sql)?grants[args[1]]||null:null,
    all:async()=>({results:[]}),run:async()=>{writes.push({sql,args});return{success:true,meta:{changes:1}}}});
  const DB={prepare:sql=>st(sql),batch:async list=>list.map(()=>({success:true})),exec:async()=>({})};
  const original=globalThis.fetch;
  globalThis.fetch=async url=>String(url).includes('/auth/v1/user')?Response.json({id:'u',email:actor,email_confirmed_at:'2026-01-01T00:00:00Z'}):Response.json({},{status:404});
  try{
    const response=await handleGoogleCustomerPreregistration(new Request('https://ekodi.kr/api/customers/tenants/demo/access/update',{method:'POST',headers:{authorization:'Bearer t',origin:'https://ekodi.kr','content-type':'application/json'},body:JSON.stringify(body)}),{DB});
    return {status:response.status,notes:writes.filter(w=>/SET note = \?/.test(w.sql)).map(w=>w.args)};
  }finally{globalThis.fetch=original}
}

test('a manager can correct the name shown on this site roster',async()=>{
  const r=await update('boss@x.test',{email:'lead@x.test',role:'admin',status:'active',displayName:'  김  총무 '});
  assert.equal(r.status,200);assert.deepEqual(r.notes,[['display-name:김 총무',3,'lead@x.test']]);
});
test('saving without a name keeps the stored one, and a person without authority changes nothing',async()=>{
  assert.deepEqual((await update('boss@x.test',{email:'lead@x.test',role:'admin'})).notes,[]);
  const r=await update('lead@x.test',{email:'boss@x.test',role:'admin',displayName:'x'});
  assert.equal(r.status,403);assert.deepEqual(r.notes,[]);
});
