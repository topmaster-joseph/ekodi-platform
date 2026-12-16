import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { backoffMinutes, nextRecurrence, safeUrl } from '../marketing-publishing-worker.js';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('publication queue is first-class for person tenant and store subjects', async () => {
  const migration = await read('migrations/0026_marketing_publication_queue.sql');
  assert.match(migration, /subject_type IN \('person','tenant','store'\)/);
  assert.match(migration, /marketing_brand_profiles/);
  assert.match(migration, /marketing_publication_jobs/);
  assert.match(migration, /credentials_required/);
  assert.match(migration, /external_post_id/);
  assert.match(migration, /external_post_url/);
});

test('worker exposes real scheduled publishing lifecycle and never persists provider tokens', async () => {
  const worker = await read('marketing-publishing-worker.js');
  assert.match(worker, /scheduled\(event, env, ctx\)/);
  assert.match(worker, /runScheduler/);
  assert.match(worker, /status='publishing'/);
  assert.match(worker, /status='published'/);
  assert.match(worker, /credential=.*credentials_required.*retryable.*retrying.*failed/);
  assert.match(worker, /publication_deferred/);
  assert.match(worker, /CHANNEL_DAILY_LIMIT/);
  assert.match(worker, /CHANNEL_COOLDOWN/);
  assert.match(worker, /credential_ref/);
  assert.doesNotMatch(worker, /INSERT[^\n]+accessToken/i);
  assert.match(worker, /instagram_business/);
  assert.match(worker, /facebook_page/);
  assert.match(worker, /media_publish/);
  assert.match(worker, /media_type:'CAROUSEL'/);
});

test('personal and workspace subjects resolve through the shared immutable authority boundary', async () => {
  const [worker,subject] = await Promise.all([read('marketing-publishing-worker.js'),read('channel-automation-subject.js')]);
  assert.match(subject, /requested === 'person'/);
  assert.match(subject, /key:actor\.id/);
  assert.match(subject, /workspaceId:context\.workspaceId/);
  assert.match(subject, /ownerKey:context\.workspaceId/);
  assert.match(subject, /writable:context\.canManage/);
  assert.match(worker, /personalBrand:true/);
  assert.match(worker, /workspaceIdentity:true/);
  assert.match(worker, /AI_PUBLISH_REQUIRES_DELEGATION/);
});

test('server-side D1 triggers enforce plan gates on both queue creation and execution', async () => {
  const migration = await read('migrations/0027_marketing_publication_entitlements.sql');
  assert.match(migration, /BEFORE INSERT ON marketing_publication_jobs/);
  assert.match(migration, /BEFORE UPDATE OF status ON marketing_publication_jobs/);
  assert.match(migration, /NEW\.status='publishing'/);
  assert.match(migration, /MARKETING_PLAN_IMMEDIATE_REQUIRED/);
  assert.match(migration, /MARKETING_PLAN_SCHEDULE_REQUIRED/);
  assert.match(migration, /MARKETING_PLAN_REPEAT_REQUIRED/);
  assert.match(migration, /MARKETING_PLAN_AI_AUTOMATION_REQUIRED/);
  assert.match(migration, /s\.plan_id IN \('auto','enterprise'\)/);
  assert.match(migration, /marketing_store_workspaces/);
});

test('scheduler helpers preserve recurrence and bounded retry behavior', () => {
  assert.equal(nextRecurrence('2026-08-18T03:00:00.000Z','daily'),'2026-08-19T03:00:00.000Z');
  assert.equal(nextRecurrence('2026-08-18T03:00:00.000Z','weekly'),'2026-08-25T03:00:00.000Z');
  assert.equal(backoffMinutes(1),5);
  assert.equal(backoffMinutes(5),1440);
  assert.equal(safeUrl('http://example.com'),'');
  assert.equal(safeUrl('https://example.com/a'),'https://example.com/a');
});

test('staging is read-only while production owns the scheduler', async () => {
  // 이 시험의 주제는 '누가 스케줄러를 소유하는가' 이지 '몇 분마다 도는가' 가 아니다.
  //
  // 2026-12-12: 본래 여기서 crons = ["* * * * *"] 를 그대로 못박고 있었다. 그래서
  // 예약주기 조절기(EKODI-SCHED-GOVERNOR-001)가 Cloudflare 사용량 18%(high)를 보고
  // 주기를 완화하려 하자 이 시험이 막았다. 소유를 지키려던 단언이 주기까지 얼어붙여,
  // 하루 1,440회를 줄이려는 판단을 통과시키지 못했다.
  //
  // 소유자 결정 2026-12-12: 예약 게시는 5분 이내면 충분하며 현재 거의 사용하지 않는다.
  //
  // 그래서 소유는 더 엄격하게(스테이징에 스케줄러가 없는지까지) 보고, 주기는 등록부가
  // 정하도록 맡긴다. 주기를 바꾸려면 등록부를 함께 고쳐야 하므로 조용히 바뀌지 않는다.
  const [staging, production, registryJson] = await Promise.all([
    read('wrangler.marketing-publishing.staging.toml'),
    read('wrangler.marketing-publishing.toml'),
    read('config/scheduled-jobs-registry.json'),
  ]);
  assert.match(staging, /ALLOW_MUTATIONS = "false"/);
  assert.doesNotMatch(staging, /\[\[d1_databases\]\]/, 'development staging must not bind production D1');
  assert.doesNotMatch(staging, /marketing-publish-api\.ekodi\.kr/);
  // 소유를 실제로 건다 — 스테이징에도 스케줄러가 있으면 둘이 같은 일을 한다.
  // 이전 시험은 이것을 보지 않았다.
  assert.doesNotMatch(staging, /^\s*crons\s*=/m, 'staging must not own a scheduler');

  assert.match(production, /\[\[d1_databases\]\]/);
  assert.match(production, /marketing-publish-api\.ekodi\.kr/);
  const cron = production.match(/crons = \["([^"]+)"\]/);
  assert.ok(cron, 'production must own the scheduler');

  // 주기는 등록부에 기록된 값과 같아야 한다(EKODI-SCHED-REGISTRY-001).
  const entry = JSON.parse(registryJson).jobs
    .find(job => job.source === 'wrangler.marketing-publishing.toml');
  assert.ok(entry, '예약 작업 등록부에 이 스케줄러가 없다');
  assert.equal(entry.cron, cron[1],
    '운영 주기와 등록부 기록이 다르다 — 주기를 바꿀 때는 등록부도 함께 고쳐야 한다');
});


test('staging health verifier accepts only explicit Cloudflare Access protection', async () => {
  const workflow = await read('.github/workflows/deploy-marketing-publishing.yml');
  assert.match(workflow, /-D \/tmp\/publish-stage\.headers/);
  assert.match(workflow, /\[\[ \"\$code\" == '302' \]\]/);
  assert.match(workflow, /www-authenticate:\[\[:space:\]\]\*Cloudflare-Access/);
  assert.match(workflow, /cloudflareaccess\.com\/cdn-cgi\/access\/login/);
  assert.match(workflow, /\[\[ \"\$code\" == '200' \]\]/);
  assert.match(workflow, /\"mutations\":false/);
});

test('central publisher reuses OAuth vault over private service binding and supports YouTube resumable upload', async () => {
  const [publisher,growth,wrangler] = await Promise.all([read('marketing-publishing-worker.js'),read('marketing-growth-worker.js'),read('wrangler.marketing-publishing.toml')]);
  assert.match(publisher, /credentialMode === 'oauth-vault'/);
  assert.match(publisher, /MARKETING_GROWTH\.publishFromVault/);
  assert.match(publisher, /\['facebook','instagram','threads','youtube'\]/);
  assert.match(publisher, /oauth2\.googleapis\.com\/token/);
  assert.match(publisher, /upload\/youtube\/v3\/videos\?uploadType=resumable/);
  // Phase 7: YouTube 공개 범위는 공용 정책(기본 private, publishAt 시 private 강제)으로 결정한다.
  assert.match(publisher, /resolveYoutubePrivacy\(/);
  const hardening = await read('channel-publish-hardening.js');
  assert.match(hardening, /source === 'channel' \? channel : 'private'/);
  assert.match(hardening, /privacyStatus:'private', publishAt:/);
  assert.match(growth, /export class MarketingGrowthPublisher extends WorkerEntrypoint/);
  assert.match(growth, /publishFromVault/);
  assert.match(wrangler, /binding = "MARKETING_GROWTH"/);
  assert.match(wrangler, /service = "ekodi-marketing-growth"/);
  assert.match(wrangler, /entrypoint = "MarketingGrowthPublisher"/);
  assert.match(publisher, /runGrowthCycle/);
  assert.match(publisher, /getUTCMinutes\(\) % 20 === 5/);
  assert.match(growth, /async runGrowthCycle/);
});
