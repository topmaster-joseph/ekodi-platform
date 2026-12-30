import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ekodiBizHomepageRoute } from '../ekodibiz-homepage-service-page.js';

const page = async (p) => { const u = new URL('https://ekodi.kr' + p); return ekodiBizHomepageRoute(new Request(u), u).text(); };

test('church application asks for church address and senior pastor, only for the church type', async () => {
  const h = await page('/homepage');
  assert.match(h, /<div id="churchFields" class="church-fields" hidden data-church-apply-fields>/);
  assert.match(h, /id="churchAddress"/); assert.match(h, /id="churchPastor"/);
  assert.match(h, /cf\.hidden=audience\(\)\.id!=='church'/);
  assert.match(h, /church_address:audience\(\)\.id==='church'\?v\('churchAddress'\):''/);
  assert.match(h, /'교회 주소: '\+\(v\('churchAddress'\)\|\|'-'\)/);
  for (const s of h.match(/<script>([\s\S]*?)<\/script>/g) || []) assert.doesNotThrow(() => new Function(s.replace(/<\/?script>/g, '')));
  const a = await page('/homepage/admin?view=requests');
  assert.match(a, /data-hp-church-facts/);
});

test('migration: site address filled from the application, roster sync is admin-only with source, admin list shows church facts', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20261230130000_church_apply_facts_roster_sync.sql', import.meta.url), 'utf8');
  assert.match(sql, /before insert on public\.homepage_sites/);
  assert.match(sql, /if coalesce\(trim\(new\.address\),''\) = '' and new\.request_id is not null/);
  const sync = sql.slice(sql.indexOf('function public.church_service_registry_sync_from_roster('));
  assert.match(sync.slice(0, 600), /homepage_subscription_is_admin\(\)/);
  assert.match(sync, /facts_source = '제135회 정기회 회원명부'/);
  assert.match(sync, /where r\.district = p_district and r\.name = v_name/);
  assert.match(sql, /as church_address, nullif\(left\(r\.options->>'church_pastor',40\),''\) as church_pastor/);
});

test('roster page (2-step verified) can push church facts; pastor = 담임 or 위임 minister', async () => {
  const js = await readFile(new URL('../sites/mokpo-presbytery/roster/roster.js', import.meta.url), 'utf8');
  assert.match(js, /text:'교회 사전 구축에 반영'/);
  assert.match(js, /m\.role==='담임'\|\|m\.role==='위임'/);
  assert.match(js, /rpc\/church_service_registry_sync_from_roster/);
  assert.match(js, /name:x\.church\+'교회'/);
  assert.match(js, /authorization:'Bearer '\+token/);
});
