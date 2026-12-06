import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = file => readFile(new URL(`../${file}`, import.meta.url), 'utf8');

test('Agents view is split into category tabs with one group per tab', async () => {
  const [html, js, css] = await Promise.all([read('control.html'), read('control.js'), read('control.css')]);
  const tabs = [...html.matchAll(/data-agent-tab="([a-z]+)"/g)].map(m => m[1]);
  assert.deepEqual(tabs, ['all', 'central', 'external', 'site', 'desk', 'journal']);
  const groups = [...html.matchAll(/data-agent-group="([a-z]+)"/g)].map(m => m[1]);
  assert.deepEqual(groups, ['central', 'external', 'site', 'desk', 'journal']);
  for (const id of ['agentCoreCards', 'agentCards', 'siteAiFleetCards', 'siteAiDeskCards', 'siteAiJournalActivity'])
    assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /role="tablist"/);
  assert.match(js, /function setAgentTab\(tab\)/);
  assert.match(js, /initAgentTabs\(\);/);
  assert.match(js, /setAgentCount\('site'/);
  assert.match(css, /\.agent-group\[hidden\]\{display:none!important\}/);
});
