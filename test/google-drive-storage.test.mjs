import test from 'node:test';
import assert from 'node:assert/strict';
import { marketingYouTubeOAuthErrorCode } from '../marketing-youtube-oauth-error.js';
import { readFile } from 'node:fs/promises';

const control = await readFile(new URL('../google-drive-storage-control.js', import.meta.url), 'utf8');
const worker = await readFile(new URL('../storage-worker.js', import.meta.url), 'utf8');
const config = await readFile(new URL('../wrangler.storage.toml', import.meta.url), 'utf8');
const siteConfig = await readFile(new URL('../wrangler.site.toml', import.meta.url), 'utf8');
const siteWorker = await readFile(new URL('../site-worker.js', import.meta.url), 'utf8');
const accessScript = await readFile(new URL('../scripts/ensure-storage-access.mjs', import.meta.url), 'utf8');
const migration = await readFile(new URL('../migrations/0038_google_drive_storage.sql', import.meta.url), 'utf8');
const admin = await readFile(new URL('../storage-admin.js', import.meta.url), 'utf8');
const cheonggyeAdmin = await readFile(new URL('../cgma-member-admin.js', import.meta.url), 'utf8');
const manifest = await readFile(new URL('../deploy/manifests/storage.worker.json', import.meta.url), 'utf8');
const sharedSiteRelease = await readFile(new URL('../.github/workflows/deploy-site-core.yml', import.meta.url), 'utf8');

test('Google Drive credentials are encrypted and never committed', () => {
  assert.match(control, /AES-GCM/);
  assert.match(control, /STORAGE_CREDENTIAL_KEY/);
  assert.doesNotMatch(config, /GOOGLE_DRIVE_CLIENT_SECRET\s*=\s*".+"/);
  assert.doesNotMatch(config, /STORAGE_CREDENTIAL_KEY\s*=\s*".+"/);
});

test('primary Drive is ekodi.kr organization-bound while secondary accounts remain possible', () => {
  assert.match(config, /STORAGE_PRIMARY_GOOGLE_DOMAINS = "ekodi\.kr"/);
  assert.doesNotMatch(config, /STORAGE_PRIMARY_GOOGLE_DOMAINS = "[^"]*ekodibiz\.kr/);
  assert.match(control, /role === 'secondary'/);
  assert.match(migration, /'primary','secondary'/);
  assert.match(admin, /secondary:'topmaster\.joseph@gmail\.com'/);
  assert.match(admin, /startOAuth\('secondary'\)/);
});

test('EKODI shared drive is pinned as the canonical primary archive root', () => {
  assert.match(config, /STORAGE_PRIMARY_SHARED_DRIVE_ID = "0ACM_FnMYWMFuUk9PVA"/);
  assert.match(config, /STORAGE_PRIMARY_SHARED_DRIVE_NAME = "EKODI"/);
  assert.match(control, /primarySharedDriveId/);
  assert.match(control, /isCanonicalSharedDrive/);
  assert.match(control, /archiveRoot = row\.drive_root_id/);
  assert.match(control, /findFolder\(access,route\.folder_name,archiveRoot\)/);
});

test('storage control supports shared drives and app-scoped writes', () => {
  assert.match(control, /drive\.file/);
  assert.match(control, /drive\.metadata\.readonly/);
  assert.match(control, /supportsAllDrives=true/);
  assert.match(control, /includeItemsFromAllDrives/);
  assert.match(control, /\/drives\?pageSize=100/);
});

test('admin browser uses canonical same-origin Storage API and localized failure UX', () => {
  assert.match(admin, /const API='\/storage\/api\/control\/storage\/google'/);
  assert.doesNotMatch(admin, /const API='\/api\/control\/storage\/google'/);
  assert.match(admin, /credentials:'same-origin'/);
  assert.doesNotMatch(admin, /drive\.ekodi\.kr\/api\/control\/storage\/google/);
  assert.match(admin, /저장소 연결을 확인할 수 없습니다/);
  assert.match(admin, /t\('저장소','Storage'\)/);
});

test('shared-site production gate cannot regress Storage back to generic Control API routing', () => {
  assert.ok(sharedSiteRelease.includes(`grep -Fq "const API='/storage/api/control/storage/google'" storage-admin.js`));
  assert.ok(sharedSiteRelease.includes(`! grep -Fq "const API='/api/control/storage/google'" storage-admin.js`));
  assert.ok(sharedSiteRelease.includes(`grep -Fq "const API='/storage/api/control/storage/google'" dist/storage-admin.js`));
  assert.ok(sharedSiteRelease.includes(`! grep -Fq "const API='/api/control/storage/google'" dist/storage-admin.js`));
  assert.ok(!sharedSiteRelease.includes(`          grep -Fq "const API='/api/control/storage/google'" storage-admin.js`));
  assert.ok(!sharedSiteRelease.includes(`          grep -Fq "const API='/api/control/storage/google'" dist/storage-admin.js`));
});

test('Storage refreshes when the shared Admin panel controller activates the section', () => {
  assert.match(admin, /function refreshWhenSharedNavigationActivates\(event\)/);
  assert.match(admin, /ekodi-admin-section-changed',refreshWhenSharedNavigationActivates/);
  assert.match(admin, /window\.EKODIAdminPanels\?\.current\?\.\(\)/);
  assert.match(admin, /queueMicrotask\(\(\)=>refreshWhenSharedNavigationActivates\(\)\)/);
  assert.match(admin, /EKODIStorageAdmin=Object\.freeze\(\{refresh,activate:/);
});

test('successful Google Drive OAuth returns directly to the exact admin route without an intermediate success page', () => {
  assert.ok(admin.includes("function currentAdminReturnPath(){return `${location.pathname}${location.search}${location.hash}`;}"));
  assert.ok(admin.includes("JSON.stringify({role,accountHint,returnTo:currentAdminReturnPath()})"));
  assert.ok(control.includes("const returnTo = safeAdminReturnPath(body.returnTo);"));
  assert.ok(control.includes("signState(env,{nonce,role,accountHint,adminEmail:auth.session.email,returnTo,redirectUri,exp:exp.getTime()})"));
  assert.ok(control.includes("return adminRedirect(payload.returnTo);"));
  assert.ok(control.includes("status:303"));
  assert.ok(control.includes("target.origin !== ADMIN_ORIGIN"));
  assert.doesNotMatch(control, /return html\(`\$\{email\} 계정이 .*연결되었습니다.*`,true\)/s);
});
test('production Storage selects the canonical apex Google OAuth redirect only after registration', async () => {
  const config = await readFile(new URL('../wrangler.storage.toml', import.meta.url),'utf8');
  assert.match(config,/GOOGLE_DRIVE_OAUTH_REDIRECT_URI = "https:\/\/ekodi\.kr\/storage\/api\/control\/storage\/google\/callback"/);
  assert.doesNotMatch(config,/GOOGLE_DRIVE_OAUTH_REDIRECT_URI = "https:\/\/drive\.ekodi\.kr/);
});

test('Google OAuth callback cutover is dual-stack, state-pinned, and apex-ready', () => {
  assert.match(control, /CANONICAL_REDIRECT_URI = 'https:\/\/ekodi\.kr\/storage\/api\/control\/storage\/google\/callback'/);
  assert.match(control, /GOOGLE_DRIVE_OAUTH_REDIRECT_URI/);
  assert.match(control, /ALLOWED_GOOGLE_REDIRECT_URIS/);
  assert.match(control, /stateGoogleOAuthRedirectUri/);
  assert.match(control, /redirectUri,exp/);
  assert.match(control, /redirect_uri:redirectUri/);
  assert.match(control, /MARKETING_YOUTUBE_CALLBACK = 'https:\/\/ekodi\.kr\/marketing-connect-api\/oauth\/youtube\/callback'/);
});

test('Storage broker keeps the Google client secret while Marketing owns the YouTube callback', () => {
  assert.match(control, /MARKETING_YOUTUBE_CALLBACK/);
  assert.match(control, /marketingYouTubeRedirectUri/);
  assert.match(control, /finishMarketingYouTubeOAuth/);
  assert.match(control, /ALLOWED_MARKETING_GOOGLE_REDIRECT_URIS/);
  assert.match(control, /purpose:'marketing_youtube'/);
  assert.match(control, /storage_google_oauth_tickets/);
  assert.match(control, /startMarketingYouTubeOAuth/);
  assert.match(control, /consumeMarketingYouTubeTicket/);
  assert.match(control, /refreshGoogleAccessToken/);
  assert.match(control, /'openid','email'/);
  assert.match(control, /targetAccount:String\(accountHint/);
  assert.match(control, /GOOGLE_USERINFO/);
  assert.match(control, /authorized_email:String\(authorizedEmail/);
  assert.match(control, /access_token:String\(token\.access_token\)/);
  assert.match(worker, /startYouTubeOAuth/);
  assert.match(worker, /finishYouTubeOAuth/);
  assert.match(worker, /consumeYouTubeTicket/);
  assert.match(worker, /refreshAccessToken/);
  assert.doesNotMatch(config, /GOOGLE_DRIVE_CLIENT_SECRET\s*=\s*".+"/);
  const startBlock = control.slice(control.indexOf('export async function startMarketingYouTubeOAuth'), control.indexOf('export async function finishMarketingYouTubeOAuth'));
  assert.match(startBlock, /marketingYouTubeRedirectUri\(env\)/);
  assert.doesNotMatch(startBlock, /googleOAuthRedirectUri\(env\)/);
});

test('Admin Worker proxies Storage through a Cloudflare service binding', () => {
  assert.match(siteConfig, /\[\[services\]\]/);
  assert.match(siteConfig, /binding = "STORAGE"/);
  assert.match(siteConfig, /service = "ekodi-storage-control"/);
  assert.match(siteWorker, /ADMIN_STORAGE_PREFIX = '\/api\/control\/storage\/'/);
  assert.match(siteWorker, /env\.STORAGE\?\.fetch/);
  assert.match(siteWorker, /env\.STORAGE\.fetch\(request\)/);
  assert.match(siteWorker, /X-EKODI-Storage-Proxy', 'service-binding-v1'/);
});

test('Storage Access is exact-target fail-closed with a narrow OAuth callback bypass', () => {
  assert.match(accessScript, /const targetDomain = 'drive\.ekodi\.kr'/);
  assert.match(accessScript, /const callbackDomain = 'drive\.ekodi\.kr\/api\/control\/storage\/google\/callback'/);
  assert.match(accessScript, /destinations: \[\{ type: 'public', uri: target \}\]/);
  assert.match(accessScript, /appTargetsExact/);
  assert.match(accessScript, /cloudflare_account_member/);
  assert.match(accessScript, /decision: 'bypass'/);
  assert.match(accessScript, /include: \[\{ everyone: \{\} \}\]/);
  assert.match(accessScript, /broad or wildcard fallback is forbidden/);
  assert.doesNotMatch(accessScript, /toLowerCase\(\) === 'all workers'/);
});

test('storage worker handles CORS preflight before app auth and mirrors credentials on actual responses', () => {
  const optionsIndex = worker.indexOf("if(request.method==='OPTIONS')");
  const guardIndex = worker.indexOf('enforceEdgeSecurity(request,env)');
  assert.ok(optionsIndex >= 0 && guardIndex > optionsIndex, 'OPTIONS must be handled before app auth');
  assert.match(worker, /access-control-allow-credentials','true/);
  assert.match(worker, /access-control-allow-origin',origin/);
  assert.match(worker, /function withCors\(/);
  assert.match(config, /ALLOWED_ORIGINS = "https:\/\/ekodi\.kr"/);
});

test('R2 binding is source-controlled so redeployments cannot drop it', () => {
  assert.match(config, /\[\[r2_buckets\]\]/);
  assert.match(config, /binding = "R2_BUCKET"/);
  assert.match(config, /bucket_name = "ekodi-storage"/);
});

test('canonical EKODI archive folders are source-controlled', () => {
  for (const folder of ['01_CORE','02_CHURCH','03_BIZ','04_BOOKS','05_COMMUNITY','06_WORK','07_EDUCATION','08_MEDIA','09_CAMP','99_BACKUP']) {
    assert.match(migration, new RegExp(folder));
  }
  assert.match(worker, /ekodi-storage-control/);
  assert.match(config, /drive\.ekodi\.kr/);
});

test('new storage worker may bootstrap exactly through explicit manifest opt-in', () => {
  assert.match(manifest, /"allowFirstDeploy": true/);
});


test('Cheonggye merchant members use Google Sheets as the single source of truth', () => {
  assert.match(control, /CHEONGGYE_SPREADSHEET_ID = '1NNYUFgkle_vzSvR-HWM6EVhvfd5qdgJmF2ZYbK9gtlo'/);
  assert.match(control, /CHEONGGYE_SHEET_NAME = '웹관리'/);
  assert.match(control, /auth\/spreadsheets/);
  assert.match(control, /sheets\.googleapis\.com\/v4\/spreadsheets/);
  assert.match(control, /cheonggye-members/);
  assert.match(control, /cheonggye_member_audit/);
  assert.match(cheonggyeAdmin, /\/api\/control\/storage\/google\/cheonggye-members/);
  assert.doesNotMatch(cheonggyeAdmin, /localStorage\.setItem/);
  assert.doesNotMatch(cheonggyeAdmin, /INITIAL_ROWS/);
});

test('Cheonggye realtime member path survives D1 read quota by using encrypted R2 credential cache', () => {
  assert.match(control, /CHEONGGYE_CONNECTION_CACHE_KEY = 'control\/cheonggye\/storage-connection\.json'/);
  assert.match(control, /readCheonggyeConnectionCache/);
  assert.match(control, /env\.R2_BUCKET\.get\(CHEONGGYE_CONNECTION_CACHE_KEY\)/);
  assert.match(control, /writeCheonggyeConnectionCache/);
  assert.match(control, /audit\/cheonggye-members/);
  assert.match(control, /const isCheonggyeRoute = url\.pathname\.startsWith/);
  assert.match(control, /if \(!isCheonggyeRoute\)/);
});

test('Cheonggye 웹관리 A:I contract preserves 비고(F), 가입연도/상태(G), 연락처(H), 확인메모(I)', () => {
  assert.match(control, /name:String\(row\[4\]/);
  assert.match(control, /note:String\(row\[5\]/);
  // 원본(연도 탭) B:F = 일자·상호·이름·금액·비고, 사본(웹관리) A:F = 연번·가입일·업종·상호·성명·비고
  assert.match(control, /cheonggyeOriginalRow = m => \[m\.joinedAt, m\.store, m\.name, /);
  assert.match(control, /m\.store, m\.name, m\.note\|\|'', m\.year\|\|status, m\.phoneEdit !== undefined \? m\.phoneEdit : \(old\.phone\|\|''\), old\.memo\|\|''\]/);
  assert.match(control, /'A2:I'/);
  assert.match(control, /year:cheonggyeYear\(row\[6\]\)/);
  assert.match(cheonggyeAdmin, /name="note"/);
  assert.match(cheonggyeAdmin, /data-sort="note">비고/);
  // 정회원 명단 화면(mountCgmaMemberAdmin)에는 연락처를 싣지 않는다. 상가 전체명부(같은 파일 아래쪽, 관리자 전용)는 회장 요청으로 연락처를 다룬다.
  assert.doesNotMatch(cheonggyeAdmin.split('// ── 전체 상가상인명단')[0], /연락처/);
});

test('Cheonggye admin polling uses short-lived R2 auth validation cache instead of reading D1 every 15 seconds', () => {
  assert.match(control, /CHEONGGYE_ADMIN_SESSION_CACHE_PREFIX = 'control\/cheonggye\/admin-session\/'/);
  assert.match(control, /CHEONGGYE_ADMIN_SESSION_FRESH_MS = 5 \* 60 \* 1000/);
  assert.match(control, /CHEONGGYE_ADMIN_SESSION_STALE_MS = 30 \* 60 \* 1000/);
  assert.match(control, /outageFallbackAllowed/);
  assert.match(control, /b64url\(await sha256\(token\)\)/);
  assert.match(control, /writeCheonggyeAdminSessionCache/);
  assert.match(control, /env\.R2_BUCKET\.put\(key/);
  assert.match(control, /isCheonggyeRoute \? await cheonggyeAdminSession/);
  assert.match(control, /using bounded cached validation after D1 exception/);
});


test('Google storage automatically reconnects only when Google credentials require reauthorization', () => {
  assert.match(control, /GOOGLE_REAUTH_REQUIRED/);
  assert.match(control, /data\.error === 'invalid_grant'/);
  assert.match(control, /insufficient\.\*scope/i);
  assert.match(control, /reconnectRole:role/);
  assert.match(control, /login_hint/);
  assert.match(admin, /AUTO_RECONNECT_COOLDOWN_MS=5\*60\*1000/);
  assert.match(admin, /currentAdminReturnPath/);
  assert.match(admin, /accountHintedAuthorizeUrl/);
  assert.doesNotMatch(cheonggyeAdmin, /startAutoReconnect|\/oauth\/start/);
  assert.match(cheonggyeAdmin, /GOOGLE_REAUTH_REQUIRED/);
  assert.match(cheonggyeAdmin, /Google Sheet 시스템 연결을 복구해야 합니다/);
});

test('verified Marketing YouTube OAuth errors return safe callback result without a stale-state loop', async () => {
  const begin = control.indexOf('export async function finishMarketingYouTubeOAuth(');
  const end = control.indexOf('export async function consumeMarketingYouTubeTicket(', begin);
  assert.ok(begin >= 0 && end > begin);
  const callback = control.slice(begin,end);
  assert.ok(callback.indexOf('readState(env,') >= 0);
  assert.ok(callback.indexOf('readState(env,') < callback.indexOf('  try {'));
  assert.match(callback,/return \{marketingState,error:marketingYouTubeOAuthErrorCode\(error\)\}/);
  assert.match(callback,/GOOGLE_OAUTH_STATE_INVALID/);
  const growth = await readFile(new URL('../marketing-growth-worker.js', import.meta.url), 'utf8');
  assert.match(growth,/if \(brokerError\) \{[\s\S]*?markRegistryFailure\(env,state,error\)[\s\S]*?redirectResult\(state.return_url/);
});

test('Marketing YouTube broker reports only allowlisted errors and never provider secrets', () => {
  assert.equal(marketingYouTubeOAuthErrorCode({code:'YOUTUBE_TARGET_ACCOUNT_MISMATCH'}),'YOUTUBE_TARGET_ACCOUNT_MISMATCH');
  assert.equal(marketingYouTubeOAuthErrorCode({message:'YOUTUBE_REFRESH_TOKEN_MISSING'}),'YOUTUBE_REFRESH_TOKEN_MISSING');
  assert.equal(marketingYouTubeOAuthErrorCode({code:'invalid_grant',message:'secret details'}),'GOOGLE_OAUTH_EXCHANGE_FAILED');
  assert.equal(marketingYouTubeOAuthErrorCode({message:'Client secret leaked: abc123'}),'GOOGLE_OAUTH_EXCHANGE_FAILED');
  assert.equal(marketingYouTubeOAuthErrorCode(null),'GOOGLE_OAUTH_EXCHANGE_FAILED');
});


test('shared legacy Google callback forwards missing-code and denied marketing results, keeps Drive protected',()=>{
  const at=control.indexOf("const payload = await readState(env,url.searchParams.get('state'))");
  const end=control.indexOf('const hash = await nonceHash(payload.nonce);',at);
  assert.ok(at>=0 && end>at);
  const callback=control.slice(at,end);
  assert.match(callback,/if\(payload\.purpose==='marketing_youtube'\)/);
  assert.match(callback,/googleError==='access_denied'\?'GOOGLE_OAUTH_ACCESS_DENIED'/);
  assert.match(callback,/if\(!code\)return marketingYouTubeResultRedirect\(payload\.marketingState,\{error:'AUTHORIZATION_CODE_MISSING'\}\)/);
  assert.match(callback,/marketingYouTubeOAuthErrorCode\(error\)/);
  assert.match(callback,/if\(!code\)return html/);
  assert.doesNotMatch(callback,/console\.error\('Marketing YouTube OAuth broker callback failed',error\)/);
  assert.equal(marketingYouTubeOAuthErrorCode({code:'GOOGLE_OAUTH_ACCESS_DENIED'}),'GOOGLE_OAUTH_ACCESS_DENIED');
});

test('Marketing YouTube OAuth maps Google token error enums to specific safe codes', async () => {
  const { marketingYouTubeOAuthErrorCode } = await import('../marketing-youtube-oauth-error.js');
  assert.equal(marketingYouTubeOAuthErrorCode({code:'GOOGLE_TOKEN_EXCHANGE_FAILED',providerCode:'invalid_client',message:'Unauthorized'}),'GOOGLE_OAUTH_INVALID_CLIENT');
  assert.equal(marketingYouTubeOAuthErrorCode({googleError:'redirect_uri_mismatch'}),'GOOGLE_OAUTH_REDIRECT_MISMATCH');
  assert.equal(marketingYouTubeOAuthErrorCode({code:'GOOGLE_REAUTH_REQUIRED',providerCode:'invalid_grant'}),'GOOGLE_OAUTH_CODE_INVALID');
  assert.equal(marketingYouTubeOAuthErrorCode({providerCode:'something_new'}),'GOOGLE_OAUTH_EXCHANGE_FAILED');
  assert.equal(marketingYouTubeOAuthErrorCode({code:'GOOGLE_OAUTH_TICKET_STORE_FAILED'}),'GOOGLE_OAUTH_TICKET_STORE_FAILED');
});
