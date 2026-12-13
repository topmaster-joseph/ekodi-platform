import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHECKIN_SITES, CHECKIN_SUBJECT_SITE, routeCheckin } from '../checkin-route.js';
import { PARTICIPATION_SITES, PARTICIPATION_ADMIN_SECTION, summarizeParticipation } from '../participation-admin.js';
import { SITE_MEMBER_MENUS } from '../site-member-menu.js';
import { getAdminMenuItem, getAdminMenuForSection } from '../admin-menu-registry.js';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sql = read('supabase/migrations/20261213150000_presence_participation_overview.sql');
const edge = read('supabase/functions/presence-attendance-api/index.ts');
const shell = read('shell/site-member-menu.js');

test('EKODI-PARTICIPATION-001: every site 마이페이지 subject maps to a QR participation site and Presence tenant', () => {
  for (const subject of Object.keys(SITE_MEMBER_MENUS)) {
    const key = CHECKIN_SUBJECT_SITE[subject];
    assert.ok(key && CHECKIN_SITES[key], `${subject} has a participation site`);
    assert.ok(edge.includes(`'${CHECKIN_SITES[key].tenant}'`), `${CHECKIN_SITES[key].tenant} allowed by the Presence API`);
    assert.ok(shell.includes(`${JSON.stringify(subject).replace(/"/g, subject.includes('-') ? "'" : '')}:'${key}'`) || shell.includes(`'${subject}':'${key}'`), `shell maps ${subject}`);
  }
  assert.deepEqual(PARTICIPATION_SITES.map((s) => [s.key, s.tenant]), Object.entries(CHECKIN_SITES).map(([k, v]) => [k, v.tenant]), 'admin panel lists exactly the check-in sites');
});

test('site 마이페이지 shows 참여현황 to members and 참여관리 only when the server grants it', () => {
  assert.match(shell, /'&mine=1'/);
  assert.match(shell, /'&overview=1'/);
  assert.match(shell, /if\(manage\.status===200&&manage\.data\)/, '참여관리 card only on a 200 from the staff-checked overview');
  assert.match(shell, /'\/checkin\/manage\?site='\+key/);
  assert.match(shell, /'\/checkin\/my\?site='\+key/);
  assert.match(shell, /fetch\('\/checkin\/api\?tenant='/, 'same-origin relay, no CSP widening on site pages');
  assert.doesNotMatch(shell, /innerHTML/);
});

test('최고관리자 sees the same site menu and, on /admin, a site select box for every site', () => {
  assert.match(sql, /exists\(select 1 from public\.profiles p where p\.user_id=p_actor and p\.platform_admin is true\)/);
  assert.match(sql, /presence_staff_allowed\(v_tenant,p_actor\)/);
  assert.match(sql, /revoke all on function public\.presence_qr_overview\(text,uuid\) from public,anon,authenticated/);
  assert.doesNotMatch(sql.slice(sql.indexOf('function public.presence_qr_overview')), /display_name|claimant_name|provisional_label/, 'summary carries no member names');
  assert.equal(PARTICIPATION_ADMIN_SECTION, 'participation');
  const item = getAdminMenuItem('participation');
  assert.equal(item.superAdminOnly, true);
  assert.equal(getAdminMenuForSection('participation')?.id, 'participation');
  const admin = read('participation-admin.js');
  assert.match(admin, /if \(session\?\.role !== 'super_admin'\) return deny\(\);/);
  assert.match(admin, /data-pt-site/);
  assert.match(admin, /\/checkin\/manage\?site=\$\{encodeURIComponent\(key\)\}&embed=1/);
  assert.match(read('scripts/build.mjs'), /'participation-admin\.js'/);
  assert.match(read('admin-canonical-routes.js'), /participation:'services'/);
  assert.deepEqual(summarizeParticipation([{ ok: true, open: [{}, {}], pending_total: 3 }, { ok: false }]), { sites: 2, reachable: 1, open: 2, pending: 3 });
});

test('same-origin relay forwards only the caller token and known keys', async () => {
  let seen = null;
  const fetcher = async (u, o) => { seen = { u, o }; return new Response('{"ok":true}', { status: 200 }); };
  const ok = await routeCheckin(new Request('https://ekodi.kr/checkin/api?tenant=cgma&overview=1&x=evil', { headers: { authorization: 'Bearer ' + 'a'.repeat(40) } }), fetcher);
  assert.equal(ok.status, 200);
  assert.match(seen.u, /presence-attendance-api\?tenant=cgma&overview=1$/);
  assert.equal(seen.o.headers.origin, 'https://ekodi.kr');
  // 청계면상인회 site key cgma uses Presence/auth tenant cheonggye (verified in production tenants 2026-12-13).
  assert.equal(CHECKIN_SITES.cgma.tenant, 'cheonggye');
  assert.match(shell, /cgma:'cheonggye'/);
  assert.equal((await routeCheckin(new Request('https://ekodi.kr/checkin/api?tenant=cgma'), fetcher)).status, 401);
  assert.equal((await routeCheckin(new Request('https://ekodi.kr/checkin/api?tenant=cgma', { method: 'DELETE', headers: { authorization: 'Bearer ' + 'a'.repeat(40) } }), fetcher)).status, 405);
  const manage = await routeCheckin(new Request('https://ekodi.kr/checkin/manage?site=cgma'));
  assert.match(manage.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.match(await manage.text(), /id="ckSitePick"/);
});
