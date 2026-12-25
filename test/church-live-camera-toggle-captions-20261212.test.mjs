import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('camera button toggles a live camera on/off instead of silently re-preparing it', () => {
  const js = read('tenant-live.js');
  assert.match(js, /find\(track=>track\.readyState==='live'\);if\(live\)\{live\.enabled=!live\.enabled/);
  assert.match(js, /setControlState\('camera',live\.enabled,live\.enabled\?'카메라 켜짐':'카메라 꺼짐'\)/);
});

test('captions: silence hallucinations dropped, overlay only over a playing broadcast', () => {
  const js = read('live-interpretation.js');
  const src = js.match(/function isNoiseCaption\(text\)\{[\s\S]*?\n\}/)[0];
  const isNoise = new Function(src + ';return isNoiseCaption')();
  for (const t of ['한글자막 by 한효정', '고맙습니다.', '시청해 주셔서 감사합니다', '']) assert.equal(isNoise(t), true, t);
  for (const t of ['오늘 말씀은 고린도전서입니다.', '함께 기도하겠습니다.']) assert.equal(isNoise(t), false, t);
  assert.match(js, /overlay\.hidden=!viewer\.lines\.length\|\|!stagePlaying\(overlay\)/);
  assert.match(js, /if\(!clean\|\|!st\.session\|\|isNoiseCaption\(clean\)\)return;/);
  assert.match(js, /if\(isNoiseCaption\(seg\.text\)\)continue;/);
});

test('help tab never renders inside an embedded frame; assets cache-busted', () => {
  assert.match(read('shell/user-assist.js'), /if\(window\.top!==window\.self\)return false/);
  assert.match(read('shell/user-ui-footer.js'), /user-assist\.js\?v=8'/);
  const page = read('tenant-live-page.js');
  assert.match(page, /live-interpretation\.js\?v=20261225-easy-channels/);
  assert.match(page, /'20261225-site-session-refresh'/);
});
