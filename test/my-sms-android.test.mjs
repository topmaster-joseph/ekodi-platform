// MY-SMS-ANDROID-001 · 에코디 문자앱(안드로이드) 계약 테스트.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {
  prepareSmsForStorage, classifySms, SMS_BRIDGE_TOKEN_RE,
  isSmsAppDownloadPath, serveSmsAppDownload, SMS_APP_APK_PATH, SMS_APP_RELEASE_PATH, SMS_APP_PACKAGE,
} from '../my-sms-bridge.js';

const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const APP='mobile/ekodi-sms-android/';
const NOW=Date.parse('2026-12-10T03:00:00Z');

function assetsWith(files){
  return {ASSETS:{fetch:async request=>{
    const p=new URL(request.url).pathname;
    if(!(p in files))return new Response('not found',{status:404});
    return new Response(request.method==='HEAD'?null:files[p],{status:200,headers:{'content-type':'application/octet-stream','etag':'"x"'}});
  }}};
}

test('app-premasked OTP (****) is still classified and flagged as OTP',async()=>{
  assert.equal(classifySms('[Web발신] 인증번호 [****]를 입력하세요'),'otp');
  const prepared=await prepareSmsForStorage({from:'15881234',text:'[Web발신] 인증번호 [****]를 입력하세요'},{now:NOW});
  assert.equal(prepared.category,'otp');
  assert.equal(prepared.otpMasked,true);
  assert.equal(prepared.body.includes('****'),true);
  // 가린 자리가 없는 일반 문자는 그대로 분류된다.
  assert.equal(classifySms('[광고] 오늘만 특가 쿠폰'),'ad');
});

test('download routes: pending release, missing APK, APK headers, method guard',async()=>{
  assert.equal(SMS_APP_APK_PATH,'/sms/download/ekodi-sms.apk');
  assert.equal(isSmsAppDownloadPath(SMS_APP_RELEASE_PATH),true);
  assert.equal(isSmsAppDownloadPath('/sms/download/other.apk'),false);

  const empty=assetsWith({});
  const pending=await serveSmsAppDownload(new Request('https://ekodi.kr'+SMS_APP_RELEASE_PATH),empty);
  assert.equal(pending.status,200);
  assert.deepEqual(await pending.json(),{ok:true,available:false,package:SMS_APP_PACKAGE});
  const missing=await serveSmsAppDownload(new Request('https://ekodi.kr'+SMS_APP_APK_PATH),empty);
  assert.equal(missing.status,404);

  const release=JSON.stringify({ok:true,available:true,sha256:'a'.repeat(64)});
  const env=assetsWith({[SMS_APP_APK_PATH]:'PK\u0003\u0004apk',[SMS_APP_RELEASE_PATH]:release});
  const apk=await serveSmsAppDownload(new Request('https://ekodi.kr'+SMS_APP_APK_PATH),env);
  assert.equal(apk.status,200);
  assert.equal(apk.headers.get('content-type'),'application/vnd.android.package-archive');
  assert.match(apk.headers.get('content-disposition'),/attachment; filename="ekodi-sms\.apk"/);
  assert.equal(apk.headers.get('x-content-type-options'),'nosniff');
  assert.equal(apk.headers.get('cache-control'),'no-cache');
  const meta=await serveSmsAppDownload(new Request('https://ekodi.kr'+SMS_APP_RELEASE_PATH),env);
  assert.equal(meta.headers.get('cache-control'),'no-store');
  assert.equal((await meta.json()).available,true);
  const head=await serveSmsAppDownload(new Request('https://ekodi.kr'+SMS_APP_APK_PATH,{method:'HEAD'}),env);
  assert.equal(head.status,200);
  const post=await serveSmsAppDownload(new Request('https://ekodi.kr'+SMS_APP_APK_PATH,{method:'POST',body:'x'}),env);
  assert.equal(post.status,405);
});

test('worker serves downloads before generic assets and advertises the app',()=>{
  const worker=read('my-worker.js');
  const route=worker.indexOf('if(isSmsAppDownloadPath(url.pathname))return serveSmsAppDownload(request,env);');
  assert.ok(route>0);
  assert.ok(route<worker.indexOf('withVersionedAssetCache(request,withHeaders(env,await env.ASSETS.fetch(request)))'));
  assert.match(worker,/smsAndroidApp:'\/my\/sms\/download\/release\.json'/);
});

test('page offers the app, connects through the strict intent link, stays CSP-safe',()=>{
  const html=read('my/sms/index.html');
  const js=read('my/sms/app.js');
  assert.match(html,/id="appDownload"[^>]*href="\/my\/sms\/download\/ekodi-sms\.apk"/);
  assert.match(html,/id="appConnect"/);
  assert.match(html,/제한된 설정 허용/);
  assert.match(html,/id="appSha"/);
  assert.doesNotMatch(html,/<script>(?!<\/script>)|<script(?![^>]*\bsrc=)[^>]*>|\sstyle=|\son[a-z]+=/i);
  for(const ref of html.matchAll(/(?:href|src)="(\/[^"]*)"/g))assert.ok(ref[1].startsWith('/my/'),`asset outside /my mount: ${ref[1]}`);
  assert.match(js,/scheme=ekodisms;package=\$\{APP_PACKAGE\}/);
  assert.match(js,/intent:\/\/connect\?url=\$\{encodeURIComponent\(url\)\}/);
  assert.match(js,/APP_PACKAGE='kr\.ekodi\.sms'/);
  assert.match(js,/APP_RELEASE_URL='\/my\/sms\/download\/release\.json'/);
  assert.match(js,/\^\[a-f0-9\]\{64\}\$/,'download is only shown with a valid SHA-256');
});

test('android manifest asks only for what forwarding needs',()=>{
  const manifest=read(APP+'AndroidManifest.xml');
  const perms=[...manifest.matchAll(/uses-permission android:name="([^"]+)"/g)].map(m=>m[1]).sort();
  assert.deepEqual(perms,['android.permission.ACCESS_NETWORK_STATE','android.permission.INTERNET','android.permission.RECEIVE_BOOT_COMPLETED','android.permission.RECEIVE_SMS']);
  assert.doesNotMatch(manifest.replace(/<!--[\s\S]*?-->/g,''),/READ_SMS|SEND_SMS|READ_CONTACTS|WRITE_SMS/);
  assert.match(manifest,/package="kr\.ekodi\.sms"/);
  assert.match(manifest,/android:allowBackup="false"/);
  assert.match(manifest,/android:usesCleartextTraffic="false"/);
  assert.match(manifest,/android:name="\.SmsReceiver"\s+android:exported="true"\s+android:permission="android\.permission\.BROADCAST_SMS"/);
  assert.match(manifest,/android:name="\.SendJobService"\s+android:exported="false"\s+android:permission="android\.permission\.BIND_JOB_SERVICE"/);
  assert.match(manifest,/android:scheme="ekodisms" android:host="connect"/);
});

test('android core rules match the server: inbox URL, token shape, OTP rule',()=>{
  const core=read(APP+'src/kr/ekodi/sms/BridgeCore.java');
  const bridge=read('my-sms-bridge.js');
  assert.match(core,/"\^https:\/\/ekodi\\\\\.kr\/my\/api\/sms-bridge\/in\/eksms_\[a-f0-9\]\{48\}\$"/);
  assert.equal(SMS_BRIDGE_TOKEN_RE.source,'^eksms_[a-f0-9]{48}$');
  const jsKeywords=/const OTP_RE=\/\((.+?)\)\/i;/.exec(bridge)[1];
  const javaKeywords=/"\((인증.+?)\)",/.exec(core)[1].replaceAll('\\\\','\\');
  assert.equal(javaKeywords,jsKeywords,'phone and server must hide the same OTP texts');
  assert.match(core,/"\(\?<!\\\\d\)\\\\d\{4,8\}\(\?!\\\\d\|\\\\s\*원\)"/);
  const receiver=read(APP+'src/kr/ekodi/sms/SmsReceiver.java');
  assert.match(receiver,/Store\.enqueue\(/);
  assert.match(read(APP+'src/kr/ekodi/sms/Store.java'),/String masked = BridgeCore\.maskOtp\(rawText\);/,'OTP is masked before it is even queued on the phone');
  assert.doesNotMatch(read(APP+'src/kr/ekodi/sms/Sender.java'),/Log\.|System\.out/,'message text is never logged');
  assert.match(read(APP+'src/kr/ekodi/sms/MainActivity.java'),/본인이 ekodi\.kr\/my\/sms 에서 직접 만든 주소일 때만 연결하세요/);
});

test('version file and build script are release-safe',()=>{
  const version=read(APP+'version.properties');
  assert.match(version,/^VERSION_CODE=[1-9]\d*$/m);
  assert.match(version,/^VERSION_NAME=\d+\.\d+\.\d+$/m);
  const build=read(APP+'build.sh');
  assert.match(build,/apksigner" verify --min-sdk-version 26/);
  assert.match(build,/--ks-key-alias ekodi-sms/);
  assert.match(build,/--target-sdk-version 35/);
  const release=read('scripts/build-ekodi-sms-android-release.sh');
  assert.match(release,/gh secret set EKODI_SMS_ANDROID_KEYSTORE_B64 --repo "\$GITHUB_REPOSITORY" --env production/);
  assert.match(release,/gh secret set EKODI_SMS_ANDROID_KEYSTORE_PASSWORD --repo "\$GITHUB_REPOSITORY" --env production/);
  assert.match(release,/::add-mask::\$pass/);
  // apksigner 37+ uses "Signer (minSdkVersion=…)" lines: parse any signer line and match the keystore fingerprint.
  assert.match(release,/s\/\^\(V\[0-9\.\]\+ \)\?Signer\.\*certificate SHA-256 digest: /,'apksigner 37 prints "V3.0 Signer: certificate SHA-256 digest:"');
  assert.match(release,/elif \[ "\$signers" != "\$key_sha" \]; then\n  skip 'APK signer does not match the stored signing key'/);
  assert.match(release,/signer="\$key_sha"/);
  assert.match(read(APP+'build.sh'),/apksigner" verify --min-sdk-version 26 "\$out"/,'the built APK is always verified before publishing');
  // 키 저장이 실패하면 APK를 배포하지 않는다(업데이트 불가능한 APK 방지).
  const bootstrap=release.slice(release.indexOf('keytool -genkeypair'),release.indexOf("key_origin='bootstrapped'"));
  assert.equal((bootstrap.match(/\|\| skip /g)||[]).length,3);
  assert.match(read('.gitignore'),/^my\/sms\/download\/$/m);
});

test('Deploy My builds in validation and signs only in production',()=>{
  const wf=read('.github/workflows/deploy-my.yml');
  assert.equal((wf.match(/- 'mobile\/ekodi-sms-android\/\*\*'/g)||[]).length,2);
  const validate=wf.slice(wf.indexOf('  validate:'),wf.indexOf('  staging:'));
  assert.match(validate,/java -cp "\$core" BridgeCoreTest/);
  assert.match(validate,/bash scripts\/build-ekodi-sms-android-release\.sh/);
  assert.match(validate,/GH_ADMIN_TOKEN=''/,'validation can never create or store a signing key');
  assert.match(validate,/rm -rf my\/sms\/download/);
  assert.doesNotMatch(validate,/EKODI_SMS_ANDROID_KEYSTORE|EKODI_GITHUB_ADMIN_TOKEN/);
  const production=wf.slice(wf.indexOf('  production:'));
  const build=production.indexOf('run: bash scripts/build-ekodi-sms-android-release.sh');
  assert.ok(build>production.indexOf('EKODI AI Orchestration Gate'));
  assert.ok(build<production.indexOf('Bootstrap, migrate legacy page, or run guarded release'));
  assert.match(production,/SMS_KEYSTORE_B64: \$\{\{ secrets\.EKODI_SMS_ANDROID_KEYSTORE_B64 \}\}/);
  const converger=read('scripts/converge-orchestrated-pr-merge.mjs');
  assert.match(converger,/file\.startsWith\('mobile\/ekodi-sms-android\/'\)/);
  assert.match(converger,/file==='my-sms-bridge\.js'/);
});

test('android core unit tests pass when a JDK is available',{skip:spawnSync('javac',['-version']).status!==0},()=>{
  const out=fs.mkdtempSync(path.join(os.tmpdir(),'ekodi-sms-core-'));
  execFileSync('javac',['-encoding','UTF-8','--release','11','-d',out,APP+'src/kr/ekodi/sms/BridgeCore.java',APP+'test/BridgeCoreTest.java'],{cwd:new URL('..',import.meta.url),stdio:'pipe'});
  const result=execFileSync('java',['-cp',out,'BridgeCoreTest'],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  assert.match(result,/all BridgeCore tests passed/);
});

test('emulator smoke lane is read-only and production never ships a debuggable APK',()=>{
  const smoke=read('.github/workflows/ekodi-sms-android-smoke.yml');
  assert.match(smoke,/permissions:\n  contents: read/);
  assert.doesNotMatch(smoke,/secrets\./);
  assert.match(smoke,/DEBUGGABLE=1/);
  assert.match(smoke,/emulator-smoke\.sh/);
  assert.match(smoke,/ANDROID_AVD_HOME: /,'avdmanager and emulator share one AVD folder');
  const script=read(APP+'emulator-smoke.sh');
  assert.match(script,/grep -q '482913' && fail 'OTP digits reached app storage unmasked'/);
  assert.match(script,/evil\.example/);
  assert.doesNotMatch(read('scripts/build-ekodi-sms-android-release.sh'),/DEBUGGABLE/);
  assert.doesNotMatch(read('.github/workflows/deploy-my.yml'),/DEBUGGABLE/);
  assert.match(read(APP+'build.sh'),/\[ "\$\{DEBUGGABLE:-0\}" = 1 \] && debug_flag=\(--debug-mode\)/);
});

test('SMS page paints its own dark mode so mobile browsers do not force-darken it into unreadable text', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../my/sms/index.html', import.meta.url), 'utf8');
  const css = await readFile(new URL('../my/sms/styles.css', import.meta.url), 'utf8');
  assert.match(html, /<meta name="color-scheme" content="light dark">/);
  const dark = css.slice(css.indexOf('@media (prefers-color-scheme:dark)'));
  assert.ok(dark.length > 40, 'dark-mode block exists');
  assert.match(dark, /body\.my-subpage\[data-ekodi-feature="sms-bridge"\]\{[^}]*background:#0f1512!important;color:#e9f1eb!important/);
  assert.match(dark, /\.sms-main h1/);
  assert.match(dark, /html:has\(body\[data-ekodi-feature="sms-bridge"\]\)\{background:#0f1512/);
});

test('dark mode secondary and destructive buttons are not white blocks with pale text', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../my/sms/styles.css', import.meta.url), 'utf8');
  const dark = css.slice(css.indexOf('@media (prefers-color-scheme:dark)'));
  assert.match(dark, /\.sms-main \.ghost\{background:transparent!important;color:#e9f1eb!important/);
  assert.match(dark, /\.sms-main \.ghost\.danger\{color:#ff8589!important/);
});

test('signed-in Android users get a one-tap "create address and open the app" button', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../my/sms/index.html', import.meta.url), 'utf8');
  const js = await readFile(new URL('../my/sms/app.js', import.meta.url), 'utf8');
  const app = html.slice(html.indexOf('<section id="app"'), html.indexOf('</section>', html.indexOf('<section id="app"')));
  assert.match(app, /<button id="appQuickConnect" class="primary sms-big" type="button" hidden>/);
  const quick = js.slice(js.indexOf('async function quickConnect'), js.indexOf('async function sendTest'));
  assert.match(quick, /rpc\('my_sms_bridge_issue_device'/);
  assert.match(quick, /openApp\(\)/);
  assert.match(js, /function openApp\(\)\{[^}]*location\.href=appConnectHref\(issuedUrl\)/);
  assert.match(quick, /my_sms_bridge_revoke_device/);
  assert.match(quick, /d\.label==='에코디 문자앱'&&!d\.last_seen_at/);
  assert.match(js, /\$\('appOpenLink'\)\.hidden=false/);
  assert.match(app, /<a id="appOpenLink" class="primary sms-big" hidden href="#app">/);
  assert.match(quick, /device_limit/);
  assert.match(js, /\$\('appQuickConnect'\)\.hidden=!isAndroid;/);
  assert.ok(js.indexOf("$('appQuickConnect').hidden=!isAndroid") > js.indexOf("if(!signedIn)"), 'only after sign-in');
});

test('when the app does not open, the page says so: not installed (fallback) or install/paste hint (timeout)', async () => {
  const { readFile } = await import('node:fs/promises');
  const js = await readFile(new URL('../my/sms/app.js', import.meta.url), 'utf8');
  assert.match(js, /encodeURIComponent\('https:\/\/ekodi\.kr\/my\/sms\/\?app=missing#app'\)/);
  assert.match(js, /if\(appMissingFromUrl\(location\.href\)\)\{status\('appQuickStatus',APP_MISSING,'err'\)/);
  assert.match(js, /setTimeout\(\(\)=>\{if\(!appLeftPage&&document\.visibilityState==='visible'\)status\('appQuickStatus',APP_NOT_OPENED,'err'\)\},2500\)/);
  assert.match(js, /복사한 주소 붙여넣기/);
  assert.match(js, /\$\('appOpenLink'\)\.addEventListener\('click'/);
});

test('install help covers Samsung Auto Blocker (보안 위험 자동 차단) and says to turn it back on', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../my/sms/index.html', import.meta.url), 'utf8');
  assert.match(html, /보안 위험 자동 차단<\/strong>을 잠시 끄고 설치한 뒤, 설치가 끝나면 다시 켜세요/);
});

test('page leads with the Play Store automation route and warns that the sideloaded app may be blocked (EFP)', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../my/sms/index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('<section id="easy"') > 0 && html.indexOf('<section id="easy"') < html.indexOf('<section id="app"'), 'easy route comes first');
  assert.match(html, /href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.arlosoft\.macrodroid" rel="noopener noreferrer"/);
  assert.match(html, /Google Play 프로텍트가 이 앱 설치를 막을 수 있습니다/);
  assert.doesNotMatch(html, /SMS Forwarder·IFTTT/);
});
