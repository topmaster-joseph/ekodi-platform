# EKODI Proposal Studio — cross-site reusable capability (Phase D)

**Owner intent:** https://github.com/topmaster-joseph/ekodi-platform/issues/10556  
**Parent Proposal Studio:** https://github.com/topmaster-joseph/ekodi-platform/issues/5261  
**EKODIBIZ Sales OS consumer:** https://github.com/topmaster-joseph/ekodi-platform/issues/9836

## Canonical reuse strategy

Keep the single, pre-existing browser-local Proposal Studio at `https://ekodi.kr/proposal/`. Do not create a second proposal site, tenant database, document generator, autonomous agent or admin menu. The shared source of truth remains `proposal/core.js` and the existing document exporters.

The following routes are **launch intents**, not access-control contexts:

| Requesting site/type | Launch path | Default domain / goal |
| --- | --- | --- |
| General | `/proposal/` | auto / proposal |
| EKODIBIZ | `/proposal/?site=ekodibiz` | business / proposal |
| EKODI Education | `/proposal/?site=edu` | education / proposal |
| CGMA | `/proposal/?site=cgma` | public / funding |
| Church | `/proposal/?site=church` | mission / proposal |
| Mission | `/proposal/?site=mission` | mission / funding |
| Seonam medical communication | `/proposal/?site=seonammedi` | public / proposal |
| Volunteer | `/proposal/?site=volunteer` | nonprofit / funding |
| Mall | `/proposal/?site=mall` | business / proposal |

The exact public site routes are *not* inferred from these site keys. The links merely open the **same** Proposal Studio with an allowlisted writing preset. Unknown/malicious site keys fall back to general. Site selection never authenticates a user, grants site membership, determines contract entity, or queries private site records. Explicitly selected domain/goal can override a preset. Business and nonprofit entities must keep their own legal/accounting controls.

## Included in Phase D source candidate

- `PROPOSAL_SITE_PROFILES`, `proposalSiteProfile()`, `proposalSiteLaunchPath()`, `createSiteProposalDraft()` extend the **existing** `proposal/core.js`. They reuse `createProposalDraft()` and all existing editor/review/export functions.
- The existing `proposal/index.html` and `proposal/client.js` offer a context chooser, shareable same-origin launch link, untrusted site-context label, and safe JSON-import restoration.
- `buildSiteProposalAiGuide()` produces a **local TXT writing instruction only**, listing the canonical section names and review rules. The brief deliberately omits the user's document text, proposal title, source links, budget values, private content, or contact data.
- No API call, login, payment, mailing, advertising, background research, third-party model request, cloud persistence, proposal publication or contracting is enabled.
- The existing DOCX, XLSX, PPTX browser-local export paths, privacy and noindex/CSP boundaries remain unchanged.

## Native EKODI AI next phase (NOT delivered by Phase D)

The real AI execution path must be `EKODI Core → approved capability contract → AI Gateway/provider selection → safe text projection → human draft review`. A public site/profile ID is never a security credential. Only an authenticated workspace context may authorize access to sensitive organization evidence. Cross-tenant retrieval and a model request are impossible until server-side membership, minimum data projection, consent/purpose, citations and auditable execution are implemented and tested.

Create proposals as **working drafts**; do not assert facts, amounts, prices, source verification, legal commitments, signatures or completed delivery based on generated text. Actual review/send/contract actions require human gate and server-side evidence receipts. Organization-authenticated saving, collaboration, access controls and site-operator entry should be a separate governed integration, not a bypass through query params.

## Acceptance and release proof

`node --test test/proposal-studio*.test.mjs test/proposal-csp-live-policy.test.mjs` on exact protected PR head, full repo CI and orchestration/constitution/conflict checks. No live claim until orchestrator-issued receipt, guarded merge/deploy and actual desktop 1440px + mobile 390px EKODI-owned browser canary on `https://ekodi.kr/proposal/?site=ekodibiz` and `?site=church` verify: correct selections, schema and content, import fallback, local TXT export with no PII, existing DOCX/XLSX/PPTX path, no outbound requests and no console errors. A passing workflow alone is not a live release.

Rollback: revert only this isolated feature's changes to the three existing Proposal Studio source files; baseline Proposal Studio remains available.
