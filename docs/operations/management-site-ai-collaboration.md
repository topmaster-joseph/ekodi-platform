# EKODI Management × Site AI collaboration — verified read-only bridge

**Contract:** EKODI-MGMT-SITE-AI-COLLAB-001  
**Status:** implementation candidate; real production authorization and site-agent liveness remain separate acceptance.

## Why this reuses existing services

The Management 20차 page already verifies members and workspaces using `/management/api/spaces`, with a store-only source-verified operational snapshot. The independent Site AI Desk at `GET /api/site-ai/status?site=<site_key>` already verifies the Supabase identity and `canManageSiteSubject` for the requested native site's key; its D1 proposal/change-request journal is the authoritative source for Site AI Desk events. Central EKODI control remains the owner of protected releases and change governance (`EKODI-SITE-AI-CHANGE-GOV-001`).

The site AI Desk requires explicit `Authorization: Bearer <EKODI user access token>` and independent site admin authority; a Management membership alone does **not** authorize site AI operations. Management never creates a site AI assignment, grants a role, or sends a proposal on behalf of the user.

## Implemented bounded collaboration

1. The user selects an **active, server-authorized** workspace in Management → 성장 흐름 → 사이트별 경영진단.
2. They explicitly select **사이트AI 협업현황 확인**. No background queries, paid model calls or writes.
3. Management sends a same-origin, read-only authenticated GET to the Site AI Desk for the selected canonical site key. HTTP 401, 403, 5xx, wrong site key, malformed response or wrong policy ID fail closed with an explanation. Site AI denial does not log out an otherwise valid Management session.
4. The display shows the Desk's `enabled` policy, bounded recent proposal counts and central change-request count, source and retrieval timestamp. No raw content, email addresses, provider secrets or task identifiers are rendered. It always says **실제 AI 실행·가동 상태는 별도 검증 필요**; policy `enabled` is not agent heartbeat.
5. The **해당 사이트 AI 관리화면** link is derived only from the authorized workspace's exact canonical slug. Users can review native proposals and submit site-specific requests through the existing authorized site administration. Management does not silently POST proposals.
6. The existing copyable diagnostic/plan draft now includes a **사이트관리AI 협업 확인** section. It remains in browser memory only; nothing is auto-submitted or auto-approved.
7. Changing workspace, losing membership, role change, logout or failed re-verification clears the diagnostic draft and all Site AI Desk status. Pending responses from the previous account/workspace are discarded by epoch, session token, member ID and spacesRequest checks.

## Governance

- **Site AI:** independent own-site proposal, personal account, small permitted edits only within `site-ai-desk.js` and the already approved rule.
- **Management AI:** integrates authorized site diagnosis with independently authorized Desk status and creates **review drafts**.
- **Central AI:** reviews scoped code/menu/style changes, routes normal build tasks to central ledger and protected CI/staging/release. Site AI cannot merge or deploy.
- **Topmaster:** explicit human gate for identity/access, payment, domain, legal, lifecycle, broad platform or high-risk money-site changes.

No new Supabase/D1 schema, cross-origin token transfer, bypass, worker or paid model API is introduced by this slice.

## Verification and future work

The full Node Management regression suite covers guest denial, 401/403, mismatched scope/policy, output sanitization, no implicit POST or paid provider call, stale response after role loss and logout cleanup. The existing isolated Chromium suite covers all 320/390/768/1366/1440px widths and a loopback-only simulated Site AI Desk with independent staff rejection. Tests NEVER claim real account admin or live agent operation.

**Not complete yet:** signed agent registration/heartbeat freshness, durable Management ↔ Site AI diagnosis run and approval ledger, verified site-agent diagnostic submissions, central PR/status evidence returned to both dashboards, and post-change reevaluation. These require authorized server-side contract, immutable site/workspace IDs, audited state transitions and actual real-account test evidence under issue #11291. Do not infer site AI presence from a registry entry or a successful Desk status response.
