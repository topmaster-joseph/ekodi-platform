// Adapter for the existing EKODI identity, organization-office and approved CGMA roster contracts.
// All dependencies are server-owned. Never accept identity/office/roster from a browser payload.
import { deliberationPermissions } from './cgma-deliberation-core.js';
const TENANT='c1b26bcc-05f8-4392-b665-ec5c44008e91';
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const officeKeys=new Map([['chair','chair'],['secretary','treasurer'],['treasurer','treasurer'],['planning','planning'],['officer','officer']]);
export function createDeliberationAuthorityAdapter({identity,office,roster,now=Date.now}={}){
 if([identity,office,roster].some(f=>typeof f!=='function'))throw Error('canonical_authority_unavailable');
 async function resolve(token){
  const id=await identity(token);
  if(id?.authenticated!==true||id.canonical!==true||id.active!==true||!uuid(id.personId)||!uuid(id.authUserId))return null;
  // Scope must be explicitly evaluated at the account level, not inherited from person or platform admin.
  if(id.tenantId!==TENANT||id.accountAllowed!==true)return {tenant:'cgma',verified:true,active:true,personId:id.personId,accountAllowed:false};
  const [o,r]=await Promise.all([office(token,id),roster(token,id,{includeAll:false})]);
  if(r?.verified!==true||r.tenantId!==TENANT||r.personId!==id.personId||r.authUserId!==id.authUserId)throw Error('roster_authority_unavailable');
  const officeName=officeKeys.get(o?.officeKey);
  const officeVerified=Boolean(officeName&&o?.verified===true&&o.tenantId===TENANT&&o.personId===id.personId&&o.authUserId===id.authUserId&&o.permissionActive===true&&o.active===true);
  return {tenant:'cgma',verified:true,active:true,personId:id.personId,authUserId:id.authUserId,accountAllowed:true,fullMember:r.approvedActive===true,
   office:officeVerified?officeName:null,officeVerified,chairAccountVerified:officeVerified&&officeName==='chair'&&o.chairAccountVerified===true};
 }
 async function resolveRoster(token){
  const ctx=await resolve(token);if(!deliberationPermissions(ctx).plan)throw Error('chair_required');
  const id=await identity(token);
  if(id?.authenticated!==true||id.canonical!==true||id.active!==true||id.authUserId!==ctx.authUserId||id.personId!==ctx.personId||id.accountAllowed!==true||id.tenantId!==TENANT)throw Error('identity_changed');
  const r=await roster(token,id,{includeAll:true});
  // A partial list of linked accounts is not the full approved-member denominator.
  if(r?.verified!==true||r.tenantId!==TENANT||r.complete!==true||!Array.isArray(r.personIds)||!r.personIds.every(uuid)||
     typeof r.asOf!=='string'||!Number.isFinite(Date.parse(r.asOf))||Math.abs(now()-Date.parse(r.asOf))>300000)throw Error('full_roster_unavailable');
  const again=await resolve(token);if(again?.personId!==ctx.personId||again.authUserId!==ctx.authUserId||!deliberationPermissions(again).plan)throw Error('chair_revoked');
  const ids=[...new Set(r.personIds)];
  const counts=[r.activeRosterEntries,r.linkedRosterEntries,r.unlinkedRosterEntries];
  if(!counts.every(n=>Number.isSafeInteger(n)&&n>=0)||r.activeRosterEntries!==r.linkedRosterEntries+r.unlinkedRosterEntries)throw Error('roster_coverage_invalid');
  return {tenant:'cgma',verified:true,personIds:ids,asOf:r.asOf,coverage:{activeRosterEntries:r.activeRosterEntries,linkedRosterEntries:r.linkedRosterEntries,unlinkedRosterEntries:r.unlinkedRosterEntries}};
 }
 return {resolveContext:resolve,resolveRoster};
}
