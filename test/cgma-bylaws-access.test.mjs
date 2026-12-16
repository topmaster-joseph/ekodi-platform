import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {workspaceAdminCanAccess} from '../workspace-admin-page.js';

// 2026-12-07 logged-in EKODI browser proof: a cgma site admin (tenant_admin) saw 상인회 명단관리
// but not 상인회 정관, because the bylaws section had no capability mapping.
test('site admins who manage the roster also see 상인회 정관 (bylaws)',()=>{
  assert.equal(workspaceAdminCanAccess('tenant_admin','member'),true);
  assert.equal(workspaceAdminCanAccess('tenant_admin','bylaws'),true);
  const src=readFileSync(new URL('../workspace-admin-page.js',import.meta.url),'utf8');
  const runtime=src.slice(src.indexOf('const SECTION_CAPABILITY=service===\'mall\''));
  const root=runtime.slice(runtime.indexOf(':{',runtime.indexOf('?{')+2));
  assert.match(root.slice(0,root.indexOf('};')),/bylaws:POLICY\.capabilities\.memberRoster/);
});
