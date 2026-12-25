import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { homepageOwnerMypagePath, homepageOwnerMypageHtml } from '../homepage-owner-mypage.js';
import { ekodiBizHomepageRoute, ekodiBizHomepageServiceHtml } from '../ekodibiz-homepage-service-page.js';

const route = (p) => ekodiBizHomepageRoute(new Request('https://ekodi.kr' + p), new URL('https://ekodi.kr' + p));

test('사이트별 마이페이지 주소: 목록·자료등록·운영관리, 잘못된 주소는 무시', () => {
  assert.deepEqual(homepageOwnerMypagePath('/homepage/my'), { slug: '', view: 'list' });
  assert.deepEqual(homepageOwnerMypagePath('/homepage/my/hp-177806ec'), { slug: 'hp-177806ec', view: 'materials' });
  assert.deepEqual(homepageOwnerMypagePath('/homepage/my/hp-177806ec/manage/'), { slug: 'hp-177806ec', view: 'manage' });
  for (const p of ['/homepage/my/HP-177806EC', '/homepage/my/hp-1/manage', '/homepage/my/hp-177806ec/admin', '/homepage/mine']) assert.equal(homepageOwnerMypagePath(p), null, p);
  const r = route('/homepage/my/hp-177806ec/manage');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-ekodi-route'), 'ekodibiz-homepage-owner-mypage');
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.match(r.headers.get('x-robots-tag'), /noindex/);
});

test('두 화면이 따로 있고 서로 오갈 수 있다', async () => {
  const m = await route('/homepage/my/hp-177806ec/materials').text();
  const o = await route('/homepage/my/hp-177806ec/manage').text();
  assert.match(m, /data-view="materials"/); assert.match(o, /data-view="manage"/);
  assert.match(m, /href="\/homepage\/my\/hp-177806ec\/materials" aria-current="page" data-my-tab="materials"/);
  assert.match(o, /href="\/homepage\/my\/hp-177806ec\/manage" aria-current="page" data-my-tab="manage"/);
  for (const h of [m, o]) {
    assert.match(h, /homepage_materials_get/); assert.match(h, /homepage_site_operations/);
    assert.match(h, /homepage_change_request_add/); assert.match(h, /homepage_materials_save/);
    assert.match(h, /data-ekodi-stats="off"/);
    for (const s of h.match(/<script>([\s\S]*?)<\/script>/g) || []) assert.doesNotThrow(() => new Function(s.replace(/<\/?script>/g, '')));
  }
  assert.doesNotMatch(homepageOwnerMypageHtml({ slug: '"><script>', view: 'manage' }), /"><script>/, '잘못된 slug는 화면에 넣지 않음');
});

test('자료등록은 고객 자료, 운영관리는 운영 항목을 맡는다', async () => {
  const src = await readFile(new URL('../homepage-owner-mypage.js', import.meta.url), 'utf8');
  for (const s of ['readiness', 'basic', 'photos', 'brief']) assert.match(src, new RegExp(`data-my-section="${s}"`));
  for (const s of ['stage', 'subscription', 'content', 'changes', 'pro']) assert.match(src, new RegExp(`data-my-section="${s}"`));
  for (const f of ['brand_colors', 'mood', 'menus', 'references', 'copy_text', 'logo']) assert.ok(src.includes(f), f);
  assert.match(src, /자료 제출 완료/);
  assert.match(src, /이번 달 '\+\(q\.used\|\|0\)\+' \/ '\+\(q\.quota\|\|0\)\+'회/);
});

test('DB: 본인·관리자만, 자료는 정리 후 저장, 수정 요청은 요금제별 월 횟수', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20261226010000_homepage_owner_materials_operations.sql', import.meta.url), 'utf8');
  for (const fn of ['homepage_materials_get', 'homepage_materials_save', 'homepage_change_request_add', 'homepage_site_operations']) {
    const body = sql.slice(sql.indexOf(`function public.${fn}(`));
    assert.match(body.slice(0, 600), /homepage_can_manage\(v_slug\)/, fn);
    assert.match(sql, new RegExp(`grant execute on function public\\.${fn}\\([^)]*\\) to authenticated;`));
  }
  assert.match(sql, /when 'S1' then 1 when 'S2' then 3 when 'S3' then 5 when 'S4' then 10/);
  assert.match(sql, /'\^https:\/\/\[\^\\s<>"\]\+\$'/);
  assert.match(sql, /'\/logo-\[A-Za-z0-9\._-\]\{1,100\}\$'/);
  assert.match(sql, /revoke all on table public\.homepage_site_materials from public, anon, authenticated, service_role;/);
  assert.match(sql, /revoke all on table public\.homepage_change_requests from public, anon, authenticated, service_role;/);
  const deploy = await readFile(new URL('../.github/workflows/deploy-space.yml', import.meta.url), 'utf8');
  assert.match(deploy, /apply_migration "supabase\/migrations\/20261226010000_homepage_owner_materials_operations\.sql"/);
});

test('신청 완료·내 홈페이지·공개 안내 메일에서 두 화면으로 이어진다', () => {
  const html = ekodiBizHomepageServiceHtml();
  assert.match(html, /id="doneMyWrap" hidden/);
  assert.match(html, /\$\('doneMy'\)\.href='\/homepage\/my\/'\+mySlug\+'\/materials'/);
  assert.match(html, /\/homepage\/my\/'\+hpEsc\(r\.site_slug\)\+'\/manage/);
  assert.match(html, /<a href="\/homepage\/my">사이트별 마이페이지 열기 →<\/a>/);
});
