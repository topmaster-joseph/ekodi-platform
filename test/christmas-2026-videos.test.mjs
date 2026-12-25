import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
import {renderVideos,christmasVideoCsp,christmasVideoUrl,CHRISTMAS_VIDEOS} from '../christmas-2026-videos.js';
const catalog={activities:[{activity_key:'261225-christmas-worship',title:'Worship',starts_at:'2099-12-25T02:00:00Z',registration_open:true}]};
test('videos are one tab on both sites and languages with an embed and a share link',()=>{
 for(const site of ['mission','church'])for(const lang of ['ko','en']){
  const html=renderMissionChristmas2026(catalog,{site,lang});
  assert.equal(html.split('data-christmas-tab="videos"').length,2);
  assert.equal(html.split('id="videos" data-christmas-panel').length,2);
  assert.ok(html.indexOf('data-christmas-tab="slideshow"')<html.indexOf('data-christmas-tab="videos"'));
  assert.ok(html.indexOf('data-christmas-tab="videos"')<html.indexOf('data-christmas-tab="messages"'));
  assert.match(html,/youtube-nocookie\.com\/embed\/pd_lfpyGcM0/);
  assert.match(html,/data-christmas-video-share="https:\/\/youtu\.be\/pd_lfpyGcM0"/);
 }
});
test('the player sends a referrer, which YouTube embeds require under the site no-referrer policy',()=>{
 assert.match(renderVideos(),/referrerpolicy="strict-origin-when-cross-origin"/);
});
test('CSP allows only the YouTube no-cookie player and keeps same-origin frames (live tab)',async()=>{
 const csp=christmasVideoCsp("default-src 'self'; frame-ancestors 'none'; object-src 'none'; upgrade-insecure-requests");
 assert.match(csp,/object-src 'none'; frame-src 'self' https:\/\/www\.youtube-nocookie\.com; upgrade/);
 assert.equal(christmasVideoCsp(csp),csp);assert.equal(christmasVideoCsp(''),'');
 const worker=await readFile(new URL('../space-worker.js',import.meta.url),'utf8');
 assert.match(worker,/shared\.headers\.set\('content-security-policy',christmasVideoCsp\(/);
});
test('Shorts appear only once one is listed, with their own share link',()=>{
 assert.ok(CHRISTMAS_VIDEOS.every(v=>/^[A-Za-z0-9_-]{11}$/.test(v.id)&&v.ko&&v.en));
 assert.ok(!renderVideos(false,CHRISTMAS_VIDEOS.filter(v=>v.kind!=='short')).includes('is-shorts'));
 const s={id:'abcdefghijk',kind:'short',ko:'a',en:'b'};
 assert.equal(christmasVideoUrl(s),'https://www.youtube.com/shorts/abcdefghijk');
 assert.match(renderVideos(false,[s]),/is-shorts/);
});
