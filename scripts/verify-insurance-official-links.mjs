#!/usr/bin/env node
// Checks every official insurer link used by the EKODI Insurance support center.
// Read-only: HEAD/GET only, no credentials. Exit 1 when any link fails.
import { readFile } from 'node:fs/promises';

const source=await readFile(new URL('../sites/ekodi-insurance/public/support-services.js',import.meta.url),'utf8');
globalThis.window={};
new Function(source)();
const data=globalThis.window.EKODI_INSURANCE_SUPPORT;
const urls=new Map();
for(const value of Object.values(data.OFFICIAL))if(/^https:\/\//.test(String(value)))urls.set(value,'official');
for(const service of data.SERVICES)if(service.officialUrl)urls.set(service.officialUrl,service.id);
const allowed=new Set(['www.lotteins.co.kr','m.lotteins.co.kr','lotteins.co.kr']);
const results=[];
for(const [url,owner] of urls){
  if(!allowed.has(new URL(url).hostname)){results.push({url,owner,ok:false,status:'host-not-allowed'});continue;}
  try{
    const response=await fetch(url,{method:'GET',redirect:'follow',signal:AbortSignal.timeout(15000),headers:{'user-agent':'EKODI-Insurance-LinkCheck/1.0 (+https://ekodi.kr/insurance)'}});
    const finalHost=new URL(response.url).hostname;
    results.push({url,owner,ok:response.ok&&allowed.has(finalHost),status:response.status,final:response.url});
  }catch(error){results.push({url,owner,ok:false,status:String(error?.name||error)});}
}
console.log(JSON.stringify({checkedAt:new Date().toISOString(),results},null,2));
process.exit(results.every(item=>item.ok)?0:1);
