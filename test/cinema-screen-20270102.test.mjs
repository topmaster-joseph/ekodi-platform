// CINEMA-SCREEN-001: 당일 온라인 상영은 공식 공개 영상만, 신청한 사람에게만 연다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FILM_TALKS} from '../cinema-talk.js';
import {CINEMA_CSP,CULTURE_PREVIEW_CSP} from '../culture-preview-route.js';
const text=p=>readFileSync(new URL('../culture-studio/cinema/'+p,import.meta.url),'utf8');
test('상영 창은 처음에 숨어 있고, 날짜가 아니라 신청 여부로 열린다',()=>{
  assert.match(text('index.html').match(/<section class="screen"[^>]*>/)[0],/ hidden>/);
  assert.match(text('screen.js'),/root\.hidden=!member\(\)/);
  assert.doesNotMatch(text('screen.js'),/Date\.|location\.search/);
  assert.match(text('meeting.js'),/if\(saved\)remember\(saved\.attendance!=='cancel'\)/);
});
test('누르기 전에는 유튜브를 부르지 않고, 채널이 공식이 아니면 멈춘다',()=>{
  assert.doesNotMatch(text('index.html'),/<iframe/);
  const js=text('screen.js');
  assert.match(js,/!OFFICIAL\.test\(about\.author\)/);assert.match(js,/event\.origin!==PLAYER/);assert.doesNotMatch(js,/innerHTML/);
});
test('영상 창 허용은 작품을 보여 주는 화면에만 있다',()=>{
  assert.match(CINEMA_CSP,/frame-src https:\/\/www\.youtube-nocookie\.com$/);
  assert.doesNotMatch(CULTURE_PREVIEW_CSP,/frame-src/);
});
test('화면의 나눔 질문은 모두 서버가 받는 질문이다',()=>{
  const html=text('index.html'),film=html.match(/data-talk="([^"]+)"/)[1];
  assert.deepEqual([...html.matchAll(/data-question="(\w+)"/g)].map(m=>m[1]),[...FILM_TALKS[film]]);
});
