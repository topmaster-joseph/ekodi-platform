import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('사이트관리 공통 모듈은 세부 메뉴 목록과 여는 함수를 함께 넘겨준다(교회 묶음 탭이 사용)', () => {
  const js = fs.readFileSync(new URL('../shell/site-admin-hub.js', import.meta.url), 'utf8');
  assert.match(js, /host\.__ekodiHubItems=all\.map\(i=>\(\{id:i\.id,key:i\.key,label:i\.label,group:i\.group\}\)\)/);
  assert.match(js, /host\.__ekodiHubOpenKey=key=>/);
  assert.ok(js.indexOf('__ekodiHubItems') < js.lastIndexOf('announce(subject,all.length,data)'), '알림 전에 준비되어야 한다');
});
