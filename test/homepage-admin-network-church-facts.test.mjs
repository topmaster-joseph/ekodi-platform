import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ekodiBizHomepageRoute } from '../ekodibiz-homepage-service-page.js';

const html = async (p) => { const u = new URL('https://ekodi.kr' + p); return ekodiBizHomepageRoute(new Request(u), u).text(); };

test('publish/unpublish survives a brief network drop: idempotent RPCs retry once, others explain clearly', async () => {
  const h = await html('/homepage/admin?view=requests');
  assert.match(h, /var HP_RETRY_SAFE=\/\^\(homepage_subscription_publish\|/);
  assert.match(h, /setTimeout\(ok,1000\)/);
  assert.match(h, /인터넷 연결이 잠시 끊겼습니다/);
  assert.doesNotMatch(h.match(/var HP_RETRY_SAFE=([^;]+);/)[1], /homepage_post_save|homepage_change_request_add|homepage_media_add/, 'creating calls must not be retried blindly');
  for (const s of h.match(/<script>([\s\S]*?)<\/script>/g) || []) assert.doesNotThrow(() => new Function(s.replace(/<\/?script>/g, '')));
});

test('church prebuild: verified address/pastor saved only with a source, shown to the super admin only', async () => {
  const h = await html('/homepage/admin?view=churches');
  assert.match(h, /data-ch-edit="/);
  assert.match(h, /확인 출처\(필수\)/);
  assert.match(h, /hpRpc\('church_service_registry_update',\{p_id:Number/);
  const sql = await readFile(new URL('../supabase/migrations/20261230090000_church_registry_facts_edit.sql', import.meta.url), 'utf8');
  assert.match(sql, /if not public\.homepage_subscription_is_admin\(\) then return jsonb_build_object\('ok',false,'error','forbidden'\)/);
  assert.match(sql, /and v_src is null then return jsonb_build_object\('ok',false,'error','source_required'\)/);
  assert.match(sql, /'address', r\.address, 'pastor_name', r\.pastor_name, 'facts_source', r\.facts_source/);
  const deploy = await readFile(new URL('../.github/workflows/deploy-space.yml', import.meta.url), 'utf8');
  assert.match(deploy, /apply_migration "supabase\/migrations\/20261230090000_church_registry_facts_edit\.sql"/);
});
