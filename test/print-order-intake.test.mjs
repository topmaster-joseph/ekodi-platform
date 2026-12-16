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

test('owner print workspace uses existing verified platform identity and only owned private artwork',()=>{
  for(const id of ['ownerPrintWorkspace','ownerPrintKind','ownerPrintDesign','ownerPrintFile','ownerPrintName','ownerPrintFormat','ownerPrintQuantity','ownerPrintPreset','ownerPrintPrepare','headerPrintLogin'])
    assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(html,/id="ownerPrintWorkspace" hidden/);
  assert.match(js,/showOwnerWorkspace\(ownerRows,auth,centralAdmin\)/);
  assert.match(js,/x.owner_id===auth.userId&&ownId\(x.id\)/);
  assert.match(js,/if\(\(await rest\('\/rest\/v1\/rpc\/is_platform_admin'\)\)!==true\)throw Error\('authorization_required'\)/);
  assert.match(js,/storageList\(auth.userId,row.id\)/);
  assert.match(js,/revision!==ownerFileRevision/);
  assert.match(js,/form.reset\(\);\s*open\(\{kind,format,quantity/);
  assert.match(js,/\$\('serviceMode'\).value='ready_to_print'/);
  assert.match(js,/transfer.items.add\(file\)/);
  assert.match(js,/hideOwnerWorkspace\(\);form.reset\(\);panel.hidden=true/);
});
test('owner quantity counts finished flyers and rounds A4 sheet estimate upward',()=>{
  const fields={ownerPrintQuantity:{value:'501'},ownerPrintKind:{value:'flyers'},ownerPrintFormat:{value:'A4 세로 4분할 재단'},ownerPrintCount:{textContent:''}};
  const source=js.slice(js.indexOf('  function ownerCount(){'),js.indexOf('  function resetOwnerFiles(){'));
  const context=vm.createContext({$:id=>fields[id]});
  new vm.Script(source+';globalThis.count=ownerCount;').runInContext(context);
  assert.equal(context.count(),true);
  assert.match(fields.ownerPrintCount.textContent,/501개.*126매/);
  fields.ownerPrintQuantity.value='0';context.count();
  assert.match(fields.ownerPrintCount.textContent,/정수/);
  fields.ownerPrintQuantity.value='500';fields.ownerPrintKind.value='cards';
  assert.equal(context.count(),false);
  assert.doesNotMatch(fields.ownerPrintCount.textContent,/A4 원지/);
});
