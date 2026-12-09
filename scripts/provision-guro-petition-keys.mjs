// Create the two Guro petition secrets on the existing ekodi-space worker exactly once.
// Keys are generated inside the runner, piped to wrangler via stdin and never printed or written.
// Existing keys are NEVER rotated: rotating GURO_PETITION_KEY would make stored records unreadable.
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
export const APPROVAL='CREATE_EKODI_GURO_PETITION_KEYS';
export const NAMES=['GURO_PETITION_KEY','GURO_PETITION_RATE_KEY'];
export function plan(existing){
 const have=NAMES.filter(n=>existing.includes(n));
 if(have.length===NAMES.length)return 'keep';
 if(have.length===0)return 'create';
 throw Error('GURO_KEYS_PARTIAL_STATE');
}
export function newKey(){return randomBytes(32).toString('base64')}
function wrangler(args,input){
 const r=spawnSync('npx',['--yes','wrangler@'+process.env.WRANGLER_VERSION,...args,'--config','wrangler.space.toml'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe'],env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false'}});
 if(r.status!==0){
  // Diagnostics only: wrangler never echoes stdin, and key material is redacted defensively.
  const tail=String(r.stderr||r.error||'').split('\n').filter(l=>l.trim()&&!/WARNING|Proxy/.test(l)).slice(-6).join('\n').replace(input?new RegExp(input.replace(/[.*+?^${}()|[\]\\/]/g,'\\$&'),'g'):/$^/,'[redacted]');
  console.error('GURO_KEYS_WRANGLER_STEP='+args.slice(0,2).join(' ')+'\n'+tail);
  throw Error('GURO_KEYS_WRANGLER_FAILED');
 }
 return r.stdout;
}
async function main(){
 if(process.env.GURO_PETITION_KEYS_APPROVAL!==APPROVAL)throw Error('GURO_KEYS_APPROVAL_REQUIRED');
 const listed=JSON.parse(wrangler(['secret','list','--format','json']));
 const existing=(Array.isArray(listed)?listed:[]).map(x=>x?.name).filter(Boolean);
 const action=plan(existing);
 if(action==='create'){
  const a=newKey(),b=newKey();
  if(a===b)throw Error('GURO_KEYS_COLLISION');
  wrangler(['secret','put','GURO_PETITION_KEY'],a);
  wrangler(['secret','put','GURO_PETITION_RATE_KEY'],b);
 }
 const after=JSON.parse(wrangler(['secret','list','--format','json'])).map(x=>x?.name);
 if(!NAMES.every(n=>after.includes(n)))throw Error('GURO_KEYS_READBACK_FAILED');
 console.log('GURO_PETITION_KEYS_READY action='+action);
}
if(process.argv[1]?.replaceAll('\\','/').endsWith('/provision-guro-petition-keys.mjs'))await main();
