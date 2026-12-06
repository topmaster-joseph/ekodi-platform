import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderChristmasCampaign, CHRISTMAS_CAMPAIGN_CSS} from '../christmas-2026-campaign.js';
const css=readFileSync(new URL('../space/christmas-2026-campaign.css',import.meta.url),'utf8');
test('phone overview stacks cards and date/time text independently of desktop layout',()=>{
  assert.match(css,/\.christmas-campaign \.christmas-campaign-overview\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  const mobile=css.slice(css.indexOf('@media(max-width:760px)'),css.indexOf('@media(max-width:390px)'));
  assert.match(mobile,/\.christmas-campaign \.christmas-campaign-overview\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(mobile,/grid-template-columns:clamp\(72px,24vw,104px\) minmax\(0,1fr\)/);
  assert.match(mobile,/\.christmas-campaign-card>div\{display:flex;flex-direction:column/);
  assert.match(mobile,/word-break:keep-all;overflow-wrap:break-word/);
  assert.equal(CHRISTMAS_CAMPAIGN_CSS,'/mission/assets/christmas-2026-campaign.css?v=4');
});
test('both languages and both campaign sites retain all three activity links',()=>{
  for(const site of ['mission','church'])for(const english of [false,true]){
    const html=renderChristmasCampaign(english,{site});
    for(const kind of ['mascot','worship','table'])assert.ok(html.includes('data-campaign-activity="'+kind+'"'));
    assert.ok(html.includes('#apply'));
  }
});
