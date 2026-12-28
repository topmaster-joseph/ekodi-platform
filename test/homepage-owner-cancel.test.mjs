// HOMEPAGE-OWNER-CANCEL-001 (2026-12-28 소유자 지시): 해지 신청 접수 + 공개 중단, 결제 무변경, 데이터 보존
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { homepageOwnerMypageResponse } from '../homepage-owner-mypage.js';

const sql = readFileSync(new URL('../supabase/migrations/20261228120000_homepage_owner_cancel_request.sql', import.meta.url), 'utf8');

test('cancel request is owner/manager-only, unpublishes, keeps data and never touches billing', () => {
  assert.match(sql, /if not public\.homepage_can_manage\(v_slug\) then return jsonb_build_object\('ok', false, 'error', 'forbidden'\)/);
  assert.match(sql, /set status = 'cancelled', cancel_requested_at = now\(\), cancel_reason = v_reason/);
  assert.match(sql, /update public\.homepage_sites set published = false/);
  assert.doesNotMatch(sql, /delete\s+from|drop\s+(table|function)|truncate/i);
  assert.doesNotMatch(sql, /ekodipay|toss_|billing_key/i, 'no payment tables or keys are touched');
  assert.match(sql, /grant execute on function public\.homepage_owner_cancel_request\(text, text\) to authenticated;/);
  assert.doesNotMatch(sql, /to anon/);
});

test('deploy applies the migration DEV before PROD with the destructive-SQL guard', () => {
  const wf = readFileSync(new URL('../.github/workflows/deploy-space.yml', import.meta.url), 'utf8');
  const f = 'supabase/migrations/20261228120000_homepage_owner_cancel_request.sql';
  const guard = wf.indexOf(`truncate' "${f}"`), dev = wf.indexOf(`apply_dev_migration "${f}"`), prod = wf.indexOf(`apply_migration "${f}"`);
  assert.ok(guard > 0 && dev > guard && prod > dev);
});

test('My page offers a confirmed cancellation request and explains what happens', async () => {
  const html = await homepageOwnerMypageResponse({ slug: 'hp-aaaaaaaa', view: 'manage', head: false, clientHelpers: '' }).text();
  assert.match(html, /구독 해지 신청/);
  assert.match(html, /hpRpc\('homepage_owner_cancel_request',\{p_slug:SLUG,p_reason:f\.reason\.value\}\)/);
  assert.match(html, /window\.confirm\('정말 해지를 신청할까요\?/);
  assert.match(html, /자료와 기록은 지우지 않습니다/);
  for (const js of html.split('<script>').slice(1).map((x) => x.split('</script>')[0])) assert.doesNotThrow(() => new vm.Script(js));
});
