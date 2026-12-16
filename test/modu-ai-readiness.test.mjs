import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DATA_CONTRIBUTION_POLICY, normalizeConsentInput, recordConsent, consentStatus, summarizeConsents, contributionAllowed } from '../data-contribution-consent.js';
import { MODU_AI_PUBLIC_SERVICES, MODU_AI_PUBLIC_SERVICE_POLICY, shortcutsForSite, validateCatalog } from '../modu-ai-public-services.js';

const ON={EKODI_DATA_DIVIDEND_ENABLED:'true'};
const REF='person:ekodi-0001';
function fakeDb(){
  const rows=[];
  return{rows,prepare(sql){return{bind(...args){return{
    async run(){if(!sql.startsWith('INSERT'))throw new Error('unexpected');rows.push({consent_id:args[0],person_ref:args[1],scope:args[2],decision:args[3],policy_version:args[4],created_at:args[5]});return{success:true}},
    async all(){return{results:rows.filter(r=>r.person_ref===args[0])}}
  }}}}};
}

test('④ consent is dormant by default and never transfers externally',async()=>{
  assert.equal(DATA_CONTRIBUTION_POLICY.externalTransfer,false);
  assert.equal(DATA_CONTRIBUTION_POLICY.defaultDecision,'not_granted');
  const db=fakeDb();
  const out=await recordConsent({},db,{personRef:REF,scope:'public_posts',decision:'grant'});
  assert.equal(out.recorded,false);assert.equal(out.reason,'not_enabled');assert.equal(db.rows.length,0);
  const status=await consentStatus({},db,REF);
  assert.equal(status.enabled,false);assert.equal(status.scopes.public_posts,'not_granted');
});

test('④ excluded categories and unknown scopes are refused',()=>{
  for(const scope of ['prayer','counselling','payment','personal_profile','health'])assert.throws(()=>normalizeConsentInput({personRef:REF,scope,decision:'grant'}),/permanently_excluded/);
  assert.throws(()=>normalizeConsentInput({personRef:REF,scope:'everything',decision:'grant'}),/not_allowed/);
  assert.throws(()=>normalizeConsentInput({personRef:'x',scope:'public_posts',decision:'grant'}),/person_ref_invalid/);
  assert.throws(()=>normalizeConsentInput({personRef:REF,scope:'public_posts',decision:'maybe'}),/decision_invalid/);
});

test('④ grant then withdraw is append-only and latest decision wins',async()=>{
  const db=fakeDb();let t=0;const now=()=>`2026-12-04T00:00:0${t++}Z`;
  await recordConsent(ON,db,{personRef:REF,scope:'public_posts',decision:'grant'},{now});
  await recordConsent(ON,db,{personRef:REF,scope:'public_posts',decision:'withdraw'},{now});
  await recordConsent(ON,db,{personRef:REF,scope:'public_reviews',decision:'grant'},{now});
  assert.equal(db.rows.length,3);
  const status=await consentStatus(ON,db,REF);
  assert.deepEqual(status.scopes,{public_posts:'withdrawn',public_reviews:'granted',public_media_captions:'not_granted'});
  assert.equal(contributionAllowed(ON,status.scopes,{scope:'public_reviews',category:'review'}),true);
  assert.equal(contributionAllowed(ON,status.scopes,{scope:'public_posts'}),false);
  assert.equal(contributionAllowed(ON,status.scopes,{scope:'public_reviews',category:'prayer'}),false);
  assert.equal(contributionAllowed({},status.scopes,{scope:'public_reviews'}),false);
  assert.deepEqual(summarizeConsents([]),{public_posts:'not_granted',public_reviews:'not_granted',public_media_captions:'not_granted'});
});

test('④ migration is additive and matches the allowed scopes',()=>{
  const sql=readFileSync(new URL('../migrations/202612040030_data_contribution_consents.sql',import.meta.url),'utf8');
  assert.match(sql,/CREATE TABLE IF NOT EXISTS ai_data_contribution_consents/);
  assert.doesNotMatch(sql,/\bDROP\b|\bDELETE\b|\bUPDATE\b|REFERENCES/);
  for(const scope of DATA_CONTRIBUTION_POLICY.allowedScopes)assert.ok(sql.includes(`'${scope}'`));
});

test('⑤ announced services never become links before official confirmation',()=>{
  assert.equal(MODU_AI_PUBLIC_SERVICE_POLICY.launchDate,'2026-12-15');
  assert.ok(validateCatalog());
  assert.ok(MODU_AI_PUBLIC_SERVICES.every(entry=>entry.status==='announced'&&entry.officialUrl===''));
  const church=shortcutsForSite('church');
  assert.equal(church.ready.length,0);
  assert.deepEqual(church.upcoming.map(item=>item.id),['health-care','national-tax-consult','e-certificate']);
  assert.throws(()=>shortcutsForSite('all'),/site_invalid/);
  assert.throws(()=>shortcutsForSite('nowhere'),/site_invalid/);
});

test('⑤ confirmed entries require https and become ready links',()=>{
  const confirmed=[{id:'e-certificate',title:'전자증명서 발급',category:'행정',sites:['all'],status:'confirmed',officialUrl:'https://example.go.kr/cert'}];
  assert.deepEqual(shortcutsForSite('cgma',confirmed).ready,[{id:'e-certificate',title:'전자증명서 발급',category:'행정',url:'https://example.go.kr/cert'}]);
  assert.throws(()=>validateCatalog([{...confirmed[0],officialUrl:'http://example.go.kr'}]),/requires_https/);
  assert.throws(()=>validateCatalog([{...confirmed[0],sites:['mars']}]),/sites_invalid/);
  assert.equal(shortcutsForSite('cgma',[{...confirmed[0],status:'withdrawn'}]).ready.length,0);
});
