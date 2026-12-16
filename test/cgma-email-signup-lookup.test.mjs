import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 2026-12-12 청계면상인회 회장 요청: 이메일 아이디 중복확인 · 아이디 찾기(가려진 이메일만).
const src = readFileSync(new URL('../supabase/functions/identity-api/index.ts', import.meta.url), 'utf8');
const pick = name => {
  const start = src.indexOf(`export function ${name}(`);
  const end = src.indexOf('\n}\n', start);
  return src.slice(start, end + 2).replace('export ', '').replace(/:(string|unknown)(?=[,)=])/g, '').replace(/\)\:\w+\{/, '){');
};

test('core auth origins stay ekodi.kr only; lookup routes get their own small allowlist', () => {
  assert.match(src, /const AUTH_ORIGINS=new Set\(\["https:\/\/ekodi\.kr"\]\)/);
  assert.match(src, /const PUBLIC_EMAIL_ORIGINS=new Set\(\["https:\/\/ekodi\.kr","https:\/\/cgma\.or\.kr","https:\/\/www\.cgma\.or\.kr"\]\)/);
  assert.match(src, /publicPath==="\/email\/availability"\|\|publicPath==="\/email\/find"/);
  assert.match(src, /if\(!publicEmailRateOk\(/);
});

test('find-ID never returns a raw email and needs both name and phone', () => {
  const maskEmail = new Function(`${pick('maskEmail')};return maskEmail;`)();
  assert.equal(maskEmail('joseph@gmail.com'), 'jo****@gmail.com');
  assert.equal(maskEmail('ab@x.kr'), 'a***@x.kr');
  assert.equal(maskEmail('bad'), '');
  assert.match(src, /if\(site!=="cgma"\|\|name\.length<2\|\|phone\.length<9/);
  assert.match(src, /const masked=maskEmail\(row\.email\)/);
  assert.doesNotMatch(src.slice(src.indexOf('async function publicEmailRoute'), src.indexOf('function providerFrom')), /emails:\[\.\.\.rows|email:row\.email/);
});

test('rate limit blocks the 21st lookup in ten minutes', () => {
  const body = pick('publicEmailRateOk');
  const fn = new Function('publicEmailHits', 'PUBLIC_EMAIL_LIMIT', 'PUBLIC_EMAIL_WINDOW_MS', `${body.replace('now=Date.now()', 'now')};return publicEmailRateOk;`)(new Map(), 20, 600000);
  for (let i = 0; i < 20; i++) assert.equal(fn('ip', 1000 + i), true);
  assert.equal(fn('ip', 2000), false);
  assert.equal(fn('ip', 1000 + 600001), true);
});
