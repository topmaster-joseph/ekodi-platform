import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 2026-12-08: 정회원이 '내 가게 찾기'에서 목록에 없는 점포를 바로 가입신청 → 임원 승인 시 점포 생성·연결.
const api = readFileSync(new URL('../supabase/functions/access-api/index.ts', import.meta.url), 'utf8');

test('store registration is recorded even for an existing member; plain member requests keep the old rule', () => {
  assert.match(api, /const storeRequest=site!=="marketing"&&requestedRole!=="member"&&!!businessName;/);
  assert.match(api, /if\(site!=="marketing"&&!storeRequest&&\(access\?\.status==="active"\|\|access\?\.status==="pre_registered"\)\)return json\(req,\{ok:true,already_authorized:true,access\}\);/);
  assert.match(api, /if\(storeRequest\)q=q\.eq\("requested_role",requestedRole\)\.eq\("business_name",businessName\);/, 'duplicates are checked per store, not per person');
});

test('approval creates the store unpublished in the tenant and links the applicant', () => {
  assert.match(api, /if\(tenant&&\(row\.requested_role==="store_owner"\|\|row\.requested_role==="store_staff"\)&&row\.business_name\)store=await createRegisteredStore\(row\);/);
  assert.match(api, /insert\(\{tenant_id:row\.tenant_id,slug,name:clip\(row\.business_name,160\),public_phone:storeRegistrationPhone\(row\.applicant_note\),is_published:false,order_enabled:false\}\)/);
  assert.match(api, /if\(store\?\.id\)\{\s*const \{error:storeMemberErr\}=await admin\.from\("store_members"\)\.upsert\(\{store_id:store\.id,user_id:row\.user_id,role:row\.requested_role\}/);
});

test('store phone is read from the application note and validated', () => {
  const src = api.slice(api.indexOf('export function storeRegistrationPhone'), api.indexOf('async function createRegisteredStore'));
  const fn = new Function(`${src.replace('export ', '').replace('(note:unknown)', '(note)')}return storeRegistrationPhone;`)();
  assert.equal(fn('운영 상가명: A\n매장 전화: 061-452-1234\n대표자명: B'), '061-452-1234');
  assert.equal(fn('매장 전화: <script>'), null);
  assert.equal(fn('no phone'), null);
});

test('admin approval list labels a new-store request and shows its phone and business number', () => {
  const ui = readFileSync(new URL('../cgma-member-admin.js', import.meta.url), 'utf8');
  assert.match(ui, /item\.storeRequest\?'신규 점포':'신규 정회원'/);
  assert.match(ui, /storePhone&&`매장 \$\{storePhone\}`,row\.business_number&&`사업자 \$\{row\.business_number\}`/);
});

test('roster rows are compact and pinned so other admin styles cannot loosen them (2026-12-08)', () => {
  const css = readFileSync(new URL('../cgma-member-admin.css', import.meta.url), 'utf8');
  assert.match(css, /\.cgma-member-table tbody td\{padding:1px 6px!important;line-height:1\.2!important/);
  assert.match(css, /\.cgma-member-table td\.manage button\{min-height:20px!important/);
});
