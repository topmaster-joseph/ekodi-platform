import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  maskOtp, maskSender, classifySms, normalizeSmsPayload, normalizeReceivedAt, prepareSmsForStorage,
  extractBridgeToken, handleSmsBridgeIngest, SMS_BRIDGE_TOKEN_RE, SMS_BRIDGE_INGEST_PATH, isSmsBridgePath,
} from '../my-sms-bridge.js';
import { auditMigrationText } from '../scripts/validate-supabase-public-grants.mjs';

const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const TOKEN='eksms_'+'a1'.repeat(24);
const ENV={DATA_ENABLED:'true',SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
const NOW=Date.parse('2026-12-09T03:00:00Z');

function req(body,{method='POST',auth=`Bearer ${TOKEN}`,type='application/json'}={}){
  const headers={'content-type':type};if(auth)headers.authorization=auth;
  return new Request('https://ekodi.kr/my/api/sms-bridge/ingest',{method,headers,body:method==='GET'?undefined:(typeof body==='string'?body:JSON.stringify(body))});
}
function fakeSupabase(result={ok:true,duplicate:false},status=200){
  const calls=[];
  const fetchImpl=async(url,init)=>{calls.push({url,init,body:JSON.parse(init.body)});return new Response(JSON.stringify(result),{status,headers:{'content-type':'application/json'}})};
  return {calls,fetchImpl};
}

test('OTP digits are masked, amounts and long numbers are kept',()=>{
  assert.deepEqual(maskOtp('[은행] 인증번호 482913 입니다'),{text:'[은행] 인증번호 **** 입니다',masked:true});
  assert.equal(maskOtp('본인확인 코드 1234, 결제 15,000원').text,'본인확인 코드 ****, 결제 15,000원');
  assert.equal(maskOtp('인증 요청 문의 01012345678').text,'인증 요청 문의 01012345678');
  assert.deepEqual(maskOtp('택배가 1234번 보관함에 도착'),{text:'택배가 1234번 보관함에 도착',masked:false});
});

test('mobile senders are partly hidden; business numbers stay readable',()=>{
  assert.equal(maskSender('010-1234-5678'),'010-****-5678');
  assert.equal(maskSender('+821012345678'),'010-****-5678');
  assert.equal(maskSender('1588-1234'),'1588-1234');
  assert.equal(maskSender(''),'알수없음');
  assert.equal(maskSender('0212345678'),'02-****-5678');
  assert.equal(maskSender('0611234567'),'061-****-4567');
});

test('classification covers otp, smishing, payment, delivery, schedule, ad, other',()=>{
  assert.equal(classifySms('[KB] 인증번호 482913'),'otp');
  assert.equal(classifySms('[CJ대한통운] 주소 불명으로 배송 보류 http://bit-ly.xyz/a'),'smishing_suspect');
  assert.equal(classifySms('결혼합니다 모바일 청첩장 https://abc.co/x',{sender:'010-2222-3333'}),'smishing_suspect');
  assert.equal(classifySms('[Web발신] 신한카드 승인 홍*동 15,000원 일시불'),'payment');
  assert.equal(classifySms('(광고) 겨울 특가 쿠폰 무료수신거부 080-123-4567'),'ad');
  assert.equal(classifySms('고객님의 택배가 오늘 도착 예정입니다'),'delivery');
  assert.equal(classifySms('12월 10일 오후 3시 진료 예약 안내'),'schedule');
  assert.equal(classifySms('잘 지내? 다음에 밥 먹자'),'other');
});

test('different forwarder payload formats normalize to one shape',()=>{
  assert.deepEqual(normalizeSmsPayload({from:'010-1',text:'hi',receivedStamp:NOW},{now:NOW}),{sender:'010-1',text:'hi',receivedAt:new Date(NOW).toISOString()});
  assert.equal(normalizeSmsPayload({payload:{phoneNumber:'1588',message:'안내'}}).text,'안내');
  assert.equal(normalizeSmsPayload({FromNumber:'114',Text:'ifttt'}).sender,'114');
  assert.equal(normalizeReceivedAt('not-a-date',NOW),new Date(NOW).toISOString());
  assert.equal(normalizeReceivedAt(NOW-30*24*3600*1000,NOW),new Date(NOW).toISOString(),'too old clamps to now');
  assert.equal(normalizeReceivedAt(Math.floor(NOW/1000),NOW),new Date(NOW).toISOString(),'epoch seconds accepted');
});

test('prepared record never carries raw OTP or full mobile number',async()=>{
  const p=await prepareSmsForStorage({from:'010-9876-5432',text:'인증번호 [778899] 타인에게 알리지 마세요'},{now:NOW});
  assert.equal(p.ok,true);assert.equal(p.category,'otp');assert.equal(p.otpMasked,true);
  assert.doesNotMatch(p.body,/778899/);assert.equal(p.sender,'010-****-5432');
  assert.match(p.dedupeKey,/^[a-f0-9]{64}$/);
  const again=await prepareSmsForStorage({from:'010-9876-5432',text:'인증번호 [778899] 타인에게 알리지 마세요'},{now:NOW});
  assert.equal(again.dedupeKey,p.dedupeKey,'same message → same dedupe key');
  assert.deepEqual(await prepareSmsForStorage({from:'1'}),{ok:false,error:'empty_message'});
});

test('token comes only from bearer header or body field and must match the format',()=>{
  assert.equal(extractBridgeToken(req({}),{}),TOKEN);
  assert.equal(extractBridgeToken(req({},{auth:''}),{token:TOKEN}),TOKEN);
  assert.equal(extractBridgeToken(req({},{auth:'Bearer nope'}),{}),'');
  assert.ok(SMS_BRIDGE_TOKEN_RE.test(TOKEN));
});

test('ingest: happy path stores masked data through the RPC only',async()=>{
  const sb=fakeSupabase();
  const res=await handleSmsBridgeIngest(req({from:'010-1234-5678',text:'[은행] 인증번호 482913'}),ENV,{fetchImpl:sb.fetchImpl,now:NOW});
  assert.equal(res.status,200);
  assert.deepEqual(await res.json(),{ok:true,category:'otp',otpMasked:true,duplicate:false});
  assert.equal(sb.calls.length,1);
  assert.equal(sb.calls[0].url,'https://example.supabase.co/rest/v1/rpc/my_sms_bridge_ingest');
  const sent=sb.calls[0].body;
  assert.equal(sent.p_token,TOKEN);assert.equal(sent.p_sender,'010-****-5678');
  assert.doesNotMatch(JSON.stringify(sent),/482913|1234-5678/);
  assert.equal(res.headers.get('cache-control'),'no-store');
});

test('ingest: failure and exception paths',async()=>{
  const ok=fakeSupabase();
  assert.equal((await handleSmsBridgeIngest(req({text:'x'},{auth:''}),ENV,{fetchImpl:ok.fetchImpl})).status,401,'missing token');
  assert.equal(ok.calls.length,0,'no storage call without a token');
  assert.equal((await handleSmsBridgeIngest(req({text:''}),ENV,{fetchImpl:ok.fetchImpl})).status,400,'empty message');
  assert.equal((await handleSmsBridgeIngest(req({},{method:'PUT'}),ENV,{fetchImpl:ok.fetchImpl})).status,405);
  assert.equal((await handleSmsBridgeIngest(req('x'.repeat(17*1024)),ENV,{fetchImpl:ok.fetchImpl})).status,413);
  assert.equal((await handleSmsBridgeIngest(req({text:'hi'}),{...ENV,DATA_ENABLED:'false'},{fetchImpl:ok.fetchImpl})).status,503,'isolated staging stores nothing');
  assert.equal((await handleSmsBridgeIngest(req({text:'hi'}),ENV,{fetchImpl:fakeSupabase({ok:false,error:'invalid_token'}).fetchImpl})).status,401,'revoked/unknown token');
  assert.equal((await handleSmsBridgeIngest(req({text:'hi'}),ENV,{fetchImpl:fakeSupabase({ok:false,error:'rate_limited'}).fetchImpl})).status,429);
  assert.equal((await handleSmsBridgeIngest(req({text:'hi'}),ENV,{fetchImpl:fakeSupabase({message:'not found'},404).fetchImpl})).status,503,'schema not deployed yet');
  assert.equal((await handleSmsBridgeIngest(req({text:'hi'}),ENV,{fetchImpl:fakeSupabase({},500).fetchImpl})).status,503);
  assert.equal((await handleSmsBridgeIngest(req({text:'hi'}),ENV,{fetchImpl:async()=>{throw new Error('network down')}})).status,503,'network failure');
  const dup=await handleSmsBridgeIngest(req({text:'hi'}),ENV,{fetchImpl:fakeSupabase({ok:true,duplicate:true}).fetchImpl});
  assert.equal((await dup.json()).duplicate,true);
  const form=await handleSmsBridgeIngest(req(new URLSearchParams({token:TOKEN,from:'114',text:'안내'}).toString(),{auth:'',type:'application/x-www-form-urlencoded'}),ENV,{fetchImpl:ok.fetchImpl});
  assert.equal(form.status,200,'form-encoded forwarders work');
  assert.equal((await handleSmsBridgeIngest(req({},{method:'GET'}),ENV)).status,200,'GET is a harmless probe');
});

test('worker routes the ingest path before assets and marks the sms channel ready',()=>{
  const worker=read('my-worker.js');
  assert.equal(SMS_BRIDGE_INGEST_PATH,'/api/sms-bridge/ingest');
  assert.match(worker,/if\(isSmsBridgePath\(url\.pathname\)\)return handleSmsBridgeIngest\(request,env\);/);
  assert.ok(worker.indexOf('isSmsBridgePath(url.pathname))return')<worker.indexOf('routePersonDigitalCard(request,env)'),'answered before person routes');
  assert.ok(isSmsBridgePath('/api/sms-bridge/ingest'));
  assert.ok(isSmsBridgePath('/api/sms-bridge/in/'+TOKEN));
  assert.ok(!isSmsBridgePath('/api/sms-bridge'));
  assert.match(worker,/id:'sms',availability:'mobile-bridge-ready'/);
  assert.match(worker,/humanGatedOutbound:true/);
  assert.match(worker,/smsBridge:true/);
});

test('one-address form: key in the URL path is enough for a forwarder app',async()=>{
  const sb=fakeSupabase();
  const r=new Request('https://ekodi.kr/my/api/sms-bridge/in/'+TOKEN,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({from:'1588-0000',text:'택배 도착'})});
  assert.equal(extractBridgeToken(r,{}),TOKEN);
  const res=await handleSmsBridgeIngest(r,ENV,{fetchImpl:sb.fetchImpl,now:NOW});
  assert.equal(res.status,200);assert.equal(sb.calls[0].body.p_token,TOKEN);
  const bad=new Request('https://ekodi.kr/my/api/sms-bridge/in/not-a-key',{method:'POST',body:'{"text":"x"}'});
  assert.equal((await handleSmsBridgeIngest(bad,ENV,{fetchImpl:sb.fetchImpl})).status,401);
  const probe=await handleSmsBridgeIngest(new Request('https://ekodi.kr/my/api/sms-bridge/in/'+TOKEN),ENV);
  assert.doesNotMatch(await probe.text(),new RegExp(TOKEN),'GET never echoes the key');
});

test('page assets resolve under the canonical /my mount (regression: root paths broke login)',()=>{
  const html=read('my/sms/index.html');
  const local=[...html.matchAll(/(?:src|href)="(\/[^"]*)"/g)].map(m=>m[1]);
  assert.ok(local.length>=6);
  for(const path of local)assert.ok(path.startsWith('/my/'),'asset or link outside /my mount: '+path);
  assert.match(html,/src="\/my\/config\.js"/);
  assert.match(html,/src="\/my\/sms\/app\.js/);
  const js=read('my/sms/app.js');
  assert.match(js,/https:\/\/ekodi\.kr\/my\/api\/sms-bridge\/in\//);
  assert.match(js,/verifyOtp/,'uses the canonical My auth handoff');
});

test('management page is private, CSP-safe and never sends messages',()=>{
  const html=read('my/sms/index.html'),js=read('my/sms/app.js');
  assert.match(html,/noindex,nofollow,noarchive/);
  assert.doesNotMatch(html,/<script>(?!<\/script>)|style="/,'no inline script or style (CSP)');
  for(const rpc of ['my_sms_bridge_status','my_sms_bridge_inbox','my_sms_bridge_issue_device','my_sms_bridge_revoke_device','my_sms_bridge_purge'])assert.match(js,new RegExp(rpc));
  assert.doesNotMatch(js,/\.from\(['"]my_sms_bridge/,'no direct table access');
  assert.match(js,/esc\(m\.body\)/,'message body is escaped');
});

test('migration: private tables, hashed tokens, 30-day retention, explicit grants',()=>{
  const sql=read('supabase/migrations/20261209120000_my_sms_bridge.sql');
  assert.deepEqual(auditMigrationText(sql,'20261209120000_my_sms_bridge.sql'),[]);
  assert.match(sql,/revoke all on public\.my_sms_bridge_messages from anon, authenticated, service_role/);
  assert.match(sql,/token_hash text not null unique/);
  assert.doesNotMatch(sql,/token text not null/,'plain token is never a column');
  assert.match(sql,/interval '30 days'/);
  assert.match(sql,/>=3 then/,'max three phones');
  assert.match(sql,/>=300 then/,'per-device hourly rate limit');
  assert.match(sql,/grant execute on function public\.my_sms_bridge_ingest\([^)]*\) to anon, authenticated;/);
  assert.match(sql,/grant execute on function public\.my_sms_bridge_inbox\(int,text\) to authenticated;/);
  assert.doesNotMatch(sql,/my_sms_bridge_inbox\([^)]*\) to anon/);
  assert.doesNotMatch(sql,/(^|\s)(drop\s+table|truncate)/i);
});

test('schema has its own guarded release lane',()=>{
  const wf=read('.github/workflows/deploy-my-sms-bridge-schema.yml');
  const converge=read('scripts/converge-orchestrated-pr-merge.mjs');
  const script=read('scripts/deploy-my-sms-bridge-schema.sh');
  assert.match(wf,/validate-ekodi-ai-change-orchestration\.mjs" --release/);
  assert.match(wf,/environment: production/);
  assert.match(converge,/deploy-my-sms-bridge-schema\.yml/);
  assert.match(script,/lxcxwbdwwojjkgybbqii\|renzehysxirjilvdxacv/);
  assert.match(read('scripts/sql/my-sms-bridge-postflight.sql'),/anon_no_inbox/);
});

test('automation-app bodies: plain text, broken JSON from inserted text, and ?from= sender', async () => {
  const { parseBridgeBody } = await import('../my-sms-bridge.js');
  const url='https://ekodi.kr/my/api/sms-bridge/in/eksms_'+'a'.repeat(48);
  assert.deepEqual(parseBridgeBody('{"from":"1588","text":"hi"}','application/json',url),{from:'1588',text:'hi'});
  assert.deepEqual(parseBridgeBody('[Web발신]\n택배가 도착했습니다','text/plain',url+'?from=CJ%EB%8C%80%ED%95%9C%ED%86%B5%EC%9A%B4'),{text:'[Web발신]\n택배가 도착했습니다',from:'CJ대한통운'});
  assert.deepEqual(parseBridgeBody('{"from":"은행","text":"첫줄\n둘째줄"}','application/json',url),{from:'은행',text:'첫줄\n둘째줄'});
  assert.deepEqual(parseBridgeBody('{"from":"카페","text":"오늘 "특가" 안내"}','application/json',url),{from:'카페',text:'오늘 "특가" 안내'});
  assert.deepEqual(parseBridgeBody('from=010&text=a%26b','application/x-www-form-urlencoded',url),{from:'010',text:'a&b'});
  assert.equal(parseBridgeBody('{"from":"A","text":"x"}','',url+'?from=B').from,'A','body sender wins over ?from=');
  assert.deepEqual(parseBridgeBody('','text/plain',url),{},'empty body keeps the old empty_message path');
});
