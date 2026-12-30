import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('studio shows an admin-only 연결 설정 panel above the controls, hidden until the server authorises the catalog', async () => {
  const page = await read('tenant-live-page.js');
  const strip = page.indexOf('studio-status-strip');
  const panel = page.indexOf('id="connectionCheck"');
  assert.ok(strip > 0 && panel > strip, 'panel sits right under the device status strip');
  assert.match(page, /id="connectionCheck" class="connection-check"[^>]*hidden>/, 'hidden by default (non-admins never see it)');
  assert.ok(panel < page.indexOf('id="cameraButton"'), 'visible before the camera controls');
  assert.doesNotMatch(page.slice(panel - 40, panel), /<details/, 'not a studio tab: always visible at the top');
});

test('connection check renders per-channel steps from the admin-only catalog and hides on 401/403', async () => {
  const live = await read('tenant-live.js');
  assert.match(live, /renderExternalDestinations\(data\.channels\|\|\[\],Boolean\(data\.cloudRelay\)\);renderConnectionCheck\(data\)/);
  for (const step of ['계정 연결', '실시간 지원', '실시간 권한', '송출 엔진']) assert.ok(live.includes(`'${step}'`), step);
  assert.match(live, /error\.status===401\|\|error\.status===403\)&&\$\('connectionCheck'\)\)\$\('connectionCheck'\)\.hidden=true/);
  assert.doesNotMatch(live, /ekodi\.kr\/admin\//, 'never sends a site admin to the platform admin login');
  assert.match(live, /cfg\.channelAdmin/);
  assert.match(live, /if\(params\.get\('mode'\)==='studio'\)\{[^}]*if\(token\(\)\)void loadExternalDestinations\(\);prepareStudio\(\);\}/, 'loads before the camera starts');
  const realtime = await read('realtime-control.js');
  assert.match(realtime, /tenantAdminAccess\(request,env,config\.apiTenant\);if\(!access\.allowed\)return json\(request,env,\{ok:false,error:'tenant_host_permission_required'\},403\)/, 'server keeps the catalog admin-only');
});

test('접기 hides the panel body, and 채널 연결 관리 opens this site\'s own 사이트관리', async () => {
  const css = await read('tenant-live.css');
  const rule = css.indexOf('.connection-check-body[hidden]{display:none}');
  assert.ok(rule > 0, 'display:grid must not override [hidden]');
  const { tenantLivePage } = await import('../tenant-live-page.js');
  const { realtimeTenant } = await import('../realtime-tenant-registry.js');
  const page = async id => { const r = tenantLivePage(realtimeTenant(id)); return typeof r === 'string' ? r : r.text(); };
  assert.match(await page('mission'), /data-channel-admin="\/ekodimission\/my\/\?tab=site&amp;admin=publishing"/);
  assert.match(await page('church'), /data-channel-admin="\/ekodichurch\/my\/\?tab=site&amp;admin=publishing"/);
  assert.match(await page('mokdaehumun'), /data-channel-admin="\/mokdaehumun\/admin\/publishing"/);
  assert.match(await read('realtime-control.js'), /const connected=row\.status==='active';/);
});

test('without a distribution engine the panel never blames the channel and points to the working encoder path', async () => {
  const live = await read('tenant-live.js');
  const pick = name => live.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n(?:\\}\\n)?(?=function|//|const)`))[0];
  const steps = new Function(`${pick('engineMissing')};${pick('connectionSteps')};return connectionSteps`)();
  const channel = { provider: 'youtube', connected: true, liveConfigured: false, distributionReady: false };
  const pending = steps(channel);
  assert.ok(!pending.some(step => step[0] === '실시간 권한'));
  assert.match(pending.find(step => !step[1])[2], /채널은 정상입니다/);
  assert.ok(steps({ ...channel, distributionReady: true }).some(step => step[0] === '실시간 권한' && !step[1]));
  assert.match(live, /openEncoderSimulcast\(\)\{selectStudioTab\('송출'\)/);
});
