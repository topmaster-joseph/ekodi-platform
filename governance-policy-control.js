import constitution from './governance/constitution/constitution.json' with { type:'json' };
import registry from './governance/registry/constitution-registry.json' with { type:'json' };
import membership from './config/universal-membership.json' with { type:'json' };
import { handleAdminSessionFastPath } from './admin-session-fastpath.js';

export const GOVERNANCE_POLICY_PATH='/api/control/governance-policy';
// Site AI receives only the shared policy projection, not internal registry, tenant data or secrets.
export function sharedGovernancePolicy(){
  const a=constitution.universalAffordableServicePolicy;
  return {version:constitution.version,effectiveDate:constitution.effectiveDate,precedence:registry.precedence.map(({id,label,rank})=>({id,label,rank})),principles:constitution.principles,policyIndex:registry.rules.map(({id,title,area,status})=>({id,title,area,status})),subscription:a?{id:a.id,scope:a.scope,rules:a.rules,subscriptionPortfolio:a.subscriptionPortfolio,proposalRequiredFields:a.proposalRequiredFields,proposalOwner:a.proposalOwner,reviewOwner:a.reviewOwner,finalAuthority:a.finalAuthority}:null};
}
export function adminGovernanceSnapshot(){
  return {...sharedGovernancePolicy(),constitution,registry,membership,source:'approved deployed repository revision',verification:'policy snapshot only; site compliance requires production evidence'};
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
