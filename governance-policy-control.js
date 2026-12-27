import constitution from './governance/constitution/constitution.json' with { type:'json' };
import registry from './governance/registry/constitution-registry.json' with { type:'json' };
import membership from './config/universal-membership.json' with { type:'json' };
import amendmentIndex from './governance/registry/amendment-index.json' with { type:'json' };
import ecosystem from './config/ecosystem-services.json' with { type:'json' };
import { subscriptionGovernanceSnapshot } from './governance-subscription-proposals.js';
import { handleAdminSessionFastPath } from './admin-session-fastpath.js';

export const GOVERNANCE_POLICY_PATH='/api/control/governance-policy';
// Site AI receives only the shared policy projection, not internal registry, tenant data or secrets.
export function sharedGovernancePolicy(){
  const a=constitution.universalAffordableServicePolicy;
  return {version:constitution.version,effectiveDate:constitution.effectiveDate,precedence:registry.precedence.map(({id,label,rank})=>({id,label,rank})),principles:constitution.principles,policyIndex:registry.rules.map(({id,title,area,status})=>({id,title,area,status})),subscription:a?{id:a.id,scope:a.scope,rules:a.rules,subscriptionPortfolio:a.subscriptionPortfolio,proposalRequiredFields:a.proposalRequiredFields,proposalOwner:a.proposalOwner,reviewOwner:a.reviewOwner,finalAuthority:a.finalAuthority}:null};
}
// Registry-driven service inventory. Compliance is "unverified" unless production evidence exists;
// this projection never invents prices, subscriptions or verification results.
function proposalFields(serviceId){
  const hit=subscriptionGovernanceSnapshot().find(x=>x.proposal.service_id===serviceId);
  if(!hit)return {subscriptions:null,pricing:null,centralReview:null,ownerApproval:null};
  const p=hit.proposal;
  return {subscriptions:p.plans.map(x=>x.name).join(' · '),pricing:p.affordable_monthly_price_proposal.map(x=>x.label).join(' / '),
    centralReview:hit.review.verdict,ownerApproval:hit.ownerApproval};
}
export function governanceServiceInventory(){
  const inherited=membership.affordableServicePolicy?.inherited===true&&membership.defaultEntitlement?.scope==='all_registry_user_services';
  return (ecosystem.services||[]).map(s=>({id:s.id,name:s.name,url:s.url,status:s.status,category:s.category||null,
    public:s.status==='live'||s.status==='beta',constitutionInherited:inherited,freeTier:inherited?membership.defaultEntitlement.tier:null,
    paidPlansScope:membership.paidPlans?.scope||null,productionVerified:s.productionVerified===true,
    ...proposalFields(s.id)}));
}
const PENDING=new Set(['draft','proposed','pending','pending_review','pending_approval','review']);
export function governanceOverview(){
  const services=governanceServiceInventory(),entries=amendmentIndex.entries||[],subs=subscriptionGovernanceSnapshot();
  const latest=[...entries].filter(e=>!e.defect).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,8);
  const count=(xs,f)=>xs.filter(f).length;
  return {version:constitution.version,effectiveDate:constitution.effectiveDate,status:constitution.status,
    counts:{constitutionSections:Object.keys(constitution).filter(k=>constitution[k]&&typeof constitution[k]==='object'&&!Array.isArray(constitution[k])).length,
      regulations:(registry.rules||[]).length,activeRegulations:count(registry.rules||[],r=>r.status==='active'),guidelineLayers:(registry.precedence||[]).length,principles:(constitution.principles||[]).length,amendments:entries.length},
    services:{total:services.length,public:count(services,s=>s.public),inherited:count(services,s=>s.constitutionInherited),productionVerified:count(services,s=>s.productionVerified),byStatus:services.reduce((m,s)=>(m[s.status]=(m[s.status]||0)+1,m),{})},
    pendingApprovals:count(entries,e=>PENDING.has(e.status)),
    defects:entries.filter(e=>e.defect).map(e=>({file:e.file,defect:e.defect})),
    siteAiProposals:subs.length,
    centralReview:{reviewed:subs.length,changesRequired:subs.filter(x=>x.review.verdict==='changes_required').length,needsData:subs.filter(x=>x.review.verdict==='needs_data').length,readyForOwner:subs.filter(x=>x.review.verdict==='ready_for_owner_approval').length},
    recentChanges:latest};
}
export function adminGovernanceSnapshot(){
  return {...sharedGovernancePolicy(),constitution,registry,membership,overview:governanceOverview(),services:governanceServiceInventory(),subscriptionProposals:subscriptionGovernanceSnapshot(),amendments:amendmentIndex,source:'approved deployed repository revision',generatedAt:new Date().toISOString(),verification:'policy snapshot only; site compliance requires production evidence'};
}
export async function handleGovernancePolicy(request,env){
  const url=new URL(request.url);
  if(url.pathname!==GOVERNANCE_POLICY_PATH||request.method!=='GET')return null;
  url.pathname='/api/session';url.search='';
  const auth=await handleAdminSessionFastPath(new Request(url,{method:'GET',headers:request.headers}),env);
  if(!auth?.ok)return auth||new Response(null,{status:401});
  const session=await auth.json();
  const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
  if(session.authenticated!==true||session.role!=='super_admin')return new Response(JSON.stringify({error:'FORBIDDEN'}),{status:403,headers});
  return new Response(JSON.stringify(adminGovernanceSnapshot()),{headers});
}
