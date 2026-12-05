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

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [dataPath,tarPath]=process.argv.slice(2);
  const dbUrl=String(process.env.RESTORE_DB_URL||'');
  try{
    const expected=countDumpRows(readFileSync(dataPath,'utf8'));
    if(!expected.size)throw new Error('DUMP_HAS_NO_DATA_BLOCKS');
    const result=compareCounts(expected,restoredCounts(dbUrl,[...expected.keys()]));
    const summary={verified:result.mismatches===0,method:'ephemeral_local_supabase_restore_before_encryption',
      tables:result.tables,rows:result.rows,mismatched_tables:result.mismatches,
      archive_plaintext_sha256:createHash('sha256').update(readFileSync(tarPath)).digest('hex')};
    console.log(JSON.stringify(summary));
    if(!summary.verified)process.exit(3);
  }catch(error){
    console.error(`::error::AUTOMATED_RESTORE_VERIFY_FAILED ${String(error?.message||error).replace(/postgres(ql)?:\/\/\S+/g,'[db]').slice(0,200)}`);
    process.exit(2);
  }
}
