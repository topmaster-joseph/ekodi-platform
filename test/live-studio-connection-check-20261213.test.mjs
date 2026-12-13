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
  assert.match(live, /renderExternalDestinations\(data\.channels\|\|\[\]\);renderConnectionCheck\(data\)/);
  for (const step of ['계정 연결', '실시간 지원', '실시간 권한', '송출 엔진']) assert.ok(live.includes(`'${step}'`), step);
  assert.match(live, /error\.status===401\|\|error\.status===403\)&&\$\('connectionCheck'\)\)\$\('connectionCheck'\)\.hidden=true/);
  assert.match(live, /https:\/\/ekodi\.kr\/admin\/\?route=marketing-channels/);
  assert.match(live, /if\(params\.get\('mode'\)==='studio'\)\{[^}]*if\(token\(\)\)void loadExternalDestinations\(\);prepareStudio\(\);\}/, 'loads before the camera starts');
  const realtime = await read('realtime-control.js');
  assert.match(realtime, /tenantAdminAccess\(request,env,config\.apiTenant\);if\(!access\.allowed\)return json\(request,env,\{ok:false,error:'tenant_host_permission_required'\},403\)/, 'server keeps the catalog admin-only');
});
