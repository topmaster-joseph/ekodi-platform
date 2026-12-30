// LIVE-PAGE-CHROME-001: 사이트 방송 첫 화면은 가운데 정렬, 머리글 한 줄, 사이트 자체 푸터.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { tenantLivePage } from '../tenant-live-page.js';
import { realtimeTenantList } from '../realtime-tenant-registry.js';

const tenants=realtimeTenantList();
const html=id=>tenantLivePage(tenants.find(item=>item.id===id)).text();

test('every live entry view is centered and has at most one own footer',async()=>{
  for(const tenant of tenants){
    const page=await tenantLivePage(tenant).text();
    assert.match(page,/id="entryView" class="live-intro mission-live-intro"/,tenant.id);
    assert.equal((page.match(/<footer\b/g)||[]).length,tenant.workspace==='ekodimission'?0:1,tenant.id);
  }
});
test('cgma footer shows its own published contact; other sites never borrow it',async()=>{
  const cgma=await html('cgma');
  assert.match(cgma,/class="live-footer" data-ekodi-service-footer/);
  assert.match(cgma,/mailto:cgma4989@gmail\.com/);
  assert.match(cgma,/tel:01035018542/);
  const other=await html('mokdaehumun');
  assert.match(other,/class="live-footer"/);
  assert.doesNotMatch(other,/cgma4989|010-3501-8542|<address>/);
});
test('live header stays on one row and the shared footer has no leading separator',async()=>{
  const css=await readFile(new URL('../tenant-live.css',import.meta.url),'utf8');
  assert.match(css,/\.live-header \.header-actions\{[^}]*flex-flow:row nowrap/);
  assert.match(css,/\[data-ekodi-mypage-entry\]\{[^}]*text-overflow:ellipsis/);
  const footer=await readFile(new URL('../shell/user-ui-footer.js',import.meta.url),'utf8');
  assert.match(footer,/if\(address\.childElementCount\)appendText\(address,'span','·'/);
});
