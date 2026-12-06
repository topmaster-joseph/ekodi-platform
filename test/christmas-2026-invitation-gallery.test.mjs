import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {INVITATION_VERSES,INVITATION_COUNT,INVITATION_REGISTRATION_URL,invitationVerseLayout,invitationImagePath,renderInvitationImage,renderInvitationGallery,invitationImageResponse} from '../christmas-2026-invitation-gallery.js';
import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
const catalog={guest_registration_ready:true,activities:[{activity_key:'261225-christmas-worship',title:'Worship',venue:'에코디교회',starts_at:'2099-12-25T02:00:00Z',registration_open:true},{activity_key:'261225-christmas-open-table',title:'Table',venue:'비비큐 무안청계점(예정)',starts_at:'2099-12-25T06:00:00Z',registration_open:true},{activity_key:'261218-christmas-outreach-am',title:'Outreach',starts_at:'2099-12-18T01:00:00Z',registration_open:true}]};
test('500 unique Scripture references and complete invitation images in print order',()=>{
 assert.equal(INVITATION_COUNT,500);
 assert.equal(new Set(INVITATION_VERSES.map(v=>v[0])).size,500);
 assert.equal(INVITATION_VERSES[0][0],'요한복음 13:34');assert.equal(INVITATION_VERSES[499][0],'누가복음 1:51');
 for(let i=1;i<=500;i++){
  const [ref,verse]=INVITATION_VERSES[i-1],layout=invitationVerseLayout(verse);
  assert.equal(layout.lines.join(' '),verse.replace(/\s+/g,' '));
  assert.ok(layout.lines.length*layout.size*1.15<=210);
  const svg=renderInvitationImage(i);
  assert.ok(svg.includes('viewBox="0 0 900 1400"'));
  assert.ok(svg.includes(ref));assert.ok(svg.includes(INVITATION_REGISTRATION_URL));
  assert.match(svg,/성탄축하예배/);assert.match(svg,/15:00–17:00/);assert.match(svg,/비비큐 무안청계점\(예정\)/);
  assert.doesNotMatch(svg,/<script|foreignObject|onload=/);
 }
});
test('one bounded first-party SVG per request, with safe cache and no executable content',async()=>{
 for(const n of [1,250,500]){
  const url='https://ekodi.kr'+invitationImagePath(n),r=invitationImageResponse(new Request(url));
  assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/^image\/svg\+xml/);
  assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.match(r.headers.get('content-security-policy'),/script-src 'none'/);
  assert.equal(r.headers.get('x-ekodi-christmas-invitation'),String(n).padStart(3,'0'));
  assert.equal(await r.text(),renderInvitationImage(n));
  const h=invitationImageResponse(new Request(url,{method:'HEAD'}));assert.equal(h.status,200);assert.equal(await h.text(),'');
  assert.equal(invitationImageResponse(new Request(url,{method:'POST'})).status,405);
 }
 for(const n of [0,501,999])assert.equal(invitationImageResponse(new Request('https://ekodi.kr/mission/assets/christmas-2026-invitations/'+String(n).padStart(3,'0')+'.svg')).status,404);
 assert.equal(invitationImagePath(501),null);assert.equal(invitationImageResponse(new Request('https://ekodi.kr/other/assets/christmas-2026-invitations/001.svg')),null);
});
test('both languages and both campaign sites share only one invitation frame inside outreach, retaining existing forms',()=>{
 for(const site of ['mission','church'])for(const lang of ['ko','en']){
  const html=renderMissionChristmas2026(catalog,{site,lang});
  const start=html.indexOf('id="outreach"'),end=html.indexOf('id="cooperation"');
  assert.ok(start>=0&&end>start);
  const gallery=html.indexOf('data-christmas-invitation-gallery');
  assert.ok(start<gallery&&gallery<end);
  assert.equal((html.match(/data-christmas-invitation-gallery/g)||[]).length,1);
  assert.equal((html.match(/data-invitation-image/g)||[]).length,1);
  assert.match(html,/data-christmas-guest="event"/);assert.match(html,/data-christmas-form/);
  assert.match(html,/christmas-2026-invitations\/001\.svg/);
  assert.ok(html.includes(lang==='en'?'500 Christmas invitations with Scripture':'말씀으로 전하는 성탄 초대장 500장'));
 }
});
test('worker integration and slideshow lifecycle are scoped and motion-aware',()=>{
 const worker=readFileSync(new URL('../space-worker.js',import.meta.url),'utf8');
 const js=readFileSync(new URL('../space/ekodimission-christmas-2026.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../space/christmas-2026-campaign.css',import.meta.url),'utf8');
 assert.match(worker,/const invitation=invitationImageResponse\(request\);if\(invitation\)return invitation;/);
 for(const marker of ['prefers-reduced-motion','IntersectionObserver','visibilitychange','[data-invitation-prev]','[data-invitation-next]','[data-invitation-toggle]','setTimeout(()=>step(1,false),10000)'])assert.ok(js.includes(marker),marker);
 assert.match(css,/aspect-ratio:9\/14/);
 assert.match(renderInvitationGallery(),/data-count="500"/);
});