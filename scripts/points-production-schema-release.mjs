// Builds the ordered, single-transaction points schema release plan (#6739).
// Owner single approval 2026-12-06 after a verified automated-restore backup.
// Output contains only version-controlled migration SQL and ledger inserts;
// it never reads production data.
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {MIGRATION_QUERY} from './verify-points-release-readiness.mjs';

const POINTS_FILE=/^([0-9]{14})_(ekodi_(?:site_activity_points|points)_[a-z0-9_]+)\.sql$/;

export function releaseMigrations(files){
  return files.map(f=>f.match(POINTS_FILE)).filter(Boolean)
    .map(m=>({file:m[0],version:m[1],name:m[2]}))
    .sort((a,b)=>a.version.localeCompare(b.version));
}

function lit(value){
  if(!/^[a-z0-9_]+$/.test(value))throw new Error('UNSAFE_LEDGER_VALUE');
  return `'${value}'`;
}

export function buildPlan(dir,read=(p)=>readFileSync(p,'utf8'),applied=new Set()){
  // Only migrations not yet in the production ledger (by version).
  const items=releaseMigrations(readdirSync(dir)).filter(m=>!applied.has(m.version));
  if(!items.length)throw new Error('NO_POINTS_MIGRATIONS');
  const parts=["SET LOCAL lock_timeout = '10s';"];
  for(const m of items){
    const sql=read(join(dir,m.file));
    if(/^\s*(begin|commit|rollback)\s*;/im.test(sql))throw new Error(`TRANSACTION_CONTROL_IN_${m.file}`);
    parts.push(`-- ${m.file}`,sql.trimEnd(),
      `INSERT INTO supabase_migrations.schema_migrations(version,name) VALUES (${lit(m.version)},${lit(m.name)});`);
  }
  return parts.join('\n')+'\n';
}

// Same name patterns as the readiness gate, so before/after agree with it.
export const LEDGER_COUNT_SQL=`select count(*) from (${MIGRATION_QUERY}) q`;

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [cmd,dir]=process.argv.slice(2);
  if(cmd==='plan'){
    const appliedFile=process.argv[4];
    const applied=new Set(appliedFile?readFileSync(appliedFile,'utf8').split(/\s+/).filter(v=>/^[0-9]{14}$/.test(v)):[]);
    process.stdout.write(buildPlan(dir,undefined,applied));
  }
  else if(cmd==='expected-count')console.log(releaseMigrations(readdirSync(dir)).length);
  else if(cmd==='ledger-count-sql')console.log(LEDGER_COUNT_SQL.replace(/\s+/g,' '));
  else if(cmd==='ledger-versions-sql')console.log(`select version from (${MIGRATION_QUERY}) q`.replace(/\s+/g,' '));
  else{console.error('usage: plan|expected-count <dir> | ledger-count-sql');process.exit(2);}
}
