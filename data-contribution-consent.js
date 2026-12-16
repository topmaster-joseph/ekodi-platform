// EKODI-SOVEREIGN-AI-001 ④ (2026-12-04): data-contribution consent, prepared for the national
// "데이터 배당" (data dividend) policy discussed at the 2026-12-01 국무회의. The government criteria
// are NOT published yet (확인필요), so this module is dormant: nothing is recorded or shared until
// EKODI_DATA_DIVIDEND_ENABLED is on, and nothing is ever transmitted externally from here.
// Principles (owner-approved strategy, 2026-12-03):
//  - opt-in only, default "not granted"; withdrawal at any time; append-only history
//  - only content the person published publicly may ever be contributed
//  - personal data, counselling/prayer content and payment data are permanently excluded
//  - the person is referenced by an opaque contract ref, never by a protected identity column
const clean=(value,max=200)=>String(value??'').trim().slice(0,max);
const on=value=>['1','true','yes','on','enabled'].includes(clean(value,20).toLowerCase());

export const DATA_CONTRIBUTION_POLICY=Object.freeze({
  version:'2026-12-04.v1',
  enabledBinding:'EKODI_DATA_DIVIDEND_ENABLED',
  defaultDecision:'not_granted',
  allowedScopes:Object.freeze(['public_posts','public_reviews','public_media_captions']),
  excludedCategories:Object.freeze(['personal_profile','contact','counselling','prayer','payment','health','minor','private_message']),
  externalTransfer:false,
  status:'prepared-awaiting-government-criteria',
});

export function dataContributionEnabled(env={}){return on(env[DATA_CONTRIBUTION_POLICY.enabledBinding])}

export function normalizeConsentInput(input={}){
  const personRef=clean(input.personRef,120);
  if(!/^[A-Za-z0-9._:-]{8,120}$/.test(personRef))throw new Error('consent_person_ref_invalid');
  const scope=clean(input.scope,60).toLowerCase();
  if(DATA_CONTRIBUTION_POLICY.excludedCategories.includes(scope))throw new Error('consent_scope_permanently_excluded');
  if(!DATA_CONTRIBUTION_POLICY.allowedScopes.includes(scope))throw new Error('consent_scope_not_allowed');
  const decision=clean(input.decision,20).toLowerCase();
  if(!['grant','withdraw'].includes(decision))throw new Error('consent_decision_invalid');
  return Object.freeze({personRef,scope,decision});
}

export async function recordConsent(env={},db,input={},{now=()=>new Date().toISOString(),id=()=>crypto.randomUUID()}={}){
  const normalized=normalizeConsentInput(input);
  if(!dataContributionEnabled(env))return Object.freeze({recorded:false,reason:'not_enabled',policyVersion:DATA_CONTRIBUTION_POLICY.version});
  if(!db?.prepare)throw new Error('consent_store_unavailable');
  const row={id:id(),at:now()};
  await db.prepare('INSERT INTO ai_data_contribution_consents (consent_id, person_ref, scope, decision, policy_version, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(row.id,normalized.personRef,normalized.scope,normalized.decision,DATA_CONTRIBUTION_POLICY.version,row.at).run();
  return Object.freeze({recorded:true,consentId:row.id,...normalized,policyVersion:DATA_CONTRIBUTION_POLICY.version,createdAt:row.at});
}

// Latest decision per scope wins; anything never granted stays "not_granted".
export function summarizeConsents(rows=[]){
  const latest=new Map();
  for(const row of [...rows].sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at))))latest.set(row.scope,row.decision==='grant'?'granted':'withdrawn');
  return Object.freeze(Object.fromEntries(DATA_CONTRIBUTION_POLICY.allowedScopes.map(scope=>[scope,latest.get(scope)||DATA_CONTRIBUTION_POLICY.defaultDecision])));
}

export async function consentStatus(env={},db,personRef=''){
  const ref=clean(personRef,120);
  if(!/^[A-Za-z0-9._:-]{8,120}$/.test(ref))throw new Error('consent_person_ref_invalid');
  if(!dataContributionEnabled(env)||!db?.prepare)return Object.freeze({enabled:false,scopes:summarizeConsents([])});
  const result=await db.prepare('SELECT scope, decision, created_at FROM ai_data_contribution_consents WHERE person_ref = ? ORDER BY created_at ASC LIMIT 500').bind(ref).all();
  return Object.freeze({enabled:true,scopes:summarizeConsents(result?.results||[])});
}

// Gate for any future contribution pipeline: enabled + granted scope + never an excluded category.
export function contributionAllowed(env={},summary={},{scope='',category=''}={}){
  if(!dataContributionEnabled(env))return false;
  if(DATA_CONTRIBUTION_POLICY.excludedCategories.includes(clean(category,60).toLowerCase()))return false;
  return summary?.[clean(scope,60).toLowerCase()]==='granted';
}
