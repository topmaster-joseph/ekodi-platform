// CULTURE-PLAY-001: 추천작은 카드 안에서 보고 듣고, 공식 채널이 아니면 멈춘다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CINEMA_CSP,CULTURE_PREVIEW_CSP} from '../culture-preview-route.js';
import {MUSIC_PREVIEW_CSP} from '../music-preview-route.js';
import publishing,{HOME_CSP} from '../publishing-worker.js';
const text=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),js=text('culture-studio/community.js');
test('영상은 모두 정해 둔 기관의 것이고 주소 형식이 맞다',()=>{
  const media=[...js.matchAll(/\{(video|audio):'([^']+)',by:'(\w+)'\}/g)];
  assert.ok(media.length>=11);
  for(const [,,id,by] of media){assert.match(id,/^[\w-]{11}$/);assert.match(js,new RegExp(by+':\\[/'))}
  assert.match(js,/!live\.allowed\.test\(author\)/);assert.match(js,/event\.origin!==PLAYER/);assert.doesNotMatch(js,/innerHTML|i\.ytimg|img\.youtube/);
});
test('재생 창은 작품 화면에만 열리고 문화예술 첫 화면과 출판의 다른 화면은 그대로다',async()=>{
  for(const csp of [CINEMA_CSP,MUSIC_PREVIEW_CSP,HOME_CSP])assert.match(csp,/frame-src https:\/\/www\.youtube-nocookie\.com/);
  assert.doesNotMatch(CULTURE_PREVIEW_CSP,/frame-src|wikimedia/);
  assert.match(CINEMA_CSP,/img-src 'self' https:\/\/\*\.wikimedia\.org /); // 그림은 thumb.wikimedia.org 등 여러 주소에서 나온다
  const env={ASSETS:{fetch:async()=>new Response('{}',{headers:{'content-type':'application/json'}})}};
  assert.match((await publishing.fetch(new Request('https://ekodi.kr/'),env)).headers.get('content-security-policy'),/frame-src https:\/\/www\.youtube-nocookie\.com/);
  assert.doesNotMatch((await publishing.fetch(new Request('https://ekodi.kr/consultation/'),env)).headers.get('content-security-policy')||'',/youtube/);
});
test('영화와 독서의 다음 작품도 같은 추천 카드로 나온다',()=>{
  for(const id of ['cinema','reading']){const html=text('culture-studio/'+id+'/index.html');assert.ok(html.includes('data-talk="field-'+id+'" data-community="picks pick"'));assert.ok(html.includes('/_sites/culture/community.css'))}
});
