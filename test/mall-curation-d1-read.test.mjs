// D1 read fix 2026-12-06: the curation picks must stay identical while no longer
// re-counting imported rows per candidate (was ~9.5M rows read per run, 94% of month D1 reads).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { SATURATED_KEYWORDS_SQL } from '../sites/ekodi-mall/api/domeggook-curation.js';

const OLD_QUEUED = `SELECT COUNT(*) n FROM supply_candidates c WHERE c.status='new'
  AND (SELECT COUNT(*) FROM supply_candidates x WHERE x.keyword=c.keyword AND x.status='imported') < ?`;
const NEW_QUEUED = `SELECT COUNT(*) n FROM supply_candidates c WHERE c.status='new' AND c.keyword NOT IN (${SATURATED_KEYWORDS_SQL})`;
const picks = sub => `SELECT c.item_no,c.keyword,c.title FROM supply_candidates c
  LEFT JOIN supply_curation_keywords k ON k.keyword=c.keyword
  WHERE c.status='new' AND c.score * COALESCE(k.weight_adj,1) >= ? AND ${sub}
  ORDER BY c.score * COALESCE(k.weight_adj,1) DESC, c.item_no LIMIT ?`;
const OLD_PICKS = picks(`(SELECT COUNT(*) FROM supply_candidates x WHERE x.keyword=c.keyword AND x.status='imported') < ?`);
const NEW_PICKS = picks(`c.keyword NOT IN (${SATURATED_KEYWORDS_SQL})`);

function seed() {
  const db = new DatabaseSync(':memory:');
  const dir = 'sites/ekodi-mall/api/migrations/';
  for (const f of ['0021_supply_curation.sql', '0023_supply_candidate_title_key.sql', '0030_supply_candidates_status_keyword_index.sql']) db.exec(fs.readFileSync(dir + f, 'utf8'));
  try { db.exec('ALTER TABLE supply_curation_keywords ADD COLUMN weight_adj REAL'); } catch {}
  let seedN = 7; const rnd = () => (seedN = (seedN * 1103515245 + 12345) % 2147483648) / 2147483648;
  const ins = db.prepare('INSERT INTO supply_candidates(item_no,keyword,title,score,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)');
  const statuses = ['new', 'new', 'imported', 'rejected'];
  for (let i = 0; i < 4000; i++) ins.run('i' + i, 'kw' + Math.floor(rnd() * 60), 't' + i, Math.round(rnd() * 1000) / 10, statuses[Math.floor(rnd() * 4)], 'x', 'x');
  for (let k = 0; k < 60; k += 3) db.prepare('INSERT OR IGNORE INTO supply_curation_keywords(keyword,weight_adj) VALUES(?,?)').run('kw' + k, 0.5 + rnd());
  return db;
}

test('rewritten curation queries return exactly the same results', () => {
  const db = seed();
  for (const per of [1, 5, 15, 20, 50]) {
    assert.deepEqual(db.prepare(NEW_QUEUED).get(per), db.prepare(OLD_QUEUED).get(per), 'queued per=' + per);
    for (const min of [0, 30, 70]) {
      assert.deepEqual(db.prepare(NEW_PICKS).all(min, per, 25), db.prepare(OLD_PICKS).all(min, per, 25), `picks per=${per} min=${min}`);
    }
  }
});

test('saturated-keyword aggregation uses the status+keyword index (imported rows only)', () => {
  const db = seed();
  const plan = db.prepare('EXPLAIN QUERY PLAN ' + SATURATED_KEYWORDS_SQL).all(15).map(r => r.detail).join(' | ');
  assert.match(plan, /idx_supply_candidates_status_keyword/, plan);
  const src = fs.readFileSync('sites/ekodi-mall/api/domeggook-curation.js', 'utf8');
  assert.ok(!src.includes('x.keyword=c.keyword'), 'per-row correlated imported count must not return');
});
