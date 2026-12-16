import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {singlesRsvpAlert,SINGLES_OWNER_ALERT_TO} from '../singles-surface.js';
const src=readFileSync(new URL('../singles-surface.js',import.meta.url),'utf8');

test('행사 신청 알림은 소유자 메일로 가고 관리 화면 링크를 담는다',()=>{
 assert.equal(SINGLES_OWNER_ALERT_TO,'joseph@ekodi.kr');
 const [subject,body]=singlesRsvpAlert({kind:'event',title:'새해 소망 나눔과 보드게임 저녁',starts_at:'2027-01-09T08:00:00Z'},{status:'requested',taken:3,capacity:16},new Date('2026-12-10T00:00:00Z'));
 assert.match(subject,/^\[에코디 동행\] 행사 신청 1건 · 새해 소망/);
 assert.match(body,/현재 신청: 3\/16명/);
 assert.match(body,/https:\/\/ekodi\.kr\/singles\/admin/);
 assert.doesNotMatch(body,/@|01[016789]-?\d{3,4}/);
});
test('유료 행사는 입금 대기 상태를 알린다',()=>{
 const [,body]=singlesRsvpAlert({kind:'group',title:'토요 말씀 산책 소그룹'},{status:'pending_payment',taken:1,capacity:10},new Date());
 assert.match(body,/모임에 새 신청/);assert.match(body,/입금 대기/);
});
test('새 신청일 때만 알리고 중복 신청(already)은 알리지 않는다',()=>{
 assert.match(src,/data\.already!==true&&\['requested','pending_payment'\]\.includes\(data\.status\)/);
 assert.match(src,/\/\^\\\/api\\\/events\\\/\(\[0-9a-f-\]\{36\}\)\\\/rsvp\$\/i/);
});
