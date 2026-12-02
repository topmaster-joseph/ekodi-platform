/**
 * EKODIBIZ Internal Sales Proposal Automation (draft-only).
 *
 * Reuses current Sales OS and Proposal Studio models, without external I/O.
 * Server must verify access rights, original lead/product facts, consent,
 * provenance, approval receipts and the human review before any persistence,
 * AI gateway request, sending, pricing or contracting.
 */
import {createSalesOpportunity} from './ekodibiz-sales-os-core.js';
import {createEkodibizProposalWorkbench} from './ekodibiz-sales-os-adapters.js';
import {reviewProposalDraft} from './proposal/core.js';

const INTENTS=Object.freeze({
  discover:'상담을 통해 사업 목표와 대상 고객을 확인합니다.',
  growth:'현재 홍보 효과와 유입 경로를 확인하고 개선 목표를 함께 정합니다.',
  launch:'새로운 사업의 핵심 고객과 첫 신청 경로를 확인합니다.',
  event:'행사 목적과 대상·운영 조건을 상담으로 확인합니다.',
  repeat:'기존 고객의 재방문 과정을 확인하고 개선 지점을 찾습니다.',
  sales:'문의 이후 상담·예약·신청으로 이어지는 과정을 확인합니다.',
  recurring:'정기 이용의 고객 가치를 확인하고 운영 조건을 정의합니다.',
  creator:'콘텐츠 제공 대상과 결과물 범위를 확인합니다.'
});
const ALLOWED_STAGES=new Set(['inquiry','consultation','proposal_draft','proposal_approved','proposal_sent','negotiating']);
const FOLLOWUP_STAGES=new Set(['proposal_sent','negotiating']);
const TOKEN=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/;
const LEAD_TOKEN=/^LEAD-[A-Za-z0-9-]{2,100}$/;
const CONTACT_OR_SECRET=/(?:[^\s@]+@[^\s@]+\.[^\s@]+)|(?:\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b)|(?:\b0\d{1,2}[-\s]\d{3,4}[-\s]\d{4}\b)|(?:sk-(?:proj-|live-|test-)[A-Za-z0-9_-]+)|(?:\b(?:api[_-]?key|access[_-]?token|password)\s*[:=])/i;
const LINK_OR_MARKUP=/(?:https?:\/\/)|(?:<[^>]+>)/i;
const MONEY_CLAIM=/(?:\d[\d,]*(?:\s?원|\s?만원|\s?KRW))|(?:\$\s?\d+)/i;
function opaque(value,label){
  if(typeof value!=='string'||!TOKEN.test(value))throw new TypeError(label+' must be opaque id');
  return value;
}
function controlled(value,allow,label){
  if(typeof value!=='string'||!Object.hasOwn(allow,value))
    throw new TypeError(label+' is not an allowlisted classification');
  return value;
}
function safeCatalogText(value,label,max){
  if(typeof value!=='string')throw new TypeError(label+' must be public catalog text');
  const text=value.trim();
  if(!text||text.length>max)throw new TypeError(label+' missing or too long');
  // Catalog is potentially untrusted third-party or LLM content; reject
  // obvious secrets/contact tokens and script/URL payloads.
  if(CONTACT_OR_SECRET.test(text)||LINK_OR_MARKUP.test(text))
    throw new Error('CATALOG_PRIVATE_OR_UNSAFE_CONTENT');
  // Quote-based sales cannot quote money even if catalog copy includes it.
  if(MONEY_CLAIM.test(text))throw new Error('UNAPPROVED_PRICE_CLAIM');
  return text;
}
function readProduct(product){
  if(!product||typeof product!=='object'||Array.isArray(product))
    throw new TypeError('catalog product required');
  const id=opaque(product.id,'product.id');
  const version=opaque(product.version,'product.version');
  const title=safeCatalogText(product.title||product.name,'product.title',160);
  const summary=safeCatalogText(product.summary,'product.summary',800);
  if(product.priceMode!=='quote')throw new Error('UNVERIFIED_PRICING_MODE');
  if(!Array.isArray(product.outcomes)||product.outcomes.length<1||product.outcomes.length>12)
    throw new TypeError('bounded catalog outcomes required');
  const outcomes=product.outcomes.map((x,i)=>safeCatalogText(x,'product.outcomes.'+i,180));
  return Object.freeze({id,version,title,summary,outcomes:Object.freeze(outcomes)});
}
/**
 * Adapts a current EKODIBIZ Worker CATALOG item, which has no explicit
 * content version, into a deterministic *unverified* snapshot for drafting.
 * FNV checksum is for preview invalidation, NEVER approval/provenance/security.
 * Only the catalog owner can attest the live product/version before sending.
 */
export function createNativeOfferDraftSnapshot(nativeOffer){
  if(!nativeOffer||typeof nativeOffer!=='object')
    throw new TypeError('native CATALOG offer required');
  const valid=readProduct({...nativeOffer,version:'snapshot-unverified'});
  const serialized=JSON.stringify([valid.id,valid.title,valid.summary,valid.outcomes,'quote']);
  let checksum=0x811c9dc5;
  for(let i=0;i<serialized.length;i++){
    checksum^=serialized.charCodeAt(i);
    checksum=Math.imul(checksum,0x01000193)>>>0;
  }
  return Object.freeze({
    ...valid,priceMode:'quote',
    version:'snapshot-'+checksum.toString(16).padStart(8,'0'),
    snapshotStatus:'not_source_attested',
    securityDigest:false,approvedCatalogueVersion:false,
    // The server must resolve the authoritative current CATALOG item.
  });
}

function assertOpportunity(opportunity,productId){
  if(opportunity?.schema!=='ekodi.ekodibiz.sales-opportunity.v1'||
     opportunity.commercialSubject!=='ekodibiz')
    throw new TypeError('EKODIBIZ Sales OS opportunity required');
  opaque(opportunity.workspaceId,'workspaceId');
  opaque(opportunity.opportunityId,'opportunityId');
  if(!ALLOWED_STAGES.has(opportunity.stage))throw new Error('SALES_STAGE_NOT_ELIGIBLE');
  if(opportunity.productId && opportunity.productId!==productId)
    throw new Error('PRODUCT_REFERENCE_MISMATCH');
}
function toUtc(value,label){
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value))
    throw new TypeError(label+' must be UTC ISO time');
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))throw new TypeError(label+' invalid');
  return date;
}
function appendDraftSection(draft,id,content){
  const section=draft.sections.find(s=>s.id===id);
  if(section)section.body=content;
}
/**
 * Plans an idempotent handoff from the EXISTING EKODIBIZ DO lead store.
 * The raw lead goal is never copied into the Sales OS or exposed in output.
 * Real upsert requires authorized backend membership + original receipt.
 */
export function planEkodibizLeadSalesHandoff({workspaceId,businessLineId,lead,productId}={}){
  opaque(workspaceId,'workspaceId');opaque(businessLineId,'businessLineId');
  opaque(productId,'productId');
  if(!lead||typeof lead!=='object'||!LEAD_TOKEN.test(lead.leadId??''))
    throw new TypeError('native EKODIBIZ lead id required');
  // Historic leads incorrectly asserted containsContactData:false despite
  // persisting free text. The protected intake fix records null + a bounded
  // screening marker. Neither represents full anonymization or authorization.
  const basicScreened=lead.containsContactData===null&&lead.privacyScreening==='basic-patterns-passed';
  const historicUnverified=lead.containsContactData===false&&lead.privacyScreening===undefined;
  if(!basicScreened&&!historicUnverified)throw new Error('LEAD_PRIVACY_STATE_UNVERIFIED');
  const intent=controlled(lead.intent,INTENTS,'lead.intent');
  if(lead.recommendedOfferId!==productId)throw new Error('LEAD_PRODUCT_MISMATCH');
  const opportunity=createSalesOpportunity({
    workspaceId,opportunityId:'op-'+lead.leadId,
    businessLineId,productId
  });
  return Object.freeze({
    status:'planned_only',executed:false,trustedServerRequired:true,
    intakeSource:'ekodibiz-durable-object-lead',
    sourceLeadId:lead.leadId,sourceEventRef:'ekodibiz:lead:'+lead.leadId,
    deduplicationRef:workspaceId+':'+lead.leadId,
    intent,opportunity,retainsRawGoal:false,customerPiiIncluded:false,
    originalGoalPrivacyAttestation:basicScreened?'basic-screen-not-anonymized':'unverified-legacy-free-text'
  });
}
/**
 * Produces a real, editable Proposal Studio draft from public catalog facts.
 * No client-specific data, price, deadline, customer name, verified source or
 * claimed outcome is invented. Review issues remain open by design.
 */
export function prepareAutomatedEkodibizSalesDraft({
  opportunity,proposalId,product,intent='discover',originEventRef
}={}){
  const catalogue=readProduct(product);
  assertOpportunity(opportunity,catalogue.id);
  const classification=controlled(intent,INTENTS,'intent');
  opaque(proposalId,'proposalId');
  opaque(originEventRef,'originEventRef');
  const workbench=createEkodibizProposalWorkbench({
    opportunity,proposalId,
    product:{id:catalogue.id,version:catalogue.version,title:catalogue.title},
    workingTitle:'영업제안서 초안 · '+catalogue.title,
    idea:'기존 에코디비즈 공개 서비스 안내를 바탕으로 구성한 검토용 제안서 초안.',
    domain:'business',
    sourceNames:[]
  });
  const draft=workbench.studioDraft;
  appendDraftSection(draft,'summary','제안 서비스: '+catalogue.title+'\n상품 내용(운영 검증 필요): '+catalogue.summary+
    '\n제안 상태: 검토용 초안. 실제 고객사·수요·공급 범위 미확정.');
  appendDraftSection(draft,'problem',INTENTS[classification]+'\n개별 고객의 요구사항은 상담·근거 확인이 필요합니다.');
  appendDraftSection(draft,'objectives','상담 후 측정 가능한 목표와 평가 기간을 확정합니다. 임의 목표치·성과치는 작성하지 않습니다.');
  appendDraftSection(draft,'strategy','공개 서비스 설명을 참고한 구성 방향: '+catalogue.summary+
    '\n실제 적용 범위는 고객 확인 및 담당자 검토 후 조정합니다.');
  appendDraftSection(draft,'execution','검토 대상 예상 결과물(계약상 확정 납품물 아님):\n'+
    catalogue.outcomes.map((item,index)=>(index+1)+'. '+item).join('\n')+
    '\n착수·마감·담당자·유지보수·제외 범위는 상담 및 계약에서 확정합니다.');
  appendDraftSection(draft,'budget','견적 요청 및 별도 승인 필요. 금액·할인·결제방법은 자동으로 기재하지 않습니다.');
  appendDraftSection(draft,'governance','계약 당사자·담당자·제출처·개인정보 처리와 Human Gate 승인 확인이 필요합니다.');
  appendDraftSection(draft,'outcomes','실제 성과 지표 및 근거 수치, 측정 주기는 협의 후 작성합니다.');
  appendDraftSection(draft,'sources','상품 내용과 결과물은 에코디비즈 내부 상품 카탈로그 제공값으로 구성했습니다. 버전·공개 상태·원문 근거는 아직 서버에서 검증되지 않았습니다.');
  const review=reviewProposalDraft(draft);
  const blockers=Object.freeze([
    'server-verified-customer-need',
    'versioned-catalog-source-attestation',
    'scope-and-delivery-acceptance',
    'approved-quote-and-payment-terms',
    'accurate-source-and-metrics-review',
    'human-approval-before-external-send'
  ]);
  const plan=Object.freeze({
    schema:'ekodi.ekodibiz.sales-automation-plan.v1',
    workspaceId:opportunity.workspaceId,opportunityId:opportunity.opportunityId,
    proposalId,originEventRef,
    idempotencyRef:['sales-proposal',opportunity.workspaceId,opportunity.opportunityId,proposalId,catalogue.version,originEventRef].join(':'),
    productRef:Object.freeze({id:catalogue.id,version:catalogue.version}),
    intent:classification,status:'draft_review_required',
    sourceStatus:'catalog-claim-not-verified',
    reviewIssues:Object.freeze([...review.issues]),
    blockers,estimatedAmountMinor:null,realizedRevenueMinor:null,
    mayPersist:false,mayCallAiGateway:false,maySendExternally:false,
    mayApprovePrice:false,maySignContract:false,
    humanGate:'required-before-approval-or-send',
    nextStep:'human_review_with_verified_catalogue_and_customer_requirements'
  });
  return Object.freeze({proposalReference:workbench.proposalReference,studioDraft:draft,plan});
}
/**
 * Next-action planning only. No clock reads, queues, campaigns or email sends.
 * Re-running with the same source event yields the same idempotency key/time.
 */
export function planEkodibizProposalFollowUp({
  opportunity,sourceEventRef,referenceTime,consentScope='unknown',lastExternalContactAt=null
}={}){
  if(!opportunity||opportunity.schema!=='ekodi.ekodibiz.sales-opportunity.v1'||
     opportunity.commercialSubject!=='ekodibiz')
    throw new TypeError('EKODIBIZ Sales OS opportunity required');
  opaque(opportunity.workspaceId,'workspaceId');
  opaque(opportunity.opportunityId,'opportunityId');
  opaque(sourceEventRef,'sourceEventRef');
  const now=toUtc(referenceTime,'referenceTime');
  let lastContact=null;
  if(lastExternalContactAt!==null){
    lastContact=toUtc(lastExternalContactAt,'lastExternalContactAt');
    if(lastContact>now)throw new RangeError('last external contact cannot be in future');
  }
  if(!['unknown','none','transactional','marketing'].includes(consentScope))
    throw new TypeError('invalid consentScope');
  const done=['lost','contracted','delivery','renewal'].includes(opportunity.stage);
  const hasSent=FOLLOWUP_STAGES.has(opportunity.stage);
  if(!ALLOWED_STAGES.has(opportunity.stage)&&!done)
    throw new TypeError('unknown Sales OS stage');
  const task=done?'none':hasSent?'review_reply_and_consent':'review_proposal_and_customer_need';
  const sendConsent=consentScope==='marketing';
  // Review frequency guard: never recommend a second outbound touch less
  // than 72h after an already recorded contact, even when the proposal stage
  // could otherwise suggest an earlier follow-up. Still no auto-send.
  const baseDue=now.getTime()+(hasSent?3:1)*86400000;
  const cooldownAt=lastContact?lastContact.getTime()+72*3600000:null;
  const dueAt=done?null:new Date(Math.max(baseDue,cooldownAt??0)).toISOString();
  return Object.freeze({
    status:'planned_only',executed:false,
    workspaceId:opportunity.workspaceId,opportunityId:opportunity.opportunityId,
    sourceEventRef,
    idempotencyRef:['sales-followup',opportunity.workspaceId,opportunity.opportunityId,sourceEventRef].join(':'),
    action:task,dueAt,
    minHoursSincePreviousExternalContact:72,
    latestContactCooldownApplied:!done&&cooldownAt!==null&&cooldownAt>baseDue,
    requiresHumanReview:!done,
    contactConsentStatus:consentScope,
    marketingConsentVerifiedByServer:false,
    mayAutoSend:false,mayCreateCampaign:false,
    manualReviewForMarketing:!done&&!sendConsent,
    canCommit:false,
    // This plan never includes raw email/phone or customer messages.
    customerContactDataIncluded:false
  });
}
