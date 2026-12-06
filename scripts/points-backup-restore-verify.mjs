// Automated restore verification for the protected points backup (#6739).
// Owner decision 2026-12-04: instead of an independent human restore and a
// two-signer receipt, every backup is restored on the protected runner into a
// throwaway local Supabase database BEFORE encryption, and the restored row
// counts must equal the rows inside the dump. Prints aggregate numbers only:
// never table contents, credentials or connection strings.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const LOCAL_DB=/^postgresql:\/\/(postgres|supabase_admin):postgres@127\.0\.0\.1:54322\/postgres$/;

// Count the rows of every `COPY "schema"."table" (...) FROM stdin;` block.
export function countDumpRows(sql){
  const counts=new Map();
  const lines=String(sql).split('\n');
  for(let i=0;i<lines.length;i++){
    const m=lines[i].match(/^COPY\s+((?:"[^"]+"|[A-Za-z0-9_]+)\.(?:"[^"]+"|[A-Za-z0-9_]+))\s*\(.*\)\s+FROM\s+stdin;\s*$/);
    if(!m)continue;
    let n=0;
    for(i++;i<lines.length&&lines[i]!=='\\.';i++)n++;
    if(i>=lines.length)throw new Error('DUMP_COPY_BLOCK_UNTERMINATED');
    counts.set(m[1],(counts.get(m[1])||0)+n);
  }
  return counts;
}

// Supabase-managed schemas are versioned by the Supabase services (Auth,
// Storage, Realtime...), not by EKODI migrations. A throwaway local stack can
// run a different service version than production, so their columns differ
// (run 47559926167: "column does not exist" in data.sql). The automated
// restore therefore verifies the application schemas; managed-schema rows stay
// in the encrypted archive and are reported as skipped.
export const MANAGED_SCHEMAS=new Set(['auth','storage','realtime','_realtime','supabase_functions',
  'supabase_migrations','net','pgsodium','pgsodium_masks','vault','graphql','graphql_public',
  'extensions','cron','pgbouncer','_analytics','pg_catalog','information_schema']);
function schemaOf(qualified){return String(qualified).split('.')[0].replace(/"/g,'');}
export function filterApplicationData(sql){
  const lines=String(sql).split('\n'),out=[];let skippedTables=0,skippedRows=0;
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    const copy=line.match(/^COPY\s+((?:"[^"]+"|[A-Za-z0-9_]+)\.(?:"[^"]+"|[A-Za-z0-9_]+))\s*\(.*\)\s+FROM\s+stdin;\s*$/);
    if(copy&&MANAGED_SCHEMAS.has(schemaOf(copy[1]))){
      skippedTables++;
      for(i++;i<lines.length&&lines[i]!=='\\.';i++)skippedRows++;
      if(i>=lines.length)throw new Error('DUMP_COPY_BLOCK_UNTERMINATED');
      continue;
    }
    const setval=line.match(/setval\('("?)([A-Za-z0-9_]+)\1\./);
    if(setval&&MANAGED_SCHEMAS.has(setval[2]))continue;
    out.push(line);
  }
  return {sql:out.join('\n'),skippedTables,skippedRows};
}

export function compareCounts(expected,restored){
  const mismatches=[];
  for(const [table,rows] of expected){
    if(restored.get(table)!==rows)mismatches.push(table);
  }
  return {tables:expected.size,rows:[...expected.values()].reduce((a,b)=>a+b,0),mismatches:mismatches.length};
}

function psql(dbUrl,sql){
  return execFileSync('psql',['--no-psqlrc','-v','ON_ERROR_STOP=1','-At','-d',dbUrl,'-c',sql],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
}

export function restoredCounts(dbUrl,tables){
  if(!LOCAL_DB.test(dbUrl))throw new Error('RESTORE_TARGET_MUST_BE_EPHEMERAL_LOCAL');
  const out=new Map();
  for(const table of tables){
    const n=Number(psql(dbUrl,`select count(*) from ${table}`).trim());
    out.set(table,n);
  }
  return out;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href&&process.argv[2]==='--filter-app'){
  // Writes the application-schema subset of data.sql to stdout; prints only
  // aggregate skip counts to stderr.
  try{
    const r=filterApplicationData(readFileSync(process.argv[3],'utf8'));
    process.stdout.write(r.sql);
    console.error(JSON.stringify({managed_tables_skipped:r.skippedTables,managed_rows_skipped:r.skippedRows}));
  }catch(error){console.error(`::error::APP_DATA_FILTER_FAILED ${String(error?.message||error).slice(0,120)}`);process.exit(2);}
}else if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [dataPath,tarPath]=process.argv.slice(2);
  const dbUrl=String(process.env.RESTORE_DB_URL||'');
  try{
    const expected=countDumpRows(readFileSync(dataPath,'utf8'));
    if(!expected.size)throw new Error('DUMP_HAS_NO_DATA_BLOCKS');
    const result=compareCounts(expected,restoredCounts(dbUrl,[...expected.keys()]));
    const summary={verified:result.mismatches===0,method:'ephemeral_local_supabase_restore_before_encryption',
      scope:'application_schemas',
      tables:result.tables,rows:result.rows,mismatched_tables:result.mismatches,
      archive_plaintext_sha256:createHash('sha256').update(readFileSync(tarPath)).digest('hex')};
    console.log(JSON.stringify(summary));
    if(!summary.verified)process.exit(3);
  }catch(error){
    console.error(`::error::AUTOMATED_RESTORE_VERIFY_FAILED ${String(error?.message||error).replace(/postgres(ql)?:\/\/\S+/g,'[db]').slice(0,200)}`);
    process.exit(2);
  }
}
