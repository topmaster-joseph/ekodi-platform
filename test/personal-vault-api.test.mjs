import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {siteMatchesHost,VAULT_EXTENSION_ORIGIN,normalizeSiteUrl,handlePersonalVaultApi,vaultActivation,isFreshSignIn,lastSignInSeconds,validateNewItem,VAULT_FRESH_AUTH_SECONDS} from '../personal-vault-api.js';

const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const OWNER='11111111-2222-4333-8444-555555555555';
const OTHER='99999999-2222-4333-8444-555555555555';
const SECRET='correct horse battery staple';

function jwt(payload){
  const b=(o)=>Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b({alg:'HS256'})}.${b(payload)}.sig`;
}
const now=()=>Math.floor(Date.now()/1000);

// In-memory Supabase double: auth/v1/user + owner-scoped PostgREST tables.
function fakeSupabase(){
  const db={personal_vault_keys:[],personal_vault_items:[],personal_vault_audit:[],personal_vault_members:[]};
  const calls=[];
  const fetchImpl=async(input,init={})=>{
    const url=new URL(String(input));
    const auth=(init.headers?.authorization||'').slice(7);
    const payload=JSON.parse(Buffer.from(auth.split('.')[1]||'','base64url').toString()||'{}');
    calls.push({url:url.pathname+url.search,method:init.method||'GET',body:init.body});
    if(url.pathname==='/auth/v1/user'){
      return payload.sub?new Response(JSON.stringify({id:payload.sub,email:payload.email||'',email_confirmed_at:payload.verified===false?null:'2026-01-01T00:00:00Z'})):new Response('{}',{status:401});
    }
    const table=url.pathname.replace('/rest/v1/','');
    const me=payload.sub;
    const myEmail=String(payload.email||'').toLowerCase();
    const owns=(vault)=>db.personal_vault_keys.some(k=>k.vault_id===vault&&k.owner_id===me);
    const access=(vault)=>owns(vault)||db.personal_vault_members.some(m=>m.vault_id===vault&&m.member_email===myEmail&&myEmail);
    // Mirror the migration's RLS policies.
    const visible={
      personal_vault_keys:r=>access(r.vault_id),
      personal_vault_items:r=>access(r.vault_id),
      personal_vault_audit:r=>r.owner_id===me,
      personal_vault_members:r=>owns(r.vault_id)||r.member_email===myEmail,
    }[table];
    let scoped=db[table].filter(visible);
    for(const [k,v] of url.searchParams){
      if(['select','order','limit'].includes(k))continue;
      if(v.startsWith('eq.'))scoped=scoped.filter(r=>String(r[k])===decodeURIComponent(v.slice(3)));
    }
    const method=init.method||'GET';
    if(method==='GET')return new Response(JSON.stringify(scoped));
    if(method==='POST'){
      const row={...JSON.parse(init.body),owner_id:me,id:JSON.parse(init.body).id||crypto.randomUUID()};
      if(table==='personal_vault_items'&&!access(row.vault_id))return new Response('{}',{status:403});
      if(table==='personal_vault_members'&&!owns(row.vault_id))return new Response('{}',{status:403});
      db[table].push(row);return new Response(null,{status:201});
    }
    if(method==='DELETE'){
      const allowed=table==='personal_vault_members'?scoped.filter(r=>owns(r.vault_id)):scoped;
      db[table]=db[table].filter(r=>!allowed.includes(r));return new Response(JSON.stringify(allowed));
    }
    return new Response('{}',{status:400});
  };
  return {db,calls,fetchImpl};
}
const env={PERSONAL_VAULT_ENABLED:'true',PERSONAL_CREDENTIAL_VAULT_KEK:'synthetic-test-kek-'.repeat(3),PERSONAL_VAULT_ALLOWED_SUBJECTS:OWNER,SUPABASE_URL:'https://sb.test',SUPABASE_PUBLISHABLE_KEY:'pk'};
function req(path,{method='GET',token,body}={}){
  const headers={origin:'https://ekodi.kr'};
  if(token)headers.authorization=`Bearer ${token}`;
  if(body!==undefined)headers['content-type']='application/json';
  return new Request('https://ekodi.kr/api/vault'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
}

test('vault is fail-closed until flag, KEK, owner allowlist and data are all present',async()=>{
  assert.equal(vaultActivation({}).reason,'vault_not_enabled');
  assert.equal(vaultActivation({PERSONAL_VAULT_ENABLED:'true'}).reason,'vault_key_missing');
  assert.equal(vaultActivation({...env,PERSONAL_VAULT_ALLOWED_SUBJECTS:'not-a-uuid'}).reason,'vault_owner_not_configured');
  assert.equal(vaultActivation(env).ok,true);
  const res=await handlePersonalVaultApi(req('/items',{token:jwt({sub:OWNER})}),{});
  assert.equal(res.status,503);
  const status=await (await handlePersonalVaultApi(req('/status'),{})).json();
  assert.equal(status.enabled,false);
  assert.equal(status.aiAccess,false);
  assert.equal(await handlePersonalVaultApi(new Request('https://ekodi.kr/other'),env),null);
});

test('owner may be allow-listed by verified e-mail held only in a Worker secret',async(t)=>{
  const sb=fakeSupabase();
  t.mock.method(globalThis,'fetch',sb.fetchImpl);
  const byEmail={...env,PERSONAL_VAULT_ALLOWED_SUBJECTS:'',PERSONAL_VAULT_ALLOWED_EMAILS:'owner@example.org'};
  assert.equal(vaultActivation(byEmail).ok,true);
  assert.equal((await handlePersonalVaultApi(req('/items',{token:jwt({sub:OTHER,email:'owner@example.org'})}),byEmail)).status,200);
  assert.equal((await handlePersonalVaultApi(req('/items',{token:jwt({sub:OTHER,email:'owner@example.org',verified:false})}),byEmail)).status,403,'unverified e-mail refused');
  assert.equal((await handlePersonalVaultApi(req('/items',{token:jwt({sub:OTHER,email:'someone@example.org'})}),byEmail)).status,403);
});

test('fresh sign-in window uses the newest amr timestamp',()=>{
  assert.equal(lastSignInSeconds({amr:[{timestamp:10},{timestamp:50}],iat:99}),50);
  assert.equal(lastSignInSeconds({iat:7}),7);
  assert.equal(isFreshSignIn({amr:[{timestamp:now()-30}]}),true);
  assert.equal(isFreshSignIn({amr:[{timestamp:now()-VAULT_FRESH_AUTH_SECONDS-5}],iat:now()}),false,'a refreshed token is not a fresh sign-in');
  assert.equal(isFreshSignIn({}),false);
});

test('site address works without http(s):// or www',()=>{
  const cases={
    'missionfund.org':'https://missionfund.org/',
    'www.missionfund.org':'https://www.missionfund.org/',
    'on.missionfund.org/account':'https://on.missionfund.org/account',
    'http://www.example.org':'https://www.example.org/',
    'HTTPS://On.MissionFund.org/account?x=1#y':'https://on.missionfund.org/account',
    'https:/example.org/my':'https://example.org/my',
    'example.org:8443/a':'https://example.org:8443/a',
    '':'',
  };
  for(const [input,expected] of Object.entries(cases))assert.equal(normalizeSiteUrl(input),expected,input);
  for(const bad of ['localhost','javascript:alert(1)','ftp://x.kr','https://u:p@x.kr','x.kr.','data:text/html,1'])assert.equal(normalizeSiteUrl(bad),null,bad);
});

test('autofill matches only the saved site or its sub-domains',()=>{
  assert.equal(siteMatchesHost('https://missionfund.org/','on.missionfund.org'),true);
  assert.equal(siteMatchesHost('https://www.missionfund.org/','missionfund.org'),true);
  assert.equal(siteMatchesHost('https://on.missionfund.org/account','on.missionfund.org'),true);
  assert.equal(siteMatchesHost('https://on.missionfund.org/account','missionfund.org'),false,'parent does not get child items');
  assert.equal(siteMatchesHost('https://missionfund.org/','missionfund.org.evil.example'),false);
  assert.equal(siteMatchesHost('https://missionfund.org/','evilmissionfund.org'),false);
  assert.equal(siteMatchesHost('https://missionfund.org/','org'),false);
  assert.equal(siteMatchesHost('','missionfund.org'),false);
});

test('extension: pinned origin is accepted, list filters by host, other extensions are refused',async(t)=>{
  const sb=fakeSupabase();
  t.mock.method(globalThis,'fetch',sb.fetchImpl);
  const token=jwt({sub:OWNER,amr:[{timestamp:now()}]});
  for(const body of [{display_name:'미션펀드',site_url:'missionfund.org',secret:'a'},{display_name:'다른 사이트',site_url:'example.org',secret:'b'}])
    await handlePersonalVaultApi(req('/items',{method:'POST',token,body}),env);
  const fromExt=(path,origin)=>new Request('https://ekodi.kr/api/vault'+path,{headers:{origin,authorization:`Bearer ${token}`}});
  const listed=await (await handlePersonalVaultApi(fromExt('/items?host=on.missionfund.org',VAULT_EXTENSION_ORIGIN),env)).json();
  assert.deepEqual(listed.items.map(i=>i.display_name),['미션펀드']);
  assert.equal((await handlePersonalVaultApi(fromExt('/items','chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),env)).status,403);
});

test('item validation rejects bad input and non-https sites',()=>{
  assert.equal(validateNewItem({display_name:'x',secret:''}).ok,false);
  assert.equal(validateNewItem({display_name:'',secret:'s'}).error,'invalid_display_name');
  assert.equal(validateNewItem({display_name:'x',secret:'s',site_url:'http://a.kr'}).item.site_url,'https://a.kr/','http is upgraded');
  assert.equal(validateNewItem({display_name:'x',secret:'s',site_url:'javascript:alert(1)'}).error,'invalid_site_url');
  assert.equal(validateNewItem({display_name:'x',secret:'s',site_url:'ftp://a.kr'}).error,'invalid_site_url');
  assert.equal(validateNewItem({display_name:'x',secret:'s',site_url:'https://u:p@a.kr/'}).error,'invalid_site_url');
  assert.equal(validateNewItem({display_name:'x',secret:'s',secret_kind:'cvv'}).error,'invalid_secret_kind');
  assert.equal(validateNewItem({display_name:'x',secret:'s'.repeat(4001)}).error,'invalid_secret');
  const ok=validateNewItem({display_name:'미션펀드',account_label:'에코디교회',site_url:'https://on.missionfund.org/account?x=1',secret:'s'});
  assert.equal(ok.ok,true);
  assert.equal(ok.item.site_url,'https://on.missionfund.org/account');
});

test('owner stores ciphertext only, lists without secrets, reveals only after fresh sign-in',async(t)=>{
  const sb=fakeSupabase();
  t.mock.method(globalThis,'fetch',sb.fetchImpl);
  const stale=jwt({sub:OWNER,amr:[{method:'oauth',timestamp:now()-3600}]});
  const fresh=jwt({sub:OWNER,amr:[{method:'otp',timestamp:now()-10}]});

  assert.equal((await handlePersonalVaultApi(req('/items'),env)).status,401);
  assert.equal((await handlePersonalVaultApi(req('/items',{token:jwt({sub:OTHER})}),env)).status,403);
  assert.equal((await handlePersonalVaultApi(new Request('https://ekodi.kr/api/vault/items',{headers:{origin:'https://evil.example',authorization:`Bearer ${stale}`}}),env)).status,403);

  const created=await handlePersonalVaultApi(req('/items',{method:'POST',token:stale,body:{display_name:'미션펀드',account_label:'에코디선교회',login_hint:'mission-login',site_url:'https://on.missionfund.org/account',secret:SECRET}}),env);
  assert.equal(created.status,201);
  const {id}=await created.json();
  const stored=JSON.stringify(sb.db);
  assert.equal(stored.includes(SECRET),false,'no plaintext at rest');
  assert.equal(sb.calls.some(c=>String(c.body||'').includes(SECRET)),false,'no plaintext sent to Supabase');
  assert.equal(sb.db.personal_vault_keys.length,1);
  assert.equal(sb.db.personal_vault_items[0].secret_ciphertext.length>20,true);

  const listed=await (await handlePersonalVaultApi(req('/items',{token:stale}),env)).json();
  assert.equal(listed.items.length,1);
  assert.equal(JSON.stringify(listed).includes(SECRET),false);
  assert.equal(listed.items[0].secret_ciphertext,undefined,'list never returns ciphertext');
  assert.match(sb.calls.find(c=>c.url.startsWith('/rest/v1/personal_vault_items?select=')).url,/^(?!.*secret_ciphertext)/);

  const denied=await handlePersonalVaultApi(req(`/items/${id}/reveal`,{method:'POST',token:stale,body:{}}),env);
  assert.equal(denied.status,401);
  assert.equal((await denied.json()).error,'reauth_required');

  const revealed=await (await handlePersonalVaultApi(req(`/items/${id}/reveal`,{method:'POST',token:fresh,body:{}}),env)).json();
  assert.equal(revealed.secret,SECRET);
  assert.equal(revealed.maskAfterSeconds,30);
  assert.deepEqual(sb.db.personal_vault_audit.map(a=>a.action),['vault_created','item_created','reveal_denied','item_revealed']);
  assert.equal(JSON.stringify(sb.db.personal_vault_audit).includes(SECRET),false);

  assert.equal((await handlePersonalVaultApi(req(`/items/${id}`,{method:'DELETE',token:stale}),env)).status,401);
  assert.equal((await handlePersonalVaultApi(req(`/items/${id}`,{method:'DELETE',token:fresh}),env)).status,200);
  assert.equal(sb.db.personal_vault_items.length,0);
});

test('a different KEK cannot decrypt, and errors never echo secret material',async(t)=>{
  const sb=fakeSupabase();
  t.mock.method(globalThis,'fetch',sb.fetchImpl);
  const fresh=jwt({sub:OWNER,amr:[{timestamp:now()}]});
  const {id}=await (await handlePersonalVaultApi(req('/items',{method:'POST',token:fresh,body:{display_name:'x',secret:SECRET}}),env)).json();
  const res=await handlePersonalVaultApi(req(`/items/${id}/reveal`,{method:'POST',token:fresh,body:{}}),{...env,PERSONAL_CREDENTIAL_VAULT_KEK:'another-synthetic-kek-value'});
  assert.equal(res.ok,false);
  const body=await res.text();
  assert.equal(body.includes(SECRET),false);
  assert.match(body,/vault_operation_failed/);
});

test('two administrators share one vault: member reads the same secrets, only the owner manages sharing',async(t)=>{
  const sb=fakeSupabase();
  t.mock.method(globalThis,'fetch',sb.fetchImpl);
  const ownerFresh=jwt({sub:OWNER,email:'owner@example.org',amr:[{timestamp:now()}]});
  const ownerStale=jwt({sub:OWNER,email:'owner@example.org',amr:[{timestamp:now()-3600}]});
  const memberFresh=jwt({sub:OTHER,email:'second@example.org',amr:[{timestamp:now()}]});
  const strangerFresh=jwt({sub:'77777777-2222-4333-8444-555555555555',email:'stranger@example.org',amr:[{timestamp:now()}]});
  const shareEnv={...env,PERSONAL_VAULT_ALLOWED_SUBJECTS:OWNER};

  const {id}=await (await handlePersonalVaultApi(req('/items',{method:'POST',token:ownerFresh,body:{display_name:'미션펀드',account_label:'에코디교회',secret:SECRET}}),shareEnv)).json();
  assert.equal((await handlePersonalVaultApi(req('/items',{token:memberFresh}),shareEnv)).status,403,'not yet shared');
  assert.equal((await handlePersonalVaultApi(req('/members',{method:'POST',token:ownerStale,body:{email:'second@example.org'}}),shareEnv)).status,401,'sharing needs fresh sign-in');
  assert.equal((await handlePersonalVaultApi(req('/members',{method:'POST',token:ownerFresh,body:{email:'not-an-email'}}),shareEnv)).status,400);
  assert.equal((await handlePersonalVaultApi(req('/members',{method:'POST',token:ownerFresh,body:{email:'Second@Example.org '}}),shareEnv)).status,201);
  const members=await (await handlePersonalVaultApi(req('/members',{token:ownerFresh}),shareEnv)).json();
  assert.deepEqual(members.members.map(m=>m.email),['second@example.org']);
  assert.equal(members.canManage,true);

  const listed=await (await handlePersonalVaultApi(req('/items',{token:memberFresh}),shareEnv)).json();
  assert.equal(listed.items.length,1);
  assert.equal(listed.role,'member');
  const revealed=await (await handlePersonalVaultApi(req(`/items/${id}/reveal`,{method:'POST',token:memberFresh,body:{}}),shareEnv)).json();
  assert.equal(revealed.secret,SECRET,'member decrypts the owner-context ciphertext');
  const added=await handlePersonalVaultApi(req('/items',{method:'POST',token:memberFresh,body:{display_name:'공유 추가',secret:'member-secret'}}),shareEnv);
  assert.equal(added.status,201);
  assert.equal(sb.db.personal_vault_keys.length,1,'member writes into the shared vault, no second vault');
  const ownerList=await (await handlePersonalVaultApi(req('/items',{token:ownerFresh}),shareEnv)).json();
  assert.equal(ownerList.items.length,2);

  assert.equal((await handlePersonalVaultApi(req('/members',{method:'POST',token:memberFresh,body:{email:'stranger@example.org'}}),shareEnv)).status,403,'member cannot re-share');
  assert.equal((await (await handlePersonalVaultApi(req('/members',{token:memberFresh}),shareEnv)).json()).canManage,false);
  assert.equal((await handlePersonalVaultApi(req('/items',{token:strangerFresh}),shareEnv)).status,403);

  assert.equal((await handlePersonalVaultApi(req('/members',{method:'DELETE',token:ownerFresh,body:{email:'second@example.org'}}),shareEnv)).status,200);
  assert.equal((await handlePersonalVaultApi(req('/items',{token:memberFresh}),shareEnv)).status,403,'removed member loses access');
  assert.equal(JSON.stringify(sb.db).includes(SECRET),false);
  assert.ok(sb.db.personal_vault_audit.some(a=>a.action==='member_added'));
  assert.ok(sb.db.personal_vault_audit.some(a=>a.action==='member_removed'));
});

test('extension manifest pins the id, keeps no secret storage and only talks to ekodi.kr',()=>{
  const manifest=JSON.parse(read('tools/ekodi-vault-extension/manifest.json'));
  assert.equal(manifest.manifest_version,3);
  assert.deepEqual(manifest.host_permissions,['https://ekodi.kr/*']);
  assert.deepEqual(manifest.externally_connectable.matches,['https://ekodi.kr/my/security/vault/connect/*']);
  assert.ok(manifest.key&&manifest.key.length>300);
  const popup=read('tools/ekodi-vault-extension/popup.js');
  const background=read('tools/ekodi-vault-extension/background.js');
  assert.doesNotMatch(popup+background,/storage\.local|storage\.sync|localStorage|innerHTML/);
  assert.match(background,/storage\.session/);
  assert.match(background,/sender\.origin==='https:\/\/ekodi\.kr'/);
  const connect=read('my/security/vault/connect/connect.js');
  assert.match(connect,/paklchpkapfiaanegpmnnaglfnkmbjlm/);
  assert.match(read('personal-vault-api.js'),/chrome-extension:\/\/paklchpkapfiaanegpmnnaglfnkmbjlm/);
});

test('migration is owner-scoped ciphertext only, and the page keeps no secret in storage',()=>{
  const sql=read('supabase/migrations/20261209033000_personal_credential_vault.sql');
  const shared=read('supabase/migrations/20261209110000_personal_vault_shared_members.sql');
  assert.match(shared,/personal_vault_members_owner_insert[\s\S]*personal_vault_is_owner\(vault_id\)/);
  assert.doesNotMatch(shared,/grant[^;]*update/i);
  assert.match(shared,/revoke all on table public\.personal_vault_members from public, anon/);
  assert.match(sql,/enable row level security/g);
  assert.match(sql,/owner_id = auth\.uid\(\)/);
  assert.doesNotMatch(sql,/grant[^;]*update/i,'no update path');
  assert.doesNotMatch(sql,/\bpassword\s+text/i);
  assert.match(sql,/revoke all[^;]*from public, anon/);
  const page=read('my/security/vault/app.js');
  assert.doesNotMatch(page,/localStorage|sessionStorage|indexedDB/);
  assert.doesNotMatch(page,/innerHTML/,'secrets and labels are rendered as text nodes');
  // Every row button that gets a listener must be declared in the same render scope (regression: 2026-12-09).
  for(const name of ['open','reveal','remove'])assert.match(page,new RegExp(`const ${name}=el\\('button'`),name);
  const worker=read('my-worker.js');
  assert.match(worker,/handlePersonalVaultApi\(request,env\)/);
  const policy=JSON.parse(read('config/personal-credential-vault-policy.json'));
  assert.equal(policy.status,'owner-canary');
  assert.equal(policy.access.aiSecretRevealExposure,false);
  assert.equal(policy.ownerCanary.aiSecretRevealExposure,false);
});
