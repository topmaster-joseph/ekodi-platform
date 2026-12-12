import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sql = read('supabase/migrations/20261206090000_church_member_registry.sql');
const api = read('supabase/functions/church-pastor-api/index.ts');
const page = read('church-pastor-admin-page.js');

test('registry migration extends private members with 교적 fields and never stores resident numbers', () => {
  for (const col of ['gender', 'birth_date', 'address', 'church_office', 'baptism_status', 'household_role', 'previous_church', 'left_on']) {
    assert.match(sql, new RegExp(`add column if not exists ${col}`));
  }
  assert.match(sql, /status in \('active','newcomer','inactive','transferred','deceased'\)/);
  assert.doesNotMatch(sql, /resident|jumin|rrn|주민번호 text/i);
});

test('registry history and audit are private and service-role only', () => {
  assert.match(sql, /create table if not exists church_private\.member_registry_events/);
  assert.match(sql, /revoke all privileges on church_private\.member_registry_events from anon, authenticated/);
  for (const fn of ['church_registry_list\\(text,text,text,integer\\)', 'church_registry_get\\(text,uuid,uuid\\)', 'church_registry_upsert\\(text,jsonb,uuid\\)', 'church_registry_event_add\\(text,jsonb,uuid\\)']) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn} from public,anon,authenticated`));
    assert.match(sql, new RegExp(`grant execute on function public\\.${fn} to service_role`));
  }
  assert.match(sql, /service role required/);
  assert.match(sql, /'registry\.view'/);
  // audit keeps field names only, not personal values
  assert.match(sql, /jsonb_build_object\('changed_fields',to_jsonb\(v_changed\)\)/);
});

test('church-pastor-api limits registry to pastoral roles (not finance or viewer)', () => {
  assert.match(api, /church_registry:\['senior_pastor','pastor','care_staff','staff'(,SITE_AI_AUDITOR)?\]/);
  assert.match(api, /church_registry:\['senior_pastor','pastor','staff'\]/);
  assert.match(api, /rpc\('church_registry_get'/);
  assert.match(api, /rpc\('church_registry_upsert'/);
  assert.match(api, /rpc\('church_registry_event_add'/);
  assert.doesNotMatch(api, /church_registry:\[[^\]]*(church_treasurer|church_finance|viewer)/);
});

test('admin people section is the 교적부 with card, history, CSP-safe print', () => {
  assert.match(page, /groups:CHURCH_ADMIN_MENU/); // single menu: CHURCH_ADMIN_MENU
  assert.match(read('church-admin-navigation.js'), /\{key:'people',label:'교적 · 가정'/);
  assert.match(page, /rest\('church_registry','limit=1000'\)/);
  assert.match(page, /church_registry_events/);
  assert.match(page, /registryPrintSheet/);
  assert.doesNotMatch(page, /window\.open\('','_blank'/);
  assert.match(page, /\['active','newcomer'\]\.includes/);
});

test('registry schema ships only through the receipt-gated protected workflow', () => {
  const wf = read('.github/workflows/deploy-church-member-registry-schema.yml');
  const sh = read('scripts/deploy-church-member-registry-schema.sh');
  const conv = read('scripts/converge-orchestrated-pr-merge.mjs');
  assert.match(wf, /environment: production/);
  assert.match(wf, /validate-ekodi-ai-change-orchestration\.mjs" --release/);
  assert.match(wf, /deploy-church-member-registry-schema\.sh lxcxwbdwwojjkgybbqii[\s\S]*deploy-church-member-registry-schema\.sh renzehysxirjilvdxacv/);
  assert.match(sh, /20261206090000_church_member_registry\.sql/);
  assert.match(sh, /church-member-registry-postflight\.sql/);
  assert.match(conv, /deploy-church-member-registry-schema\.yml\/dispatches/);
});

test('church admin menu cleanup: merged authority, no empty menus, left aligned', async () => {
  const nav = read('church-admin-navigation.js');
  const { CHURCH_ADMIN_MENU } = await import('../church-admin-navigation.js');
  const ids = CHURCH_ADMIN_MENU.map(g => g.id);
  assert.ok(!ids.includes('operations') && !ids.includes('pastoral-ai'));
  const authority = CHURCH_ADMIN_MENU.find(g => g.id === 'authority');
  assert.deepEqual(authority.tabs.map(t => t.key), ['access']);
  assert.deepEqual(authority.aliases, ['members']);
  assert.match(nav, /margin-left:0!important;margin-right:auto!important/);
  assert.doesNotMatch(nav, /max-width:1240px;margin-left:auto;margin-right:auto/);
  assert.match(nav, /\.admin-view-tabs\{display:none!important\}/);
  assert.match(page, /href=\\"\/ekodichurch\/admin\/members\\"|href="\/ekodichurch\/admin\/members"/);
});
