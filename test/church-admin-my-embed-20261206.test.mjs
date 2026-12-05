import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { churchPastorAdminPage } from '../church-pastor-admin-page.js';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('church admin stays unframeable except the same-origin My Page embed', async () => {
  const normal = churchPastorAdminPage();
  assert.match(normal.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(normal.headers.get('x-frame-options'), 'DENY');
  const embed = churchPastorAdminPage({ embed: true });
  assert.match(embed.headers.get('content-security-policy'), /frame-ancestors 'self';/);
  assert.equal(embed.headers.get('x-frame-options'), null);
  assert.match(await embed.text(), /data-ekodi-admin-embed="my"/);
  assert.match(read('platform-router-entry-worker.js'), /url\.searchParams\.get\('embed'\)==='my'\)return churchPastorAdminPage\(\{embed:true\}\)/);
  assert.match(read('church-reports-admin.css'), /html\[data-ekodi-admin-embed="my"\] \[data-ekodi-admin-topbar\]\{display:none!important\}/);
});

test('devotional automation follows the current month of the common scripture registry', () => {
  const ui = read('devotional-admin.js');
  assert.doesNotMatch(ui, /2026-10|10월 본문|신명기 28:27-37/);
  assert.match(ui, /timeZone:'Asia\/Seoul'/);
  assert.match(ui, /\$\{mm\}월 본문 등록/);
  assert.match(ui, /body:JSON\.stringify\(\{month:currentMonth\}\)/);
});
