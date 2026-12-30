import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ekodiBizHomepageRoute } from '../ekodibiz-homepage-service-page.js';
import { churchPreviewHtml, routeChurchPreview } from '../church-preview-route.js';

const page = async (p) => { const u = new URL('https://ekodi.kr' + p); return ekodiBizHomepageRoute(new Request(u), u).text(); };
const sql = () => readFile(new URL('../supabase/migrations/20261230170000_church_registry_all_districts_admin_view.sql', import.meta.url), 'utf8');

test('roster sync pre-builds missing churches privately, only for the five 목포노회 districts, admin-only', async () => {
  const s = await sql();
  const sync = s.slice(s.indexOf('function public.church_service_registry_sync_from_roster('), s.indexOf('function public.church_service_admin_view('));
  assert.match(sync.slice(0, 700), /homepage_subscription_is_admin\(\)/);
  assert.match(sync, /p_district !~ '\^\(목포\|목포동\|신안\|신안동부\|함무\)시찰\$'/);
  assert.match(sync, /insert into church_service\.registry/);
  assert.match(sync, /'draft', v_order, '제135회 정기회 회원명부', now\(\)\)/);
  assert.match(sync, /on conflict \(presbytery, district, name\) do nothing/);
  assert.match(sync, /'created',v_created/);
  assert.match(s, /revoke all on function public\.church_service_registry_sync_from_roster\(text, jsonb\) from public;/);
});

test('admin view link: admin-only, 30 minutes, keeps draft state; preview accepts it only for drafts', async () => {
  const s = await sql();
  const view = s.slice(s.indexOf('function public.church_service_admin_view('), s.indexOf('function public.church_service_preview('));
  assert.match(view, /homepage_subscription_is_admin\(\)/);
  assert.match(view, /now\(\) \+ interval '30 minutes'/);
  assert.doesNotMatch(view, /update church_service\.registry/);
  assert.match(s, /grant execute on function public\.church_service_admin_view\(bigint\) to authenticated;/);
  assert.match(s, /r\.site_state in \('preview', 'approved'\) or \(t\.admin_view and r\.site_state = 'draft'\)/);
  assert.match(s, /'address', case when r\.facts_source is not null then r\.address end/);
});

test('preview page shows verified address and pastor, and an admin banner for admin views', () => {
  const h = churchPreviewHtml({ name: '평산교회', presbytery: '목포노회', district: '함무시찰', address: '전남 무안군 <x>', pastor_name: '홍길동', admin_view: true });
  assert.match(h, /data-ch-address>전남 무안군 &lt;x&gt;</);
  assert.match(h, /data-ch-pastor>담임목사 홍길동</);
  assert.match(h, /data-ch-admin-view/);
  const plain = churchPreviewHtml({ name: '평산교회', presbytery: '목포노회', district: '함무시찰' });
  assert.doesNotMatch(plain, /data-ch-admin-view|data-ch-address/);
  assert.match(plain, /교회 확인 후 채워집니다/);
});

test('preview route still 404s without a valid token', async () => {
  const r = await routeChurchPreview(new Request('https://ekodi.kr/churches/preview/ch-abcdefghij'), { fetchImpl: async () => { throw new Error('no'); } });
  assert.equal(r.status, 404);
});

test('admin churches view: presbytery/district tabs, grouped list, name opens admin preview', async () => {
  const a = await page('/homepage/admin?view=churches');
  assert.match(a, /role="tablist" aria-label="노회·시찰회" data-ch-tabs/);
  assert.match(a, /data-ch-group/);
  assert.match(a, /data-ch-view="/);
  assert.match(a, /hpRpc\('church_service_admin_view',\{p_registry_id:/);
  assert.match(a, /window\.open\('about:blank','_blank'\)/);
  for (const s of a.match(/<script>([\s\S]*?)<\/script>/g) || []) assert.doesNotThrow(() => new Function(s.replace(/<\/?script>/g, '')));
  const js = await readFile(new URL('../sites/mokpo-presbytery/roster/roster.js', import.meta.url), 'utf8');
  assert.match(js, /비공개로 새로 사전 구축: '\+made\+'곳'/);
});
