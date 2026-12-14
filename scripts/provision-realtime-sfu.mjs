import { spawnSync } from 'node:child_process';

const accountId=String(process.env.CLOUDFLARE_ACCOUNT_ID||'').trim();
const workerToken=String(process.env.CLOUDFLARE_API_TOKEN||'').trim();
const wranglerVersion=process.env.WRANGLER_VERSION||'4.127.1';
const config=process.env.REALTIME_WRANGLER_CONFIG||'wrangler.api.toml';
const appName=process.env.REALTIME_SFU_APP_NAME||'ekodi-realtime-production';
const healthUrl=process.env.REALTIME_HEALTH_URL||'https://ekodi.kr/api/realtime/health';
const cloudflareApi='https://api.cloudflare.com/client/v4';
const mediaBase='https://rtc.live.cloudflare.com/v1';
const requiredSecrets=['REALTIME_SFU_APP_ID','REALTIME_SFU_APP_SECRET'];
const turnSecrets=['REALTIME_TURN_KEY_ID','REALTIME_TURN_KEY_API_TOKEN'];
const turnKeyName=process.env.REALTIME_TURN_KEY_NAME||'ekodi-realtime-turn-production';
const tokenCandidates=[
  ['dedicated',process.env.CLOUDFLARE_REALTIME_API_TOKEN],
  ['primary',process.env.CLOUDFLARE_API_TOKEN],
].map(([name,token])=>[name,String(token||'').trim()]).filter(([,token])=>token);

function fail(message){throw new Error(message)}
function wrangler(args,input=''){
  const result=spawnSync('npx',['--yes',`wrangler@${wranglerVersion}`,...args],{
    cwd:process.cwd(),env:{...process.env,CLOUDFLARE_API_TOKEN:workerToken},input,encoding:'utf8',shell:process.platform==='win32',
  });
  if(result.status!==0)fail(`wrangler command failed: ${String(result.stderr||result.stdout).trim().slice(0,500)}`);
  return String(result.stdout||'');
}
async function createSfuApp(){
  const attempts=[];
  const seen=new Set();
  for(const [source,token] of tokenCandidates){
    if(seen.has(token))continue;
    seen.add(token);
    const response=await fetch(`${cloudflareApi}/accounts/${accountId}/calls/apps`,{
      method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({name:appName}),
    });
    const payload=await response.json().catch(()=>({success:false,errors:[{message:'invalid_json'}]}));
    if(response.ok&&payload?.success&&payload?.result?.uid&&payload?.result?.secret){
      return {uid:String(payload.result.uid),secret:String(payload.result.secret),source};
    }
    attempts.push(`${source}:${response.status}`);
    if(![401,403].includes(response.status))fail(`Realtime App create failed (${response.status}).`);
  }
  fail(`No configured Cloudflare credential has Calls Write permission (${attempts.join(', ')}).`);
}
async function verifySfuCredential(uid,secret){
  const response=await fetch(`${mediaBase}/apps/${encodeURIComponent(uid)}/sessions/new`,{
    method:'POST',headers:{authorization:`Bearer ${secret}`,'content-type':'application/json'},
  });
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||!payload?.sessionId)fail(`Realtime SFU session probe failed (${response.status}).`);
}
// EKODI-REALTIME-TURN-001: TURN relay key (free with the SFU). Created once, verified by minting
// short-lived ICE credentials, then stored only as Worker secrets. Never printed.
async function createTurnKey(){
  const attempts=[];
  const seen=new Set();
  for(const [source,token] of tokenCandidates){
    if(seen.has(token))continue;
    seen.add(token);
    const response=await fetch(`${cloudflareApi}/accounts/${accountId}/calls/turn_keys`,{
      method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({name:turnKeyName}),
    });
    const payload=await response.json().catch(()=>({success:false}));
    if(response.ok&&payload?.success&&payload?.result?.uid&&payload?.result?.secret){
      return {uid:String(payload.result.uid),secret:String(payload.result.secret),source};
    }
    attempts.push(`${source}:${response.status}`);
    if(![401,403].includes(response.status))fail(`TURN key create failed (${response.status}).`);
  }
  fail(`No configured Cloudflare credential can create TURN keys (${attempts.join(', ')}).`);
}
async function verifyTurnKey(uid,secret){
  const response=await fetch(`${mediaBase}/turn/keys/${encodeURIComponent(uid)}/credentials/generate-ice-servers`,{
    method:'POST',headers:{authorization:`Bearer ${secret}`,'content-type':'application/json'},body:JSON.stringify({ttl:300}),
  });
  const payload=await response.json().catch(()=>({}));
  const hasTurn=Array.isArray(payload?.iceServers)&&payload.iceServers.some(server=>[].concat(server?.urls||[]).some(url=>/^turns?:/.test(String(url))));
  if(!response.ok||!hasTurn)fail(`TURN credential probe failed (${response.status}).`);
}
// A key whose secret could not be stored is useless (its secret is shown only once): remove it.
async function deleteTurnKey(uid){
  for(const [,token] of tokenCandidates){
    const response=await fetch(`${cloudflareApi}/accounts/${accountId}/calls/turn_keys/${encodeURIComponent(uid)}`,{method:'DELETE',headers:{authorization:`Bearer ${token}`}}).catch(()=>null);
    if(response?.ok)return;
  }
}
async function provisionTurn(existing){
  if(turnSecrets.every(name=>existing.includes(name))){
    console.log('Realtime TURN Worker secrets already exist; preserving current credentials.');
    return;
  }
  try{
    const created=await createTurnKey();
    if(!/^[a-f0-9]{32}$/i.test(created.uid)||created.secret.length<32)fail('Invalid TURN credential shape.');
    await verifyTurnKey(created.uid,created.secret);
    try{
      putSecret('REALTIME_TURN_KEY_ID',created.uid);
      putSecret('REALTIME_TURN_KEY_API_TOKEN',created.secret);
    }catch(error){
      await deleteTurnKey(created.uid);
      throw error;
    }
    console.log(`Realtime TURN credential provisioned from ${created.source}; ICE credential probe passed.`);
  }catch(error){
    // TURN improves reachability but is not required: media still works over STUN.
    console.log(`::warning::Realtime TURN not provisioned (${String(error?.message||error).slice(0,200)}). Sessions keep STUN-only fallback.`);
  }
}
function putSecret(name,value){wrangler(['secret','put',name,'--config',config],`${value}\n`)}
async function waitForHealth(attempts=18){
  for(let i=0;i<attempts;i+=1){
    try{
      const response=await fetch(healthUrl,{headers:{accept:'application/json'},cache:'no-store'});
      const payload=await response.json().catch(()=>null);
      if(response.ok&&payload?.ok===true&&payload?.providerConfigured===true)return payload;
    }catch{}
    await new Promise(resolve=>setTimeout(resolve,4000));
  }
  return null;
}
async function provision(){
  if(!accountId||!workerToken||tokenCandidates.length===0)fail('Cloudflare account and scoped credentials are required.');
  const existing=wrangler(['secret','list','--config',config]);
  if(requiredSecrets.every(name=>existing.includes(name))){
    console.log('Realtime SFU Worker secrets already exist; preserving current credentials.');
    return;
  }
  const created=await createSfuApp();
  if(!/^[a-f0-9]{32}$/i.test(created.uid)||created.secret.length<32)fail('Invalid Realtime credential shape.');
  await verifySfuCredential(created.uid,created.secret);
  putSecret('REALTIME_SFU_APP_ID',created.uid);
  putSecret('REALTIME_SFU_APP_SECRET',created.secret);
  console.log(`Realtime SFU credential provisioned from ${created.source}; direct session probe passed.`);
}
async function main(){
  if(process.argv.includes('--check')){console.log('Realtime SFU provisioner contract OK.');return}
  // Runs after the production release is promoted: Worker secrets can only be changed while the
  // latest uploaded version is the deployed one.
  if(process.argv.includes('--turn')){
    if(!accountId||!workerToken||tokenCandidates.length===0)fail('Cloudflare account and scoped credentials are required.');
    await provisionTurn(wrangler(['secret','list','--config',config]));
    return;
  }
  if(process.argv.includes('--verify')){
    const health=await waitForHealth();
    if(!health)fail('Realtime production health did not report providerConfigured=true.');
    console.log('Realtime production health confirms providerConfigured=true.');
    console.log(health.turnConfigured===true?'Realtime production health confirms turnConfigured=true.':'::warning::Realtime TURN relay is not configured; sessions use STUN only.');
    return;
  }
  await provision();
}
main().catch(error=>{console.error(error?.message||error);process.exitCode=1});
