import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {renderOrderSheets} from '../christmas-2026-order-sheets.js';
import {ORDER_WORD,renderOrderWord} from '../christmas-2026-order-word.js';
test('worship order sheet carries Scripture (개역한글), and hymns only (message moved to the admin tab 2026-12-22); meal sheet has neither',()=>{
 const html=renderOrderSheets(false);
 const worship=html.slice(html.indexOf('id="order-worship"'),html.indexOf('id="order-meal"'));
 assert.match(worship,/class="christmas-order-word"/);
 assert.match(worship,/이사야 9:2, 6/);assert.match(worship,/누가복음 2:8–14/);
 assert.match(worship,/구주가 나셨으니 곧 그리스도 주시니라/);
 assert.match(worship,/새찬송가 115장/);assert.doesNotMatch(worship,/오늘의 시대 앞에서|묵상 질문|이번 주 실천|christmas-order-thesis/);assert.equal(ORDER_WORD['order-worship'].message,undefined);
 assert.doesNotMatch(html.slice(html.indexOf('id="order-meal"')),/christmas-order-word/);
 assert.equal(renderOrderWord('order-meal'),'');
});
test('hymn lyrics are not reproduced (새찬송가 Korean texts are copyrighted)',()=>{
 const w=ORDER_WORD['order-worship'];
 assert.equal(w.hymns.length,3);
 assert.doesNotMatch(renderOrderWord('order-worship'),/만 백성 맞으라|거룩한 밤 별빛이/);
});
test('printing the worship sheet fills two A4 pages: order, then Scripture and hymns (owner 2026-12-23)',()=>{
 const css=readFileSync(new URL('../space/christmas-2026-campaign.css',import.meta.url),'utf8');
 assert.match(css,/html\[data-christmas-print="order-worship"\] \.christmas-order-front\{break-after:page\}/);
});
test('2026-12-23: printed sheets fill the page — worship two A4 pages and meal one, choice survives phone preview re-renders',()=>{
 const css=readFileSync(new URL('../space/christmas-2026-campaign.css',import.meta.url),'utf8');
 assert.match(css,/--sheet-h:calc\(100vh - 2mm\)/);
 assert.match(css,/\.christmas-order-front\{[^}]*min-height:var\(--sheet-h\)/);assert.match(css,/\.christmas-order-word\{[^}]*min-height:var\(--sheet-h\)/);
 const html=renderOrderSheets(false);
 assert.equal(html.split('<div class="christmas-order-front">').length,3);
 assert.match(html,/christmas-order-foot">[^<]*<\/p><\/div><section class="christmas-order-word"/);
 const js=readFileSync(new URL('../space/ekodimission-christmas-2026.js',import.meta.url),'utf8');
 const handler=js.slice(js.indexOf('const p=e.target.closest(\'[data-christmas-print]\')'),js.indexOf('data-christmas-live-open'));
 assert.doesNotMatch(handler,/afterprint/);assert.match(handler,/pointerdown/);
});
