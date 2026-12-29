#!/usr/bin/env node
// 청계잇다 지역소식 수집 실행. Cloudflare Workers에서는 일부 사이트가 접속을 거절해 GitHub 실행기에서 돈다.
import fs from 'node:fs';
import { createD1HttpBinding, ekodiAuthDatabaseId } from './seonammedi-monitor-runner.mjs';
import { collectNews } from '../local-news-collector.js';
const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: accountId, GITHUB_STEP_SUMMARY: out } = process.env;
if (!token || !accountId) throw new Error('CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required');
const databaseId = ekodiAuthDatabaseId(fs.readFileSync(new URL('../wrangler.site.toml', import.meta.url), 'utf8'));
if (!databaseId) throw new Error('ekodi-auth D1 database id not found');
const report = await collectNews(createD1HttpBinding({ accountId, databaseId, token }));
for (const r of report) console.log('[LOCAL-NEWS]', JSON.stringify(r));
if (out) fs.appendFileSync(out, '### 청계잇다 지역소식\n' + report.map((r) => '- ' + r.source + ': ' + (r.note || r.found + '건 확인, ' + r.added + '건 추가')).join('\n') + '\n');
// 한 곳도 읽지 못했을 때만 실패로 본다.
if (!report.some((r) => r.found)) process.exitCode = 1;
