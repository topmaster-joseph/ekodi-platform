import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Script} from 'node:vm';
import {storeAdminScript} from '../store-admin-engine.js';
const sql=await readFile(new URL('../supabase/migrations/20261229060000_store_menu_inline_edit.sql',import.meta.url),'utf8');
test('STORE-MENU-INLINE-001: 메뉴 등록·수정·삭제 함수는 매장 관리자만 쓰고 모두 기록한다',()=>{
  for(const f of ['store_menu_item_save(text,uuid,jsonb)','store_menu_item_remove(text,uuid)','store_menu_item_restore(text,uuid)']){
    assert.ok(sql.includes(`revoke all on function public.${f} from public, anon, service_role;`),f);
    assert.ok(sql.includes(`grant execute on function public.${f} to authenticated;`),f);
  }
  assert.equal((sql.match(/v_store uuid := public\.store_menu_require_store\(p_slug\)/g)||[]).length,3);
  assert.equal((sql.match(/insert into public\.store_menu_edit_events/g)||[]).length,3);
  assert.match(sql,/revoke all on public\.store_menu_edit_events from public, anon, authenticated, service_role/);
  assert.equal((sql.match(/m\.removed_at is null\n    \), '\[\]'|and m\.removed_at is null\),/g)||[]).length,2);
  assert.doesNotMatch(sql,/\b(orders|payments|order_items)\b/);
});
test('STORE-MENU-INLINE-001: 비비큐 메뉴 목록에 수정·삭제·추가가 바로 있다',async()=>{
  const js=await storeAdminScript().text();new Script(js);
  for(const x of ['data-mi-edit','data-mi-remove','data-mi-new','data-mi-undo','store_menu_item_save','store_menu_item_remove','store_menu_item_restore'])assert.ok(js.includes(x),x);
  assert.match(js,/if\(BBQCG&&!menuItems\(\)\.some\(x=>x\.externalItemRef\)\)return bbqMenuPanel\(\)/);
});
