// CGMA 2027 deliberation domain core. No access to production data or authority grants.
// A verified tenant-specific identity adapter MUST supply the context server-side.
// Never construct context from a request body, a platform-admin flag, or an email/name.
export const CGMA_DELIBERATION_YEAR = 2027;
export const CGMA_PROJECTS = Object.freeze([
  'membership','marketing','university','urban-regeneration','digital-education','governance','other'
]);
const choices = new Set(['approve','revise','oppose','defer']);
const projectSet = new Set(CGMA_PROJECTS);
const integer = (x, name, max=1_000_000_000) => {
  if (!Number.isSafeInteger(x) || x < 0 || x > max) throw new RangeError(name);
  return x;
};
const textField = (x, name, max=2000) => {
  if (typeof x !== 'string' || x.length > max) throw new TypeError(name);
  return x.trim();
};
// Deny by default. Validated member and office are separate; an office alone does not create survey eligibility.
export function deliberationPermissions(ctx) {
  const base = ctx?.tenant === 'cgma' && ctx?.verified === true && ctx?.active === true
    && typeof ctx?.personId === 'string' && !!ctx.personId && ctx?.accountAllowed === true;
  const office = base && ctx?.officeVerified === true && ['chair','treasurer','planning','officer'].includes(ctx.office);
  const chair = Boolean(office && ctx.office === 'chair' && ctx.chairAccountVerified === true);
  return { feedback: Boolean(base && ctx.fullMember === true), budget: Boolean(office), plan: chair };
}
export function calculateDeliberationBudget(input) {
  const n = (key,max) => integer(input[key],key,max);
  const existing = n('existingMembers',100000), added = n('newMembers',100000);
  const annual = n('annualFee'), joining = n('joiningFee'), rate = n('paymentRate',10000);
  const carry = n('carry'), sponsorship = n('confirmedSponsorship'), other = n('otherConfirmed'), grant = n('restrictedGrant');
  const dues = Number((BigInt(existing+added)*BigInt(annual)*BigInt(rate)+5000n)/10000n);
  const admission = Number((BigInt(added)*BigInt(joining)*BigInt(rate)+5000n)/10000n);
  const own = carry+dues+admission+sponsorship+other;
  if (!Array.isArray(input.expenses) || input.expenses.length>200) throw new TypeError('expenses');
  const ids = new Set();
  let ownSpend=0, restrictedSpend=0, activation=0, reserve=0;
  for (const line of input.expenses) {
    const id=textField(line.id,'id',100); if(!id || ids.has(id))throw new TypeError('duplicate expense');
    ids.add(id);
    const amount=integer(line.amount,'amount');
    if(line.fund==='restricted'){restrictedSpend+=amount;continue;}
    if(line.fund!=='own')throw new TypeError('fund');
    ownSpend+=amount;
    if(line.category==='activation')activation+=amount;
    else if(line.category==='reserve')reserve+=amount;
    else if(line.category!=='operations')throw new TypeError('category');
  }
  return {dues,admission,own,grant,ownSpend,restrictedSpend,ownBalance:own-ownSpend,
    restrictedBalance:grant-restrictedSpend,annualIncome:own-carry,
    recurringGap:own-carry-ownSpend,activationShare:own?activation/own:null,reserveShare:own?reserve/own:null,
    warnings:[...(ownSpend>own?['OWN_SHORTFALL']:[]),...(restrictedSpend>grant?['RESTRICTED_SHORTFALL']:[]),
      ...(ownSpend>own-carry?['CARRY_DEPENDENCE']:[]),...(own&&activation/own<.35?['ACTIVATION_BELOW_TARGET']:[]),
      ...(own&&reserve/own<.10?['RESERVE_BELOW_TARGET']:[])]};
}
export function normalizeDeliberationFeedback(body) {
  if(!Array.isArray(body?.projects)||body.projects.length>projectSet.size)throw new TypeError('projects');
  const seen=new Set();
  const projects=body.projects.map(p=>{
    if(!projectSet.has(p.project)||seen.has(p.project)||!choices.has(p.choice))throw new TypeError('project/choice');
    seen.add(p.project);
    return {project:p.project,choice:p.choice,priority:integer(p.priority,'priority',5),
      proposedBudget:p.proposedBudget==null?null:integer(p.proposedBudget,'proposedBudget'),
      comment:textField(p.comment??'','comment'),participation:p.participation===true};
  });
  return {projects,comment:textField(body.comment??'','comment',4000)};
}
// Inputs are server-derived eligible canonical persons and latest persisted response records.
// Excluded/inactive respondents do not inflate counts; unanswered never counts as opposition.
export function summarizeDeliberation(eligiblePersonIds, responses) {
  const eligible=new Set(eligiblePersonIds), latest=new Map();
  for(const row of responses){
    if(!eligible.has(row.personId)||!Number.isSafeInteger(row.revision)||row.revision<1)continue;
    if((latest.get(row.personId)?.revision??0)<row.revision)latest.set(row.personId,row);
  }
  const projects=Object.fromEntries(CGMA_PROJECTS.map(key=>[key,{approve:0,revise:0,oppose:0,defer:0,priorityTotal:0,answered:0}]));
  for(const {feedback} of latest.values()){
    for(const p of normalizeDeliberationFeedback(feedback).projects){
      const x=projects[p.project]; x[p.choice]++;x.answered++;x.priorityTotal+=p.priority;
    }
  }
  return {eligible:eligible.size,responded:latest.size,unanswered:eligible.size-latest.size,
    responseRate:eligible.size?latest.size/eligible.size:null,projects,
    status:latest.size?'responses-collected':'no-responses'};
}
