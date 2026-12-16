import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync(new URL('../.github/workflows/deploy-site-core.yml', import.meta.url), 'utf8');
const record = readFileSync(new URL('../docs/OWNER-DECISION-SHARED-SITE-DEPLOY-SCHEDULE-20261204.md', import.meta.url), 'utf8');

test('Shared Site Core deploy schedule is documented with its reason', () => {
  const crons = [...workflow.matchAll(/^\s*-\s*cron:\s*'([^']+)'/gm)].map(m => m[1]);
  assert.ok(crons.length > 0, 'deploy-site-core.yml must keep a schedule');
  for (const cron of crons) {
    assert.ok(record.includes('`cron: \'' + cron + '\'`'), `decision record must state the current cron ${cron}`);
  }
  assert.match(workflow, /docs\/OWNER-DECISION-SHARED-SITE-DEPLOY-SCHEDULE-20261204\.md/);
  assert.match(record, /## 왜 이 시각인가/);
  assert.match(record, /## 변경 이력/);
});
