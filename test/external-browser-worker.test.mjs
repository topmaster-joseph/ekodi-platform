import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {isForbiddenAddress,externalUrlViolation,resolvePublicHost,normalizeExternalTask,POLICY_ID} from '../scripts/ekodi-external-browser-worker.mjs';

test('policy file matches worker id and keeps canonical worker unchanged', ()=>{
  const p=JSON.parse(fs.readFileSync('config/external-browser-worker-policy.json','utf8'));
  assert.equal(p.policyId,POLICY_ID);
  assert.equal(p.canonicalWorkerUnchanged,'EKODI-BROWSER-WORKER-001');
  assert.equal(p.networkSafety.mutationGrantAvailable,false);
  assert.equal(p.taskProtocol.textInputForbidden,true);
  const canonical=JSON.parse(fs.readFileSync('config/background-browser-worker-policy.json','utf8'));
  assert.equal(canonical.originPolicy.canonicalOriginOnly,true);
});

test('private, loopback, metadata and reserved addresses are forbidden', ()=>{
  for(const ip of ['127.0.0.1','10.1.2.3','172.16.0.1','172.31.255.255','192.168.0.10','169.254.169.254',
    '100.64.0.1','0.0.0.0','224.0.0.1','255.255.255.255','198.18.0.1','::1','::','fc00::1','fd12::1',
    'fe80::1','ff02::1','::ffff:127.0.0.1','::ffff:7f00:1','64:ff9b::10.0.0.1','2001:db8::1','not-an-ip'])
    assert.equal(isForbiddenAddress(ip),true,ip);
  for(const ip of ['8.8.8.8','203.246.0.1','172.32.0.1','1.1.1.1','2606:4700::1111'])
    assert.equal(isForbiddenAddress(ip),false,ip);
});

test('URL gate allows public https hosts and rejects unsafe forms', ()=>{
  assert.equal(externalUrlViolation('https://mokpo.factchat.bot/'),null);
  assert.equal(externalUrlViolation('https://www.example.com/a?b=1'),null);
  assert.equal(externalUrlViolation('http://example.com/'),'BROWSER_SCHEME_FORBIDDEN');
  assert.equal(externalUrlViolation('file:///etc/passwd'),'BROWSER_SCHEME_FORBIDDEN');
  assert.equal(externalUrlViolation('javascript:alert(1)'),'BROWSER_SCHEME_FORBIDDEN');
  assert.equal(externalUrlViolation('https://user:pw@example.com/'),'BROWSER_USERINFO_FORBIDDEN');
  assert.equal(externalUrlViolation('https://example.com:8443/'),'BROWSER_PORT_FORBIDDEN');
  assert.equal(externalUrlViolation('https://169.254.169.254/'),'BROWSER_IP_LITERAL_FORBIDDEN');
  assert.equal(externalUrlViolation('https://[::1]/'),'BROWSER_IP_LITERAL_FORBIDDEN');
  assert.equal(externalUrlViolation('https://localhost/'),'BROWSER_HOST_FORBIDDEN');
  assert.equal(externalUrlViolation('https://db.internal/'),'BROWSER_HOST_FORBIDDEN');
  assert.equal(externalUrlViolation('https://intranet/'),'BROWSER_HOST_FORBIDDEN');
});

test('DNS gate fails closed and blocks rebinding to private addresses', async ()=>{
  const fake=map=>async host=>{if(!(host in map))throw new Error('nx');return map[host].map(address=>({address}));};
  const lookup=fake({'ok.example':['93.184.216.34'],'mixed.example':['93.184.216.34','10.0.0.5'],'empty.example':[]});
  assert.deepEqual(await resolvePublicHost('ok.example',lookup),{ok:true});
  assert.equal((await resolvePublicHost('mixed.example',lookup)).code,'BROWSER_PRIVATE_NETWORK_FORBIDDEN');
  assert.equal((await resolvePublicHost('empty.example',lookup)).code,'BROWSER_DNS_FAILED');
  assert.equal((await resolvePublicHost('missing.example',lookup)).code,'BROWSER_DNS_FAILED');
});

test('task normalization forbids text input and bounds navigation', ()=>{
  assert.throws(()=>normalizeExternalTask({url:'https://a.example/',actions:[{type:'fill',selector:'#id',value:'x'}]}),{code:'BROWSER_TEXT_INPUT_FORBIDDEN'});
  assert.throws(()=>normalizeExternalTask({url:'http://a.example/'}),{code:'BROWSER_SCHEME_FORBIDDEN'});
  assert.throws(()=>normalizeExternalTask({url:'https://a.example/',actions:[{type:'evaluate'}]}),{code:'BROWSER_ACTION_INVALID'});
  const many=Array.from({length:8},()=>({type:'goto',url:'https://a.example/'}));
  assert.throws(()=>normalizeExternalTask({url:'https://a.example/',actions:many}),{code:'BROWSER_TOO_MANY_NAVIGATIONS'});
  const t=normalizeExternalTask({url:'https://a.example/',actions:[{type:'click',selector:'text=로그인',optional:true},{type:'screenshot',name:'a b'}]});
  assert.equal(t.actions[0].optional,true);
  assert.equal(t.actions[1].name,'a_b');
});

test('registered FactChat login-path task is valid and read-only', ()=>{
  const task=JSON.parse(fs.readFileSync('config/external-browser-tasks/mnu-factchat-login-path.json','utf8'));
  const t=normalizeExternalTask(task);
  assert.equal(t.url,'https://mokpo.factchat.bot/');
  assert.ok(t.actions.every(a=>!['fill','type'].includes(a.type)));
});

test('popup guard never closes the owned page and capture step fails on worker failure', ()=>{
  const src=fs.readFileSync('scripts/ekodi-external-browser-worker.mjs','utf8');
  assert.ok(src.includes("if(opened!==page)opened.close()"));
  assert.ok(src.indexOf('const page=await context.newPage()')<src.indexOf("context.on('page'"));
  const wf=fs.readFileSync('.github/workflows/ekodi-external-browser-worker.yml','utf8');
  assert.ok(wf.includes('set -o pipefail'));
});

test('address lifecycle actions are bounded, gated and registered in policy', ()=>{
  const p=JSON.parse(fs.readFileSync('config/external-browser-worker-policy.json','utf8'));
  for(const a of ['probe','assertRedirect','assertGone']) assert.ok(p.taskProtocol.allowedActions.includes(a),a);
  assert.deepEqual(p.taskProtocol.addressLifecycleActions.redirectStatuses,[301,308]);
  const t=normalizeExternalTask({url:'https://ekodi.kr/mission',actions:[
    {type:'probe',url:'https://old.example/'},
    {type:'assertRedirect',url:'https://old.example/',to:'https://ekodi.kr/mission'},
    {type:'assertGone',url:'https://gone.example/'}]});
  assert.deepEqual(t.actions.map(a=>a.type),['probe','assertRedirect','assertGone']);
  assert.equal(t.actions[1].to,'https://ekodi.kr/mission');
  assert.throws(()=>normalizeExternalTask({url:'https://a.example/',actions:[{type:'probe',url:'http://a.example/'}]}),{code:'BROWSER_SCHEME_FORBIDDEN'});
  assert.throws(()=>normalizeExternalTask({url:'https://a.example/',actions:[{type:'assertGone',url:'https://localhost/'}]}),{code:'BROWSER_HOST_FORBIDDEN'});
  assert.throws(()=>normalizeExternalTask({url:'https://a.example/',actions:[{type:'assertRedirect',url:'https://a.example/'}]}),{code:'BROWSER_REDIRECT_TARGET_REQUIRED'});
  assert.throws(()=>normalizeExternalTask({url:'https://a.example/',actions:Array.from({length:8},()=>({type:'probe',url:'https://b.example/'}))}),{code:'BROWSER_TOO_MANY_NAVIGATIONS'});
  const src=fs.readFileSync('scripts/ekodi-external-browser-worker.mjs','utf8');
  assert.ok(src.includes("GONE_CODES=new Set(['BROWSER_DNS_FAILED','BROWSER_NAVIGATION_FAILED'])"),'private-network verdict must never count as gone');
});

test('legacy ekodicommunity browser tasks are valid, read-only and point at the canonical mission path', ()=>{
  for(const f of ['legacy-ekodicommunity-before','legacy-ekodicommunity-proof-gone','legacy-ekodicommunity-proof-redirect-gone','legacy-ekodicommunity-proof-redirect-deploy']){
    const t=normalizeExternalTask(JSON.parse(fs.readFileSync(`config/external-browser-tasks/${f}.json`,'utf8')));
    assert.equal(t.url,'https://ekodi.kr/mission');
    assert.ok(t.actions.every(a=>!['fill','type'].includes(a.type)));
  }
  const load=f=>normalizeExternalTask(JSON.parse(fs.readFileSync(`config/external-browser-tasks/legacy-ekodicommunity-proof-${f}.json`,'utf8')));
  const has=(t,type,url)=>t.actions.some(a=>a.type===type&&a.url===url&&(type!=='assertRedirect'||a.to==='https://ekodi.kr/mission'));
  assert.ok(has(load('redirect-gone'),'assertRedirect','https://ekodi.or.kr/')&&has(load('redirect-gone'),'assertGone','https://ekodicommunity.pages.dev/'));
  assert.ok(has(load('gone'),'assertGone','https://ekodicommunity.pages.dev/')&&!load('gone').actions.some(a=>a.type==='assertRedirect'));
  assert.ok(has(load('redirect-deploy'),'assertRedirect','https://ekodicommunity.pages.dev/')&&has(load('redirect-deploy'),'assertRedirect','https://ekodi.or.kr/'));
  const wf=fs.readFileSync('.github/workflows/retire-legacy-pages-address.yml','utf8');
  assert.ok(wf.includes("-proof-${{ needs.production.outputs.proof || 'gone' }}.json"),'workflow picks the proof that matches the plan');
});

test('probe records blocked or non-https redirects as observations and failures keep partial evidence', async ()=>{
  const src=fs.readFileSync('scripts/ekodi-external-browser-worker.mjs','utf8');
  assert.ok(src.includes("code:'BROWSER_REDIRECT_BLOCKED'"));
  assert.ok(src.includes("code:'BROWSER_REDIRECT_LEFT_HTTPS'"));
  assert.ok(src.includes("!current.startsWith('chrome-error://')"));
  const {sanitizeExternalFailure}=await import('../scripts/ekodi-external-browser-worker.mjs');
  const e=new Error('Expected permanent redirect');e.code='BROWSER_ASSERT_REDIRECT_FAILED';
  e.partialResults=[{type:'probe',url:'https://old.example/path?token=secret',reachable:false,code:'BROWSER_REDIRECT_BLOCKED',blockedHop:'BROWSER_SCHEME_FORBIDDEN'}];
  const r=sanitizeExternalFailure(e);
  assert.equal(r.ok,false);
  assert.equal(r.code,'BROWSER_ASSERT_REDIRECT_FAILED');
  assert.equal(r.results[0].blockedHop,'BROWSER_SCHEME_FORBIDDEN');
  assert.ok(!JSON.stringify(r).includes('secret'),'query secrets redacted');
});

test('saveLicensedImage only accepts Pexels/Unsplash image CDNs with matching licence and source page', async ()=>{
  const {LICENSED_IMAGE_HOSTS}=await import('../scripts/ekodi-external-browser-worker.mjs');
  const policy=JSON.parse(fs.readFileSync('config/external-browser-worker-policy.json','utf8'));
  assert.deepEqual(policy.taskProtocol.licensedImageCapture.hosts,{...LICENSED_IMAGE_HOSTS});
  assert.ok(policy.taskProtocol.allowedActions.includes('saveLicensedImage'));
  assert.equal(policy.isolation.downloadsDefault,'deny');
  const base={url:'https://www.pexels.com/search/workshop/'};
  const ok=normalizeExternalTask({...base,actions:[{type:'saveLicensedImage',url:'https://images.pexels.com/photos/1/a.jpeg',license:'pexels-license',sourcePage:'https://www.pexels.com/photo/1/',name:'Craft Bench!'}]});
  assert.equal(ok.actions[0].license,'pexels-license');
  assert.equal(ok.actions[0].name,'raftench');
  const bad=(action,code)=>assert.throws(()=>normalizeExternalTask({...base,actions:[{type:'saveLicensedImage',sourcePage:'https://www.pexels.com/photo/1/',...action}]}),e=>e.code===code);
  bad({url:'https://example.com/a.jpg',license:'pexels-license'},'BROWSER_IMAGE_HOST_NOT_LICENSED');
  bad({url:'https://upload.wikimedia.org/a.jpg',license:'pexels-license'},'BROWSER_IMAGE_HOST_NOT_LICENSED');
  bad({url:'https://images.pexels.com/a.jpg',license:'unsplash-license'},'BROWSER_IMAGE_LICENSE_MISMATCH');
  bad({url:'http://images.pexels.com/a.jpg',license:'pexels-license'},undefined===0?'':externalUrlViolation('http://images.pexels.com/a.jpg'));
  assert.throws(()=>normalizeExternalTask({...base,actions:[{type:'saveLicensedImage',url:'https://images.unsplash.com/x',license:'unsplash-license'}]}),e=>e.code==='BROWSER_IMAGE_SOURCE_REQUIRED');
  const many=Array.from({length:13},(_,i)=>({type:'saveLicensedImage',url:`https://images.pexels.com/photos/${i}/a.jpeg`,license:'pexels-license',sourcePage:'https://www.pexels.com/photo/1/'}));
  assert.throws(()=>normalizeExternalTask({...base,actions:many}),e=>['BROWSER_TOO_MANY_IMAGES','BROWSER_TOO_MANY_ACTIONS'].includes(e.code)||/action/i.test(e.message));
});
