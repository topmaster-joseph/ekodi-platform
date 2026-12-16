import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isCheckinPath, routeCheckin, CHECKIN_SITES, CHECKIN_APP_JS, CHECKIN_MANAGE_JS } from '../checkin-route.js';
import { PLATFORM_ROUTE_REGISTRY } from '../platform-route-registry.js';

const req=(p,method='GET')=>new Request('https://ekodi.kr'+p,{method});

test('shared /checkin surface is registered and wired into the apex router',()=>{
  assert.ok(PLATFORM_ROUTE_REGISTRY.platformServices.includes('checkin'));
  const entry=fs.readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  assert.match(entry,/import \{ isCheckinPath, routeCheckin \} from '\.\/checkin-route\.js'/);
  assert.match(entry,/isCheckinPath\(url\.pathname\)\)return routeCheckin\(request\)/);
  assert.ok(isCheckinPath('/checkin')&&isCheckinPath('/checkin/manage'));
  assert.equal(isCheckinPath('/checkinx'),false);
});

test('church and mission are the first rostered sites, mapped to Presence tenants',()=>{
  assert.equal(CHECKIN_SITES.church.tenant,'ekodi-church');
  assert.equal(CHECKIN_SITES.mission.tenant,'ekodimission');
  const edge=fs.readFileSync(new URL('../supabase/functions/presence-attendance-api/index.ts',import.meta.url),'utf8');
  for(const site of Object.values(CHECKIN_SITES))assert.ok(edge.includes(`'${site.tenant}'`),site.tenant);
});

test('member and staff pages are private, strict-CSP and noindex',async()=>{
  for(const p of ['/checkin?site=church&s=x&k=y','/checkin/manage?site=mission']){
    const res=await routeCheckin(req(p));
    assert.equal(res.status,200);
    const csp=res.headers.get('content-security-policy');
    assert.match(csp,/script-src 'self';/);
    assert.match(csp,/connect-src 'self' https:\/\/renzehysxirjilvdxacv\.supabase\.co/);
    assert.match(csp,p.startsWith('/checkin/manage')?/frame-ancestors 'self'/:/frame-ancestors 'none'/,'only the manager console may be framed, and only by ekodi.kr itself (최고관리자 참여관리)');
    assert.equal(res.headers.get('cache-control'),'no-store');
    assert.match(res.headers.get('x-robots-tag'),/noindex/);
    const html=await res.text();
    assert.match(html,/noindex,nofollow,noarchive/);
    assert.doesNotMatch(html,/<script>(?!<\/script>)/,'no inline script');
    assert.doesNotMatch(html,/service_role|SERVICE_ROLE/);
  }
  assert.equal((await routeCheckin(req('/checkin','POST'))).status,405);
  assert.equal((await routeCheckin(req('/checkin/unknown'))).status,302);
  const head=await routeCheckin(req('/checkin','HEAD'));assert.equal(head.status,200);assert.equal(await head.text(),'');
});

test('assets are served and parse as modules',async()=>{
  for(const [p,type] of [['/checkin/app.js','javascript'],['/checkin/manage.js','javascript'],['/checkin/common.js','javascript'],['/checkin/app.css','css']]){
    const res=await routeCheckin(req(p));assert.equal(res.status,200);assert.match(res.headers.get('content-type'),new RegExp(type));
    if(type==='javascript'){const src=await res.text();assert.doesNotThrow(()=>new Function(src.replace(/^import [^;]+;/m,'').replace(/^export /gm,'')),p)}
  }
});

test('member flow: signed-in auto check-in, login returns to the scanned page, result states explained',()=>{
  assert.match(CHECKIN_APP_JS,/action:'qr_check_in'/);
  for(const r of ['already','pending','rejected'])assert.ok(CHECKIN_APP_JS.includes(`'${r}'`),r);
  assert.match(CHECKIN_APP_JS,/관리자가 승인하면 내 출석 현황에 반영됩니다/);
  assert.match(CHECKIN_APP_JS,/'&open=1'/,'주보 QR without a session asks which meeting is open now');
  assert.match(CHECKIN_APP_JS,/token:tokenValue\|\|null/);
  for(const e of ['qr_invalid','qr_session_not_open','qr_outside_window','identity_required'])assert.ok(CHECKIN_APP_JS.includes(e),e);
  const common=(async()=>await (await routeCheckin(req('/checkin/common.js'))).text())();
  return common.then(src=>{
    assert.match(src,/auth\/\?site=portal&direct=1&return_to='\+encodeURIComponent\(location\.href\.split\('#'\)\[0\]\)/);
    assert.match(src,/history\.replaceState/,'one-time handoff token removed from the address');
    assert.doesNotMatch(src,/service_role/);
  });
});

test('staff console opens meetings, shows/rotates QR and never builds markup from unescaped names',async()=>{
  assert.match(CHECKIN_MANAGE_JS,/action:'open_session',request_id:crypto\.randomUUID\(\)/);
  assert.match(CHECKIN_MANAGE_JS,/action:'rotate_qr'/);
  assert.match(CHECKIN_MANAGE_JS,/&qr=1&session_id=/);
  assert.match(CHECKIN_MANAGE_JS,/\/my\/vendor\/qrcode\.min\.js/);
  assert.match(await (await routeCheckin(req('/checkin/app.css'))).text(),/\[hidden\]\{display:none!important\}/);
  assert.match(CHECKIN_MANAGE_JS,/confirm\('현장 QR을 새로 만들면/);
  assert.match(CHECKIN_MANAGE_JS,/String\(x\.name\|\|''\)\.replace\(\/\[<>&"\]\/g,''\)/);
  assert.match(CHECKIN_MANAGE_JS,/action:'qr_review'/);
  assert.match(CHECKIN_MANAGE_JS,/info\.textContent=/,'request names rendered as text, not markup');
});

test('portal login may return to /checkin only on ekodi.kr',()=>{
  const client=fs.readFileSync(new URL('../auth-site/client-auth.js',import.meta.url),'utf8');
  assert.match(client,/const checkinReturn=config\.kind==='portal'&&target\.origin==='https:\/\/ekodi\.kr'&&\(target\.pathname==='\/checkin'\|\|target\.pathname\.startsWith\('\/checkin\/'\)\)/);
  assert.match(client,/regionAdminReturn\|\|checkinReturn\|\|/);
  const auth=fs.readFileSync(new URL('../auth-site/auth.js',import.meta.url),'utf8');
  assert.match(auth,/target\.pathname==='\/checkin'\|\|target\.pathname\.startsWith\('\/checkin\/'\)/);
});

test('CGMA-EVENTS-LINK: the 상인회 shared check-in points to its own event check-in, other sites do not', async () => {
  const m = await import('../checkin-route.js');
  assert.equal(m.CHECKIN_SITES.cgma.events, '/cgma/checkin/');
  assert.equal(m.CHECKIN_SITES.cgma.eventsAdmin, '/cgma/checkin/admin/');
  assert.equal(m.CHECKIN_SITES.church.events, undefined);
  assert.match(m.checkinHtml(), /id="ckEvents" hidden/);
  assert.match(m.manageHtml(), /id="ckEvents" hidden/);
  assert.match(m.CHECKIN_APP_JS, /site&&site\.events\)\{\$\('ckEventsLink'\)\.href=site\.events/);
  assert.match(m.CHECKIN_MANAGE_JS, /site\.eventsAdmin\)\{\$\('ckEventsLink'\)\.href=site\.eventsAdmin/);
});
