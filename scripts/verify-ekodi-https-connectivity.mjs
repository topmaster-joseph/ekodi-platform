// Public, credential-free connectivity probe. Never changes DNS, host routes or authentication.
import {lookup,resolve4,resolve6} from 'node:dns/promises';
import {request} from 'node:https';
import {pathToFileURL} from 'node:url';
const HOST='ekodi.kr';
const PATH='/.well-known/ekodi.json';
const DNS_RETRY=new Set(['EAI_AGAIN','ETIMEOUT','ESERVFAIL','ECONNREFUSED','ECONNRESET','ENETUNREACH','EHOSTUNREACH','ETIMEDOUT']);
const TLS_CODES=/CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY/;
const code=e=>String(e?.code||'UNKNOWN').replace(/[^A-Z0-9_]/g,'').slice(0,80)||'UNKNOWN';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export function classifyConnectionError(error){
 const c=code(error);
 if(TLS_CODES.test(c))return {stage:'tls',code:c,retryable:false};
 if(['ENOTFOUND','ENODATA','EAI_AGAIN','ESERVFAIL'].includes(c))return {stage:'dns',code:c,retryable:DNS_RETRY.has(c)};
 return {stage:'network',code:c,retryable:DNS_RETRY.has(c)};
}
async function bounded(fn,ms){
 let timer;try{return await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(Error('bounded timeout'),{code:'ETIMEDOUT'})),ms)})])}finally{clearTimeout(timer)}
}
function nativeRequest(){
 return new Promise((resolve,reject)=>{
  const req=request({hostname:HOST,servername:HOST,port:443,path:PATH,method:'GET',rejectUnauthorized:true,agent:false,headers:{accept:'application/json','user-agent':'EKODI-connectivity-proof/1.0'}},res=>{
   const status=res.statusCode||0;
   const type=String(res.headers['content-type']||'').split(';')[0].toLowerCase();
   const tlsAuthorized=res.socket?.authorized===true;
   let bytes=0;const chunks=[];
   res.on('data',chunk=>{bytes+=chunk.length;if(bytes>65536){res.destroy(Object.assign(Error('response too large'),{code:'RESPONSE_LIMIT'}));return}chunks.push(chunk)});
   res.on('error',reject);
   res.on('end',()=>{let document=null;try{document=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{}resolve({status,type,tlsAuthorized,document})});
  });
  const deadline=setTimeout(()=>req.destroy(Object.assign(Error('timeout'),{code:'ETIMEDOUT'})),10000);
  req.on('close',()=>clearTimeout(deadline));req.on('error',reject);req.end();
 });
}
export async function probeEkodiConnectivity(deps={}){
 const osLookup=deps.lookup||lookup,ipv4=deps.resolve4||resolve4,ipv6=deps.resolve6||resolve6,http=deps.http||nativeRequest,delay=deps.sleep||sleep;
 const result={schemaVersion:1,host:HOST,path:PATH,authenticated:false,productionTaskSubmitted:false,attempts:[],ok:false};
 for(let n=1;n<=3;n++){
  const dns=await Promise.allSettled([bounded(()=>osLookup(HOST,{all:true}),3000),bounded(()=>ipv4(HOST),3000),bounded(()=>ipv6(HOST),3000)]);
  const count=x=>x.status==='fulfilled'&&Array.isArray(x.value)?x.value.length:0;
  const entry={attempt:n,osAddressCount:count(dns[0]),ipv4Count:count(dns[1]),ipv6Count:count(dns[2]),dnsErrors:dns.map(x=>x.status==='rejected'?code(x.reason):null)};
  result.attempts.push(entry);
  if(!entry.osAddressCount){
   entry.stage='dns';entry.code=entry.dnsErrors[0]||'NO_ADDRESS';
   if(n<3&&DNS_RETRY.has(entry.code)){await delay(n*1000);continue}
   result.code='OS_DNS_UNAVAILABLE';return result;
  }
  try{
   const response=await bounded(http,12000);entry.status=response.status;entry.tlsAuthorized=response.tlsAuthorized===true;entry.stage='https';
   // A successful HTTP response is not an authenticated or service-correct result.
   if(!entry.tlsAuthorized){result.code='TLS_NOT_VERIFIED';return result}
   if(response.status===429){result.code='RATE_LIMITED';return result}
   if([502,503,504].includes(response.status)&&n<3){await delay(n*1000);continue}
   if(response.status!==200){result.code='HTTP_NOT_OK';return result}
   const d=response.document;
   const canonical=d&&[d.canonicalOrigin,d.canonical_origin,d.origin,d.platform?.canonicalOrigin].includes('https://ekodi.kr');
   result.ok=response.type==='application/json'&&Boolean(canonical);
   result.code=result.ok?'CANONICAL_HTTPS_VERIFIED':'DISCOVERY_IDENTITY_UNVERIFIED';
   return result;
  }catch(error){
   const failure=classifyConnectionError(error);Object.assign(entry,failure);
   if(n<3&&failure.retryable){await delay(n*1000);continue}
   result.code='HTTPS_CONNECTION_UNAVAILABLE';return result;
  }
 }
 result.code='RETRY_EXHAUSTED';return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=await probeEkodiConnectivity();
 console.log(JSON.stringify(result));
 if(!result.ok)process.exitCode=1;
}
