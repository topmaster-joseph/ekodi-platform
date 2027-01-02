import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { churchPastorAdminPage, churchPastorAdminScript, isChurchPastorAdminPath, churchPastorCanAccess, churchPastorSectionsForRole } from '../church-pastor-admin-page.js';

test('pastor admin route is scoped to canonical ekodichurch path', () => {
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin'), true);
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin/care'), true);
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin/attendance'), true);
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin/offerings'), true);
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin/banking'), true);
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin/accounting'), true);
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin/receipts'), true);
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin/reports'), true);
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin/chrome'), true);
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin/access/extra'), false);
  assert.equal(isChurchPastorAdminPath('/ekodi-church/admin'), false);
  assert.equal(isChurchPastorAdminPath('/ekodibiz/admin'), false);
  assert.equal(isChurchPastorAdminPath('/other-church/admin'), false);
});

test('one pastor admin page projects navigation from the church-local role', () => {
  assert.deepEqual(churchPastorSectionsForRole('senior_pastor'), ['overview','attendance','worship','care','calendar','ministry','offerings','banking','accounting','receipts','reports','documents','ai','chrome','access']);
  assert.deepEqual(churchPastorSectionsForRole('pastor'), ['overview','attendance','worship','care','calendar','ministry','reports','documents','ai']);
  assert.deepEqual(churchPastorSectionsForRole('church_treasurer'), ['overview','offerings','banking','accounting','receipts']);
  assert.deepEqual(churchPastorSectionsForRole('church_finance'), ['overview','offerings','banking','accounting','receipts']);
  assert.deepEqual(churchPastorSectionsForRole('care_staff'), ['overview','attendance','care','calendar','ministry','ai']);
  assert.deepEqual(churchPastorSectionsForRole('staff'), ['overview','attendance','worship','calendar','ministry','reports','documents']);
  assert.deepEqual(churchPastorSectionsForRole('viewer'), ['overview','worship','calendar']);
  assert.equal(churchPastorCanAccess('viewer','care'), false);
  assert.equal(churchPastorCanAccess('pastor','offerings'), false);
  assert.equal(churchPastorCanAccess('staff','accounting'), false);
  assert.equal(churchPastorCanAccess('church_finance','banking'), true);
  assert.equal(churchPastorCanAccess('church_finance','receipts'), true);
  assert.equal(churchPastorCanAccess('senior_pastor','chrome'), true);
  assert.equal(churchPastorCanAccess('pastor','chrome'), false);
  assert.equal(churchPastorCanAccess('pastor','access'), false);
  assert.equal(churchPastorCanAccess('care_staff','reports'), false);
});

test('pastor admin page is private-by-default', async () => {
  const response = churchPastorAdminPage();
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /data-ekodi-admin-sidebar/);
  assert.match(html, /data-ekodi-authority-scope="tenant"/);
  assert.equal(response.headers.get('x-ekodi-authority-scope'), 'tenant');
  assert.match(html, /noindex,nofollow,noarchive/);
  assert.match(html, /church-pastor-admin\.js/);
  assert.match(html, /목회자 운영/);
  assert.match(html, /<h1 id="pageTitle">교회 현황<\/h1>/);
  assert.match(html, /다음 예배·새가족·돌봄 후속 등 지금 확인할 교회 현황/);
  assert.match(html, /church-pastor-admin\.js\?v=20261206-cleanup/);
  assert.match(response.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
  assert.doesNotMatch(response.headers.get('content-security-policy') || '', /(?:api|workspace-api)\.ekodi\.kr/);
  assert.match(response.headers.get('cache-control') || '', /no-store/);
});

test('pastor admin client enforces church staff lookup before data modules', async () => {
  const response = churchPastorAdminScript();
  const source = await response.text();
  assert.match(source, /church_staff/);
  assert.match(source, /active=eq\.true/);
  assert.match(source, /권한이 없습니다/);
  // CHURCH-ROSTER-CARE-001 (2026-12-25): 돌봄·후속은 교인명부의 교인별 이력으로 합쳤고 이 화면은 그곳으로 넘긴다.
  assert.doesNotMatch(source, /church_care_tasks/);
  assert.match(source, /ekodichurch\/my\/\?tab=site&admin=roster/);
  assert.match(source, /church_offerings/);
  assert.match(source, /church_ledger_entries/);
  assert.match(source, /church_receipt_requests/);
  assert.match(source, /church_attendance/);
  assert.match(source, /개인별 출결현황/);
  assert.match(source, /church_attendance_summary/);
  assert.match(source, /current_streak/);
  assert.match(source, /last_absence_date/);
  assert.match(source, /church_groups/);
  assert.match(source, /church_group_members/);
  assert.match(source, /church_group_attendance/);
  assert.match(source, /조직별 출석/);
  assert.match(source, /기존 개인 출결을 소속기간 기준으로 집계/);
  assert.match(source, /church_treasurer/);
  assert.match(source, /senior_pastor/);
  assert.match(source, /noRoleSpecificAdminPages/);
  assert.match(source, /ekodi:tenant-context/);
  assert.match(source, /canSection\(section\)/);
  assert.match(source, /로그인 전에는 교인·돌봄·사역 데이터와 목회자 권한 정보를 표시하지 않습니다/);
  assert.doesNotMatch(source, /card\('현재 상태','로그인 전'/);
  assert.match(source, /Google 계정으로 관리자 확인/);
  assert.match(source, /https:\/\/ekodi\.kr\/workspace-api\/v1\/site-chrome/);
  assert.doesNotMatch(source, /https:\/\/(?:api|workspace-api)\.ekodi\.kr/);
});

test('production entry routes church admin before generic workspace admin', async () => {
  const source = await fs.promises.readFile(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.match(source, /churchPastorAdminPage/);
  assert.match(source, /church-pastor-admin\.js/);
  assert.match(source, /url\.pathname===\'\/ekodi-church\'/);
  assert.match(source, /\/ekodichurch/);
  const church = source.indexOf('isChurchPastorAdminPath(url.pathname)');
  const generic = source.indexOf('isWorkspaceAdminPath(url.pathname)');
  assert.ok(church >= 0 && generic > church);
  const wrangler = await fs.promises.readFile(new URL('../wrangler.site.toml', import.meta.url), 'utf8');
  assert.ok(wrangler.includes('"/ekodichurch*"'));
  assert.ok(wrangler.includes('"/ekodi-church*"'));
  assert.match(wrangler,/pattern = "ekodi\.kr\/ekodichurch\/admin\*"[\s\S]*zone_name = "ekodi\.kr"/);
});

test('pastor admin release contract requires nosniff and candidate-only rollback semantics', async () => {
  const page = await fs.promises.readFile(new URL('../church-pastor-admin-page.js', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /x-content-type-options':'nosn'/);
  assert.match(page, /x-content-type-options':'nosniff'/);
  const manifest = JSON.parse(await fs.promises.readFile(new URL('../deploy/manifests/shared-site.worker.json', import.meta.url), 'utf8'));
  const probe = manifest.worker.requests.find((item) => item.url === 'https://ekodi.kr/ekodichurch/admin');
  assert.equal(probe?.candidateVerify, false);
  assert.match(probe?.candidateVerifyReason || '', /run_worker_first bootstrap/);
  assert.equal(probe?.rollbackVerify, false);
  assert.ok(probe?.headerExpect?.includes('x-content-type-options: nosniff'));
});


test('church admin home prioritizes today, newcomers, care and worship follow-up', async () => {
  const source = await fs.promises.readFile(new URL('../church-pastor-admin-page.js', import.meta.url), 'utf8');
  assert.match(source, /교회 현황/);
  assert.match(source, /status=eq\.newcomer/);
  assert.match(source, /새가족 보기/);
  assert.match(source, /care:\['교인명부'/);
  assert.match(source, /예배 준비/);
});

test('church admin links channels to the shared tenant channel center and lets the senior pastor write', async () => {
  const script = await (await churchPastorAdminScript()).text();
  // The link lives in the single church menu (CHURCH_ADMIN_MENU) and is gated by the marketing capability.
  assert.match(script, /"key":"publishing","label":"채널 관리","owner":"workspace","capability":"marketing"/);
  assert.match(script, /SECTION_CAPABILITY=\{publishing:POLICY\.capabilities\.marketing,/);
  // The church page never renders channels itself; the path belongs to the shared workspace channel center.
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin/publishing'), false);
  const { isWorkspaceAdminPathShape } = await import('../workspace-route-policy.js');
  assert.equal(isWorkspaceAdminPathShape('/ekodichurch/admin/publishing'), true);
  const subject = fs.readFileSync(new URL('../channel-automation-subject.js', import.meta.url), 'utf8');
  const writeRoles = subject.match(/const WRITE_ROLES = new Set\(\[([^\]]*)\]\)/)?.[1] || '';
  assert.match(writeRoles, /'senior_pastor'/);
  // Owner approval covered the senior pastor only.
  assert.doesNotMatch(writeRoles, /'pastor'/);
});

test('church document archive is a reports-capability section backed by the church reports API', async () => {
  const fs = await import('node:fs');
  assert.equal(churchPastorCanAccess('pastor','documents'), true);
  assert.equal(churchPastorCanAccess('church_treasurer','documents'), false);
  assert.equal(churchPastorCanAccess('viewer','documents'), false);
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin/documents'), true);
  const control = fs.readFileSync(new URL('../church-reports-control.js', import.meta.url), 'utf8');
  assert.match(control, /\$\{PREFIX\}\/documents/);
  assert.match(control, /DOCUMENT_READ_ROLES/);
  const asset = fs.readFileSync(new URL('../church-reports-admin.js', import.meta.url), 'utf8');
  assert.match(asset, /ekodi:church-documents-ready/);
  assert.match(asset, /rel="noopener noreferrer"/);
  const migration = fs.readFileSync(new URL('../migrations/202611061500_church_documents_archive.sql', import.meta.url), 'utf8');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS church_documents/);
  assert.equal((migration.match(/'cdoc-2027-selfreliance-\d\d'/g) || []).length, 6);
});
