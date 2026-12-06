import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {composeCardStudio} from '../scripts/compose-print-card-studio.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('integrated card editor has one set of IDs, common product links and native order form',()=>{
 const html=composeCardStudio(read('print-studio/index.html'),read('business-card-studio/index.html'));
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,new Set(ids).size);
 for(const id of ['products','frontPreview','backPreview','approve','request','quantity','orderPanel','printOrderForm','printOrderList'])assert.ok(ids.includes(id),id);
 for(const card of ['bbq','pizza','combo','church','cgma','cgmajk'])assert.ok(html.includes('data-card="'+card+'"'));
 assert.match(html,/data-integrated-card-studio/);
 assert.doesNotMatch(html,/href="\/ekodibiz\/cards\/"|<iframe| style="/);
 assert.match(html,/\/print\/cards\/cards\.js/);
 assert.match(read('business-card-studio/cards.js'),/EKODIPrintOrders\.open\(\{kind:'cards',format:'명함 양면 90×50 mm',quantity:Number/);
});
