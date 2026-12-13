#!/usr/bin/env node
// EKODI-TRIGGER-DRIFT-001 실행기. 읽기만 한다 — 아무것도 바꾸지 않는다.
//
//   node scripts/audit-worker-trigger-drift.mjs              # 드리프트가 있으면 실패
//   node scripts/audit-worker-trigger-drift.mjs --report-only # 보고만 하고 성공
//   node scripts/audit-worker-trigger-drift.mjs --config wrangler.space.toml
//
// 비교 논리는 scripts/worker-trigger-drift.mjs 에 있고 단위 시험이 지킨다.
// 여기서는 운영에서 값을 읽어 오는 일만 한다.

import fs from 'node:fs';
import path from 'node:path';
import { compareTriggers, declaredTriggers, formatComparison, safeToApplyTriggers } from './worker-trigger-drift.mjs';

const args = process.argv.slice(2);
const reportOnly = args.includes('--report-only');
const onlyConfigs = args.filter((arg, index) => args[index - 1] === '--config');

const account = process.env.CLOUDFLARE_ACCOUNT_ID || '';
const token = process.env.CLOUDFLARE_API_TOKEN || '';
if (!account || !token) {
  console.error('CLOUDFLARE_ACCOUNT_ID 와 CLOUDFLARE_API_TOKEN 이 필요합니다. 이 감사는 운영을 읽습니다.');
  process.exit(2);
}
const API = 'https://api.cloudflare.com/client/v4';

async function cf(pathname) {
  const response = await fetch(API + pathname, {
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    throw new Error('Cloudflare API ' + response.status + ' ' + pathname + ': ' + JSON.stringify(data.errors || data));
  }
  return data;
}

function cronBearingConfigs() {
  const found = [];
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', '.git', 'dist', 'artifacts'].includes(entry.name)) continue;
      const full = path.join(dir, entry.name).replace(/^\.\//, '');
      if (entry.isDirectory()) walk(full);
      else if (/^wrangler.*\.toml$/.test(entry.name)) {
        const text = fs.readFileSync(full, 'utf8');
        if (/^\s*crons\s*=\s*\[\s*"/m.test(text)) found.push(full);
      }
    }
  };
  walk('.');
  return found.sort();
}

async function liveCrons(name) {
  try {
    const data = await cf('/accounts/' + account + '/workers/scripts/' + encodeURIComponent(name) + '/schedules');
    const rows = data?.result?.schedules || data?.result || [];
    return (Array.isArray(rows) ? rows : []).map(row => String(row.cron || '')).filter(Boolean);
  } catch (error) {
    // 워커가 아직 없을 수 있다. 없는 것과 비어 있는 것은 다르므로 구별해 알린다.
    if (/\b10007\b|not found|404/i.test(String(error.message))) return null;
    throw error;
  }
}

async function liveRoutes(name, zoneIds) {
  const routes = [];
  const domains = (await cf('/accounts/' + account + '/workers/domains')).result || [];
  for (const domain of domains) {
    if (String(domain.service || '') === name) routes.push(String(domain.hostname || ''));
  }
  for (const zoneId of zoneIds) {
    const zoneRoutes = (await cf('/zones/' + zoneId + '/workers/routes')).result || [];
    for (const route of zoneRoutes) {
      if (String(route.script || '') === name) routes.push(String(route.pattern || ''));
    }
  }
  return routes.filter(Boolean);
}

async function zoneIdsForAccount() {
  const zones = (await cf('/zones?per_page=50&status=active')).result || [];
  return zones.map(zone => zone.id).filter(Boolean);
}

const configs = (onlyConfigs.length ? onlyConfigs : cronBearingConfigs())
  .filter(config => fs.existsSync(config));
if (!configs.length) {
  console.error('크론을 선언한 wrangler 설정을 찾지 못했습니다.');
  process.exit(2);
}

const zoneIds = await zoneIdsForAccount();
const comparisons = [];
const absent = [];

for (const config of configs) {
  const declared = declaredTriggers(fs.readFileSync(config, 'utf8'));
  if (!declared.name) {
    console.error(config + ': name 을 읽지 못했습니다.');
    process.exit(2);
  }
  const crons = await liveCrons(declared.name);
  if (crons === null) {
    absent.push({ config, name: declared.name });
    continue;
  }
  const routes = await liveRoutes(declared.name, zoneIds);
  const comparison = compareTriggers({ declared, live: { crons, routes } });
  comparisons.push({ config, comparison });
}

console.log('EKODI-TRIGGER-DRIFT-001 — 선언 대 운영 (읽기 전용)');
console.log('조사한 설정: ' + configs.length + '개\n');
for (const { config, comparison } of comparisons) {
  console.log(config);
  console.log(formatComparison(comparison));
  console.log('');
}
for (const row of absent) {
  console.log(row.config + '\n[확인필요] 운영에 워커 ' + row.name + ' 가 없습니다 (아직 배포되지 않았거나 이름이 다릅니다)\n');
}

const drifted = comparisons.filter(row => !row.comparison.inSync);
const unsafe = drifted.filter(row => !safeToApplyTriggers(row.comparison));

console.log('요약: 일치 ' + (comparisons.length - drifted.length) + ' / 불일치 ' + drifted.length
  + ' / 운영에 없음 ' + absent.length);
if (unsafe.length) {
  console.log('triggers deploy 를 그대로 실행하면 라우트를 잃는 설정: '
    + unsafe.map(row => row.config).join(', '));
}

if (drifted.length && !reportOnly) {
  console.error('\n선언과 운영이 다릅니다. 배포가 성공했다는 것과 트리거가 반영됐다는 것은 다른 사실입니다.');
  process.exit(1);
}
