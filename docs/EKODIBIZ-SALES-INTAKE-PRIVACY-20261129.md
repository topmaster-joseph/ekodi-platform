# EKODIBIZ Sales Intake Privacy Guard — Protected Phase 1

- Official issue: https://github.com/topmaster-joseph/ekodi-platform/issues/10563
- Parent sales automation: https://github.com/topmaster-joseph/ekodi-platform/issues/9836
- Source: `ekodibiz-sales-goal-privacy.js`; existing Worker: `ekodibiz-worker.js`.

## Root cause and fix

Existing `cleanGoal()` accepted arbitrary free-form strings up to 4,000 characters and persisted them in the EKODIBIZ Durable Object lead/order store while asserting `containsContactData:false`, `personalDataStored:false` and `personalDataMode:anonymous-goal-only`. Inputs containing customer email/phone/secret tokens could therefore be persisted without actual privacy screening.

The new pure helper `cleanAnonymousSalesGoal()` rejects obvious contact and credential patterns **before** the same existing consult/offers/preview flows can persist or use the goal. It blocks email, Korea mobile/landline numbers, long contiguous identifiers, resident ID/card-number shapes, common secrets, credential assignments and token-bearing URLs. Existing goal trim/collapse and 4,000-character limit are maintained.

This screen **cannot detect every personal name, address, nonstandard phone format or sensitive free-text disclosure**. The Worker no longer claims full anonymization or that no personal data has been stored. New lead records use `containsContactData:null`, `privacyScreening:basic-patterns-passed`; runtime reports `free-text-contact-screened`, `fullAnonymizationGuaranteed:false`, consult receipt reports `personalDataStored:null`. This is intentionally truthful and privacy-conservative, not certification of anonymity.

The new record provenance for **future** leads is the canonical `ekodi.kr/ekodibiz` subpath. Old Durable Object records and any historical references are untouched. Customer UI explains how to remove personal contact/secret fields after a rejected goal.

## Tests and controls

- `node --test test/ekodibiz-sales-goal-privacy.test.mjs test/ekodibiz-revenue-os.test.mjs`.
- Existing offer/product categories, finance Human Gate, contract, provider/payment, cash ledger and deployment configurations are unchanged.
- No imported personal contact data or extra identity fields; no network calls from the helper.
- Do not claim historical raw goals are anonymized or remove them without records/retention and authority review.
- Before production: confirm actual Worker binding, end-to-end 400 privacy-error responses on staged test goals, normal Korean goal success, no write for rejected goal, no false anonymous claims, rollback and site UI behavior.

## Work remaining

- Authenticate who can access existing leads and whether purpose-bound retention/deletion is properly implemented.
- Add secure verified product provenance and eventual tenant-scoped consent before authorized customer communications.
- This is a source candidate only; protected PR/CI, EKODI AI Orchestrator review, guarded staging, production deployment and actual live evidence are required for release.

## Internal lead/order integrity addendum

The existing Durable Object order endpoint accepted `order.leadId` without checking that the corresponding lead existed or that its goal matched. Replayed `orderId` values could also replace stored orders and create new task records. These would corrupt later CRM attribution and duplicated proposal generation even without externally sending messages.

This isolated source patch adds `validateSalesLeadOrderBinding()` to compare the original lead record and order goal *inside the trusted Durable Object*. It never returns the raw goal. A valid standalone order without a linked lead remains supported. A claimed mismatched lead returns a generic 409 `lead_order_mismatch`. The DO refuses existing lead IDs, returns `order_id_conflict` on inconsistent replay, treats equivalent repeated order IDs as `deduplicated:true`, and prevents duplicate finance-gate timestamp writes.

These protections are **not public-session authentication**. Public client lead IDs are still opaque, and production-origin controls, rate limiting, account membership, purpose-bound retention, and human approvals must be verified separately. Legacy data is not mutated, and order drafts remain unsigned/unpaid.
