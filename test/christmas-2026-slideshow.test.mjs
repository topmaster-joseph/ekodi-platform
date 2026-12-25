import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
import {slideshowPhotos} from '../christmas-2026-slideshow.js';
import {PREP_PHOTOS} from '../christmas-2026-prep-photos.js';
const catalog={activities:[{activity_key:'261225-christmas-worship',title:'Worship',starts_at:'2099-12-25T02:00:00Z',registration_open:true}]};
test('slideshow is its own tab beside 관련사진 on both sites and languages',()=>{
 for(const site of ['mission','church'])for(const lang of ['ko','en']){
  const html=renderMissionChristmas2026(catalog,{site,lang});
  assert.equal(html.split('data-christmas-tab="slideshow"').length,2);
  assert.equal(html.split('id="slideshow" data-christmas-panel').length,2);
  assert.ok(html.indexOf('data-christmas-tab="photos"')<html.indexOf('data-christmas-tab="slideshow"'));
  assert.ok(html.indexOf('data-christmas-tab="slideshow"')<html.indexOf('data-christmas-tab="messages"'));
 }
});
test('every related photo joins the slideshow exactly once',()=>{
 const files=slideshowPhotos().map(p=>p.src.split('/').pop());
 assert.deepEqual([...files].sort(),PREP_PHOTOS.map(p=>p[0]).sort());
 assert.ok(slideshowPhotos(true).every(p=>p.src&&p.alt&&p.step&&p.line));
});
test('slideshow loops, skips failures, keeps the screen awake and stops when its tab closes',async()=>{
 const js=await readFile(new URL('../space/ekodimission-christmas-2026.js',import.meta.url),'utf8');
 const part=js.slice(js.indexOf('// CHRISTMAS-SLIDESHOW-001'));
 for(const token of ['wakeLock','requestFullscreen','img.onerror','!panel.hidden','%photos.length'])assert.ok(part.includes(token),token);
});
