// POINTS-DONATE-MEMBER-001 (2026-12-11): 활동포인트 → 사역·지역 응원 전환(비현금).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { releaseMigrations } from '../scripts/points-production-schema-release.mjs';

const read = p => readFile(new URL(`../${p}`, import.meta.url), 'utf8');
const sql = (await read('supabase/migrations/20261211120000_ekodi_points_member_donations.sql')).replace(/^\s*--.*$/gm, '');
const js = await read('my/points/app.js');
const html = await read('my/points/index.html');

test('migration ships with the owner-approved points schema release', () => {
  const [m] = releaseMigrations(['20261211120000_ekodi_points_member_donations.sql']);
  assert.equal(m?.version, '20261211120000');
  assert.doesNotMatch(sql, /^\s*(begin|commit|rollback)\s*;/im);
});

test('member donation resolves the person from auth.uid and keeps points non-cash', () => {
  assert.match(sql, /resolve_person_for_auth\(auth\.uid\(\)\)/);
  assert.match(sql, /p_points not between 1 and 5000/);
  assert.match(sql, /v_recent \+ p_points > 20000/);
  assert.match(sql, /ekodi_points_private\.donate_points\(p_campaign, v_person, p_points, p_event_key\)/);
  assert.match(sql, /from public, anon, authenticated;\s*grant execute[^;]+to authenticated;/);
  assert.doesNotMatch(sql, /p_user|p_person|email/i, 'no client-supplied identity');
  assert.doesNotMatch(sql, /'user_id',|'person_id',/, 'campaign list never exposes donors');
});

test('points page: 포인트 쓰기 tab, confirmation, textContent only', () => {
  assert.match(html, /data-points-tab="give">포인트 쓰기</);
  assert.match(html, /id="giveSection"[^>]*data-points-give="v1"/);
  assert.match(html, /기부금영수증이 발급되지 않습니다/);
  assert.match(js, /sb\.rpc\('ekodi_points_my_donate',\{p_campaign:giveCampaign\.value,p_points:points,p_event_key:giveEventKey\(\)\}\)/);
  assert.match(js, /window\.confirm\(/);
  assert.match(js, /'donate:'\+String\(raw\)/);
  const giveBlock = js.slice(js.indexOf('POINTS-DONATE-MEMBER-001'), js.indexOf('async function loadWallet'));
  assert.doesNotMatch(giveBlock, /innerHTML/);
  assert.match(html, /\/my\/points\/app\.js\?v=20261211-give-v1/);
});
