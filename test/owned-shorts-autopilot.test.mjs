import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OWNED_TENANT_AUTOPOST_ROLLOUT, shortsAssetAllowed, ingestShortsManifest, enableOwnedDefaultChannels, autopostChannelCompatible, ownedTenantAutopostSubject } from '../owned-tenant-autopost-loop.js';

test('church, mission and merchant association join the owned rollout', () => {
  for (const key of ['ekodi-church','ekodimission','cgma']) {
    const item = OWNED_TENANT_AUTOPOST_ROLLOUT.find(i => i.subjectKey === key);
    assert.ok(item?.ownedDefault, key);
    assert.equal(ownedTenantAutopostSubject({ type:'tenant', key }), true);
  }
});

test('shorts assets only come from the media/shorts branch', () => {
  assert.equal(shortsAssetAllowed('https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/media/shorts/ekodi-church/2026-12-11.mp4'), true);
  assert.equal(shortsAssetAllowed('https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/main/x/2026-12-11.mp4'), false);
  assert.equal(shortsAssetAllowed('https://evil.example/ekodi-church/2026-12-11.mp4'), false);
});

test('shorts are youtube-only content', () => {
  const content = { content_type:'short_video', asset_url:'https://raw.githubusercontent.com/x.mp4', content_json:'{"providers":["youtube"]}' };
  assert.equal(autopostChannelCompatible(content, { provider:'youtube' }), true);
  assert.equal(autopostChannelCompatible(content, { provider:'instagram' }), false);
  assert.equal(autopostChannelCompatible(content, { provider:'facebook' }), false);
});

function fakeDb({ channel = null, exists = null, paused = [] } = {}) {
  const writes = [];
  return { writes, prepare(sql) { return { bind(...args) { return {
    first: async () => sql.includes('FROM marketing_publish_channels') ? channel : sql.includes('FROM marketing_content_items') ? exists : null,
    all: async () => ({ results: sql.includes("status='paused'") ? paused : [] }),
    run: async () => { writes.push({ sql, args }); return { meta:{} }; } }; } }; } };
}
const manifest = (now) => ({ ok:true, json: async () => ({ items:[{ site:'ekodi-church', key:'ekodi-church-2026-12-11', title:'오늘의 말씀', caption:'c', linkUrl:'https://ekodi.kr/ekodichurch/', createdAt:new Date(now).toISOString(),
  assetUrl:'https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/media/shorts/ekodi-church/2026-12-11.mp4' }] }) });

test('owned sites get the content for review before a channel is connected (SITE-AUTOPOST-MANAGE-001); other sites wait; each item only once', async () => {
  const now = Date.now();
  const noChannel = fakeDb();
  assert.equal((await ingestShortsManifest({ DB:noChannel }, { fetcher: async () => manifest(now), now })).inserted, 1);
  const other = OWNED_TENANT_AUTOPOST_ROLLOUT.map(({ ownedDefault, ...item }) => item);
  assert.equal((await ingestShortsManifest({ DB:fakeDb() }, { rollout:other, fetcher: async () => manifest(now), now })).inserted, 0);
  const connected = fakeDb({ channel:{ id:7 } });
  assert.equal((await ingestShortsManifest({ DB:connected }, { fetcher: async () => manifest(now), now })).inserted, 1);
  assert.match(connected.writes[0].sql, /auto_approved/);
  const dup = fakeDb({ channel:{ id:7 }, exists:{ id:1 } });
  assert.equal((await ingestShortsManifest({ DB:dup }, { fetcher: async () => manifest(now), now })).inserted, 0);
});

test('paused owned youtube channels turn on unless an admin turned them off', async () => {
  const db = fakeDb({ paused:[{ id:1, config_json:'{"autoPublishEnabled":false}' }, { id:2, config_json:'{"autoPublishEnabled":false,"autoPublishSource":"manual"}' }] });
  const enabled = await enableOwnedDefaultChannels({ DB:db });
  assert.ok(enabled.includes(1));
  assert.ok(!enabled.includes(2));
});

test('factory workflow keeps media out of EKODI storage and prunes after 14 days', () => {
  const wf = readFileSync(new URL('../.github/workflows/ekodi-shorts-factory.yml', import.meta.url), 'utf8');
  assert.match(wf, /media\/shorts/);
  assert.match(readFileSync(new URL('../scripts/ekodi-shorts/publish_media.py', import.meta.url), 'utf8'), /timedelta\(days=14\)/);
  assert.doesNotMatch(wf, /r2 object put|CLOUDFLARE_API_TOKEN/);
});
