// Read-only D1 read-consumption diagnosis (CF-QUOTA-001 survive follow-up, 2026-12-06).
// Which database and which query burn d1_rows_read_month. No writes; GraphQL Analytics + D1 list only.
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const token = process.env.CLOUDFLARE_API_TOKEN || '';
const account = process.env.CLOUDFLARE_ACCOUNT_ID || '';
if (process.argv.includes('--self-test')) {
  const q = buildQueriesGql();
  if (!q.includes('d1QueriesAdaptiveGroups') || !q.includes('rowsRead') || /mutation/i.test(q)) throw new Error('self-test');
  console.log('D1 read diagnosis self-test passed');
  process.exit(0);
}
if (!token || !account) throw new Error('Cloudflare production credentials are required');
const day = d => d.toISOString().slice(0, 10);
const now = new Date();
const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
const weekAgo = new Date(now.getTime() - 7 * 864e5);

function buildQueriesGql() {
  return `query($a:string!,$s:Time!,$e:Time!){viewer{accounts(filter:{accountTag:$a}){
    d1QueriesAdaptiveGroups(limit:40,filter:{datetime_geq:$s,datetime_leq:$e},orderBy:[sum_rowsRead_DESC]){
      count sum{rowsRead rowsReturned rowsWritten queryDurationMs} dimensions{databaseId query}}}}}`;
}
async function gql(query, variables) {
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (j.errors?.length) throw new Error(j.errors.map(e => e.message).join('; ').slice(0, 300));
  return j.data.viewer.accounts[0];
}
const dbs = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database?per_page=100`, { headers: { authorization: 'Bearer ' + token } }).then(r => r.json());
const names = Object.fromEntries((dbs.result || []).map(d => [d.uuid, d.name]));

const perDb = await gql(`query($a:string!,$s:Date!,$e:Date!){viewer{accounts(filter:{accountTag:$a}){
  d1AnalyticsAdaptiveGroups(limit:10000,filter:{date_geq:$s,date_leq:$e}){sum{rowsRead rowsWritten readQueries} dimensions{date databaseId}}}}}`,
  { a: account, s: day(monthStart), e: day(now) });
const byDb = {}, byDay = {};
for (const g of perDb.d1AnalyticsAdaptiveGroups) {
  const n = names[g.dimensions.databaseId] || g.dimensions.databaseId;
  byDb[n] = byDb[n] || { rowsRead: 0, readQueries: 0, rowsWritten: 0 };
  byDb[n].rowsRead += g.sum.rowsRead; byDb[n].readQueries += g.sum.readQueries; byDb[n].rowsWritten += g.sum.rowsWritten;
  byDay[g.dimensions.date] = (byDay[g.dimensions.date] || 0) + g.sum.rowsRead;
}
const total = Object.values(byDb).reduce((s, v) => s + v.rowsRead, 0);
const daysElapsed = Math.max(1, (now - monthStart) / 864e5);
const monthDays = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
const report = {
  generatedAt: now.toISOString(), monthToDateRowsRead: total,
  projectedMonthRowsRead: Math.round(total / daysElapsed * monthDays), freeMonthlyLimit: 25e9,
  byDatabase: Object.entries(byDb).sort((a, b) => b[1].rowsRead - a[1].rowsRead).map(([name, v]) => ({ name, ...v, share: +(v.rowsRead / (total || 1) * 100).toFixed(1) })),
  byDay: Object.entries(byDay).sort(), topQueries7d: null, topQueriesError: null
};
try {
  const q = await gql(buildQueriesGql(), { a: account, s: weekAgo.toISOString(), e: now.toISOString() });
  report.topQueries7d = q.d1QueriesAdaptiveGroups.map(g => ({ database: names[g.dimensions.databaseId] || g.dimensions.databaseId,
    runs: g.count, rowsRead: g.sum.rowsRead, avgRowsRead: Math.round(g.sum.rowsRead / (g.count || 1)),
    efficiency: +(g.sum.rowsReturned / (g.sum.rowsRead || 1)).toFixed(5), query: String(g.dimensions.query).replace(/\s+/g, ' ').slice(0, 400) }));
} catch (e) {
  report.topQueriesError = String(e.message);
  // Fallback: wrangler d1 insights for the heaviest databases.
  report.topQueries7d = [];
  for (const db of report.byDatabase.slice(0, 3)) {
    try {
      const out = execFileSync('npx', ['--yes', 'wrangler@4.119.0', 'd1', 'insights', db.name, '--sort-by=reads', '--time-period=7d', '--limit=10', '--json'], { encoding: 'utf8', timeout: 120000 });
      report.topQueries7d.push({ database: db.name, insights: JSON.parse(out.slice(out.indexOf('['))) });
    } catch (err) { report.topQueries7d.push({ database: db.name, error: String(err.message).slice(0, 200) }); }
  }
}
await fs.mkdir('artifacts', { recursive: true });
await fs.writeFile('artifacts/d1-read-consumption.json', JSON.stringify(report, null, 2));
console.log('D1 READ DIAGNOSIS ' + JSON.stringify(report));
