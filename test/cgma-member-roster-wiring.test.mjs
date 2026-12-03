import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('CGMA self-service reuses protected storage binding and starts disabled',async()=>{
 const [control,config,admin,site]=await Promise.all(['google-drive-storage-control.js','wrangler.storage.toml','cgma-member-admin.js','site-worker.js'].map(read));
 assert.ok(control.indexOf('url.pathname === ROSTER_SELF_PATH')<control.indexOf('let auth;\n  try { auth=isCheonggyeRoute'));
 assert.ok(control.includes("enabled:env.CGMA_ROSTER_SELF_ENABLED==='true'"));
 assert.doesNotMatch(config,/CGMA_ROSTER_SELF_ENABLED\s*=\s*["']?true/);
 assert.ok(admin.includes('/storage/api/control/storage/google/cheonggye-members'));
 assert.ok(site.includes("url.pathname.startsWith('/api/control/storage/google/cheonggye-members')"));
});
test('self-service adapter validates canonical identity and reads only owned roster, never grants authority',async()=>{
 const control=await read('google-drive-storage-control.js');
 const start=control.indexOf('async function createCheonggyeRosterSelfService(');
 const end=control.indexOf('async function cheonggyeValues(',start);
 assert.ok(start>=0&&end>start);
 const s=control.slice(start,end);
 assert.ok(s.includes('/auth/v1/user'));
 assert.ok(s.includes('/rest/v1/rpc/current_ekodi_identity'));
 assert.ok(s.includes('record?.auth_user_id===user?.id'));
 assert.ok(s.includes("sheetRange('A:I')"));
 assert.ok(s.includes('parseActiveRoster(data.values)'));
 assert.ok(s.includes('createRosterLinkStore(env.DB)'));
 assert.ok(s.includes("env.CGMA_ROSTER_REVIEW_ENABLED==='true'"));
 assert.ok(s.includes('/rest/v1/rpc/cgma_roster_review_authority'));
 assert.ok(s.includes('/rest/v1/rpc/cgma_roster_review_target'));
 assert.doesNotMatch(s,/cheonggyeAdminSession|platform_admin|SERVICE_ROLE_KEY|tenant_members.*(INSERT|UPDATE)/);
});
