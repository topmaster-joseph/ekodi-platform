import test from 'node:test';
import assert from 'node:assert/strict';
import {localRegionForestPublicPage,localRegionForestAdminPage} from '../local-region-forest-page.js';
const region={id:'local:cheonggye',siteSubject:'cheonggye',brand:'청계잇다'};
test('public forest review lists sourced parcels and states boundary limitations',async()=>{
  const response=localRegionForestPublicPage(region);
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/data-forest-candidate-review/);
  assert.match(html,/임야 22필지/);
  assert.match(html,/산60<\/th><td>37,801<\/td><td>2,103<\/td><td>35,698/);
  assert.match(html,/산63-1<\/th><td>50,983<\/td><td>20,411<\/td><td>30,572/);
  assert.match(html,/국유·개인 공유/);
  assert.match(html,/검증된 경계 좌표는 수록되어 있지 않습니다/);
  assert.match(html,/사용 가능 면적이 아니며/);
  assert.match(html,/https:\/\/www\.eum\.go\.kr\//);
  assert.match(html,/https:\/\/www\.vworld\.kr\//);
  assert.match(html,/data-forest-history/);
});
test('existing administration and public history contracts remain intact',async()=>{
  const response=localRegionForestAdminPage(region);
  const html=await response.text();
  assert.match(html,/data-region-auth-pending="1"/);
  assert.match(html,/data-forest-record-form/);
  assert.match(html,/data-forest-project-form/);
  assert.doesNotMatch(html,/data-forest-candidate-review/);
});
