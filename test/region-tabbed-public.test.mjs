import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {regionTabsClientScript,regionTabsScriptResponse} from '../region-tabs-ui.js';
import {localRegionBySlug} from '../local-region-registry.js';
import {localRegionPublicPage} from '../local-region-page.js';
import {regionalCommerceProgramById} from '../regional-commerce-program-registry.js';
import {regionalCommerceProgramPublicPage} from '../regional-commerce-program-page.js';

const region=localRegionBySlug('cheonggye');

function simulateTabs(html,prefix,initialHash='',expectedCount=4){
  const buttons=[...html.matchAll(new RegExp('id="('+prefix+'-tab-[^"]+)" aria-controls="([^"]+)"','g'))];
  assert.equal(buttons.length,expectedCount,'expected accessible selectable information tabs');
  const panelById=new Map(buttons.map(([,id,panelId])=>[panelId,{hidden:false}]));
  const tabs=buttons.map(([,id,panelId])=>{
    const attrs={'aria-controls':panelId};
    return {id,attrs,handlers:{},tabIndex:0,focused:false,
      getAttribute(name){return this.attrs[name]},
      setAttribute(name,value){this.attrs[name]=value},
      addEventListener(name,fn){this.handlers[name]=fn},
      focus(){this.focused=true},
    };
  });
  const tablist={querySelectorAll(selector){assert.equal(selector,'[role="tab"]');return tabs}};
  const document={
    querySelectorAll(selector){if(selector==='[data-region-subtabs]')return [];assert.equal(selector,'[data-region-tablist]');return [tablist]},
    getElementById(id){return panelById.get(id)||null},
  };
  const window={
    location:{hash:initialHash},
    history:{replaceState(_state,_title,hash){window.location.hash=hash}},
    listeners:{},
    addEventListener(name,fn){this.listeners[name]=fn},
  };
  assert.match(html,/<script src="\/cgconnect\/region-tabs-ui\.js" defer><\/script>/);
  runInNewContext(regionTabsClientScript(),{document,window});
  return {tabs,panelById,window};
}

test('Cheonggye exposes each registered public module and no dangling homepage anchors',async()=>{
  const html=await localRegionPublicPage(region).text();
  for(const module of region.modules){
    const href=module.id==='commerce-pass'?'/cgpass':module.publicPath;
    assert.equal(html.includes('href="'+href+'"'),module.id!=='forest',href);
  }
  assert.doesNotMatch(html,/숲 프로젝트|국민의숲/);
  assert.ok(html.includes('href="/cgpass/sponsor"'));
  assert.ok(html.includes('href="/cgma"'));
  assert.ok(html.includes('href="/cgconnect/directory"'));
  assert.doesNotMatch(html,/href="#(?:proposal|commerce|events|jobs|neighborhood)"/);
  assert.doesNotMatch(html,/directory#campus/);
  assert.match(html,/max-width:680px/);
  assert.match(html,/max-width:390px/);
  assert.equal((html.match(/data-region-subnav/g)||[]).length,1);
  assert.match(html,/class="region-subnav__link"/);
});

test('CGPASS public tabs keep unlaunched benefits honest, and link to real regional pages',async()=>{
  const pass=regionalCommerceProgramById('cheonggye-pass');
  const html=await regionalCommerceProgramPublicPage(region,pass).text();
  for(const name of ['참여점포','쿠폰·할인','포인트','상품권','이용 안내'])assert.ok(html.includes(name));
  assert.match(html,/서비스 준비 중/);
  assert.match(html,/href="\/cgconnect\/commerce"/);
  assert.match(html,/href="\/cgconnect"/);
  assert.match(html,/href="\/cgma"/);
  assert.doesNotMatch(html,/\/cgconnect\/admin/);
  assert.doesNotMatch(html,/결제하기|포인트 사용하기|쿠폰 발급하기/);
  const {tabs,panelById}=simulateTabs(html,'pass','#pass-tab-guide',5);
  assert.equal(tabs[4].attrs['aria-selected'],'true');
  assert.equal(panelById.get('pass-panel-guide').hidden,false);
  assert.equal(panelById.get('pass-panel-stores').hidden,true);
});

test('regional tabs script is served as same-origin JavaScript for CSP compatibility',async()=>{
  const response=regionTabsScriptResponse();
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-type'),/text\/javascript/);
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  assert.match(await response.text(),/ArrowRight/);
});

test('Cheonggye website shortcuts: one row of fine topic tabs listing site names and addresses (2027-01-01 2차)',async()=>{
  const html=await localRegionPublicPage(region).text();
  assert.match(html,/<h2>웹사이트 바로가기<\/h2>/);
  assert.doesNotMatch(html,/서비스 바로가기|data-region-tablist|class="region-tab"/);
  assert.equal((html.match(/data-region-subtabs/g)||[]).length,1);
  for(const label of ['군청·행정','전남·목포','대학','입학·장학·배움','문화·관광','교통','소상공인','창업·지원사업','일자리','청계잇다 서비스'])
    assert.ok(html.includes('>'+label+' <span>'),label);
  for(const href of ['https://www.muan.go.kr/','https://www.mokpo.ac.kr/','https://tour.muan.go.kr/tour/','https://www.airport.co.kr/muan/main.do','https://www.work24.go.kr/','/cgma','/cgmurrc','/village'])
    assert.ok(html.includes('href="'+href+'"'),href);
  assert.match(html,/href="https:\/\/www\.muan\.go\.kr\/" target="_blank" rel="noopener"[^>]*><b>무안군청<\/b><small>↗ www\.muan\.go\.kr<\/small>/);
  assert.match(html,/<small>↗ www\.muan\.go\.kr\/www\/openmuan<\/small>/);
  assert.match(html,/<b>청계면상인회<\/b><small>ekodi\.kr\/cgma<\/small>/);
  assert.match(html,/data-pane="site-gov">/);
  assert.match(html,/data-pane="site-univ" hidden>/);
  assert.doesNotMatch(html,/국민의숲|\/cheonggye\/forest/);
});

test('Cheonggye footer keeps only the EKODIBIZ mark and drops unrelated notices (2027-01-01)',async()=>{
  const html=await localRegionPublicPage(region).text();
  const footer=html.slice(html.indexOf('<footer class="ekodi-user-ui-footer"'));
  assert.match(footer,/<strong class="ekodi-user-ui-footer__brand">EKODIBIZ<\/strong>/);
  assert.match(footer,/© 2027 EKODIBIZ\. All rights reserved\./);
  assert.doesNotMatch(footer,/>EKODI<|EKODI ·|독립 사업자|환불정책/);
  for(const keep of ['213-13-01959','개인정보처리방침','이용약관','ekodibiz@gmail.com'])assert.ok(footer.includes(keep),keep);
});
