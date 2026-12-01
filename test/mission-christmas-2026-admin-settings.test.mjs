import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {workspaceAdminScript} from '../workspace-admin-page.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('existing Workspace Admin has scoped free Christmas settings and does not save legacy payment',async()=>{
 const js=await workspaceAdminScript().text();
 assert.match(js,/function isMissionChristmasActivity/);
 assert.match(js,/mission_christmas_2026_admin_settings/);
 assert.match(js,/mission_christmas_2026_publish/);
 assert.match(js,/if\(!christmas\)await activityRpc\('activity_admin_update_payment'/);
 assert.match(js,/공개 결과 미확인/);
 assert.match(js,/activityShareButton'\)\?\.remove\(\)/);
 assert.doesNotThrow(()=>new Function(js));
});
test('admin RPC allowlist and SQL keep tenant auth, explicit publication, and free-event guard',()=>{
 const worker=read('space-worker.js');
 const sql=read('supabase/migrations/20261201125500_mission_christmas_2026_admin_settings.sql');
 assert.match(worker,/MISSION_ADMIN_ACTIVITY_RPCS=new Set\(\['mission_christmas_2026_admin_settings','mission_christmas_2026_publish'/);
 assert.match(sql,/activity_is_workspace_operator\(/);assert.match(sql,/p_confirm is distinct from true/);
 assert.match(sql,/if n<>17 then raise exception/);assert.match(sql,/CHRISTMAS_FREE_EVENT/);
 assert.match(sql,/new.payment_status:='exempt'/);
});
