/**
 * EKODIBIZ anonymous-intent intake: bounded baseline screening.
 *
 * This does NOT identify every form of personal information (including names)
 * and must never be presented as complete anonymization or legal consent.
 * Reject obvious contact/credential strings BEFORE storing goal text.
 */
const MAX_GOAL_LENGTH=4000;
const PERSONAL_CONTACT_PATTERNS=Object.freeze([
  /(?:^|[^\w.+-])[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}(?=$|[^\w.-])/i,
  /(?:^|[^\d])(?:\+82[- ]?10|01[016789])[- ]?\d{3,4}[- ]?\d{4}(?=$|[^\d])/,
  /(?:^|[^\d])0(?:2|3[1-3]|4[1-4]|5[1-5]|6[1-4])[- ]?\d{3,4}[- ]?\d{4}(?=$|[^\d])/,
  /\b\d{11,19}\b/,
  /(?:^|[^\d])\d{6}[- ]?\d{7}(?=$|[^\d])/, // Resident registration number shape
  /(?:^|[^\d])(?:\d{4}[- ]?){3}\d{4}(?=$|[^\d])/, // Card-number shape
  /(?:sk-(?:proj-|live-|test-)[a-z0-9_-]+|ghp_[a-z0-9]{16,}|github_pat_[a-z0-9_]+|AIza[a-z0-9_-]{16,})/i,
  /\b(?:password|passwd|api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token)\s*[:=]\s*\S+/i,
  /\bBearer\s+[a-z0-9._~-]{12,}/i,
  /(?:https?:\/\/[^\s?#]+[^\s]*[?&](?:token|access_token|api_key|session|auth|key)=)/i,
]);
export const EKODIBIZ_GOAL_PRIVACY_CONTRACT=Object.freeze({
  maxLength:MAX_GOAL_LENGTH,
  mode:'free-text-contact-screened',
  anonymizationGuaranteed:false,
  contactPatternsOnly:true,
  requiresPurposeBoundRetentionAndHumanReview:true
});
export function cleanAnonymousSalesGoal(value){
  if(typeof value!=='string')throw new TypeError('goal_required');
  const text=value.trim().replace(/\s+/g,' ');
  if(!text)throw new Error('goal_required');
  if(text.length>MAX_GOAL_LENGTH)throw new Error('goal_too_long');
  if(PERSONAL_CONTACT_PATTERNS.some(pattern=>pattern.test(text)))
    throw new Error('goal_contains_contact_data');
  return text;
}

/**
 * Enforce origin integrity for an existing, anonymous Durable Object lead.
 * The check MUST happen in the same trusted DO that owns the original record.
 * It compares goal strings locally; the raw goal is never returned to callers.
 * A missing leadId is a standalone (unlinked) request, not a forged link.
 */
export function validateSalesLeadOrderBinding(order,storedLead){
  if(!order||typeof order!=='object')throw new TypeError('order_required');
  if(order.leadId===null||order.leadId===undefined||order.leadId===''){
    return Object.freeze({linked:false,fromOriginalRecord:false});
  }
  if(typeof order.leadId!=='string'||!/^LEAD-[A-Za-z0-9-]{2,100}$/.test(order.leadId)||
     !storedLead||storedLead.leadId!==order.leadId||
     typeof order.goal!=='string'||storedLead.goal!==order.goal){
    throw new Error('lead_order_mismatch');
  }
  return Object.freeze({linked:true,fromOriginalRecord:true,customerDataReturned:false});
}
