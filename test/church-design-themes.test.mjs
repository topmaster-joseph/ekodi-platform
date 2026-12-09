import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHURCH_THEMES, CHURCH_DESIGN_PLAN, churchDesignError, churchThemeDesign, resolveChurchTheme } from '../church-design-themes.js';
import { DESIGN_ENTITLEMENTS } from '../homepage-design-catalog.js';
import { CHURCH_THEMES as PUBLIC_THEMES } from '../churches-route.js';

test('twelve church themes, matching the public /churches catalogue ids', () => {
  assert.equal(CHURCH_THEMES.length, 12);
  assert.deepEqual(CHURCH_THEMES.map((t) => t.id), PUBLIC_THEMES.map((t) => t.id));
  assert.equal(new Set(CHURCH_THEMES.map((t) => t.design.index)).size, 12, 'distinct base designs');
});

test('every church site gets the full design right (equal quality on every plan)', () => {
  assert.equal(CHURCH_DESIGN_PLAN, 'S4');
  const r = DESIGN_ENTITLEMENTS[CHURCH_DESIGN_PLAN];
  assert.ok(r.theme && r.compose && r.tune);
});

test('each preset passes the database validation rules and resolves through the shared engine', () => {
  for (const t of CHURCH_THEMES) {
    assert.equal(churchDesignError(t.design), null, t.id);
    const d = resolveChurchTheme(t.id, `church-${t.id}`);
    assert.equal(d.plan, 'S4', t.id);
    assert.equal(d.field.id, 'nonprofit', t.id);
    assert.equal(d.module.index, t.design.index, t.id);
    assert.equal(d.theme, t.design.theme, t.id);
    assert.equal(d.font, t.design.font, t.id);
    assert.equal(d.density, t.design.density, t.id);
    assert.equal(d.radius, t.design.radius, t.id);
    assert.deepEqual(d.order.slice(0, t.design.order.length), t.design.order, t.id);
  }
});

test('validator rejects what the database would reject', () => {
  const base = churchThemeDesign('modern');
  const bad = (patch) => churchDesignError({ ...base, ...patch });
  assert.equal(bad({ field: 'food' }), 'invalid_field');
  assert.equal(bad({ index: 501 }), 'invalid_index');
  assert.equal(bad({ modules: { hero: 'common-hero-51' } }), 'invalid_module');
  assert.equal(bad({ modules: { stage: 'common-stage-01' } }), 'invalid_module');
  assert.equal(bad({ order: ['hero'] }), 'invalid_order');
  assert.equal(bad({ order: ['about', 'about'] }), 'invalid_order');
  assert.equal(bad({ theme: 10 }), 'invalid_theme');
  assert.equal(bad({ font: 'comic' }), 'invalid_font');
  assert.equal(bad({ radius: 'blob' }), 'invalid_radius');
  assert.equal(churchThemeDesign('nope'), null);
  const copy = churchThemeDesign('modern'); copy.index = 1;
  assert.equal(churchThemeDesign('modern').index, 401, 'presets are immutable');
});

test('design history migration: RLS on, no direct grants, every restore/copy goes through homepage_design_save', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261208160000_homepage_design_history.sql', import.meta.url), 'utf8');
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on table public\.homepage_design_history from public, anon, authenticated, service_role;/);
  assert.doesNotMatch(sql, /create policy/i);
  assert.equal((sql.match(/return public\.homepage_design_save\(/g) || []).length, 2);
  assert.equal((sql.match(/public\.homepage_can_manage\(/g) || []).length, 4);
  assert.match(sql, /limit 30/);
  assert.doesNotMatch(sql, /grant execute[^;]*to anon/);
});

test('design history migration is promoted by the space lane, DEV before PROD, with a proof query', () => {
  const wf = readFileSync(new URL('../.github/workflows/deploy-space.yml', import.meta.url), 'utf8');
  const dev = wf.indexOf('apply_dev_migration "supabase/migrations/20261208160000_homepage_design_history.sql"');
  const prod = wf.indexOf('apply_migration "supabase/migrations/20261208160000_homepage_design_history.sql"');
  assert.ok(dev > 0 && prod > dev);
  assert.equal((wf.match(/'supabase\/migrations\/20261208160000_homepage_design_history\.sql'/g) || []).length, 2);
  assert.equal((wf.match(/"history_ready":true/g) || []).length, 2);
});
