// CINEMA-SCREEN-001: 당일 온라인 상영은 공식 공개 영상만, 정한 시각에만 연다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FILM_TALKS} from '../cinema-talk.js';
import {CINEMA_CSP,CULTURE_PREVIEW_CSP} from '../culture-preview-route.js';
const text=p=>readFileSync(new URL('../culture-studio/cinema/'+p,import.meta.url),'utf8');
test('상영 창은 1월 30일 오후 1시부터 그날 자정까지이고 처음에는 숨어 있다',()=>{
  const tag=text('index.html').match(/<section class="screen"[^>]*>/)[0];
  assert.match(tag,/ hidden>/);
  const at=name=>new Date(tag.match(new RegExp('data-'+name+'="([^"]+)"'))[1]).toISOString();
  assert.deepEqual([at('opens'),at('closes')],['2027-01-30T04:00:00.000Z','2027-01-30T15:00:00.000Z']);
});
test('누르기 전에는 유튜브를 부르지 않고, 채널이 공식이 아니면 멈춘다',()=>{
  assert.doesNotMatch(text('index.html'),/<iframe/);
  const js=text('screen.js');
  assert.match(js,/!OFFICIAL\.test\(about\.author\)/);assert.match(js,/event\.origin!==PLAYER/);assert.doesNotMatch(js,/innerHTML/);
});
test('영상 창 허용은 영화 화면에만 있다',()=>{
  assert.match(CINEMA_CSP,/frame-src https:\/\/www\.youtube-nocookie\.com$/);
  assert.doesNotMatch(CULTURE_PREVIEW_CSP,/frame-src/);
});
test('화면의 나눔 질문은 모두 서버가 받는 질문이다',()=>{
  const html=text('index.html'),film=html.match(/data-talk="([^"]+)"/)[1];
  assert.deepEqual([...html.matchAll(/data-question="(\w+)"/g)].map(m=>m[1]),[...FILM_TALKS[film]]);
});
