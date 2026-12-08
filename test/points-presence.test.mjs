import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readStoredSession,parseMyConfig,presenceOptedOut,restClient,startPresence,stopPresence} from '../points-presence.js';
import {createEkodiActivityTracker} from '../points-active-client.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function store(entries){const m=new Map(Object.entries(entries));return {get length(){return m.size;},key:i=>[...m.keys()][i],getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,v)};}
const session={access_token:'member-token',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'u1'}};
const cfgText=`window.EKODI_MY_CONFIG=${JSON.stringify({dataEnabled:true,pointsEnabled:true,supabaseUrl:'https://lxcxwbdwwojjkgybbqii.supabase.co',supabasePublishableKey:'sb_publishable_x'})};`;
function doc(){const ev=new Map();return {ev,visibilityState:'visible',hasFocus:()=>true,addEventListener:(t,f)=>ev.set(t,f),removeEventListener:t=>ev.delete(t)};}

test('reads only a valid unexpired stored member session',()=>{
  assert.deepEqual(readStoredSession(store({'sb-abc-auth-token':JSON.stringify(session)})),{access_token:'member-token'});
  assert.equal(readStoredSession(store({'sb-abc-auth-token':JSON.stringify({...session,expires_at:1})})),null);
  assert.equal(readStoredSession(store({other:'x'})),null);
});
test('config parser accepts only the My EKODI config shape',()=>{
  assert.equal(parseMyConfig(cfgText).pointsEnabled,true);
  assert.equal(parseMyConfig('alert(1)'),null);
});
test('opt-out, logged-out, my site and disabled points never start',async()=>{
  const calls=[];const fetchImpl=async u=>{calls.push(u);return {ok:true,text:async()=>cfgText.replace('"pointsEnabled":true','"pointsEnabled":false')};};
  assert.equal(await startPresence({siteId:'church',storage:store({'ekodi-points-presence':'off','sb-a-auth-token':JSON.stringify(session)}),fetchImpl,documentRef:doc()}),false);
  assert.equal(await startPresence({siteId:'church',storage:store({}),fetchImpl,documentRef:doc()}),false);
  assert.equal(await startPresence({siteId:'my',storage:store({'sb-a-auth-token':JSON.stringify(session)}),fetchImpl,documentRef:doc()}),false);
  assert.equal(calls.length,0);
  assert.equal(await startPresence({siteId:'church',storage:store({'sb-a-auth-token':JSON.stringify(session)}),fetchImpl,documentRef:doc()}),false);
  assert.equal(presenceOptedOut(store({'ekodi-points-presence':'off'})),true);
});
test('starts for a signed-in member and sends only server-measured hints with the member token',async()=>{
  const sent=[];
  const fetchImpl=async(url,init)=>{
    if(url==='/my/config.js')return {ok:true,text:async()=>cfgText};
    sent.push({url,init});return {ok:true,json:async()=>({session_id:'d5b768ab-99ad-4bfc-bc11-111111111111',awarded:false})};
  };
  const d=doc();
  assert.equal(await startPresence({siteId:'church',storage:store({'sb-a-auth-token':JSON.stringify(session)}),fetchImpl,documentRef:d}),true);
  assert.ok(d.ev.has('scroll')&&d.ev.has('pointermove'));
  stopPresence();
  const client=restClient(JSON.parse(cfgText.slice(23,-1)),{fetchImpl,storage:store({'sb-a-auth-token':JSON.stringify(session)})});
  await client.rpc('ekodi_points_active_heartbeat',{p_site:'church'});
  assert.equal(sent[0].url,'https://lxcxwbdwwojjkgybbqii.supabase.co/rest/v1/rpc/ekodi_points_active_heartbeat');
  assert.equal(sent[0].init.headers.authorization,'Bearer member-token');
  assert.equal(sent[0].init.credentials,'omit');
});
test('idle policy (owner 2026-12-08): activity within 2 minutes counts, 2 minutes of nothing pauses; disabled site stops polling',async()=>{
  let now=0,calls=[],progress=[],reply={data:{session_id:'d5b768ab-99ad-4bfc-bc11-111111111111',observed_seconds:15},error:null};
  const d=doc();
  const sb={auth:{getSession:async()=>({data:{session:{access_token:'t'}}})},rpc:async(n,p)=>{calls.push(p);return reply;}};
  const t=createEkodiActivityTracker({supabase:sb,siteId:'church',enabled:true,documentRef:d,clock:()=>now,schedule:()=>1,cancel:()=>{},onProgress:p=>progress.push(p)});
  t.start();                        // arriving on the page counts as activity
  now=15000;await t.tick();
  now=30000;await t.tick();assert.equal(calls.at(-1).p_recent_interaction,true);
  now=110000;await t.tick();assert.equal(calls.at(-1).p_recent_interaction,true); // 110s reading, still counts
  now=115000;d.ev.get('scroll')();   // reading/scrolling keeps it active
  now=230000;await t.tick();assert.equal(calls.at(-1).p_recent_interaction,true);
  now=240000;await t.tick();assert.equal(calls.at(-1).p_recent_interaction,false); // 125s idle
  assert.equal(progress.at(-1).active,false);assert.equal(progress[0].observedSeconds,15);
  reply={data:null,error:{message:'POINT_SITE_DISABLED'}};
  now=255000;await t.tick();assert.equal(t.running,false);
});
test('progress badge text: countdown to next 5P, pause and daily cap',async()=>{
  const {progressText}=await import('../points-presence.js');
  assert.equal(progressText({observedSeconds:20,active:true,reason:'OBSERVING'}),'다음 5P까지 40초');
  assert.equal(progressText({observedSeconds:60,active:true,reason:'OBSERVING'}),'다음 5P까지 60초');
  assert.match(progressText({active:false,reason:'PAUSED'}),/일시정지/);
  assert.match(progressText({active:true,reason:'DAILY_CAP'}),/모두 모았어요/);
  assert.doesNotMatch(read('points-presence.js'),/innerHTML/);
});
test('shell loads presence only on ekodi.kr for signed-in members, never on My EKODI; asset is public',()=>{
  const shell=read('shell/shell.js');
  assert.match(shell,/function startPointsPresence\(\)\{\n  if\(!service\?\.id\|\|service\.id==='my'\|\|location\.hostname\.toLowerCase\(\)!=='ekodi\.kr'\|\|!localMemberSession\(\)/);
  assert.match(shell,/queueMicrotask\(startPointsPresence\)/);
  assert.match(read('site-worker.js'),/'\/points-presence\.js'/);
  assert.match(read('scripts/build.mjs'),/'points-presence\.js'/);
  assert.doesNotMatch(read('points-presence.js'),/service_role|sb_secret_|renzehysxirjilvdxacv/);
});

test('tenant space pages earn on the manifest site that owns the path (church, not space)',async()=>{
  const {readFileSync}=await import('node:fs');
  const src=readFileSync(new URL('../shell/shell.js',import.meta.url),'utf8');
  const fnSrc=src.slice(src.indexOf('function pointsSiteIdFor('),src.indexOf('function startPointsPresence('));
  const pointsSiteIdFor=new Function(fnSrc+';return pointsSiteIdFor;')();
  const services=[{id:'hub',url:'https://ekodi.kr/'},{id:'church',url:'https://ekodi.kr/ekodichurch'},{id:'mission',url:'https://ekodi.kr/ekodimission/'}];
  assert.equal(pointsSiteIdFor({id:'space'},services,'/ekodichurch/board/notice'),'church');
  assert.equal(pointsSiteIdFor({id:'space'},services,'/mnubiz/members'),'mnubiz'); // owner 2026-12-08: every site
  assert.equal(pointsSiteIdFor({id:'space'},services,'/'),'');
  assert.equal(pointsSiteIdFor({id:'space'},services,'/ekodimission'),'mission');
  assert.equal(pointsSiteIdFor({id:'bible'},services,'/bible/john'),'bible');
  assert.equal(pointsSiteIdFor({id:'hub'},services,'/'),'hub');
  assert.match(src,/m\.startPresence\(\{siteId\}\)/);
  assert.doesNotMatch(src,/^export /m);
});

test('legacy operating spaces boot presence for their own points site',async()=>{
  const {spaceSiteFor}=await import('../points-presence-boot.js');
  assert.equal(spaceSiteFor('/ekodichurch/board/notice'),'church');
  assert.equal(spaceSiteFor('/EKODIMISSION'),'mission');
  assert.equal(spaceSiteFor('/bible'),'');
  assert.equal(spaceSiteFor('/'),'');
  const {readFileSync}=await import('node:fs');
  const inj=readFileSync(new URL('../ekodi-shell-injector.js',import.meta.url),'utf8');
  assert.match(inj,/<script type="module" src="\/points-presence-boot\.js" data-ekodi-points-boot="v1"><\/script>/);
  for(const f of ['site-worker.js','scripts/build.mjs'])
    assert.match(readFileSync(new URL('../'+f,import.meta.url),'utf8'),/points-presence-boot\.js/);
});

test('legacy operating space responses always carry the presence boot (router)',async()=>{
  const {readFileSync}=await import('node:fs');
  const src=readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  const fn=src.slice(src.indexOf('async function ensureLegacyOperatingSpaceMarker'),src.indexOf('const LEGACY_ADMIN_HOSTS'));
  assert.match(fn,/<script type="module" src="\/points-presence-boot\.js" data-ekodi-points-boot="router-v1"><\/script>/);
  assert.match(fn,/new HTMLRewriter\(\)\.on\('head'/);
});
