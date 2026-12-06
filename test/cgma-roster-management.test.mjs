import test from 'node:test';
import assert from 'node:assert/strict';
import { workspaceAdminScript } from '../workspace-admin-page.js';

// Owner decision 2026-12-06: one '상인회 명단관리' menu = 기존 명단 + 가입신청 승인 + 신규 등록.
test('CGMA roster management merges member list, applications and new registration', async () => {
  const s = await workspaceAdminScript().text();
  assert.match(s, /member:\['상인회 명단관리'/);
  assert.match(s, /\['member','상인회 명단관리'\]/);
  assert.doesNotMatch(s, /\['applications','정회원 신청 승인'\]/);
  assert.match(s, /CGMA_ROSTER_TABS=\[\['roster','기존 명단'\],\['applications','가입신청 승인'\],\['new','신규 등록'\]\]/);
  assert.match(s, /if\(tab==='applications'\)return cgmaEmbeddedAdmin\('applications'\)/);
  assert.match(s, /getElementById\('cgmaMemberNew'\)/);
  assert.match(s, /section==='member'\)return cgmaRosterManagement\(\)/);
  assert.match(s, /section==='applications'\)\{location\.replace\(`\$\{adminBase\}\/member\?tab=applications`\)/);
});
