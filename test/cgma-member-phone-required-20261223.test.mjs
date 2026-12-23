// 2026-12-23 회장 지시: 청계면상인회 정회원 가입(신청)은 연락처 필수 — 상인회 회원 화면·EKODI 로그인 화면·서버 모두 같은 규칙.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = p => readFile(new URL(`../${p}`, import.meta.url), 'utf8');

test('서버(access-api /request): 청계면상인회 신청은 휴대폰 번호 10~11자리가 없으면 contact_phone_required', async () => {
  const src = await read('supabase/functions/access-api/index.ts');
  assert.match(src, /if\(site==="cgma"\)\{const digits=String\(contactPhone\|\|""\)\.replace\(\/\\D\/g,""\);if\(digits\.length<10\|\|digits\.length>11\)return json\(req,\{error:"contact_phone_required"\},400\);\}/);
  // 이미 정회원이면(already_authorized) 묻지 않고, 그 다음·신청 저장 전에 확인한다.
  const block = src.slice(src.indexOf('if(req.method==="POST"&&path==="/request")'), src.indexOf('admin.from("site_access_requests").insert'));
  assert.ok(block.indexOf('already_authorized:true') < block.indexOf('contact_phone_required'));
  assert.ok(block.indexOf('contact_phone_required') > 0);
});

test('EKODI 로그인 화면(?site=cgma): 연락처 필수 칸, 비면 신청을 보내지 않는다', async () => {
  const html = await read('auth-site/index.html');
  assert.match(html, /<div id="cgmaContactField" class="hide application-fields">\s*<label for="cgmaContactPhone">연락처 <span>필수<\/span><\/label>\s*<input id="cgmaContactPhone"[^>]*required aria-required="true" \/>/);
  const js = await read('auth-site/auth.js');
  assert.match(js, /if\(site==='cgma'\)\{show\('cgmaContactField',true\);\$\('requestAccess'\)\.textContent='정회원 가입 신청';\}/);
  assert.match(js, /if\(digits\.length<10\|\|digits\.length>11\)\{notice\('requestStatus','연락처\(휴대폰 번호\)를 정확히 입력해 주세요\. 정회원 가입에 꼭 필요합니다\.','error'\);\$\('cgmaContactPhone'\)\.focus\(\);return;\}/);
  assert.match(js, /payload\.contact_phone=phone;/);
  assert.match(js, /e\.message==='contact_phone_required'\?'연락처\(휴대폰 번호\)를 정확히 입력해 주세요\./);
});
