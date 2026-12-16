// Deliberation consumes the same approved roster links and live source as assembly self-service.
import {parseActiveRoster} from './cgma-member-roster-match.mjs';
const TENANT='c1b26bcc-05f8-4392-b665-ec5c44008e91';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
export const DELIBERATION_AUTHORITY_PATH='/api/control/storage/google/cheonggye-members/deliberation-authority';
export function createCgmaDeliberationStorageAuthority({session,loadRows,findLink,listLinks,proof,storeAllowed,targetActive,now=Date.now}){
 const officeValid=(o,s)=>o?.verified===true&&o.tenantId===TENANT&&o.personId===s.personId&&o.authUserId===s.authUserId&&o.currentTerm===true&&o.active===true&&['chair','secretary','treasurer','planning','officer'].includes(o.officeKey);
 const approved=(r,p,u)=>r?.tenant==='cheonggye'&&r.state==='approved'&&r.person_id===p&&r.auth_user_id===u&&uuid(r.store_id)&&uuid(r.reviewer_id)&&r.reviewer_id!==u&&typeof r.proof==='string';
 const load=async()=>{
  const values=await loadRows(), rows=parseActiveRoster(values);
  const activeRosterEntries=values.slice(1).filter(x=>Array.isArray(x)&&String(x[6]??'').normalize('NFC').trim()==='active').length;
  // Exact source row identifiers and keyed proofs; duplicate rows are not automatically linked.
  const mapped=await Promise.all(rows.map(async row=>({row,proof:await proof(row)})));
  return {mapped,activeRosterEntries};
 };
 const match=async(link,live)=>{
  const matches=live.mapped.filter(x=>x.proof===link.proof);
  if(matches.length!==1||matches[0].row.no!==String(link.roster_no)||live.mapped.filter(x=>x.row.no===matches[0].row.no).length!==1)return null;
  return await storeAllowed(link.store_id,matches[0].row)?matches[0].row.no:null;
 };
 return async function handle(request){
  const u=new URL(request.url),sub=u.pathname.slice(DELIBERATION_AUTHORITY_PATH.length);
  if(request.method!=='GET')return json({error:'METHOD_NOT_ALLOWED'},405);
  if(!['/identity','/office','/own-roster','/roster'].includes(sub))return json({error:'NOT_FOUND'},404);
  try{
   const s=await session();if(s?.authenticated!==true||s.canonical!==true||s.active!==true||!uuid(s.personId)||!uuid(s.authUserId))return json({error:'AUTH_REQUIRED'},401);
   const office=officeValid(s.office,s)?s.office:null;
   const link=await findLink(s.personId),linked=approved(link,s.personId,s.authUserId);
   if(sub==='/identity')return json({authenticated:true,canonical:true,active:true,tenantId:TENANT,personId:s.personId,authUserId:s.authUserId,accountAllowed:Boolean(office||linked)});
   if(sub==='/office')return json(office);
   if(sub==='/own-roster'){
    const approvedActive=linked&&Boolean(await match(link,await load()));
    return json({verified:true,tenantId:TENANT,personId:s.personId,authUserId:s.authUserId,approvedActive});
   }
   if(office?.officeKey!=='chair'||office.chairAccountVerified!==true)return json({error:'CHAIR_REQUIRED'},403);
   const live=await load(),links=await listLinks();
   if(!Array.isArray(links)||links.length>1000)throw Error('roster_link_capacity');
   const people=new Set(),entries=new Set();
   // Limit concurrent Supabase lookups to avoid overloading the shared service.
   for(let i=0;i<links.length;i+=6){
    const batch=await Promise.all(links.slice(i,i+6).map(async l=>{
     if(!uuid(l.person_id)||!uuid(l.auth_user_id)||!approved(l,l.person_id,l.auth_user_id)||!await targetActive(l.auth_user_id,l.person_id))return null;
     const no=await match(l,live);return no?{person:l.person_id,no}:null;
    }));
    for(const row of batch){if(row){people.add(row.person);entries.add(row.no)}}
   }
   const again=await session();if(!officeValid(again?.office,again||{})||again.office.officeKey!=='chair'||again.office.chairAccountVerified!==true||again.authUserId!==s.authUserId)return json({error:'CHAIR_REVOKED'},403);
   return json({verified:true,tenantId:TENANT,complete:true,personIds:[...people],activeRosterEntries:live.activeRosterEntries,linkedRosterEntries:entries.size,unlinkedRosterEntries:live.activeRosterEntries-entries.size,asOf:new Date(now()).toISOString()});
  }catch{return json({error:'AUTHORITY_UNAVAILABLE'},503)}
 };
}
