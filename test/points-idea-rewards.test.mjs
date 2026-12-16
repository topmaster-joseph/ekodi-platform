import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handlePointsControl} from '../points-control.js';

const key='test-server-only-key';
const AUTH='3f1c2b6e-1d2a-4c3b-9a8d-0e1f2a3b4c5d';
const rows=new Map([
  ['fb_withlogin01',{id:'fb_withlogin01',auth_user_id:AUTH,reward_tier:null}],
  ['fb_anonymous01',{id:'fb_anonymous01',auth_user_id:null,reward_tier:null}],
]);
const updates=[];
const DB={prepare(sql){return {bind(...a){return {
  first:async()=>rows.get(a[0])||null,
  run:async()=>{updates.push({sql,a});return {};},
  all:async()=>({results:[]})};},
  all:async()=>({results:[{id:'fb_withlogin01',site_key:'stats',path:'/stats',message:'표 정렬',status:'open',created_at:'2026-12-11T00:00:00Z',reward_tier:null,rewarded_at:null,eligible:1}]})};}};
const env={POINTS_POLICY_READ_ENABLED:'true',POINTS_POLICY_WRITE_ENABLED:'true',POINTS_SOURCE_ENV:'production',
  POINTS_SUPABASE_URL:'https://renzehysxirjilvdxacv.supabase.co/',POINTS_SERVICE_ROLE_KEY:key,DB};
const session={role:'super_admin',email:'owner@ekodi.kr'};
const post=(id,body,origin='https://ekodi.kr')=>new Request('https://ekodi.kr/api/control/points/idea-rewards/'+id,{method:'POST',
  headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});

test('super admin pays an idea tier with one confirmation; the auth id comes from the stored feedback, never the browser',async()=>{
  const calls=[];
  const fetcher=async(url,opts)=>{calls.push({url,body:JSON.parse(opts.body)});
    return new Response(JSON.stringify({awarded:true,points:300,ledger_id:7,balance:300}),{status:200});};
  const res=await handlePointsControl(post('fb_withlogin01',{tier:'medium',note:'정렬 반영',auth_user_id:'00000000-0000-4000-8000-000000000000'}),env,session,new Headers(),fetcher);
  assert.equal(res.status,201);
  assert.equal(calls.length,1);assert.match(calls[0].url,/\/rest\/v1\/rpc\/ekodi_points_admin_award_idea$/);
  assert.deepEqual(calls[0].body,{p_actor:'ekodi-admin:owner@ekodi.kr',p_auth_user:AUTH,p_feedback:'fb_withlogin01',p_tier:'medium',p_note:'정렬 반영'});
  assert.ok(updates.some(u=>/status='adopted'/.test(u.sql)&&u.a[0]==='medium'));
});

test('anonymous ideas, bad tiers, cross-origin posts and non-admins are refused before any payment',async()=>{
  let count=0;const fetcher=()=>{count++;throw Error('must not pay');};
  assert.equal((await handlePointsControl(post('fb_anonymous01',{tier:'small'}),env,session,new Headers(),fetcher)).status,409);
  assert.equal((await handlePointsControl(post('fb_withlogin01',{tier:'huge'}),env,session,new Headers(),fetcher)).status,400);
  assert.equal((await handlePointsControl(post('fb_withlogin01',{tier:'small'},'https://evil.example'),env,session,new Headers(),fetcher)).status,403);
  assert.equal((await handlePointsControl(post('fb_withlogin01',{tier:'small'}),env,{role:'site_admin',email:'x@y.kr'},new Headers(),fetcher)).status,403);
  assert.equal((await handlePointsControl(post('x;drop',{tier:'small'}),env,session,new Headers(),fetcher)).status,400);
  assert.equal(count,0);
});

test('idea list shows eligibility but never account identifiers',async()=>{
  const res=await handlePointsControl(new Request('https://ekodi.kr/api/control/points/idea-rewards'),env,session,new Headers(),()=>{throw Error('no rpc');});
  const body=await res.json();
  assert.equal(res.status,200);assert.deepEqual(body.tiers,{small:100,medium:300,large:1000});
  assert.equal(body.items[0].eligible,true);assert.ok(!JSON.stringify(body).includes('auth_user_id'));
});

test('feedback stores a server-verified auth id only for logged-in ideas; widget sends the token only on ekodi.kr',()=>{
  const desk=readFileSync(new URL('../site-ai-desk.js',import.meta.url),'utf8');
  assert.match(desk,/category === 'idea' && \/\^Bearer/);
  assert.match(desk,/deps\.resolveIdentity\(request\)/);
  assert.match(desk,/ADD COLUMN auth_user_id TEXT/);
  const widget=readFileSync(new URL('../shell/user-assist.js',import.meta.url),'utf8');
  assert.match(widget,/location\.hostname!=='ekodi\.kr'/);
  assert.match(widget,/token&&category==='idea'\?\{authorization:'Bearer '\+token\}/);
  assert.doesNotMatch(widget,/\.style\.|cssText|innerHTML/);
  const admin=readFileSync(new URL('../points-governance-admin.js',import.meta.url),'utf8');
  assert.match(admin,/'\/idea-rewards\/'\+encodeURIComponent\(id\)/);
});
