import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { storeAdminScript, storeAdminCanAccess } from '../store-admin-engine.js';

const migration=await readFile(new URL('../supabase/migrations/20260922224000_store_delivery_menu_batch_sync.sql',import.meta.url),'utf8');

test('canonical menu batch queue fans one menu change out to selected mapped platform listings',()=>{
  assert.match(migration,/store_platform_menu_batch_queue/);
  assert.match(migration,/p_menu_item_id uuid/);
  assert.match(migration,/p_providers text\[\]/);
  assert.match(migration,/l\.menu_item_id=p_menu_item_id/);
  assert.match(migration,/external_item_ref is not null/);
  assert.match(migration,/cardinality\(v_requested\)=0/);
  assert.match(migration,/l\.provider=any\(v_requested\)/);
  assert.match(migration,/canonical_menu_batch/);
  assert.match(migration,/baemin','coupang_eats','yogiyo','ddangyo','mukkebi','daangn','naver_order/);
});

test('batch queue preserves human approval and official-adapter execution boundaries',()=>{
  assert.match(migration,/v_action not in \('price','available','sold_out','hidden'\)/);
  assert.match(migration,/source_kind='official_api'/);
  assert.match(migration,/needs_connection/);
  assert.match(migration,/user_approved/);
  assert.match(migration,/v_queued/);
  assert.match(migration,/v_needs_connection/);
  assert.match(migration,/public\.can_manage_store_user_site/);
  assert.doesNotMatch(migration,/update\s+public\.store_channel_menu_listings/i);
});

test('store menu admin exposes multi-platform price, sale, sold-out and hide controls',async()=>{
  assert.equal(storeAdminCanAccess('store_owner','menu'),true);
  const script=await storeAdminScript().text();
  assert.match(script,/통합 메뉴 일괄관리/);
  assert.match(script,/data-batch-provider/);
  assert.match(script,/data-batch-menu-action="price"/);
  assert.match(script,/data-batch-menu-action="available"/);
  assert.match(script,/data-batch-menu-action="sold_out"/);
  assert.match(script,/data-batch-menu-action="hidden"/);
  assert.match(script,/store_platform_menu_batch_queue/);
  assert.match(script,/p_menu_item_id/);
  assert.match(script,/p_providers/);
  assert.match(script,/공식 쓰기 어댑터/);
});


test('menu actions fail closed until a provider has a real official write connection',async()=>{
  const script=await storeAdminScript().text();
  assert.match(script,/function providerWriteReady/);
  assert.match(script,/source_kind==='official_api'/);
  assert.match(script,/function deliveryMenuReadiness/);
  assert.match(script,/실제 쓰기 연결 0개/);
  assert.match(script,/플랫폼 메뉴 매핑 없음/);
  assert.match(script,/기준메뉴 원장 없음/);
  assert.match(script,/data-batch-provider value=.*disabled/);
  assert.match(script,/checked:not\(:disabled\)/);
  assert.match(script,/공식 쓰기 연결 필요/);
  assert.match(script,/쓰기 가능/);
  assert.match(script,/파트너 필요/);
  assert.match(script,/연결 전에는 실제 메뉴 변경을 성공으로 표시하지 않습니다/);
});


test('batch menu writes require explicit eligible provider choice, confirmation and per-row pending lock',async()=>{
  const source=await readFile(new URL('../store-admin-engine.js',import.meta.url),'utf8');
  const menu=source.slice(source.indexOf('  function menuPanel(){'));
  assert.doesNotMatch(menu.slice(0,menu.indexOf('    bindPlatformImport();')),/writable\?'checked'/);
  assert.match(menu,/const disabled='disabled';/);
  const start=menu.indexOf("    // Require an explicit platform choice;");
  const end=menu.indexOf("    bindPlatformImport();",start);
  assert.ok(start>=0&&end>start);
  const code=menu.slice(start,end);
  const ready=new Set(['baemin','yogiyo']);
  function makeRow(id){
    const checks=['baemin','yogiyo','coupang_eats'].map(value=>({value,checked:false,disabled:!ready.has(value),addEventListener(_,fn){this.change=fn}}));
    const buttons=['sold_out','price','available'].map(batchMenuAction=>({dataset:{batchMenuAction},disabled:true}));
    const price={value:'12000',disabled:true};
    return {checks,buttons,price,dataset:{canonicalMenuId:id},querySelectorAll(q){
      if(q==='[data-batch-provider]')return checks;
      if(q==='[data-batch-provider]:checked:not(:disabled)')return checks.filter(x=>x.checked&&!x.disabled);
      return buttons;
    },querySelector(q){return q==='[data-batch-price]'?price:{textContent:'테스트 메뉴'}}};
  }
  const first=makeRow('item-a'), second=makeRow('item-b');
  const calls=[],states=[],confirmations=[],page={};let resolve,reject,allow=false;
  const rpc=(name,args)=>{calls.push({name,args});return new Promise((ok,fail)=>{resolve=ok;reject=fail})};
  const window={confirm(message){confirmations.push(message);return allow}};
  new Function('document','rpc','SLUG','STORE_NAME','setState','$','providerWriteReady','providerLabel','won','window',code)({querySelectorAll:()=>[first,second]},rpc,'pizzamaru','피자마루',(...args)=>states.push(args),()=>page,p=>ready.has(p),p=>p,n=>String(n),window);
  assert.ok(first.buttons.every(b=>b.disabled)&&first.price.disabled);
  await first.buttons[0].onclick();assert.equal(calls.length,0);
  first.checks[1].checked=true;first.checks[1].change();
  assert.equal(first.buttons[0].disabled,false);
  first.checks[2].checked=true;
  await first.buttons[0].onclick();assert.equal(calls.length,0);
  assert.match(confirmations.at(-1),/피자마루/);assert.match(confirmations.at(-1),/yogiyo/);assert.doesNotMatch(confirmations.at(-1),/coupang_eats/);
  allow=true;
  const p=first.buttons[0].onclick();
  assert.deepEqual(calls[0],{name:'store_platform_menu_batch_queue',args:{p_slug:'pizzamaru',p_menu_item_id:'item-a',p_action:'sold_out',p_value:null,p_providers:['yogiyo']}});
  assert.ok(first.checks.every(c=>c.disabled)&&first.buttons.every(b=>b.disabled)&&first.price.disabled);
  await first.buttons[1].onclick();assert.equal(calls.length,1);
  assert.equal(second.checks[0].disabled,false);assert.ok(second.buttons.every(b=>b.disabled));
  resolve({queued:1,needs_connection:1});await p;
  assert.match(states.at(-1)[0],/실행대기.*연결 재확인/);assert.equal(states.at(-1)[1],'warn');
  assert.equal(first.checks[2].disabled,true);assert.equal(first.buttons[1].disabled,false);
  first.price.value='-1';await first.buttons[1].onclick();assert.equal(calls.length,1);
  first.price.value='12000';const p2=first.buttons[1].onclick();reject(new Error('network'));await p2;
  assert.match(states.at(-1)[0],/반영 여부 확인 필요/);assert.equal(first.buttons[1].disabled,false);
  ready.delete('yogiyo');await first.buttons[0].onclick();assert.equal(calls.length,2);
  first.checks[1].change();assert.ok(first.buttons.every(b=>b.disabled));
  ready.add('yogiyo');first.checks[1].checked=false;first.checks[1].change();
  assert.ok(first.buttons.every(b=>b.disabled)&&first.price.disabled);
});
