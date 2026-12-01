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

test('Print is a dedicated same-origin central login realm with exact return URL',()=>{
  const auth=read('auth-site/client-auth.js');
  const registry=JSON.parse(read('config/ecosystem-services.json'));
  const print=registry.services.find(s=>s.id==='print');
  assert.ok(print,'Print service registered in EKODI ecosystem');
  assert.equal(print.url,'https://ekodi.kr/print/');
  assert.equal(print.homepage,false);
  assert.match(read('ekodi-service-manifest.js'),/id:'print',name:'에코디인쇄',shortName:'Print',url:'https:\/\/ekodi\.kr\/print\/'/);
  assert.match(auth,/print:\{name:'에코디인쇄',returnTo:'https:\/\/ekodi\.kr\/print\/'/);
  assert.match(js,/\/auth\/\?site=print&return_to=/);
  assert.match(js,/location\.origin\+location\.pathname\+location\.search/);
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
