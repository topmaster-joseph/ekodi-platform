import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../community-worker.js';
import {VILLAGES,TYPES,filterVillages,draftText} from '../community/villages/app.js';
globalThis.HTMLRewriter ??= class {on(){return this} transform(r){return r}};
test('village search finds Dorim3 and handles no match',()=>{assert.equal(VILLAGES.length,1);assert.equal(VILLAGES[0].slug,'dorim3');assert.equal(filterVillages('무안 도림3리')[0].id,'baengnyeondong');assert.equal(filterVillages('전라남도 청계').length,1);assert.equal(filterVillages('없는마을').length,0)});
test('draft is local and marked as a draft, all four types',()=>{for(const kind of Object.keys(TYPES)){const result=draftText(kind,{village:'우리마을',title:'주민 협력',date:'2026-12-26',fields:['첫 내용']});assert.match(result,/\[초안\] /);assert.match(result,/2026-12-26/);assert.match(result,/첫 내용/)}assert.throws(()=>draftText('other',{}),/invalid_draft/)});
test('markup exposes 12 navigation panels, no pilot or approval wording and actual links',()=>{const html=fs.readFileSync(new URL('../community/villages/dorim3/index.html',import.meta.url),'utf8');assert.equal((html.match(/data-tab="/g)||[]).length,12);assert.equal((html.match(/data-panel/g)||[]).length,12);assert.doesNotMatch(html,/미승인|시범|비공식|공식 (?:운영|홈페이지|공지|접수)/);assert.match(html,/href="\/stats"/);assert.doesNotMatch(html,/id="toolkit"|id="cooperation"/);assert.doesNotMatch(html,/2026-12-26|반해경|010-/)});
test('canonical community village route and assets, no fallback for unknown route or writes',async()=>{const seen=[];const env={ASSETS:{fetch:async req=>{const u=new URL(req.url);seen.push(u.pathname);return new Response(u.pathname==='/villages/'?'<html><head></head><body>마을공동체</body></html>':'asset',{headers:{'content-type':u.pathname==='/villages/'?'text/html':'application/javascript'}})}}};for(const path of ['/community/villages','/community/villages/','/villages/']){const r=await worker.fetch(new Request('https://ekodi.kr'+path),env);assert.equal(r.status,200);assert.equal(seen.at(-1),'/villages/')}for(const asset of ['app.js','styles.css']){const r=await worker.fetch(new Request('https://ekodi.kr/community/villages/'+asset),env);assert.equal(r.status,200);assert.equal(seen.at(-1),'/villages/'+asset)}assert.equal((await worker.fetch(new Request('https://ekodi.kr/community/villages/unknown'),env)).status,404);assert.equal((await worker.fetch(new Request('https://ekodi.kr/community/villages',{method:'POST'}),env)).status,405)});

test('village history returns to overview, keyboard moves across resident menus',async()=>{
 const listeners={}, clicks=[];
 const links=['overview','schedule'].map(tab=>({dataset:{tab},setAttribute(){},removeAttribute(){},addEventListener(k,f){this[k+'Handler']=f},focus(){},click(){clicks.push(tab);this.clickHandler({preventDefault(){}})}}));
 const panels=links.map(a=>({id:a.dataset.tab}));
 const doc={getElementById:()=>null,querySelector:()=>null,querySelectorAll:s=>s.includes('data-tab')?links:s.includes('data-panel')?panels:[]};
 const globals={document:doc,location:{hash:'#schedule',search:'',pathname:'/village/dorim3'},window:{addEventListener:(k,f)=>listeners[k]=f},history:{pushState(){}}};
 const previous=Object.getOwnPropertyDescriptors(globalThis);
 try{
   Object.assign(globalThis,globals);
   await import('../community/villages/app.js?test=navigation');
   assert.deepEqual(panels.map(p=>p.hidden),[true,false]);
   location.hash='';listeners.hashchange();
   assert.deepEqual(panels.map(p=>p.hidden),[false,true]);
   links[0].keydownHandler({key:'ArrowLeft',preventDefault(){}});
   assert.deepEqual(clicks,['schedule']);
   assert.deepEqual(panels.map(p=>p.hidden),[true,false]);
 }finally{for(const k of Object.keys(globals))if(previous[k])Object.defineProperty(globalThis,k,previous[k]);else delete globalThis[k]}
});
