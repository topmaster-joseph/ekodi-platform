// Public participation list for a resident petition (task guro-petition-activate-20261204).
// Owner decision 2026-12-04: show only 연번, a masked name and a masked mobile number.
// Address, birth date, signature, receipt and exact time are never part of this projection.
// Rejected, withdrawn and expired records are excluded. Disclosure is stated in the privacy notice.
const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow, noarchive','referrer-policy':'no-referrer'};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
const shown=new Set(['received_pending_review','approved']);
export function maskName(value){
 const chars=Array.from(typeof value==='string'?value.trim():'');
 if(!chars.length)return '';
 if(chars.length===1)return '○';
 if(chars.length===2)return chars[0]+'○';
 return chars[0]+'○'.repeat(chars.length-2)+chars[chars.length-1];
}
export function maskPhone(value){
 const m=typeof value==='string'?/^(01[016789])-(\d{3,4})-(\d{4})$/.exec(value):null;
 return m?m[1]+'-'+'*'.repeat(m[2].length)+'-'+m[3]:'';
}
export async function handleResidentPetitionPublicSigners(request,{policy,store,rateLimit}={}){
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{...headers,allow:'GET, HEAD'}});
 if(policy?.enabled!==true||policy?.publicSignerList!==true||typeof store?.listPrivate!=='function'||typeof rateLimit!=='function')return reply(503,{ok:false,error:'unavailable'});
 const scope={workspaceId:policy.workspaceId,petitionId:policy.petitionId};
 try{
  if(await rateLimit(request,{...scope,action:'public_list'})!==true)return reply(429,{ok:false,error:'try_later'});
  const records=await store.listPrivate(scope);
  if(!Array.isArray(records))return reply(503,{ok:false,error:'unavailable'});
  const list=records.filter(r=>r&&r.workspaceId===scope.workspaceId&&r.petitionId===scope.petitionId&&!r.withdrawnAt&&shown.has(r.status)&&typeof r.receivedAt==='string')
   .sort((a,b)=>a.receivedAt.localeCompare(b.receivedAt));
  const rows=list.map((r,i)=>({no:i+1,name:maskName(r.name),phone:maskPhone(r.phone)}));
  return reply(200,{ok:true,count:rows.length,rows});
 }catch{return reply(503,{ok:false,error:'unavailable'})}
}
