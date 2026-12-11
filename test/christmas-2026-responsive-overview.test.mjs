import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderChristmasCampaign,CHRISTMAS_CAMPAIGN_CSS} from '../christmas-2026-campaign.js';
const css=readFileSync(new URL('../space/christmas-2026-campaign.css',import.meta.url),'utf8');
test('shared Christmas campaign uses a one-column mobile overview with separate full-width text and image tracks',()=>{
 assert.match(css,/@media\(max-width:760px\)\{\s*\.christmas-campaign \.christmas-campaign-overview\{grid-template-columns:minmax\(0,1fr\)/);
 assert.match(css,/grid-template-columns:clamp\(76px,24vw,112px\) minmax\(0,1fr\)/);
 assert.match(css,/grid-column:2;grid-row:1;display:flex;flex-direction:column/);
 assert.match(css,/writing-mode:horizontal-tb/);
 assert.match(CHRISTMAS_CAMPAIGN_CSS,/\?v=12$/);
 for(const site of ['church','mission']) for(const english of [false,true]){
  const html=renderChristmasCampaign(english,{site});
  assert.equal((html.match(/data-campaign-activity=/g)||[]).length,3);
  assert.ok(html.indexOf('data-campaign-activity="mascot"')<html.indexOf('data-campaign-activity="worship"'));
  assert.ok(html.indexOf('data-campaign-activity="worship"')<html.indexOf('data-campaign-activity="table"'));
  assert.match(html,/href="#apply"/);
 }
});
