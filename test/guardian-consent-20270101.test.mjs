import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PREP_PHOTOS, PREP_VIDEOS, PREP_PHOTO_BASE } from '../christmas-2026-prep-photos.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
// 화면 파일은 외부 주소를 불러와 여기서 직접 import할 수 없어, 날짜 함수만 꺼내 실행한다.
const under14=new Function(read('my/profile/app.js').match(/export (function under14[\s\S]*?\n\})/)[1]+';return under14')();

test('공개 신청서는 모두 만 14세와 보호자를 안내한다',()=>{
  const pages=fs.readdirSync(new URL('../space/',import.meta.url)).filter(f=>f.endsWith('.page')).map(f=>'space/'+f).filter(f=>/name="privacyConsent"/.test(read(f)));
  assert.ok(pages.length>=5);
  for(const f of [...pages,'space/ekodimission-mission-trip.js','mission-christmas-2026-page.js','volunteer-module.js','qtin-order-worker.js'])
    assert.match(read(f),/만 14세 미만은 보호자가 대신 신청해 주세요/,`${f}: 보호자 안내가 없습니다`);
});
test('사진 올리는 화면은 보호자 동의를 안내한다',()=>{
  for(const f of ['community/villages/manage.js','ministry-news-core.js','volunteer-module.js'])assert.match(read(f),/만 14세 미만은 보호자/,f);
});
test('아이가 나온 공개 사진은 동의 기록이 있어야 한다',()=>{
  const reg=JSON.parse(read('config/child-photo-consent.json')).entries,by=new Map(reg.map(e=>[e.file,e]));
  assert.equal(by.size,reg.length);
  for(const e of reg){assert.match(e.confirmedAt,/^\d{4}-\d{2}-\d{2}$/);assert.ok(e.confirmedBy&&e.basis)}
  const shown=new Set([...PREP_PHOTOS.map(p=>p[0]),...PREP_VIDEOS.flatMap(v=>[v[1],v[2]])].map(f=>PREP_PHOTO_BASE+f));
  for(const [file,,,ko] of PREP_PHOTOS)if(/아이|어린이|아기|청소년/.test(ko))assert.equal(by.get(PREP_PHOTO_BASE+file)?.status,'confirmed',`${file}: 보호자 동의 기록이 없습니다`);
  for(const e of reg)if(e.status!=='confirmed')assert.ok(!shown.has(e.file),`${e.file}: 동의가 철회된 사진이 아직 공개되어 있습니다`);
});
test('만 14세 미만 생년월일은 내 정보에 저장하지 않는다',()=>{
  const now=new Date('2027-01-01T00:00:00Z');
  assert.equal(under14('2013-01-02',now),true);assert.equal(under14('2013-01-01',now),false);assert.equal(under14('',now),false);
  assert.match(read('my/profile/app.js'),/if\(under14\(p\.birth_date\)\)/);
});
