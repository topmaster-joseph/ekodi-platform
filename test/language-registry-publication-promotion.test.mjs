import test from 'node:test';
import assert from 'node:assert/strict';
import { promoteRegistryPublications } from '../language-automation.js';

function fakeDb(rows) {
  const meta = new Map();
  return {
    meta, rows,
    prepare(sql) {
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        async first() { return sql.includes('language_automation_meta') ? (meta.has(args[0]) ? { value: meta.get(args[0]) } : null) : null; },
        async all() { return { results: [] }; },
        async run() {
          if (sql.includes('INSERT INTO language_automation_meta')) meta.set(args[0], args[1]);
          else if (sql.includes('UPDATE language_publication_state')) {
            const [, service, locale] = args;
            for (const row of rows) if (row.service_id === service && row.locale === locale && row.publication_source === 'registry-seed' && row.publication_status !== 'published') row.publication_status = 'published';
          } else if (sql.includes('UPDATE language_site_state')) {
            const [, , service, locale] = args;
            for (const row of rows) if (row.service_id === service && row.locale === locale && row.stage === 'queued') row.stage = 'published';
          }
          return { success: true };
        }
      };
    }
  };
}

test('registry-published locale (insurance en) is promoted when still owned by the seed', async () => {
  const row = { service_id: 'insurance', locale: 'en', stage: 'queued', publication_status: 'hidden', publication_source: 'registry-seed' };
  const db = fakeDb([row]);
  assert.equal(await promoteRegistryPublications({ DB: db }), true);
  assert.equal(row.publication_status, 'published');
  assert.equal(row.stage, 'published');
  assert.equal(await promoteRegistryPublications({ DB: db }), false, 'idempotent once fingerprint is stored');
});

test('an admin publication decision is never overridden', async () => {
  const row = { service_id: 'insurance', locale: 'en', stage: 'ready', publication_status: 'hidden', publication_source: 'admin' };
  const db = fakeDb([row]);
  await promoteRegistryPublications({ DB: db });
  assert.equal(row.publication_status, 'hidden');
  assert.equal(row.stage, 'ready');
});

test('locales not in the registry stay hidden', async () => {
  const row = { service_id: 'insurance', locale: 'vi', stage: 'queued', publication_status: 'hidden', publication_source: 'registry-seed' };
  const db = fakeDb([row]);
  await promoteRegistryPublications({ DB: db });
  assert.equal(row.publication_status, 'hidden');
});
