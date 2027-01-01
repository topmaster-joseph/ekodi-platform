# EKODI Platform Engineering Guide

EKODI Platform is a mission-oriented, sustainable Agentic AI operating ecosystem. This file guides AI agents and human developers in applying EKODI governance. It is **not** a second constitution and must not restate historical rules as if they were current authority.

## 0. Authority and precedence

Before making an architectural or cross-cutting change, resolve policy in this order:

1. Mission, human dignity, safety, privacy and agency governance in `config/ai-mission-governance.json`.
2. The machine-readable EKODI Platform Constitution in `governance/constitution/constitution.json`.
3. The operational Constitution Registry index in `governance/registry/constitution-registry.json` for stable IDs, lifecycle state and likely impact paths.
4. Shared platform policies such as `platform-boundaries.json` and `config/**`.
5. Service-owned configuration and contracts.
6. Runtime configuration and implementation details.

If two sources conflict, the higher-precedence active source wins. Secondary prose, old examples, prior conversations and historical implementation notes must never override the currently active canonical source.

The registry index is intentionally non-sovereign. It points to constitutional truth; it does not duplicate or replace it.

## 1. Mission governance is the highest product invariant

EKODI assumes that human administrators exercise limited, delegated stewardship rather than unlimited authority. AI authority is narrower still.

The purpose of EKODI AI is to help people become more independent, responsible, free, connected in truthful community and able to live a Jubilee-oriented life before God. AI is a bounded professional delegate and tool, never the sovereign purpose of the ecosystem.

The governing values remain stewardship, agency, koinonia, diaspora, Jubilee and holiness. Policy priority is mission and human dignity → safety/legal/privacy → consent and user agency → community/Jubilee impact → reliability → efficiency/revenue.

Chief AI / EKODI Orchestrator coordinates work but does not become sovereign authority. High-impact human gates and forbidden boundaries cannot be bypassed by an AI agent.

Do not weaken or bypass mission-governance validation to ship a feature.

## 2. Constitutional change handling

Ordinary UI, copy, content and local implementation changes should remain lightweight. Do not manufacture constitutional work where none exists.

Before changes to domain grammar, workspace identity, authentication/authorization, data sovereignty, provider boundaries, security projection, AI authority, deployment authority or common/core-service boundaries, run or consult the lightweight Constitution Check:

`node scripts/constitution-check.mjs`

The check is advisory and non-blocking. It may report `PASS`, `RELATED`, `UPDATE` or `NEW_AREA`. It intentionally does not decide semantic constitutional conflicts.

Existing hard safeguards remain hard safeguards. Security validation, tenant isolation, protected-branch rules, guarded deployment, mission governance and C2/C3 approval requirements must not be weakened merely to satisfy the advisory check.

## 3. Domain and workspace identity

Do not invent domain or tenant naming rules from memory. Consult `DOMAIN-001`, `WORKSPACE-001` and the corresponding canonical fields in `governance/constitution/constitution.json`.

Current canonical workspace identity is derived from immutable `workspace_id`. Hostnames, slugs and URL paths are routing locators, not authorization truth. Public user-operated spaces follow the canonical workspace routing grammar declared by the constitution. Workspace type remains internal metadata unless a separately approved constitutional rule says otherwise.

Dedicated subdomains are reserved for justified system, security, protocol, common-service or core-service boundaries registered in constitutional governance. Historical customer, feature or AI subdomain examples are legacy or compatibility information unless the current constitution explicitly registers them as active boundaries.

Marketing user surfaces are canonical paths: `ekodi.kr/ekodibiz/marketing-ai` for the EKODIBIZ product and `ekodi.kr/{slug}/marketing` for workspace use, including `ekodi.kr/jadam/marketing`, `ekodi.kr/pizzamaru/marketing`, `ekodi.kr/yogurt/marketing`, and `ekodi.kr/cgma/marketing`. `marketing.ekodi.kr` is an engine boundary and `ai.ekodi.kr` is the AI Gateway/Core; do not expose either as an ordinary customer entry.

Customer-owned domains may map to a workspace public surface but never redefine EKODI internal identity or authorization.

## 4. Customer classification and authority scope

Ownership by EKODI is not the platform boundary. Operational responsibility and tenant scope are.

An operating organization or business is a customer site/tenant even when EKODI owns it. It must use the same tenant contract, isolation rules, memberships, audit model and role boundaries as an external customer.

One person may hold both platform-global and tenant-local roles. These authorities must never be implicitly combined. A Super Administrator acts with platform authority only inside an explicit platform administration context. When entering a customer site, including an EKODI-owned customer site, the person acts through that site's membership and local role.

A tenant-local role named `admin` must never inherit platform-admin capabilities merely because the role string matches.

## 5. Production invariants

A production change is incomplete until all applicable checks pass.

- No redirect loops.
- No broken canonical domain.
- No customer-domain reassignment without explicit intent.
- No client-side exposure of provider credentials, API secrets, payment secrets, DNS tokens or privileged service keys.
- Admin pages keep restrictive security headers and `Cache-Control: no-store` where applicable.
- Production endpoint verification tests the real public hostname, not only a build artifact or preview URL.
- A successful deploy command alone is not proof of a successful release.
- Routing, DNS, auth, payment, customer-domain or control-plane changes require regression coverage.
- Privileged agent actions pass mission governance before execution.

Shared-edge or topology changes require explicit impact review across every affected route.

## 6. Platform isolation

EKODI sites are independent platforms or specialized services, not cosmetic pages inside one release unit.

- A normal source change deploys only the platform that owns that source.
- Coordinated full-ecosystem deployment remains verification-oriented and separately guarded.
- Shared edge runtimes are shared infrastructure and require regression checks across every domain they serve.
- Shared database changes are shared-core changes and preserve tenant namespaces and migration discipline.
- Platform-specific code must not directly access another platform or tenant's private data. Use an explicit shared API contract.
- Keep `platform-boundaries.json` and relevant isolation documentation accurate when ownership, domain, data store or deployment unit changes.

## 7. Parallel development

Claude Code, ChatGPT/GPT, Codex, Gemini, Copilot, future AI development agents and human developers follow the same provider-neutral development contract.

Every task uses a unique task ID and an independent branch plus independent worktree or equivalent sandbox. Concurrent tasks do not share one mutable working directory. Agents and ordinary development workers do not write directly to protected production branches and do not deploy production directly from an agent task workspace.

Production-bound changes pass central validation, review, merge and guarded deployment. Production credentials remain outside ordinary agent workspaces.

## 8. Definition of done

For business-critical changes, “done” means all applicable items below are true:

1. Source validation passes.
2. Automated tests pass.
3. Mission-governance validation passes for agentic or privileged behavior.
4. Guarded deployment succeeds when deployment is part of the task.
5. Real production hostname returns the expected status and content.
6. Redirect behavior is verified when routing changes.
7. `admin.ekodi.kr` or the appropriate control plane can observe resulting service state.
8. Security, human agency and tenant boundaries remain intact.
9. Failure is visible through monitoring or operational logs.

Never report a production feature as complete merely because code was committed.

## 9. Agentic AI architecture direction

The platform evolves toward an action-oriented mission control loop:

`observe → discern → consult specialists → policy check → act or request human decision → verify → restore user agency → audit → report`

Agent actions are scoped by tenant, role, delegated purpose and mission policy. Destructive, spiritually sensitive, legally binding, rights-reducing, financially sensitive or similarly high-impact actions require the appropriate human decision gate.

Operational AI receives only the minimum projected context required for the task. Secrets, reusable credentials and unnecessary internal topology remain outside ordinary AI context.

AI providers are replaceable reasoning or execution resources behind EKODI Core. They do not own EKODI identity, authorization, payment truth or irreversible high-impact decisions.

## 10. AI access, funding and provider independence

Use EKODI Core first for deterministic rules, verified system data and non-AI workflows. Do not call a model merely because one is available.

Google sign-in establishes EKODI identity. It does not transfer a consumer ChatGPT, Gemini or other AI subscription to EKODI. Consumer AI web sessions are not server APIs and must not be used for unattended execution.

User-owned provider credentials remain server-side in a protected credential vault with revocation, masking, isolation and auditability. Sensitive data must not be automatically sent to personal/free AI routes.

Lack of a personal AI connection, sponsored allowance, provider availability or API credential must not collapse EKODI Core. Preserve safe degraded or Core-only behavior.

## 11. Multi-tenant direction

The canonical activity model is:

`Person + Site/Tenant + Membership Role + Authority Scope`

Each tenant may independently own branding, domain mapping, enabled products, integrations, content/approval workflow, analytics, billing, users/roles, audit history, delegated AI permissions and appropriate data export/exit controls.

Shared infrastructure is encouraged. Shared customer data or implicit cross-tenant authority is not.

## 12. Sustainable monetization

Design reusable capabilities so they can map cleanly to sustainable commercial packaging. Avoid one-off customer code when a configurable product capability solves the same problem.

Revenue is necessary for sustainability but never overrides mission boundaries, truthful consent, privacy, human agency or tenant isolation. Do not use dark patterns, artificial lock-in, hidden conflicts of interest or deliberate dependency creation.

## 13. Release discipline

Prefer small reversible releases over large opaque changes.

Before changing production routing, authentication or privileged AI behavior:

- inspect current implementation and live configuration
- identify rollback behavior
- check mission-governance and constitutional impact
- add or update regression tests
- deploy through the guarded path
- verify the real domain and resulting user impact

When an incident occurs, find and fix the root cause. Do not push browser workarounds onto users unless evidence shows the browser is actually the cause.

### Local PC site checks are background-only (EKODI-SITE-CHECK-001)

Any AI or automation (Claude, Codex, GPT, EKODI Orchestrator, device agent) checking a site on the owner's local PC must not leave windows or tabs behind.

- Default: run headless with `tools/ekodi-device-agent/windows/ekodi-site-check.ps1 -Url <url> [-Screenshot]` (or the EKODI Background Browser Worker). No window appears.
- Never open URLs in the user's default browser or profile: no `Start-Process <url>`, `cmd /c start <url>`, `explorer <url>`, `rundll32 url.dll`, and no computer-use clicks that open new tabs in Opera/Chrome/Edge for verification.
- Only when a human must see the page: `-Visible -AutoCloseSeconds <=600` (default 60). It opens an EKODI-owned temporary-profile window and always closes it and deletes the profile, even on failure.
- Interactive logins stay under EKODI-INTERACTIVE-AUTH-001 (consent + owned profile + close on completion).
- `test/ekodi-site-check-background-only.test.mjs` enforces this rule.

## 14. Current automated safeguards

The repository contains business contract tests, production/revenue gates, platform-boundary validation, security validation, deployment guardrails and AI mission-governance validation. Do not weaken or bypass them to make a deployment green. Fix the underlying defect.

The lightweight Constitution Check is different by design: it surfaces likely constitutional relevance without becoming a new deployment bottleneck.

## 15. Quality bar

Optimize for an ecosystem people and paying customers can trust. Visual polish matters, but mission fidelity, human dignity and agency, correctness, clarity, speed, security, observability, maintainability, sustainable economics and measurable beneficiary outcomes come first.

### Mobile compact default (EKODI-MOBILE-COMPACT-001)

Every user-facing EKODI site and every new screen must, on phones (<=760px): use minimal side gutters, tight line spacing, menus as wrapped tab buttons visible at a glance (no hidden horizontal scroll), never clip labels with ellipsis or fixed heights, and never repeat the same text consecutively. The shared implementation is `shell/user-ui-shell.css` + `shell/mobile-fixed-header.js`; the standard is `docs/user-ui-module-principles.md` §5A. Do not override it per site without `data-ekodi-mobile-compact="off"` and a recorded reason.

### Shared links always show their own site (EKODI-LINK-PREVIEW-003)

Owner rule 2027-01-01: a link shared in KakaoTalk or elsewhere shows the image of the site it belongs to, never the platform-wide EKODI card. A new public site or space ships with its entry in `link-preview-sites.js` and its image in `shell/assets/og/sites/`; `node scripts/render-link-preview-images.mjs --sync` creates both (`--live` also covers spaces that exist only in production). `test/link-preview-sites.test.mjs` blocks a registered site without one. A space that appears only in production is covered at once: when its page is public and indexable, `link-preview-card.js` draws a card from the page's own title; private and unfinished pages get none.

### Tab + photo design default (EKODI-DESIGN-TAB-PHOTO-001)

Every user-facing EKODI site and new screen groups multiple content sections behind wrapped tab buttons that are all visible at a glance and show only the selected section on click (first, most important tab open by default). Pages open with the site's own real photograph (own photo first, then free real photo, then approved AI photo-real) under a gradient with crisp text, use one restrained site accent color, no emoji/decorative filler, and keep EKODI-MOBILE-COMPACT-001 spacing. Screens with the same function across sites share one structure; only photo, accent and content differ. Standard: `docs/user-ui-module-principles.md` §5B.

## 16. Mandatory EKODI AI change orchestration

All intent that can change EKODI Platform, an EKODI service, customer surface, shared configuration, runtime, data, integration, secret, route or deployment must enter through **EKODI AI** before mutation begins.

The owner normally provides intent, constraints and desired outcome. EKODI AI owns decomposition, role assignment, provider/agent selection, implementation coordination, validation, recovery, guarded release and final result reporting. The owner is not expected to choose GPT, Claude, Gemini or another worker for ordinary work.

External AI systems and human developers are workers under the EKODI AI control plane. They may propose and implement delegated changes, but they do not independently own production mutation authority. A request received through an external AI is treated as EKODI intent and must pass the same orchestration gate before any EKODI mutation.

Direct pushes to `main`, direct local production deploys, direct manual production mutations and un-orchestrated release paths are forbidden. GitHub mutation-capable jobs must run `AI-ORCHESTRATE-001` before their first mutation, and production release controllers must fail closed without an EKODI orchestration context.

Human Gate remains mandatory only where higher authority is genuinely required, including destructive data operations, identity/access recovery, outage-risk credential rotation, domain ownership transfer, financial/legal commitment and weakening of orchestration governance. Human Gate is not a general excuse to push routine technical choices back to the owner.

Default reporting is result-only: what changed, whether validation passed, whether deployment succeeded, whether real production behavior was verified, and any unresolved exception. Intermediate provider chatter and low-level implementation steps are normally omitted unless they materially affect safety or the requested outcome.

A failed validation, deployment verification, or parallel-change/overlap guard is not a terminal state when EKODI can safely resolve it. EKODI must diagnose, repair or reconcile the conflicting change, rerun the failed gate, and continue through merge, guarded deployment and production verification without returning routine recovery work to the owner. Execution may pause only while an external check is actually queued/running, guarded production deployment is actually queued/running, a defined Human Gate is required, or side effects are ambiguous. A failed guard by itself is never a completion or waiting state.

Machine-readable authority: `config/ai-change-orchestration-policy.json` (`AI-ORCHESTRATE-001`). Enforcement: `scripts/validate-ekodi-ai-change-orchestration.mjs`, `scripts/validate-workflow-orchestration-gates.mjs`, and the required GitHub check `EKODI AI Orchestration Gate`.

## EKODIBIZ commercial-subject invariant

All revenue-generating businesses operated through the EKODI platform use EKODIBIZ as the exclusive revenue owner, operator, merchant of record and contracting entity. EKODI remains the technology/platform provider. Ordinary users and ordinary tenant roles receive information, recommendations, comparisons, reminders and EKODIBIZ-managed-service referral only; they must not be promoted into platform merchant, revenue-collection, contracting or autonomous revenue-operation roles. This does not restrict a user's independently owned external business.

## Admin menu audience classification (mandatory, ADMIN-AUDIENCE-001)

Every administrator menu belongs to exactly one audience: `platform-super-admin` (platform-only, `/admin/{group}/{menu}/{tab}`), `platform-site-operations` (super-admin view that mirrors a site-admin menu one to one, `/admin/sites/{menu}/{tab}`), or `site-admin` (tenant-local, `/{site}/admin/{group}/{menu}`).

- The audience is decided by the EKODI AI Orchestrator and recorded in `config/admin-menu-audience-policy.json` before a menu is built, changed or released. Development workers (Claude, GPT, Codex, Gemini, humans) implement the recorded classification; they never self-assign one. A new or renamed menu without a classification fails `npm run validate:admin-menu-audience`, which is part of `npm run check`.
- Site-operations views never edit a specific site by platform authority; they hand off into that site's admin context under its membership (see §4).
- Exposing a menu to tenants (moving it away from `platform-super-admin`) is a permission expansion and requires the sovereign human gate. Narrowing exposure is routine and orchestrator-autonomous.
- The site-admin menu contract (groups, menus, site types) lives in the same policy file; site-admin surfaces must not add menus outside it.

## Site-scoped management (mandatory, ADMIN-SITE-SCOPED-001)

Owner decision 2026-12-12: every site is managed inside that site — its site admin (`/{site}/admin`) and its My page. The two super admins manage a site through that site's own admin menu, exactly as its site admin sees it, with a visible 「최고관리자」 marker, and their changes are recorded under their own identity. Super-admin-only menus appear only on the platform admin page (`/admin`).

- A visible `/admin` menu is `platform-super-admin`. A `platform-site-operations` menu may be visible on `/admin` only inside the 사이트관리 hand-off group or as a declared read-only aggregate view whose edits hand off to `/{site}/admin/...` (`siteScopedManagement.aggregateViews`).
- Never re-create a site admin menu under `/admin` as an alias.
- Exception: in EKODI CHURCH subscribed churches a super admin holds only the authority the church explicitly delegates.
- Enforced by `npm run validate:admin-menu-audience` (`config/admin-menu-audience-policy.json` → `siteScopedManagement`).

## Shared EKODI Statistics (mandatory, EKODI-STATS-001)

Owner decision 2026-12-25: every site whose name starts with 에코디/EKODI, and every site configured with `data-ekodi-stats="on"`, always uses EKODI Statistics (`ekodi.kr/stats`) as its common data foundation.

- Figures shown on EKODI sites (population, businesses, prices, rates, weather, regional comparisons) come from `/stats/api/*` — never hard-coded numbers, never a second scraper of the same source. Each figure keeps its source and reference period.
- Owner revision 2026-12-25: the '에코디통계 한눈에' card is never inserted automatically. The shared footer loads `shell/stats-strip.js`, which adds one '에코디통계' link to every public shared footer; the card opens only when that link is clicked (data fetched on click). A site opts out only with `data-ekodi-stats="off"` and a recorded reason — subscribed customer homepages (`hp-*`) opt out because they are the customer's own site.
- New official sources are added as adapters in `stats-foundry/` behind the common `sourceFetch` (per-source breaker, budget, 30-day last-good copy, keys stripped from cache ids) and exposed through `/stats/api/brief` when they are useful to all sites.
- Unconnected sources are shown as 미연동; no estimated or invented values.
- EKODI-STATS-002 (owner 2026-12-27): the footer popup also shows statistics for the site's own topic from `/stats/api/topic?site=<site key>` (site key = first path segment on ekodi.kr, else first host label). Topics and their indicator lists live only in `stats-foundry/site-topics.mjs`; a new site is mapped there, not hard-coded in a page. Related national tables come from KOSIS 통합검색 and link only to rebuilt `kosis.kr/statHtml` URLs. `/stats?site=<key>` shows the same topic panel at the top.
- EKODI-STATS-003 (owner 2026-12-31): 국토교통부 아파트 매매 실거래가와 행정안전부 법정동별 주민등록 인구는 `stats-foundry/realdata.mjs` (`/stats/api/molit/apt`, `/stats/api/mois/population`)로만 읽는다. 같은 공공데이터포털 키를 쓰되 서비스별 활용신청이 필요하며, 응답 필드가 공개되지 않아 후보 필드 외에는 값을 추정하지 않는다. 해외 클라우드 점검이 막힌 기관 링크는 방문자 기기에서 no-cors로만 다시 확인하고, 화면 CSP에는 목록의 공식 https 출처만 더한다.
