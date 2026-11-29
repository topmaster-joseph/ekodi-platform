import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSalesOpportunity} from '../ekodibiz-sales-os-core.js';
import {
  planEkodibizLeadSalesHandoff,
  createNativeOfferDraftSnapshot,
  prepareAutomatedEkodibizSalesDraft,
  planEkodibizProposalFollowUp
} from '../ekodibiz-sales-proposal-automation.js';

const workspaceId='ws-ekodibiz', businessLineId='marketing';
const lead={leadId:'LEAD-ABC123',intent:'sales',
  recommendedOfferId:'lead-conversion',containsContactData:false,
  goal:'SENSITIVE_CUSTOMER_NAME / confidential requirement',source:'ekodi.kr/ekodibiz'};
const product={id:'lead-conversion',version:'catalog-20261129',
  title:'문의·예약 전환팩',
  summary:'문의에서 상담·예약으로 이어지는 경로를 검토하고 개선 방향을 설계합니다.',
  outcomes:['문의 응대 시나리오','상담 질문 구조','예약·신청 흐름','후속 안내 초안'],
  priceMode:'quote'};
const opportunity=createSalesOpportunity({opportunityId:'op-LEAD-ABC123',
  workspaceId,businessLineId,productId:product.id});
const params={opportunity,proposalId:'PROP-001',product,intent:'sales',
  originEventRef:'ekodibiz:lead:LEAD-ABC123'};

test('existing EKODIBIZ lead record yields idempotent planned Sales OS opportunity without copying raw goal',()=>{
  const first=planEkodibizLeadSalesHandoff({workspaceId,businessLineId,lead,productId:product.id});
  const second=planEkodibizLeadSalesHandoff({workspaceId,businessLineId,lead,productId:product.id});
  assert.deepEqual(first,second);
  assert.equal(first.opportunity.opportunityId,opportunity.opportunityId);
  assert.equal(first.opportunity.stage,'inquiry');
  assert.equal(first.opportunity.actualRevenueMinor,null);
  assert.equal(first.executed,false);
  assert.equal(first.customerPiiIncluded,false);
  assert.equal(JSON.stringify(first).includes('SENSITIVE_CUSTOMER_NAME'),false);
  assert.equal(first.deduplicationRef,'ws-ekodibiz:LEAD-ABC123');
  assert.equal(first.originalGoalPrivacyAttestation,'unverified-legacy-free-text');
});

test('screened new leads remain usable for proposal planning, without pretending full anonymity',()=>{
  const recent={...lead,containsContactData:null,privacyScreening:'basic-patterns-passed'};
  const plan=planEkodibizLeadSalesHandoff({workspaceId,businessLineId,lead:recent,
    productId:product.id});
  assert.equal(plan.originalGoalPrivacyAttestation,'basic-screen-not-anonymized');
  assert.equal(plan.customerPiiIncluded,false);
  assert.equal(plan.retainsRawGoal,false);
  assert.throws(()=>planEkodibizLeadSalesHandoff({workspaceId,businessLineId,
    lead:{...recent,privacyScreening:'unknown'},productId:product.id}),/LEAD_PRIVACY_STATE_UNVERIFIED/);
});

test('lead handoff rejects missing privacy attestation, forged sources and mismatched recommendation',()=>{
  for(const broken of [
    {...lead,containsContactData:true},
    {...lead,containsContactData:undefined},
    {...lead,leadId:'../../cross-tenant'},
  ]){
    assert.throws(()=>planEkodibizLeadSalesHandoff({workspaceId,businessLineId,lead:broken,productId:product.id}));
  }
  assert.throws(()=>planEkodibizLeadSalesHandoff({workspaceId,businessLineId,
    lead:{...lead,recommendedOfferId:'growth-30'},productId:product.id}),/LEAD_PRODUCT_MISMATCH/);
  assert.throws(()=>planEkodibizLeadSalesHandoff({workspaceId:'../tenant',businessLineId,
    lead,productId:product.id}),/opaque/);
});

test('existing Worker CATALOG offer without a version gets repeatable unverified draft snapshot',()=>{
  const existing={...product};delete existing.version;
  const snapshot=createNativeOfferDraftSnapshot(existing);
  assert.match(snapshot.version,/^snapshot-[0-9a-f]{8}$/);
  assert.equal(snapshot.snapshotStatus,'not_source_attested');
  assert.equal(snapshot.securityDigest,false);
  assert.equal(snapshot.approvedCatalogueVersion,false);
  assert.deepEqual(createNativeOfferDraftSnapshot(existing),snapshot);
  const revised=createNativeOfferDraftSnapshot({
    ...existing,outcomes:[...existing.outcomes,'추가 공개 서비스 결과물']
  });
  assert.notEqual(snapshot.version,revised.version);
  const draft=prepareAutomatedEkodibizSalesDraft({...params,product:snapshot});
  assert.equal(draft.proposalReference.productVersion,snapshot.version);
  assert.equal(draft.plan.maySendExternally,false);
  assert.equal(draft.plan.sourceStatus,'catalog-claim-not-verified');
  assert.throws(()=>createNativeOfferDraftSnapshot({...existing,
    summary:'010-1234-5678로 문의하세요'}),/CATALOG_PRIVATE_OR_UNSAFE_CONTENT/);
});

test('proposal automation fills real Proposal Studio sections with catalogue facts, not invented numbers',()=>{
  const output=prepareAutomatedEkodibizSalesDraft(params);
  const draft=output.studioDraft;
  assert.equal(draft.schema,'ekodi.proposal.draft.v1');
  assert.equal(draft.domain,'business');
  assert.match(draft.sections.find(s=>s.id==='summary').body,/문의·예약 전환팩/);
  assert.match(draft.sections.find(s=>s.id==='execution').body,/상담 질문 구조/);
  assert.equal(draft.decisions.totalBudget,'');
  assert.equal(draft.decisions.owner,'');
  assert.equal(draft.sections.find(s=>s.id==='market').body,'');
  assert.equal(draft.sections.find(s=>s.id==='revenue').body,'');
  assert.equal(output.proposalReference.productVersion,product.version);
  assert.equal(output.proposalReference.approved,false);
  assert.equal(output.proposalReference.sent,false);
  assert.equal(output.plan.status,'draft_review_required');
  assert.equal(output.plan.maySendExternally,false);
  assert.equal(output.plan.mayCallAiGateway,false);
  assert.equal(output.plan.mayPersist,false);
  assert.equal(output.plan.estimatedAmountMinor,null);
  assert.equal(output.plan.realizedRevenueMinor,null);
  assert.ok(output.plan.reviewIssues.length>0);
  assert.ok(output.plan.blockers.includes('approved-quote-and-payment-terms'));
});

test('automation does not copy raw client goals, private lead contact or fake source verification',()=>{
  const output=prepareAutomatedEkodibizSalesDraft(params);
  const rendered=JSON.stringify(output);
  assert.equal(rendered.includes('SENSITIVE_CUSTOMER_NAME'),false);
  assert.equal(rendered.includes(lead.goal),false);
  assert.equal(output.studioDraft.sources.length,0);
  assert.equal(output.plan.sourceStatus,'catalog-claim-not-verified');
  assert.equal(rendered.includes('"submitted"'),false);
  assert.equal(output.plan.maySignContract,false);
});

test('repeat draft plan with same source event has same idempotency reference and altered version changes it',()=>{
  const first=prepareAutomatedEkodibizSalesDraft(params).plan;
  const second=prepareAutomatedEkodibizSalesDraft(params).plan;
  const revised=prepareAutomatedEkodibizSalesDraft({
    ...params,product:{...product,version:'catalog-20261201'}}).plan;
  assert.equal(first.idempotencyRef,second.idempotencyRef);
  assert.notEqual(first.idempotencyRef,revised.idempotencyRef);
  assert.notEqual(first.originEventRef,'');
});

test('unspecified price and published catalogue content cannot become a commercial approval',()=>{
  for(const broken of [
    {...product,priceMode:'fixed'},
    {...product,priceMode:undefined},
    {...product,summary:'월 9,900원 서비스입니다.'},
    {...product,outcomes:['정가 10만원 승인']},
    {...product,summary:'이메일 admin@example.org 참고'},
    {...product,summary:'서비스 https://example.org 연결'},
    {...product,outcomes:['<script>alert(1)</script>']}
  ]){
    assert.throws(()=>prepareAutomatedEkodibizSalesDraft({...params,product:broken}));
  }
  assert.throws(()=>prepareAutomatedEkodibizSalesDraft({
    ...params,product:{...product,version:undefined}
  }),/opaque/);
});

test('product mismatch and unsupported stages do not produce proposal',()=>{
  assert.throws(()=>prepareAutomatedEkodibizSalesDraft({
    ...params,product:{...product,id:'growth-30'}}),/PRODUCT_REFERENCE_MISMATCH/);
  assert.throws(()=>prepareAutomatedEkodibizSalesDraft({
    ...params,opportunity:{...opportunity,stage:'contracted'}
  }),/SALES_STAGE_NOT_ELIGIBLE/);
  assert.throws(()=>prepareAutomatedEkodibizSalesDraft({
    ...params,opportunity:{...opportunity,commercialSubject:'other'}
  }),/Sales OS opportunity required/);
  assert.throws(()=>prepareAutomatedEkodibizSalesDraft({...params,intent:'made-up'}),/allowlisted/);
  assert.throws(()=>prepareAutomatedEkodibizSalesDraft({...params,originEventRef:'../forged'}),/opaque/);
});

test('follow-up planning is deterministic, explicitly non-executing and restricted by consent',()=>{
  const args={opportunity:{...opportunity,stage:'proposal_sent'},sourceEventRef:'sent-event-100',
    referenceTime:'2026-11-29T00:00:00Z',consentScope:'unknown'};
  const result=planEkodibizProposalFollowUp(args);
  assert.deepEqual(result,planEkodibizProposalFollowUp(args));
  assert.equal(result.dueAt,'2026-12-02T00:00:00.000Z');
  assert.equal(result.action,'review_reply_and_consent');
  assert.equal(result.marketingConsentVerifiedByServer,false);
  assert.equal(result.mayAutoSend,false);
  assert.equal(result.manualReviewForMarketing,true);
  assert.equal(result.canCommit,false);
  assert.equal(result.customerContactDataIncluded,false);
  const market=planEkodibizProposalFollowUp({...args,consentScope:'marketing'});
  assert.equal(market.manualReviewForMarketing,false);
  assert.equal(market.mayAutoSend,false);
  assert.equal(market.mayCreateCampaign,false);
});

test('early-stage follow-up is for manual review; closed deals have no scheduled contact',()=>{
  const inquiry=planEkodibizProposalFollowUp({opportunity,sourceEventRef:'lead-event-10',
    referenceTime:'2026-11-29T00:00:00Z',consentScope:'none'});
  assert.equal(inquiry.action,'review_proposal_and_customer_need');
  assert.equal(inquiry.dueAt,'2026-11-30T00:00:00.000Z');
  for(const stage of ['lost','contracted','delivery','renewal']){
    const closed=planEkodibizProposalFollowUp({opportunity:{...opportunity,stage},
      sourceEventRef:'status-event-10',referenceTime:'2026-11-29T00:00:00Z'});
    assert.equal(closed.action,'none');
    assert.equal(closed.dueAt,null);
    assert.equal(closed.requiresHumanReview,false);
    assert.equal(closed.mayAutoSend,false);
  }
});

test('prior customer contact defers follow-up by at least 72 hours',()=>{
  const args={opportunity,sourceEventRef:'event-cooldown',referenceTime:'2026-11-29T00:00:00Z',
    lastExternalContactAt:'2026-11-28T23:00:00Z',consentScope:'marketing'};
  const result=planEkodibizProposalFollowUp(args);
  assert.equal(result.dueAt,'2026-12-01T23:00:00.000Z');
  assert.equal(result.latestContactCooldownApplied,true);
  assert.equal(result.minHoursSincePreviousExternalContact,72);
  assert.equal(result.mayAutoSend,false);
  assert.throws(()=>planEkodibizProposalFollowUp({
    ...args,opportunity:{...opportunity,commercialSubject:'another-merchant'}
  }),/EKODIBIZ Sales OS opportunity required/);
});

test('follow-up rejects future timestamps, unsupported consent and bad source keys',()=>{
  const args={opportunity,sourceEventRef:'event-12',referenceTime:'2026-11-29T00:00:00Z'};
  assert.throws(()=>planEkodibizProposalFollowUp({...args,consentScope:'assumed'}),/invalid consentScope/);
  assert.throws(()=>planEkodibizProposalFollowUp({...args,
    lastExternalContactAt:'2026-11-30T00:00:00Z'}),/future/);
  assert.throws(()=>planEkodibizProposalFollowUp({...args,sourceEventRef:'other/event'}),/opaque/);
  assert.throws(()=>planEkodibizProposalFollowUp({...args,referenceTime:'tomorrow'}),/UTC ISO/);
});

test('automation module cannot call outside network, local storage or connect to a payment provider',()=>{
  const code=readFileSync(new URL('../ekodibiz-sales-proposal-automation.js',import.meta.url),'utf8');
  assert.doesNotMatch(code,/\bfetch\s*\(|\bctx\.waitUntil\b|\blocalStorage\b|\bsessionStorage\b/);
  assert.doesNotMatch(code,/\bprocess\.env\b|\bD1Database\b|\bpaymentService\b/);
  assert.match(code,/createEkodibizProposalWorkbench/);
  assert.match(code,/planEkodibizProposalFollowUp/);
});
