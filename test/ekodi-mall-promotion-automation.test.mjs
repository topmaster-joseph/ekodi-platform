import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { campaignKey, fallbackContent, kstParts, mallPromotionAutomationEnabled, MALL_PROMOTION_DEFAULTS } from '../mall-promotion-automation.js';
import { gatesUnreachableBy, tomlCrons } from '../scripts/scheduled-cadence-contract.mjs';
import { SCHEDULED_GATES } from '../marketing-publishing-worker.js';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('mall promotion stays first-party, organic and bounded', () => {
  assert.equal(MALL_PROMOTION_DEFAULTS.subjectKey, 'ekodimall');
  assert.equal(MALL_PROMOTION_DEFAULTS.storefront, 'ekodi-mall');
  assert.deepEqual(MALL_PROMOTION_DEFAULTS.providers, ['facebook','instagram','threads']);
  assert.equal(MALL_PROMOTION_DEFAULTS.maxDailyChannels, 3);
  assert.equal(MALL_PROMOTION_DEFAULTS.strategy, 'official_board_profit_learning_loop');
  assert.match(MALL_PROMOTION_DEFAULTS.disclosure, /쿠팡 파트너스/);
});

test('promotion master gate is fail-closed and shared by every scheduler path', async () => {
  assert.equal(mallPromotionAutomationEnabled({}), false);
  assert.equal(mallPromotionAutomationEnabled({MALL_PROMOTION_AUTOMATION_ENABLED:'true'}), true);
  const [publisher,loop] = await Promise.all([read('marketing-growth-worker.js'),read('mall-autonomous-profit-loop.js')]);
  assert.match(publisher,/runMallAutonomousProfitLoop/);
  assert.match(loop,/mallPromotionAutomationEnabled\(env\)[\s\S]*runMallPromotionAutomation/);
});

test('campaign attribution is deterministic by KST date provider and product', () => {
  assert.equal(campaignKey('2026-09-01','instagram',42),'mall-20260901-instagram-42');
  assert.deepEqual(kstParts(new Date('2026-08-31T23:15:00Z')), {date:'2026-09-01',hour:8,minute:495});
});

test('fallback content is useful, opportunity-aware and discloses first', () => {
  const content = fallbackContent({product_name:'테스트 상품',category:'생활',campaign_angle:'생활 검색수요 상승 대응형 구매가이드'},'facebook');
  assert.equal(content.mode,'rules');
  assert.match(content.caption,/^이 포스팅은 쿠팡 파트너스 활동의 일환으로/);
  assert.match(content.caption,/테스트 상품/);
  assert.match(content.caption,/검색수요 상승/);
  assert.doesNotMatch(content.caption,/최저가|무조건|100%/);
});

test('runtime enforces autonomous entitlement and reuses encrypted OAuth vault', async () => {
  const worker = await read('mall-promotion-automation.js');
  assert.match(worker,/mode === 'autonomous'/);
  assert.match(worker,/\['auto'\s*,\s*'enterprise'\]/);
  assert.match(worker,/marketing_oauth_connections/);
  assert.match(worker,/token_ciphertext/);
  assert.match(worker,/AES-GCM/);
  assert.match(worker,/facebook/);
  assert.match(worker,/instagram/);
  assert.match(worker,/threads/);
  assert.match(worker,/affiliate_promotion_visits/);
  assert.match(worker,/affiliate_growth_opportunities/);
  assert.match(worker,/opportunity_score/);
  assert.doesNotMatch(worker,/ads_management|dailyBudget|spendKrw/);
});

test('migration scopes autonomous policy to internal EKODIBIZ and adds no plaintext provider token', async () => {
  const migration = await read('migrations/0048_ekodi_mall_promotion_automation.sql');
  assert.match(migration,/affiliate_promotion_runs/);
  assert.match(migration,/affiliate_promotion_visits/);
  assert.match(migration,/'tenant','ekodibiz','marketing','auto','active',0,'internal'/);
  assert.match(migration,/'tenant','ekodibiz','autonomous',3/);
  assert.doesNotMatch(migration,/(access_token|refresh_token|bearer_token)\s+TEXT/i);
});

test('growth entry exports its RPC entrypoint and uses only the canonical shared scheduler', async () => {
  const [entry, wrangler, publisher, publishConfig, loop] = await Promise.all([read('marketing-growth-entry.js'), read('wrangler.marketing-growth.toml'), read('marketing-publishing-worker.js'), read('wrangler.marketing-publishing.toml'), read('mall-autonomous-profit-loop.js')]);
  assert.match(entry,/runMallAutonomousProfitLoop/);
  assert.match(entry,/mallAutonomousProfitLoop/);
  assert.match(entry,/scheduled\(_event, env, ctx\)/);
  assert.match(loop,/runMallSalesIntelligence[\s\S]*ensureWeeklyPromotionBoard[\s\S]*runMallPromotionAutomation/);
  assert.match(loop,/mallPromotionAutomationEnabled\(env\)/);
  assert.match(wrangler,/main = "marketing-growth-entry.js"/);
  assert.match(entry,/export \{ MarketingGrowthPublisher \} from '\.\/marketing-growth-worker\.js';/);
  // 뜻은 "성장 Worker 는 자기 크론을 갖지 않고 공용 발행 크론을 탄다" 이다.
  // 발행 크론 문자열을 글자 그대로 못박으면 그 주기를 영원히 얼린다(2026-12-12
  // 조절기가 여기서 막혔다). 그래서 공용 크론이 하나라는 것과, 성장 주기가 그
  // 크론으로 실제 도달 가능하다는 것만 지킨다.
  assert.deepEqual(tomlCrons(wrangler), [], 'the Growth worker owns no cron of its own');
  const publishCrons = tomlCrons(publishConfig);
  assert.equal(publishCrons.length, 1, 'one shared publishing cron');
  assert.deepEqual(gatesUnreachableBy(publishCrons[0], { growthCycle: SCHEDULED_GATES.growthCycle }), [],
    'the growth cycle must be reachable from the shared publishing cron ' + publishCrons[0]);
  assert.match(publisher,/runGrowthCycle/);
  assert.match(publisher,/getUTCMinutes\(\) % 20 === 5/);
});

test('promotion health separates social readiness from YouTube Shorts readiness', async () => {
  const worker = await read('mall-promotion-automation.js');
  assert.match(worker,/channelReadiness/);
  assert.match(worker,/youtubeConnected/);
  assert.match(worker,/youtubeMallShortsReady:false/);
  assert.match(worker,/product_short_video_asset_pipeline_required/);
});
test('official weekly board selects the product while the profit loop allocates channel intensity', async () => {
  const worker=await read('mall-promotion-automation.js');
  const boardIndex=worker.indexOf('ensureWeeklyPromotionBoard');
  const productIndex=worker.indexOf('const product=board?.todayProduct||null');
  const policyIndex=worker.indexOf('channelPoliciesForProduct');
  assert.ok(boardIndex>=0 && productIndex>boardIndex && policyIndex>=0);
  assert.match(worker,/official_board_profit_learning_loop/);
  assert.match(worker,/learning\.action==='scale'/);
  assert.match(worker,/learning\.action==='test'/);
  assert.match(worker,/affiliate_growth_policy_snapshots/);
  assert.match(worker,/WHERE run_date=\? AND product_row_id=\?/);
});

// --- apex-only promotion URLs (zero-subdomain) ---
import { MALL_PUBLIC_URL as __MALL_PUBLIC_URL, promotionLinkUrl as __promotionLinkUrl, promotionImageUrl as __promotionImageUrl, handleMallPromotionRequest as __handleMallPromotionRequest } from '../mall-promotion-automation.js';
import { readFileSync as __readFileSync } from 'node:fs';

test('promotion link and image URLs use the canonical apex host only', () => {
  const link = new URL(__promotionLinkUrl('mall-20261020-threads-12'));
  assert.equal(link.origin, 'https://ekodi.kr');
  assert.equal(link.pathname, '/marketing-connect-api/r/mall/mall-20261020-threads-12');
  const image = new URL(__promotionImageUrl(12));
  assert.equal(image.origin, 'https://ekodi.kr');
  assert.equal(image.pathname, '/api/affiliate/public/image/12');
  assert.equal(image.searchParams.get('storefront'), 'ekodi-mall');
  assert.equal(__MALL_PUBLIC_URL, 'https://ekodi.kr/ekodimall');
  const source = __readFileSync(new URL('../mall-promotion-automation.js', import.meta.url), 'utf8');
  assert.equal(/https:\/\/(marketing-connect-api|api)\.ekodi\.kr/.test(source), false);
  assert.equal(source.includes('ekodi.kr/ekodibiz/ekodimall'), false);
});

test('promotion redirect lands on the canonical mall path without an alias hop', async () => {
  const row = { campaign_key:'mall-20261020-threads-12', provider:'threads', product_id:'P-1', status:'published' };
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() { return /sqlite_master|pragma/i.test(sql) ? { name:'x' } : row; },
        async all() { return { results: [] }; },
        async run() { return { meta:{ changes:1 } }; },
      };
    },
  };
  const response = await __handleMallPromotionRequest(new Request('https://ekodi.kr/r/mall/mall-20261020-threads-12'), { DB: db });
  assert.equal(response.status, 302);
  const location = new URL(response.headers.get('location'));
  assert.equal(location.origin + location.pathname, 'https://ekodi.kr/ekodimall');
  assert.equal(location.searchParams.get('utm_medium'), 'organic_social');
  assert.equal(location.searchParams.get('utm_campaign'), 'mall-20261020-threads-12');
});
