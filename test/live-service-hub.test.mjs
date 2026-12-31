import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { liveServiceAdminPage, liveServicePage } from '../live-service-page.js';
import { realtimeTenantList } from '../realtime-tenant-registry.js';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const escapeRe=value=>String(value).replace(/[|\\{}()[\]^$+*?.-]/g,'\\$&');

test('Live hub lists the registered tenant Live surfaces on the canonical apex path',async()=>{
  const response=liveServicePage();
  assert.equal(response.status,200);
  assert.equal(response.headers.get('x-ekodi-route'),'live-service-hub');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  const html=await response.text();
  assert.match(html,/EKODI Live/);
  assert.match(html,/라이브 서비스 사이트/);
  assert.match(html,/href="\/live\/admin"/);
  for(const tenant of realtimeTenantList()){
    assert.match(html,new RegExp(escapeRe(tenant.apiTenant==='ekodichurch'?'/live/church/':tenant.path)),tenant.id);
    assert.match(html,new RegExp(escapeRe(tenant.name)),tenant.id);
  }
  assert.doesNotMatch(html,/https:\/\/live\.ekodi\.kr/);
});

test('Live admin preserves its own central-auth return target and exposes per-site admin menus',async()=>{
  const response=liveServiceAdminPage();
  assert.equal(response.status,200);
  assert.equal(response.headers.get('x-ekodi-route'),'live-service-admin');
  assert.equal(response.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
  const html=await response.text();
  assert.match(html,/EKODI Live 관리자/);
  assert.match(html,/return_to=https%3A%2F%2Fekodi.kr%2Flive%2Fadmin/);
  assert.match(html,/공개 여부 · 방송관리 · 하위관리자 메뉴/);
  for(const tenant of realtimeTenantList()){
    const liveAdmin=(tenant.apiTenant==='ekodichurch'?'/live/church/':tenant.path).replace(/\/$/,'')+'/admin';
    const siteAdmin=tenant.home.replace(/\/$/,'')+'/admin';
    assert.match(html,new RegExp(escapeRe(liveAdmin)),tenant.id);
    assert.match(html,new RegExp(escapeRe(siteAdmin)),tenant.id);
  }
  assert.doesNotMatch(html,/source=live\.ekodi\.kr/);
});

test('central admin auth explicitly accepts /live/admin as a safe apex return',async()=>{
  const source=await read('auth-site/admin-auth.js');
  assert.match(source,/u\.pathname==='\/live\/admin'/);
  assert.match(source,/u\.pathname\.startsWith\('\/live\/admin\/'\)/);
});

test('Control API derives Live visibility records from the shared realtime tenant registry',async()=>{
  const [api,runtime]=await Promise.all([read('api-worker.js'),read('site-publication-runtime.js')]);
  assert.match(api,/listSitePublicationSettings/);
  assert.match(runtime,/realtimeTenantList/);
  assert.match(runtime,/realtimeLiveSites/);
  assert.match(runtime,/defaultPublicStatus:'public'/);
  assert.match(runtime,/defaultMaintenanceTitle:'라이브 서비스 준비 중입니다'/);
});

test('service manifest advertises canonical apex Live as an active public surface',async()=>{
  const manifest=await read('ekodi-service-manifest.js');
  assert.match(manifest,/id:'live'.*url:'https:\/\/ekodi\.kr\/live'.*defaultSurface:'public'.*state:'live'/);
  assert.doesNotMatch(manifest,/id:'live'.*url:'https:\/\/live\.ekodi\.kr\//);
});


test('Live special handler preserves the platform slash-parity contract',async()=>{
  const source=await read('platform-router-entry-worker.js');
  assert.ok(source.includes("if(url.pathname==='/live'){const target=new URL(request.url);target.pathname='/live/'"));
  assert.ok(source.includes("status:308"));
  assert.ok(source.includes("x-ekodi-route':'live-canonical-slash'"));
  assert.ok(source.includes("if(url.pathname==='/live/')return liveShell(liveServicePage({lang:url.searchParams.get('lang')==='zh'?'zh':'ko'}));"));
  assert.ok(source.includes("if(url.pathname==='/wechat/')return liveShell(liveServicePage({lang:'zh'}));"));
  assert.ok(source.includes("x-ekodi-route':'wechat-canonical-slash'"));
});

test('EKODI broadcast platform hub: live status, meeting entrance per site, and a Chinese/WeChat mode', async () => {
  const ko = await liveServicePage().text();
  for (const tenant of realtimeTenantList()) assert.match(ko, new RegExp(`data-live-tenant="${escapeRe(tenant.apiTenant)}"`), tenant.id);
  assert.match(ko, /href="\/meet\/church\/"/);
  assert.match(ko, /\/api\/realtime\/live\?tenant=/);
  assert.match(ko, /href="\/wechat\/"/);
  const zhResponse = liveServicePage({ lang: 'zh' });
  assert.equal(zhResponse.headers.get('x-ekodi-route'), 'live-service-hub-zh');
  const zh = await zhResponse.text();
  assert.match(zh, /<html lang="zh-CN">/);
  assert.match(zh, /在浏览器中打开/);
  assert.match(zh, /每周日 10:00/, 'Beijing time is one hour behind KST');
  assert.match(zh, /<link rel="canonical" href="https:\/\/ekodi\.kr\/wechat\/">/);
});

test('라이브 안내는 위챗 채널 시청을 권하지 않고 전달에 주의하도록 알린다', async () => {
  const ko = await liveServicePage().text(), zh = await liveServicePage({ lang: 'zh' }).text();
  for (const html of [ko, zh]) assert.doesNotMatch(html, /视频号/);
  assert.match(ko, /예배 링크를 위챗으로 전달하지 마세요/);
  assert.match(zh, /不要通过微信转发礼拜链接/);
});
