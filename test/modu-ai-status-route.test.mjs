import test from 'node:test';
import assert from 'node:assert/strict';
import { isModuAiStatusPath, routeModuAiStatus, moduAiStatusHtml, MODU_AI_PROGRESS, MODU_AI_CSS } from '../modu-ai-status-route.js';
import { PLATFORM_ROUTE_REGISTRY } from '../platform-route-registry.js';
import { readFileSync } from 'node:fs';

const req=(path,method='GET')=>new Request('https://ekodi.kr'+path,{method});

test('only /modu-ai paths are claimed and the slug is registered',()=>{
  assert.equal(isModuAiStatusPath('/modu-ai'),true);
  assert.equal(isModuAiStatusPath('/modu-ai/app.css'),true);
  assert.equal(isModuAiStatusPath('/modu-aix'),false);
  assert.equal(isModuAiStatusPath('/admin'),false);
  assert.ok(PLATFORM_ROUTE_REGISTRY.platformServices.includes('modu-ai'));
  const router=readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  assert.match(router,/isModuAiStatusPath\(url\.pathname\)\)\{const moduAi=await routeModuAiStatus\(request\);return injectEkodiShell\(moduAi,'ekodi','public'\)/);
});

test('page renders progress, education, public services and data principles with strict CSP',async()=>{
  const res=await routeModuAiStatus(req('/modu-ai'));
  assert.equal(res.status,200);
  assert.match(res.headers.get('content-type'),/text\/html/);
  assert.match(res.headers.get('content-security-policy'),/script-src 'none'/);
  assert.equal(res.headers.get('x-ekodi-route'),'modu-ai-status');
  const html=await res.text();
  assert.match(html,/id="moduAiStatus"/);
  assert.match(html,/<link rel="canonical" href="https:\/\/ekodi\.kr\/modu-ai">/);
  assert.equal(MODU_AI_PROGRESS.length,6);
  for(const item of MODU_AI_PROGRESS)assert.ok(html.includes(item.title));
  assert.match(html,/2026-12-15/);
  assert.match(html,/함께 써보기/);
  assert.match(html,/준비 중 · 확인필요/);
  assert.match(html,/외부 전송 없음/);
  assert.doesNotMatch(html,/<script/i);
  const links=[...html.matchAll(/href="(https?:[^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(links.sort(),['https://ekodi.kr/modu-ai','https://ai4all.go.kr/page/service','https://all.adot.ai/','https://ai4all.kakao.com/','https://eeumcube.daum.net/','https://ai4all.go.kr/page/press/experience'].sort());
});

test('css asset, HEAD, redirects and method guard',async()=>{
  const css=await routeModuAiStatus(req('/modu-ai/app.css'));
  assert.match(css.headers.get('content-type'),/text\/css/);
  assert.equal(await css.text(),MODU_AI_CSS);
  const head=await routeModuAiStatus(req('/modu-ai','HEAD'));
  assert.equal(head.status,200);assert.equal(await head.text(),'');
  const other=await routeModuAiStatus(req('/modu-ai/unknown'));
  assert.equal(other.status,302);assert.equal(other.headers.get('location'),'https://ekodi.kr/modu-ai');
  assert.equal((await routeModuAiStatus(req('/modu-ai','POST'))).status,405);
  assert.equal(await routeModuAiStatus(req('/other')),null);
});

test('html escapes and stays text-only',()=>{
  const html=moduAiStatusHtml();
  assert.ok(!html.includes('<iframe'));
  assert.ok(!html.includes('onclick'));
});

test('practice is local and campaign expires at KST midnight',()=>{
  const before=moduAiStatusHtml(Date.parse('2026-12-30T14:59:59Z'));
  assert.doesNotMatch(before,/출시될 예정|접수 종료/);
  assert.match(moduAiStatusHtml(Date.parse('2026-12-30T15:00:00Z')),/접수 종료/);
  assert.equal(before.match(/<textarea/g).length,8);
  assert.match(before,/tel:15321000/);
  assert.doesNotMatch(before,/<form|<script|<iframe/);
});