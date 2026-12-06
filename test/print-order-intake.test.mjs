import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const base=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,base),'utf8');
const sql=read('supabase/migrations/20261201124000_print_order_intake.sql');
const js=read('print-studio/orders.js');
const studio=read('print-studio/studio.js');
const html=read('print-studio/index.html');
const css=read('print-studio/studio.css');
const headers=read('_headers');
const deploy=read('.github/workflows/deploy-site-core.yml');
const dispatch=read('scripts/converge-orchestrated-pr-merge.mjs');

test('Print returns to its exact current path through a constrained central login realm',()=>{
  const auth=read('auth-site/client-auth.js');
  assert.match(auth,/print:\{name:'에코디인쇄',returnTo:'https:\/\/ekodi\.kr\/print\/'/);
  assert.match(js,/\/auth\/\?site=print&return_to=/);
  assert.match(js,/location\.origin\+location\.pathname\+location\.search/);
  assert.doesNotMatch(html,/href="\/auth\/\?site=biz/);
});

test('one-stop print editor contains a real form, user order history and role-gated operations',()=>{
  new vm.Script(js,{filename:'print-studio/orders.js'});
  new vm.Script(studio,{filename:'print-studio/studio.js'});
  for(const id of new Set([...js.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1])))
    assert.ok(html.includes('id="'+id+'"'),'missing HTML id '+id);
  for(const id of ['printOrderForm','serviceMode','fulfillmentMode','artworkFile','requestConsent','submitPrintOrder','printOrderList','printLogin','operatorPanel','printOperatorList'])
    assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(html,/<script defer src="\/print\/orders\.js"><\/script>/);
  assert.match(studio,/EKODIPrintOrders\.open/);
  assert.doesNotMatch(js,/mailto:/);
  assert.match(css,/\.orderform/);
});
test('customer quote approval is a separate immutable consent, not a payment action',()=>{
  for(const marker of ['print_requests','print_quotes','print_quote_acceptances','print_fulfillment_events','print_delivery_details'])
    assert.match(js,new RegExp(marker));
  assert.match(js,/print-quote-accept-2026-12/);
  assert.match(js,/agreed_total_krw/);
  assert.match(html,/견적 승인 자체는 결제나 발주가 아닙니다/);
  assert.doesNotMatch(js,/\/payments\/charge|\/payment\/confirm|\/vendor\/order\/create/);
  assert.match(js,/crypto\.randomUUID\(\)/);
  assert.match(js,/idempotency|requestKey/i);
});
test('private file storage never sends raw SVG, script-bearing documents or public links',()=>{
  assert.match(sql,/INSERT INTO storage\.buckets\([^)]*\)/);
  assert.match(sql,/ekodi-print-artwork/);
  assert.match(sql,/false,20971520,ARRAY\['image\/jpeg','image\/png','application\/pdf'\]/);
  assert.match(sql,/print_artwork_owner_new_upload/);
  assert.match(sql,/storage\.foldername\(name\)/);
  assert.match(js,/application\/pdf/);
  assert.match(js,/image\/jpeg/);
  assert.match(js,/image\/png/);
  assert.match(js,/x-upsert':'false'/);
  assert.match(js,/\/storage\/v1\/object\/authenticated\/ekodi-print-artwork/);
  assert.doesNotMatch(js,/publicUrl|createSignedUploadUrl|service_role/);
});
test('staff are independently provisioned, client cannot insert its own authorization',()=>{
  for(const table of ['print_service_operators','print_requests','print_quotes','print_quote_acceptances','print_fulfillment_events','print_delivery_details'])
    assert.match(sql,new RegExp('ALTER TABLE public\\.'+table+' ENABLE ROW LEVEL SECURITY'));
  assert.match(sql,/REVOKE ALL ON public\.print_service_operators FROM anon, authenticated/);
  assert.match(sql,/GRANT SELECT ON public\.print_service_operators TO authenticated/);
  assert.match(sql,/print_quotes_staff_issue_only/);
  assert.match(sql,/print_acceptances_owner_exact_quote/);
  assert.match(sql,/print_events_authorized_operator_only/);
  assert.match(sql,/print_payment_manager_only/);
  assert.match(sql,/print_event_missing_prerequisite/);
  assert.match(sql,/print_delivery_only_after_customer_quote_approval/);
  assert.match(sql,/print_intake_daily_limit/);
  assert.doesNotMatch(sql,/GRANT (?:UPDATE|DELETE|ALL) ON public\.print_requests TO authenticated/);
});
test('only EKODI Supabase is allowed for secure customer requests; no global CSP relaxation',()=>{
  const head=headers.slice(headers.indexOf('# EKODI PRINT:'),headers.indexOf('# Proposal Studio'));
  const sections=head.match(/connect-src 'self' https:\/\/renzehysxirjilvdxacv\.supabase\.co/g)||[];
  assert.equal(sections.length,3);
  assert.match(head,/script-src 'self'; style-src 'self'/);
  assert.doesNotMatch(head,/unsafe-inline|script-src \*/);
  assert.match(headers,/^\/\*\n  X-Content-Type-Options: nosniff/m);
  assert.match(deploy,/print-studio\/\*\*/);
  assert.match(dispatch,/file\.startsWith\('print-studio\/'\)/);
  assert.match(dispatch,/const printIntakeSchemaTouched=/);
  assert.match(dispatch,/deploy-print-intake-schema\.yml\/dispatches/);
});


test('Print manager activation requires explicit consent and an existing verified platform admin identity',()=>{
  const migration=read('supabase/migrations/20261201183500_print_manager_activation.sql');
  const proof=read('scripts/sql/print-manager-activation-postflight.sql');
  for(const marker of [
    'SECURITY DEFINER', "SET search_path=''", 'p.platform_admin=true',
    'u.email_confirmed_at IS NOT NULL','u.is_anonymous,false',
    'u.deleted_at IS NULL','granted_by=EXCLUDED.granted_by',
    "REVOKE ALL ON FUNCTION public.print_activate_manager() FROM PUBLIC,anon,authenticated",
    'GRANT EXECUTE ON FUNCTION public.print_activate_manager() TO authenticated',
    'print_operator_activation_audit','ALTER TABLE public.print_operator_activation_audit ENABLE ROW LEVEL SECURITY'
  ])assert.ok(migration.includes(marker),marker);
  assert.match(migration,/VALUES\(caller,'manager',true,caller,now\(\)\)/);
  assert.doesNotMatch(migration,/email\s*=\s*['"][^'"]+['"]/i);
  assert.doesNotMatch(migration,/send_payment|charge_card|place_vendor_order/i);
  assert.match(proof,/anon_cannot_activate/);
  assert.match(proof,/client_cannot_grant/);
  for(const id of ['managerActivationPanel','managerActivateConsent','activatePrintManager','managerActivateStatus'])
    assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(js,/await rest\('\/rest\/v1\/rpc\/is_platform_admin'\)/);
  assert.match(js,/await rest\('\/rest\/v1\/rpc\/print_activate_manager',\{method:'POST',body:\{\}\}\)/);
  assert.match(js,/if\(!\$\('managerActivateConsent'\)\.checked\)return/);
  assert.doesNotMatch(js,/\/rest\/v1\/print_service_operators['"]\s*,\s*\{\s*method:\s*['"]POST/);
});

test('Print manager activation is a protected release with audit RLS, not a public registration path',()=>{
  const workflow=read('.github/workflows/deploy-print-intake-schema.yml');
  assert.match(workflow,/PINNED_MANAGER_BLOB:/);
  assert.match(workflow,/Verify development manager activation controls/);
  assert.match(workflow,/Apply guarded Print manager activation to production/);
  assert.match(workflow,/Verify production manager activation safeguards/);
  assert.match(dispatch,/20261201183500_print_manager_activation\.sql/);
  assert.match(dispatch,/print-manager-/);
});


test('admin quick-order is server-verified, owner-scoped, and shares explicit customer consent',()=>{
  assert.match(js,/quick\.id='printAdminQuickOrder'; quick\.hidden=true/);
  assert.match(js,/const centralAdmin=await confirmedAdmin\(auth\)/);
  assert.match(js,/renderQuick\(auth,ownerRows,epoch,savedRows\)/);
  assert.match(js,/r\.owner_id===auth\.userId&&ownId\(r\.id\)/);
  assert.match(js,/await rest\('\/rest\/v1\/rpc\/is_platform_admin'\)\)===true&&sameAuth\(auth\)/);
  assert.match(js,/defaultQty=\{cards:200,banners:1,flyers:100,posters:1,stickers:100,booklets:10\}/);
  assert.match(js,/!Number\.isInteger\(q\)\|\|q<1\|\|q>100000/);
  assert.match(js,/form\.reset\(\);resetPreflight\(\);\s*if\(open\(next,auth\.userId\)\)/);
  assert.match(js,/serviceMode'\)\.value='ready_to_print'/);
  assert.match(js,/preparedOwner=adminPreparedOwner/);
  assert.match(js,/adminPreparedOwner!==preparedOwner\|\|preparedOwner!==auth\.userId\|\|!await confirmedAdmin\(auth\)\|\|adminPreparedOwner!==preparedOwner/);
  assert.match(js,/if\(epoch!==quickEpoch\|\|!sameAuth\(auth\)\)return/);
  assert.match(js,/window\.addEventListener\('storage'/);
  assert.match(js,/if\(adminOwner\)\{try\{sessionStorage\.removeItem\(PENDING_KEY\)/);
  assert.match(js,/원본 파일은 자동 복제하지 않으며/);
  assert.match(js,/if\(\$\('serviceMode'\)\.value==='ready_to_print'&&!file\)/);
  assert.match(html,/id="requestConsent" required/);
  assert.equal([...js.matchAll(/method:'POST',body:payload,headers:\{prefer:'return=representation'\}/g)].length,1);
});


test('pre-order design registration is private, immutable and separate from quote intake',()=>{
  const migration=read('supabase/migrations/20261207014000_print_saved_designs.sql');
  for(const marker of ['p.platform_admin=true','u.email_confirmed_at IS NOT NULL','ALTER TABLE public.print_saved_designs ENABLE ROW LEVEL SECURITY','GRANT SELECT,INSERT ON public.print_saved_designs TO authenticated','owner_id=(select auth.uid())','ekodi-print-designs',"'ekodi-print-designs',false,20971520",'UNIQUE(owner_id,product_key,title,format_label,sha256)'])
    assert.ok(migration.includes(marker),marker);
  assert.doesNotMatch(migration,/GRANT[^;]*(UPDATE|DELETE|ALL)[^;]*ON public\.print_saved_designs TO authenticated/i);
  assert.match(js,/crypto\.subtle\.digest\('SHA-256'/);
  assert.match(js,/blob\.size!==row\.byte_size\|\|await designHash\(blob\)!==row\.sha256/);
  assert.match(js,/await readDesign\(row,auth\);\s*return row/);
  assert.match(js,/저장|등록번호/);
  assert.match(js,/selectedSaved\?await readDesign\(selectedSaved,auth\):null/);
  assert.match(js,/transfer\.items\.add\(selectedFile\)/);
  assert.match(js,/파일 등록만 수행하며 견적·주문·결제는 발생하지 않습니다/);
  const registration=js.slice(js.indexOf('async function registerDesign'),js.indexOf('function renderQuick'));
  assert.doesNotMatch(registration,/print_requests|print_quotes|payment|vendor_order/);
});
