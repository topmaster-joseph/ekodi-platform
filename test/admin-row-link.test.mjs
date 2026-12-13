import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_PAGE_DESCRIPTION_PRELUDE } from '../admin-page-description.js';
import { mountAdminRowLinkClick, ADMIN_ROW_LINK_SELECTOR } from '../admin-row-link.js';
import { workspaceTradeAdminScript } from '../workspace-trade-admin-page.js';

test('every admin bundle prelude mounts whole-row menu links (2026-12-13)', async () => {
  assert.match(ADMIN_PAGE_DESCRIPTION_PRELUDE, /__ekodiRowLinkMounted/);
  assert.doesNotThrow(() => new Function(ADMIN_PAGE_DESCRIPTION_PRELUDE));
  const trade = await workspaceTradeAdminScript().text();
  assert.match(trade, /__ekodiRowLinkMounted/);
  assert.match(ADMIN_ROW_LINK_SELECTOR, /\.service-row/);
});

test('row link rules: one link, no form controls, ignore text selection, new tab with modifier', () => {
  const src = mountAdminRowLinkClick.toString();
  assert.match(src, /links\.length===1/);
  assert.match(src, /input,select,textarea,button/);
  assert.match(src, /getSelection/);
  assert.match(src, /ctrlKey\|\|e\.metaKey/);
});
