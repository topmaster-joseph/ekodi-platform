import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
import {CHRISTMAS_STUDIO_SRC} from '../christmas-261225-page.js';
import {renderLivePanel,CHRISTMAS_LIVE_STUDIO_URL} from '../christmas-2026-live-panel.js';
const catalog={activities:[{activity_key:'261225-christmas-worship',title:'성탄기념예배',starts_at:'2099-12-25T02:00:00Z',registration_open:true}]};
test('Christmas page has one live tab and an embedded EKODI Live viewer on church and mission, ko and en',()=>{
 for(const site of ['mission','church'])for(const lang of ['ko','en']){
  const html=renderMissionChristmas2026(catalog,{lang,site});
  assert.equal(html.split('data-christmas-tab="live"').length,2);
  assert.equal(html.split('id="live" data-christmas-panel').length,2);
  assert.match(html,/<iframe src="\/live\/church\/\?mode=viewer&amp;embed=church-online"[^>]*loading="lazy"/);
  assert.match(html,/href="#live"/);
  assert.ok(html.indexOf('data-christmas-tab="event-guide"')<html.indexOf('data-christmas-tab="live"'));
 }
});
test('studio shortcut is admin-gated and titled for the Christmas broadcast',()=>{
 const html=renderLivePanel(false);
 assert.match(html,/class="button secondary christmas-live-studio" data-christmas-order-admin hidden href="\/ekodichurch\/christmas\/261225\/presenter\/\?live=1"/);
 assert.equal(new URLSearchParams(CHRISTMAS_STUDIO_SRC.split('?')[1]).get('title'),'2026 성탄축하예배 및 행사');assert.equal(CHRISTMAS_LIVE_STUDIO_URL,'/ekodichurch/christmas/261225/presenter/?live=1');
});
test('client opens live tab by default on 2026-12-25 KST and offers link sharing',()=>{
 const js=readFileSync(new URL('../space/ekodimission-christmas-2026.js',import.meta.url),'utf8');
 assert.match(js,/timeZone:'Asia\/Seoul'.*==='2026-12-25'/);assert.match(js,/data-christmas-live-share/);
});

test('a link to an order sheet (#order-worship) opens the panel that holds it and scrolls to it', () => {
 const js=readFileSync(new URL('../space/ekodimission-christmas-2026.js',import.meta.url),'utf8');
 assert.match(js,/const owner=el&&el\.closest\('\[data-christmas-panel\]'\);return owner&&owner\.id\?owner\.id:h;/);
 assert.match(js,/toInner\(\);/);
});
