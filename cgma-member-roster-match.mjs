// CGMA existing-member roster matching (server-only candidate).
// Inputs must be supplied by a trusted server. Never expose candidate rows or
// match/no-match results to an unverified requester. This module grants no roles.
export function normalizeText(value) {
  return typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/gu,' ') : '';
}
export function normalizePhone(value) {
  if(typeof value !== 'string' || !/^[+0-9()\s-]+$/u.test(value)) return '';
  let phone=value.replace(/[^0-9]/g,'');
  if(phone.startsWith('82')) phone='0'+phone.slice(2);
  return /^0\d{8,10}$/.test(phone)?phone:'';
}
export function parseActiveRoster(values) {
  if(!Array.isArray(values) || !Array.isArray(values[0])) throw new Error('roster_unavailable');
  const expected=['연번','가입일','업종','상호','성명','비고','상태','연락처','확인메모'];
  if(expected.some((label,index)=>normalizeText(values[0][index])!==label)) throw new Error('roster_schema_mismatch');
  return values.slice(1).flatMap(row=>{
    if(!Array.isArray(row)||normalizeText(row[6])!=='active')return [];
    const no=String(row[0]??'').trim(),store=normalizeText(row[3]),name=normalizeText(row[4]),phone=normalizePhone(String(row[7]??''));
    if(!/^\d{1,12}$/.test(no)||!store||!name||!phone)return [];
    return [{no,store,name,phone}];
  });
}
export function matchForOfficerReview(rows, input) {
  const store=normalizeText(input?.store),name=normalizeText(input?.name),phone=normalizePhone(input?.phone);
  if(!store||!name||!phone||store.length>160||name.length>100) return {state:'invalid'};
  const matches=rows.filter(row=>row.store===store&&row.name===name&&row.phone===phone);
  // A numeric sheet row number alone is not an immutable person identity.
  if(matches.length!==1||rows.filter(row=>row.no===matches[0].no).length!==1)return {state:'review_required'};
  return {state:'candidate',candidate:matches[0]};
}
export function confirmedPrefill(rows, trustedLink, currentPerson, tenant) {
  // trustedLink must come from the server-owned, independently approved
  // identity-link record; never from a request payload or user metadata.
  if(tenant!=='cheonggye'||!currentPerson||trustedLink?.tenant!==tenant||
    trustedLink?.personId!==currentPerson||trustedLink?.state!=='approved'||
    !trustedLink?.approvedBy||!trustedLink?.storeId) return null;
  const result=matchForOfficerReview(rows,trustedLink);
  if(result.state!=='candidate'||result.candidate.no!==String(trustedLink.rosterNo))return null;
  const {store,name,phone}=result.candidate;
  return {storeId:trustedLink.storeId,store,name,phone};
}
export function publicClaimResponse() {
  // A uniform response prevents roster membership enumeration.
  return {status:'review_pending'};
}
