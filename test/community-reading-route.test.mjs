// READING-HOME-001: 옛 함께읽기 주소는 에코디독서(ekodi.kr/reading)로 이어지고, 모임 개설은 계속 커뮤니티가 맡는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../community-worker.js';
const file=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('옛 주소는 주제를 지닌 채 새 주소로 간다',async()=>{
  const env={ASSETS:{fetch:async()=>{throw new Error('asset must not be read')}}};
  for(const [from,to] of [['/community/reading',''],['/community/reading/',''],['/community/reading?topic=plague','?topic=plague'],['/community/reading/app.js?rv=x','?rv=x']]){
    const r=await worker.fetch(new Request('https://ekodi.kr'+from),env);
    assert.deepEqual([r.status,r.headers.get('location')],[301,'https://ekodi.kr/reading/'+to]);
  }
});
test('배포 점검이 옛 주소의 연결을 확인하고, 커뮤니티 화면은 새 주소를 가리킨다',async()=>{
  const probe=JSON.parse(await file('deploy/manifests/community.worker.json')).worker.requests.find(v=>v.url.includes('/community/reading'));
  assert.deepEqual([probe.statuses,probe.redirect,probe.rollbackVerify],[[301],'manual',false]);
  const page=await file('community/index.html');
  assert.match(page,/href="\/reading\/"/);assert.doesNotMatch(page,/\/community\/reading/);
});
test('새 독서모임은 기존 커뮤니티 로그인과 Circle 로 만든다',async()=>{
  const app=await file('community/app.js');
  assert.match(app,/params\.get\('reading'\)==='create'/);assert.match(app,/openCircle\(\)/);
  assert.match(await file('culture-studio/reading/index.html'),/\/community\/\?reading=create#circles/);
});
