import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(`../${path}`, import.meta.url),'utf8');

test('EKODI central social connector exposes login-only YouTube OAuth and vault publishing', async () => {
  const [growth,publisher,ui,config] = await Promise.all([
    read('marketing-growth-worker.js'), read('marketing-publishing-worker.js'),
    read('marketing-ai-channel-manager.js'), read('wrangler.marketing-growth.toml'),
  ]);
  assert.match(growth,/startYouTubeOAuth/);
  assert.match(growth,/finishYouTubeOAuth/);
  assert.match(growth,/consumeYouTubeTicket/);
  assert.match(growth,/oauth\/youtube\/callback/);
  assert.match(growth,/GOOGLE_OAUTH_BROKER/);
  assert.match(growth,/host === 'ekodi\.kr'/);
  assert.match(growth,/MARKETING_OAUTH_VAULT_KEY/);
  assert.match(growth,/refreshYouTubeAccessToken/);
  assert.match(growth,/youtubeTargetAccount/);
  assert.doesNotMatch(growth,/topmaster\.joseph@gmail\.com/);
  assert.match(growth,/registryConnectionId/);
  assert.match(growth,/oauthRegistryRow/);
  assert.match(growth,/adminIdentityFromSession/);
  assert.match(growth,/env\.CONTROL_API\.fetch/);
  assert.match(growth,/\/api\/session/);
  assert.match(growth,/platformAdmin:true/);
  assert.match(growth,/identity\.platformAdmin && identity\.adminRole === 'super_admin'/);
  assert.match(growth,/YOUTUBE_TARGET_ACCOUNT_MISMATCH/);
  assert.match(growth,/authorizedEmail,targetAccount/);
  // YOUTUBE-LIVE-AUTO-001: 구글이 실제로 허용한 범위를 기록하고, 넓은 권한은 라이브 자동 설정을 켤 때만 요청한다.
  assert.match(growth,/scopes:grantedYoutubeScopes\(tokenData\.scope\)/);
  assert.doesNotMatch(growth,/scopes:\['youtube\.upload','youtube\.readonly','youtube'\]/);
  const broker = await read('google-drive-storage-control.js');
  assert.doesNotMatch(broker,/auth\/youtube'[,\]]/);
  assert.match(broker,/const YOUTUBE_SCOPES = \['openid','email','https:\/\/www\.googleapis\.com\/auth\/youtube\.upload','https:\/\/www\.googleapis\.com\/auth\/youtube\.readonly'\];/);
  assert.match(broker,/\.\.\.\(live===true\?\[YOUTUBE_LIVE_SCOPE\]:\[\]\)/);
  assert.match(growth,/token_ciphertext/);
  assert.match(growth,/upload\/youtube\/v3\/videos\?uploadType=resumable/);
  assert.match(publisher,/\['facebook','instagram','threads','youtube'\]/);
  assert.match(ui,/data-connect="youtube"/);
  assert.match(ui,/Google로 YouTube 연결/);
  assert.match(ui,/Metricool은 필수가 아닙니다/);
  assert.match(ui,/const API = '\/marketing-connect-api'/);
  assert.doesNotMatch(ui,/https:\/\/marketing-connect-api\.ekodi\.kr/);
  assert.match(broker,/MARKETING_YOUTUBE_CALLBACK = 'https:\/\/ekodi\.kr\/marketing-connect-api\/oauth\/youtube\/callback'/);
  assert.match(broker,/finishMarketingYouTubeOAuth/);
  assert.match(broker,/marketingYouTubeRedirectUri/);
  assert.doesNotMatch(config,/`r`n/);
  assert.match(config,/MALL_PROMOTION_AUTOMATION_ENABLED = "true"\r?\nALLOWED_ORIGINS =/);
  assert.match(config,/GOOGLE_CLIENT_ID/);
  assert.match(config,/binding = "GOOGLE_OAUTH_BROKER"/);
  assert.match(config,/binding = "CONTROL_API"/);
  assert.match(config,/service = "ekodi-auth-api"/);
  assert.match(config,/service = "ekodi-storage-control"/);
  assert.match(config,/entrypoint = "GoogleOAuthBroker"/);
  assert.match(config,/PUBLIC_BASE_URL = "https:\/\/ekodi\.kr\/marketing-connect-api"/);
  assert.doesNotMatch(config,/marketing-connect-api\.ekodi\.kr/);
  assert.doesNotMatch(growth,/marketing-connect-api\.ekodi\.kr/);
});

test('YouTube API project disablement is normalized into an allowlisted registry reason',async()=>{
  const code=await read('marketing-growth-worker.js');
  assert.match(code,/function youtubeFailureCode\(error\)/);
  assert.match(code,/state\?\.provider==='youtube'\?youtubeFailureCode\(error\)/);
  assert.match(code,/reason:youtubeFailureCode\(error\)/);
});

test('Threads OAuth uses only the dedicated Threads app ID, never the Facebook META_APP_ID', async () => {
  const growth = await read('marketing-growth-worker.js');
  const start = growth.slice(growth.indexOf('async function startThreads'), growth.indexOf('async function startYouTube'));
  const callback = growth.slice(growth.indexOf('async function threadsCallback'), growth.indexOf('async function threadsCallback') + 1200);
  const configured = growth.match(/function threadsConfigured\(env\)[^\n]*/)[0];
  for (const block of [start, callback, configured]) assert.doesNotMatch(block, /META_APP_(ID|SECRET)/);
  assert.match(configured, /THREADS_APP_ID/);
  assert.match(configured, /THREADS_APP_SECRET/);
  assert.match(start, /THREADS_APP_NOT_CONFIGURED/);
});
