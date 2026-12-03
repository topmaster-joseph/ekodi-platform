// Resource-only provisioning for the existing SPACE worker. No public route, account,
// administrator grant, secret replacement, or intake activation is performed here.
import {appendFileSync} from 'node:fs';
export const DB_NAME='ekodi-guro-petition-private';
export const APPROVAL='CREATE_EKODI_GURO_PRIVATE_DATABASE';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function validateRequest({approval,accountId,token,output}){
 if(approval!==APPROVAL)throw Error('GURO_PRIVATE_APPROVAL_REQUIRED');
 if(!/^[a-f0-9]{32}$/i.test(accountId||'')||typeof token!=='string'||token.length<12||!output)throw Error('GURO_PROTECTED_CREDENTIALS_REQUIRED');
}
export function matchDatabase(rows){
 if(!Array.isArray(rows))throw Error('GURO_D1_INVENTORY_INVALID');
 const exact=rows.filter(row=>row?.name===DB_NAME);
 if(exact.length>1)throw Error('GURO_D1_DUPLICATE');
 if(!exact.length)return null;
 if(!uuid.test(exact[0].uuid||''))throw Error('GURO_D1_UUID_INVALID');
 return exact[0].uuid;
}
export async function ensureDatabase({call}){
 const find=async()=>{
  const out=await call('GET','d1/database?name='+encodeURIComponent(DB_NAME)+'&per_page=100');
  if(Number(out.result_info?.total_count||0)>100)throw Error('GURO_D1_INCOMPLETE_INVENTORY');
  return matchDatabase(out.result);
 };
 const existing=await find();
 if(existing)return {id:existing,created:false};
 let id;
 try{
  const created=await call('POST','d1/database',{name:DB_NAME});id=created.result?.uuid;
  if(!uuid.test(id||''))throw Error('GURO_D1_CREATE_UUID_INVALID');
 }catch(error){id=await find();if(!id)throw error;}
 if(await find()!==id)throw Error('GURO_D1_READBACK_FAILED');
 return {id,created:true};
}
async function main(){
 const env=process.env;
 validateRequest({approval:env.GURO_PRIVATE_RESOURCE_APPROVAL,accountId:env.CLOUDFLARE_ACCOUNT_ID,token:env.CLOUDFLARE_API_TOKEN,output:env.GITHUB_OUTPUT});
 const call=async(method,path,body)=>{
  const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)+'/'+path,{method,headers:{Authorization:'Bearer '+env.CLOUDFLARE_API_TOKEN,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('GURO_D1_API_'+response.status);
  const data=await response.json();if(data?.success!==true)throw Error('GURO_D1_API_REJECTED');
  return data;
 };
 const result=await ensureDatabase({call});
 appendFileSync(env.GITHUB_OUTPUT,'private_d1_id='+result.id+'\n',{mode:0o600,encoding:'utf8'});
 console.log('GURO_PRIVATE_DATABASE_READY created='+result.created);
}
if(process.argv[1]?.replaceAll('\\','/').endsWith('/provision-guro-private-resource.mjs'))await main();
