import test from 'node:test';
import assert from 'node:assert/strict';
import { workspaceAdminScript } from '../workspace-admin-page.js';

// Owner decision 2026-12-06: cgma.or.kr/admin is the outside address of ekodi.kr/cgma/admin.
test('workspace admin resolves cgma.or.kr/admin as the cgma workspace and keeps /admin links', async () => {
  const source = await workspaceAdminScript().text();
  assert.match(source, /HOST_ALIAS_PREFIX=\(\{'cgma\.or\.kr':'\/cgma'\}\)\[location\.hostname\]\|\|''/);
  assert.match(source, /const base=HOST_ALIAS_PREFIX&&HOST_ALIAS_PREFIX===`\/\$\{publicWorkspace\}`\?'':`\/\$\{publicWorkspace\}`;/);
  const run = (hostname, pathname) => {
    const HOST_ALIAS_PREFIX = ({ 'cgma.or.kr': '/cgma' })[hostname] || '';
    const clean = ((HOST_ALIAS_PREFIX && !pathname.startsWith(HOST_ALIAS_PREFIX + '/') ? HOST_ALIAS_PREFIX : '') + pathname).replace(/\/+$/, '');
    const root = clean.match(/^\/([^/]+)\/admin(?:\/([^/]+)(?:\/[^/]+)*)?$/i);
    const base = HOST_ALIAS_PREFIX && HOST_ALIAS_PREFIX === `/${root[1]}` ? '' : `/${root[1]}`;
    return { workspace: root[1], section: root[2] || '', adminBase: `${base}/admin` };
  };
  assert.deepEqual(run('cgma.or.kr', '/admin/member'), { workspace: 'cgma', section: 'member', adminBase: '/admin' });
  assert.deepEqual(run('ekodi.kr', '/cgma/admin/member'), { workspace: 'cgma', section: 'member', adminBase: '/cgma/admin' });
  assert.deepEqual(run('ekodi.kr', '/ekodichurch/admin'), { workspace: 'ekodichurch', section: '', adminBase: '/ekodichurch/admin' });
});
