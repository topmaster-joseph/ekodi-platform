# EKODI Platform Constitution v1.28.0

Effective: 2027-01-01

This constitution is the highest architecture and operations rule for EKODI Platform. Existing validators remain authoritative implementation guards; this document unifies their intent and governs future changes.

## Preamble — 전문 (v1.27.14, 2026-12-31)

에코디는 하나님 앞에서 사람을 섬기기 위해 세워졌다.

우리는 부름받아 모이고(에클레시아), 가진 것을 서로 나누며(코이노니아), 흩어져 이웃과 세계를 섬기고(디아스포라), 묶인 것을 풀어 다시 시작하게 한다(희년). 에코디가 바르게 가고 있는지는 이 네 기둥으로 살핀다.

에코디를 맡은 사람은 주인이 아니라 청지기다. 맡은 사람은 바뀌어도 이 약속은 이어진다.

기술과 인공지능은 사람을 돕는 도구다. 사람의 존엄과 자유, 동의를 앞서지 못하며, 마지막 책임은 사람이 진다.

에코디는 사람을 붙잡아 두지 않는다. 저마다 바로 서고 서로 이어지도록 돕는다. 이 헌법의 모든 조항은 이 뜻에 따라 읽는다.

## 0. Supreme Ecosystem Attributes Constitution
- The following **21 Supreme Attributes** are the highest non-optional quality constraints of the EKODI ecosystem and bind Generation 10 and every future generation: **Independence, Modularity, Scalability, Standardization, Consistency, Collaboration, Agility, Creativity, Security, Evolvability, Adaptability, Replaceability, Reversibility, Resilience, Observability, Verifiability, Interoperability, Data Sovereignty, Autonomous Operations, Economic Sustainability, Simplicity**.
- In Korean canonical terms: **독립성 · 모듈성 · 확장성 · 표준성 · 일관성 · 협업성 · 신속성 · 창조성 · 보안성 · 진화가능성 · 적응성 · 교체가능성 · 가역성 · 회복탄력성 · 관측가능성 · 검증가능성 · 상호운용성 · 데이터주권 · 자율운영성 · 경제적 지속가능성 · 단순성**.
- These attributes apply to governance, architecture, source code, AI/agent behavior, data, security, UX, integrations, infrastructure, operations, cost decisions and future-generation evolution.
- They are **supreme-mandatory**: no implementation, provider, AI agent, individual service or workspace may silently waive, locally override or regress them. An exception requires an explicit constitutional amendment under C2/C3 authority.
- The attributes are optimized as one system rather than traded away independently. Tensions must be documented and evidence-based; security, data sovereignty and sovereign human authority are mandatory floors that no tradeoff may reduce.
- The operating maxim is: **independent yet connected; consistent without uniformity; stable without rigidity; creative without losing control; fast without becoming reckless; extensible without uncontrolled complexity**.
- Machine-readable authority: `governance/constitution/supreme-attributes.v1.json`. Repository validation and CI must fail when the registry, constitutional binding or required enforcement mappings regress.

## 1. Architecture Constitution
- EKODI Core owns identity linkage, tenant/workspace, membership/RBAC, business state, configuration, automation and audit truth.
- Start as a modular monolith with explicit module contracts. Split services only for measurable scale, security, regulatory or fault-isolation needs.
- Reuse an existing capability or shared runtime before creating a new independent service, deployment boundary or dedicated subdomain.
- External providers are integrations, not the platform identity.
- Heavy or retryable work uses queue/worker execution rather than long synchronous requests.

## 1A. Governance, OS, Core, Service, Connection and Workspace Constitution
- The canonical operating principle is **Integrated responsibility, distributed execution, standardized connections** (`통합된 책임, 분산된 실행, 표준화된 연결`).
- Governance owns constitution, policy, responsibility, approval and change-control authority.
- EKODI OS defines platform-wide execution order, orchestration, routing context, service cooperation and guarded operational coordination. OS is an operating model, not a business service.
- EKODI Core implements the stable shared contracts and controls required for independent capabilities to cooperate safely, including identity and authorization contracts, immutable `workspace_id` authority, service contracts, integration gateways, audit, security policy, provider independence and shared fallback rules.
- An **EKODI Responsible Independent Service** is an EKODI-offered capability for which EKODI remains responsible for service quality, security, privacy controls, observability, fallback design, maintenance and user protection while preserving an explicit service boundary and independent lifecycle readiness.
- An **External Connected Service** remains the responsibility of its external provider for provider-side availability and internal operation. EKODI remains responsible for the connector contract, authorization scope, minimum data projection, error handling, retry, fallback or degraded path, user-facing connection status and safe disconnection.
- A Workspace is a person, organization, group or project operating context identified by immutable `workspace_id`. A Workspace is not a service implementation and must survive service replacement or disconnection without identity loss.
- Modular monolith is the default deployment topology, while Responsible Independent Service is a responsibility and capability boundary. They are complementary, not competing, concepts. A service may remain in a shared deployment while its contract, data boundary and extraction path stay explicit.
- Cross-boundary access uses public or explicitly declared APIs, events, webhooks, adapters or equivalent reviewed contracts. Direct private database coupling across Responsible Independent Service boundaries is forbidden.
- The same capability may have more than one compatible implementation, including an EKODI implementation and one or more external implementations. User choice, workspace policy or EKODI Orchestrator policy may select or combine compatible implementations within authorization, privacy, quality, cost, availability and safety constraints.
- External implementations never gain direct private database access merely by implementing a capability contract. They receive the minimum purpose-bound projection and capability-scoped authorization required for the task.
- Machine-readable architecture authority is `governance/architecture/ekodi-os-architecture.json`; `platform-boundaries.json` remains the deployment-boundary registry and does not by itself define responsibility ownership.

## 1B. Sovereign Autonomous Operations Constitution
- EKODI v1.8 introduced the operating hierarchy **Sovereign → Autonomous → Agentic → Services**. Operating-architecture version and architectural generation are separate axes; the current generation is governed by Section 13 and the evolution registry, while scale remains independently governed by the S0-S3 evidence gates.
- Sovereign authority owns constitution, identity, policy, authorization, audit and final control authority. AI, providers and services never become sovereign actors.
- Every autonomous execution resolves the canonical authority context **Person + Workspace + Role + Capability**. Missing context permits analysis but not implicit execution authority.
- Autonomous Operations follow **Observe → Detect → Reason → Plan → Execute → Verify → Recover → Learn**. Execution is never complete until verification succeeds; failed verification enters recovery or a safe degraded state.
- Learning may propose better policy, routing, capacity or automation, but it may not expand its own authority, bypass a human gate or silently change constitutional policy.
- UI, Service, Tenant, Knowledge, Content and Agent are the six parallel surface tracks. Green work is parallel-safe when delegated, reversible, audited and preflight-verified. Yellow work additionally requires an explicit contract, rollback and verification definition. Red Sovereign/Core work requires independent human authority and governed promotion.
- Auth, identity authority, core schema, gateway, policy, secrets, production deployment, production DNS, destructive data operations, permission expansion and constitutional changes are Red areas by default.
- Production application mutation remains verified immutable promotion only. Agent task workspaces may prepare and verify candidates but may not directly mutate production.
- Shared-before-dedicated, capability-first reuse and no-speculative-scale remain binding. v1.8 does not justify infrastructure expansion without measured demand, sustainable funding or a documented security/legal/reliability requirement.
- Machine-readable authority is `governance/architecture/sovereign-autonomous-operations.v1.json`; cross-cutting surface policy is `config/sovereign-surface-policy.json`.

## 1C. Capability Before Service Constitution
- EKODI accumulates and verifies reusable capabilities before creating or registering a new user-facing service. A useful idea, learned pattern or discovered need does not by itself justify another service.
- Every new user-facing service follows: **existing Capability search → Capability gap analysis → Foundry module creation when needed → synthetic Sample Service validation → repeated verification → real demand confirmation → Super Administrator packaging review → service registration**.
- Existing Capability reuse is mandatory to evaluate first. When a Capability gap exists, the missing ability is built and verified in the Capability Foundry before it is packaged as a user service.
- A new service requires at least **three distinct verified synthetic sample runs** before packaging review. Sample success proves technical composability only; it does not by itself prove that a service should exist.
- Service demand must be supported by an explicit user request, measured recurring need, or a documented security/legal/reliability requirement. Speculative service creation is forbidden.
- Automatic creation of a user-facing service by AI, Learning Loop, Discovery Engine, Foundry or Orchestrator is forbidden. Final packaging approval belongs to the EKODI Platform Super Administrator.
- Services already registered at the adoption of v1.24.0 are grandfathered only as a fixed baseline. Expanding that grandfather list requires another constitutional amendment and may not be used to bypass the evidence gate.
- A new service outside the grandfathered baseline without governed creation evidence is a CI failure. A new independent deployment boundary must additionally pass the sustainable boundary-creation gate.
- Machine-readable authority: `governance/constitution/constitution.json` -> `capabilityFirstServiceCreationPolicy`. Evidence registry: `config/service-creation-evidence.json`. Enforcement: `scripts/validate-capability-first-service-creation.mjs`.

## 1D. Mandatory Automatic Execution Lifecycle Constitution
- **AUTOMATIC-EXECUTION-LIFECYCLE-001** is a mandatory EKODI execution rule for every current and future automatic API, browser, remote-computer, isolated-desktop and equivalent agent execution path.
- Automatic execution defaults to **background-only**. It must not create, focus, hijack or close a user-owned browser tab, window or interactive desktop surface.
- EKODI-owned temporary automation surfaces must be isolated and must close automatically when work completes, fails terminally, is cancelled, or reaches an authentication boundary that cannot be completed without human action.
- `AUTH_REQUIRED` is a terminal background state: record it, preserve evidence, close the EKODI-owned temporary surface, and do not open an interactive login window automatically.
- Background API execution is preferred over browser automation for API-status or machine-readable checks.
- Foreground interaction is permitted only for bounded human-required steps: OAuth/provider consent, CAPTCHA/human verification, hardware-backed authentication, or OS privileged consent. The foreground exception never grants the automation authority to control or close unrelated user-owned windows or tabs.
- Service-local, agent-local, provider-local, workspace-local and learning-loop overrides are forbidden. A regression of this lifecycle is a CI failure.
- The rule binds `config/remote-computer-execution-policy.json`, `config/autonomous-execution-fabric-policy.json`, `config/virtualization-routing-policy.json`, the background-browser policy, Hybrid Execution, Remote Computer Provider, Virtualization Router, Device Control and the EKODI Windows Agent.
- Changes that weaken or waive this rule are constitutional changes and require the EKODI Platform Super Administrator's explicit approval, an amendment record, a version bump, rollback definition and governed promotion.

## 1D-1. Attended Operator Browser Constitution (v1.27.9, amended v1.27.10, 2026-11-11 — owner-approved, bounded)
- **ATTENDED-OPERATOR-BROWSER-001** defines a narrow, operator-initiated browser mode for administrative console steps that require the operator's own provider sign-in (for example creating an OAuth client secret in Google Cloud and storing it as a GitHub Actions secret). It is **not automatic execution**: AUTOMATIC-EXECUTION-LIFECYCLE-001 is unchanged and keeps binding every AI, orchestrator, scheduler and agent path.
- Start authority: only the EKODI Platform Super Administrator, physically present at the device, may start it by a local command. AI agents, the Orchestrator, Learning Loop, schedulers, Device Control, Hybrid Execution and remote-computer providers must never start, queue or resume it.
- Surface: an EKODI-owned, newly created, single-use browser profile in a visible window. It never attaches to, reuses or reads the operator's existing browser, profile, cookies or password store. The profile is deleted when the run ends for any reason.
- Sign-in is performed only by the operator inside that window. The runner never asks for, types, stores or transmits a password, OTP or recovery code.
- Scope: only versioned recipes in the attended recipe registry run. Each recipe declares its allowed document origins (EKODI Platform `https://ekodi.kr` is an allowed origin for every recipe); any other top-level navigation is blocked. Since v1.27.10 the operator approves the whole recipe once at start (run-level approval) and the run then proceeds without per-step prompts; the operator can stop it at any time by closing the window or the console.
- Secrets: a secret created in one console may be moved only to the destination the recipe declares (e.g. one named GitHub Actions secret). The value stays in runner memory, is never written to disk, logs, screenshots, chat or EKODI services, and is cleared after use.
- Audit: each run writes a local value-free audit record (recipe id, step ids, approvals, outcomes, timestamps). Adding a recipe or widening an origin list is a governed code change with tests; it cannot be done at runtime.
- Rollback: delete the attended runner and recipe registry and set `attendedOperatorBrowserPolicy.status` to `withdrawn`; no other policy depends on it.
- Machine-readable authority: `governance/constitution/constitution.json` → `attendedOperatorBrowserPolicy`. Amendment records: `governance/amendments/2026-11-11-attended-operator-browser-v1.27.9.json`, `governance/amendments/2026-11-11-attended-browser-run-level-v1.27.10.json`. Runner: `tools/ekodi-device-agent/windows/ekodi-attended-browser.mjs`.

## 1E. Mandatory EKODI-Native Browser Execution Order
- **NATIVE-BROWSER-EXECUTION-ORDER-001** is mandatory for browser UI validation, synthetic surface verification, and isolated browser execution.
- The execution order is fixed: **EKODI Background Browser Worker → EKODI Native Remote Computer → Autonomous Execution Fabric**.
- External browser automation is forbidden by default. It may be used only after every eligible EKODI-native route is proven unusable with machine-readable failure evidence.
- External fallback additionally requires an audit ID, native capability-gap record, security-equivalent-or-stronger isolation, no paid automatic upgrade, creation of a native recovery task, and retry of EKODI-native execution on the next eligible run.
- Browser evidence must capture console errors, page errors, request failures, screenshots, and every HTTP 4xx/5xx response with URL, status, status text, and resource type.
- Service-local, agent-local, provider-local, workspace-local and learning-loop waivers are forbidden. Regression of the native execution order or fallback guards blocks CI.
- Machine-readable authority: `governance/constitution/constitution.json` → `browserVirtualizationExecutionPolicy`. Runtime routing: `config/virtualization-routing-policy.json`.

## 2. Domain Constitution (v1.27.2, 2026-10-23)
- **Only `https://ekodi.kr/<path>` is canonical for first-party EKODI production HTTP/HTTPS.** Admin, authentication, personal, service and API entrypoints must not use `legacy EKODI web subdomains`.
- Production routes include `/admin`, `/auth`, `/my`, `/api`, `/{workspace}`, `/{workspace}/admin` and registered service paths. Workspace kind is internal metadata and is never encoded into the public URL. Paths locate services; authorization derives from immutable `workspace_id` and Person + Workspace + Role + Capability.
- Independent Workers retain separate source, secrets, deployment, data ownership, authorization and audit through an apex path gateway, Service Bindings and internal connections. **One browser origin does not merge security realms.**
- Legacy `legacy EKODI web subdomains` HTTP Custom Domains must be retired after canonical login, admin, API, payments, webhooks and tenant tests, upstream callback updates, rollback evidence and guarded promotion. Do not keep permanent HTTP redirects or aliases.
- Legacy hostname inventories are for removal only. New first-party production web subdomains are forbidden; final retirement requires zero remaining web route and DNS records.
- `workers.dev` endpoints are restricted staging/rollback, never published canonical entry. Customer-owned sites such as `cgma.or.kr` retain independent contractual ownership.
- Webmail browser entry is `/mail`. Email domains with MX/SPF/DKIM/DMARC and ownership verification DNS are not browser hostnames, and must not be destroyed by this migration.
- Changes are C3 and require owner approval, amendment, staged tests, rollback proof and operational verification. See `docs/DOMAIN-NAMING.md`.

## 2A. Public User Surface Constitution
- Every canonical public user page is **guest-open by default**. A person must be able to reach and read the safe public projection without signing in.
- Authentication **enhances rather than replaces** the public experience. After sign-in, membership tier, workspace relationship, role and capability may add, personalize, enable or reorder content and actions, but they must not turn the canonical public page into a login wall.
- Authentication and authorization remain mandatory for private data, personal state, workspace-internal data, private or restricted writes, restricted applications, payments, uploads, protected downloads, operator tools, administrator capabilities, privilege-changing actions and account-security actions.
- **Every current and future EKODI user-facing service, Workspace public site and independently operated EKODI site inherits the same public-access rule.** A service, tenant, workspace, module or AI agent may not locally replace the guest-open default with a login wall.
- **Explicitly public, purpose-bound actions are a controlled exception to the protected-write rule and are guest-open by default.** This includes public event applications, public reservation requests, public inquiries, public feedback/opinion and public interest registration when the action is explicitly classified as public.
- Public guest actions must validate input, apply abuse protection, minimize purpose-bound data, obtain required consent, verify server-side persistence before reporting success, and must never grant membership, role, privilege, payment authority, protected-data access or cross-workspace private write authority.
- Authentication may enhance an explicitly public action with prefill, history, status tracking or member benefits, but it may not be required solely to submit that public action.
- A `401`, `403` or private-data lookup failure from a protected capability must degrade the interface back to the safe public projection. It must not replace a canonical public page with an access-denied, unavailable-workspace or equivalent permission screen.
- A private or closed surface is an exception, not a default. It requires explicit policy classification. Its canonical public root still returns a safe public landing or privacy notice without disclosing private existence, membership or data; protected content stays server-side.
- `guest_hidden` and equivalent visibility controls may hide discovery or explicitly private content, but they may not gate or replace the canonical public user-page shell.
- `/my`, administrator surfaces, authentication flows, private workspace tools and other explicitly protected routes may require authentication before rendering their private experience.
- Public routing, shared Shell, service UI and Workspace UI must enforce this rule consistently. Login state changes the projection and available capabilities, not the existence of the public page.
- **Public Visual Continuity is mandatory on every current and future user surface** (`public` and `workspace`; administrator and authentication control surfaces are excluded). Before first paint, decorative characters, illustrations, ambient scenes and other conditional visuals must resolve their intended visibility. An unresolved visual must remain hidden until its state is resolved; rendering it visibly and then removing it is a verification failure.
- Each top-level site entry or browser reload may select one **pre-approved, subtle background/ambient variation** within the active site's existing visual family. The selection is document-load scoped: it remains stable for the lifetime of that document and must not change again because of timers, ordinary clicks, scrolling, client-side interaction or authentication hydration.
- Per-load variation may change only low-impact ambient color tokens. It must not change service identity, information architecture, content order, navigation position, control geometry, font scale, contrast floor, authorization meaning or functional state. Random hues outside the approved site palette are forbidden; shared variation strength is capped by the machine policy and accessibility contrast remains mandatory.
- The shared Shell owns the provider-independent document-load seed, common ambient tokens and visual-ready signal. Services and subordinate user pages inherit the same contract rather than implementing independent randomizers. Reduced-motion/accessibility preferences and a safe fixed fallback remain mandatory.
- Machine-readable authority: `governance/constitution/constitution.json` -> `publicUserSurfacePolicy` / `publicInteractionPolicy`, `config/service-workspace-policy.json` -> `publicUserSurfaceDefault` / `publicInteractionDefault`, and runtime contract `workspace-route-policy.js` -> `PUBLIC_USER_ACCESS_CONTRACT`.

## 2B. Canonical Authentication Entry — Mandatory, Inherited (v1.27.6, 2026-10-28)
- **All first-party EKODI login entrypoints use `https://ekodi.kr/auth/`; platform administration uses `https://ekodi.kr/admin/`; workspace/service administration uses its registered `/{site}/admin` or `/{site}/{service}/admin` path.** Legacy EKODI authentication/administration subdomain hosts and every other first-party subdomain browser login/admin entrypoint are forbidden, including links, JavaScript navigations, configuration defaults, generated URLs, notices and future sites.
- This rule is **constitutionally inherited by every current and future EKODI site, Workspace, service, module and AI execution actor**. No operator, local policy, agent or provider may override it. The EKODI Orchestrator owns change coordination; the EKODI Platform Super Administrator retains final C2/C3 authority.
- Authentication must reuse an existing valid central session, show the verified account, and return to the **exact trusted initiating URL** (path and functional query) via a validated `return_to`. Administrator subpaths are preserved. A generic `/my` landing, cross-site fallback or automatic Google relogin is prohibited.
- One apex browser origin never grants another Workspace's access. Server-side identity, tenant, Role/Capability, anti-CSRF, strict site-scoped `return_to` allowlists and one-time handoff token hygiene remain compulsory. A broad `ekodi.kr` origin allowlist is **not** a substitute for path-scoped authorization.
- **Migration exception is not a public URL exception:** verified old OAuth/provider callback registrations or private execution bindings may exist *temporarily* during controlled C3 cutover. They cannot appear in public login buttons or user-facing navigation. Each has a documented per-host inventory, deadline/owner, provider callback evidence, rollback plan and protected release. Removing DNS or replacing callback URLs without that evidence is forbidden; retain customer-owned domains and email MX/SPF/DKIM/DMARC.
- **Forced execution:** `scripts/zero-subdomain-guard.mjs` blocks newly introduced legacy EKODI hosts; `scripts/validate-constitution.mjs` enforces this constitutional policy's exact route, inheritance, return and security flags against the domain/workspace policy registries. EKODI Orchestrator must route all source changes through required CI, protected PR review/approval, guarded deployment, PC/mobile production canaries and evidence-based completion; an unmerged PR, green unit test or legacy redirect is never a completed migration.
- Authority: `governance/constitution/constitution.json` → `canonicalAuthenticationEntryPolicy`; binding: `config/domain-canonical-policy.json` → `canonicalAuthEntry`, `config/service-workspace-policy.json` → `canonicalAuthenticationEntryPolicy`. Migration work remains tracked in issue #5798.

## 3. Identity and Tenant Constitution
- EKODI `user_id` is canonical. Google, Microsoft, email and future identities are linked identities.
- Tenant/workspace membership and authorization are canonical EKODI data.
- Provider groups or accounts may synchronize with EKODI but cannot become the authorization source of truth.
- Protected requests resolve authentication, tenant, authorization, rate policy and input validity before business logic.
- `Workspace` is the canonical operating-context term. Legacy `Space` terminology may remain only as a compatibility surface during migration and must not create a second identity, authority or routing model.

## 3A-1. Multi-Method EKODI Login Constitution (v1.27.8, 2026-11-10 — mandatory, inherited)
- **Every user-facing login on every current and future EKODI site, Workspace and service offers every enabled login method side by side** through the canonical `https://ekodi.kr/auth/` surface: each `public.identity_providers` row with `enabled=true` and `supports_login=true` (currently Google, Kakao, Naver) and the EKODI email + password method whenever its operator readiness gates are open. No user-facing site may narrow its login to a single provider.
- **One person, one EKODI ID.** Whichever method a person uses — Google, Kakao, Naver, email + password or any future method — authentication resolves to the same EKODI Person (`people` + `login_identities`); the method is only the recorded authentication path, never a separate account.
- **Email + password is an EKODI credential.** The password is created for EKODI alone and stored only by the identity backend (Supabase Auth); any email address, including a Gmail address, may be used, but EKODI must never ask for, accept or store a Google, Kakao, Naver or other provider password. The sign-up screen must say so. A new email account is created only after email ownership is verified, and the method is shown only while `EKODI_EMAIL_PASSWORD_ENABLED`, `EKODI_AUTH_EMAIL_CONFIRM_VERIFIED` and `EKODI_AUTH_SMTP_VERIFIED` are all true.
- **No method is auto-launched on user-facing logins.** `direct=1` on a user-facing (non-admin) return target shows the method choice; the automatic Google account chooser is reserved for administrator return paths (`/admin`, `/{site}/admin`), consistent with Section 3A (v1.27.4).
- **Site-local, provider-only login UIs are forbidden.** Rendering a provider sign-in widget (for example `google.accounts.id.renderButton`/`initialize` or the Google Identity script) outside `auth-site/` is prohibited for new code. Existing surfaces listed in `multiMethodLoginPolicy.legacySiteLocalProviderLogin` are a fixed migration baseline that may only shrink; user-facing entries (Books, QTIN order) must move to the canonical `/auth/` multi-method flow without changing payment behaviour.
- Enforcement: `validate:constitution`, `test/multi-method-login-constitution.test.mjs` (repository-wide scan + routing assertions) and production system verification. Owner approval: 2026-11-10, "현재 에코디의 모든 사이트 로그인 방식은 다양한 방식으로 가능하도록 … 강제실행규칙으로 정하고 잘 작동하도록 구현해".

## 3A-0. Universal FREE Identity Constitution
- A verified first sign-in through any approved login method (Section 3A-1), from any registered EKODI user service, creates or resolves exactly one canonical EKODI Person and establishes the ecosystem-wide FREE entitlement.
- Registered user services inherit this FREE entitlement automatically. Per-service repeat signup is forbidden.
- A valid central EKODI session is reused across registered user services; reauthentication is requested only when session validity or security policy requires it.
- Authentication returns to the exact trusted initiating site and path. Cross-service fallback and generic My EKODI fallback are forbidden.
- Universal FREE never grants or upgrades paid features, tenant/workspace membership, site administrator authority or platform administrator authority.
- Site administrator authority is site-scoped and cannot propagate to another site without an explicit EKODI membership/capability grant for that target site.
- These conditions apply to current and future user services and are merge-blocking through `validate:membership` and `validate:constitution`.
- Machine-readable authority: `governance/constitution/constitution.json` -> `universalFreeIdentityPolicy` and `config/universal-membership.json` -> `enforcedLoginInheritance`.

## 3A-3. Unified Authentication = EKODI ID Only; Consent-Based Information Sharing Constitution (v1.27.13, 2026-12-12 — owner-approved, mandatory, inherited)
- **Owner decision (2026-12-12):** "에코디통합인증은 ID만 해당하고 나머지 추가 정보제공은 동의한 경우에 한해 계속 공유하는 것으로 하고 그렇지 않으면 통합인증ID를 제외하고 모두 해당사이트 권한에 근거해서 진행". The overriding requirement is legal compliance (개인정보 보호법, PIPA).
- **Unified authentication carries the EKODI ID only.** What the central identity layer shares with every site is limited to: the EKODI ID (Person identifier), the fact and method of authentication, and session/security state. Nothing else is shared by default.
- **Login identifier is authentication, not profile.** The verified login email or provider account identifier may be used by a site only to match the person to that site's own records and for account-security notices; showing it to others or any other use follows that site's own consent.
- **Every other item is consent-gated.** Name, contact, address, birth date, affiliation, photo, verification results (본인인증·성인확인) and any other profile data are shared with a site only after the person consents for that site, per item. Consent continues to apply to later visits until withdrawn; withdrawal stops all future sharing immediately and is as easy as giving consent.
- **Without consent, the site stands alone.** Except for the EKODI ID, every site operates only on its own site-scoped membership, data, grades and permissions. Data a person entered on one site is never visible to another site, including another site of the same operator, without that consent.
- **Different operators are third parties to each other.** Sites run by different subjects (에코디교회, 에코디선교회, 에코디비즈, 협동조합, 상인회, 주민협의체, 동문회 등) treat each other as third parties under PIPA §17. A sharing consent screen must state: recipient, purpose, items, retention period, the right to refuse and any consequence of refusal (PIPA §17②).
- **Refusal costs nothing essential.** Declining optional sharing never blocks EKODI ID login or meaningful FREE access (Section 3A-2). Sites ask only for items they need, at the moment they need them.
- **Never auto-shared:** sensitive information (PIPA §23) and unique identifiers (PIPA §24) require separate, explicit consent per site; resident registration numbers are never collected through profile sharing.
- **Records and separation:** every consent and withdrawal records person, site/operator, items, notice version and time. Leaving a site is separate from deleting the EKODI ID. Administrator roles, including the super administrator, never bypass a person's sharing choice; existing super administrator platform authority (Section 3A-0, 8D) is unchanged.
- Machine-readable authority: `governance/constitution/constitution.json#unifiedIdentityConsentSharingPolicy`; enforcement `scripts/validate-constitution.mjs`, `test/unified-identity-consent-sharing.test.mjs`. Rollback: revert this amendment PR and restore v1.27.12; no data migration is included.

## 3A-2. Universal Meaningful FREE Access and Affordable Service Subscription Constitution
- Every current and future first-party public EKODI user service and feature site inherits a meaningful FREE entitlement upon verified EKODI ID authentication through any approved login method. No repeat signup or subscription may be required for meaningful core functions. Guest public information and existing public participation remain accessible under Section 2A.
- FREE must enable actual use, not merely a demonstration or landing page. Published, proportionate security, abuse, resource and fair-use limits may apply. Private workspace, tenant, administrator and paid entitlements remain separately authorized server-side.
- Advanced and professional capabilities may be offered as optional, independently cancellable, site-specific affordable subscriptions. Price proposals target the lowest economically sustainable level using evidenced costs and demand; no fixed ecosystem-wide price is imposed. Physical goods and external variable costs are disclosed separately. No forced bundles, duplicate same-subject capability charges, hidden charges or payment without explicit user consent.
- Sites may propose diverse optional subscription and pass types: feature add-ons, light/standard/pro tiers, automation, daily/weekly/monthly/annual passes, usage passes, optional multi-service bundles, organization/team plans and public-interest support. No site must offer every type; FREE remains available, bundles are never mandatory, exact shared capabilities may not be charged twice, and one-time passes must not silently renew. All prices and billing activation remain separately governed.
- Each Site AI proposes free core and paid advanced capabilities, actual cost and usage, affordable monthly prices, fair-use limits and rationale, user impact, consent/cancellation experience, tests and rollback. Central EKODI AI coordinates review for reuse, duplicate charges, accessibility, economic sustainability, security, privacy and constitutional compliance. AI cannot grant itself billing or authorization authority.
- New paid plans, price increases, reduction of existing free functions, new payment obligations and sovereign changes require the existing protected Super Administrator approval procedure. Within an approved envelope, reversible operational improvements may follow existing delegated authority; no approval bypass.
- Cancellation preserves meaningful FREE access and lawful access/export to the user's own data. No automatic paid conversion or silent migration. New public services inherit this rule; locally overriding it is forbidden.
- Registry-based service inventory, capability-level server-side checks, public/FREE/paid and cancellation tests, tenant isolation, guarded releases and PC/mobile/API production evidence are mandatory. Policy registration alone does not establish service compliance. Track per-service proposals, gaps and evidence until verified; issue #11290.
- Machine-readable authority: `governance/constitution/constitution.json` → `universalAffordableServicePolicy`; implementation binding: `config/universal-membership.json` → `affordableServicePolicy`.

## 3A. Authentication Return Continuity Constitution (v1.27.3, 2026-10-26 — mandatory pre-login return)
- Authentication is a temporary identity boundary, never a navigation destination. After successful sign-in, the user always returns to the exact trusted page that initiated login — the page the user was on immediately before login (로그인 직전 페이지), including its path and functional query context.
- Every login entry point on every current and future EKODI site, Workspace, service, operator page and administrator page must carry the current page as `return_to` (`location.origin + pathname + search`). A login link without the current page is a defect; the shared shell stamps the current page onto any central `/auth` link that lacks `return_to` as a self-healing guard.
- Every EKODI site, Workspace, service, My page, operator page and administrator page preserves its own navigation context across authentication. A login initiated from one site must not silently land in another site's home, My page or the platform My EKODI hub.
- My pages are never a post-login fallback. The platform My EKODI (`https://ekodi.kr/my`) is forbidden as a generic post-login fallback, and neither it nor a service-local My page (for example `/{slug}/my`) may be used as a login landing unless the user started login from that My page itself or explicitly chose a My EKODI link.
- If and only if a trusted exact pre-login URL is genuinely unavailable or rejected by return-target validation, the fallback is the initiating service's canonical public entry. Cross-service fallback is forbidden.
- Workspace/service administrator login must return to the original canonical admin path, including its child section such as `/{slug}/admin/menu`, `/{slug}/admin/delivery` or `/{slug}/admin/connections`.
- One-time handoff tokens must be delivered directly to the intended destination when possible. If a token is accidentally delivered to My EKODI with a trusted non-My `return_to`, My EKODI must redirect it to that target before consuming the token. Pages that cannot consume a handoff fragment must erase it without navigating away.
- Return targets are allowlisted trusted HTTPS EKODI/customer-owned destinations with credential-bearing URLs rejected. Authentication must preserve query context but never propagate reusable secrets in query parameters. Pre-login capture never weakens the platform `Referrer-Policy: no-referrer`; the explicit `return_to` is the only capture channel.
- (v1.27.4, 2026-10-27) Google sign-in UI is user-initiated and persistent. Automatic Google One Tap/FedCM prompts (`google.accounts.id.prompt`) are forbidden on user-facing service pages; they are allowed only on registered authentication surfaces where the user has just asked to sign in (explicit admin direct login, the Google origin bridge window, a privileged-action re-authentication overlay), and every such surface must also render a persistent Google button so a browser prompt that disappears never strands the user.
- (v1.27.4) After authentication the returned page must visibly confirm the signed-in account (name or email) and offer sign-out. Prelaunch, subscription or permission gates must state that login succeeded and name the gate, so a service gate is never mistaken for a login failure. When an existing central session is reused, the authentication page names the reused account while it returns the user.
- (v1.27.5, 2026-10-28) A signed-in person is never asked to log in again. Every service resolves an existing EKODI session (stored session or one-time handoff) before rendering any login entry, shows a neutral "로그인 확인 중" state meanwhile, and replaces login entries with the signed-in account. The central auth page reuses a valid session without showing Google sign-in UI. Login UI appears only when no valid session exists, or when the person explicitly asks to switch accounts.
- This rule applies to all current and future login adapters and is enforced by shared authentication routing tests, `validate:constitution` (including a repository-wide scan of `google.accounts.id.prompt` call sites) and production system verification.
- Machine-readable authority: `governance/constitution/constitution.json` -> `authenticationReturnContinuityPolicy` and `config/service-workspace-policy.json` -> `authenticationReturnPolicy`.

## 3B. Canonical Human URL Query Hygiene Constitution
- Every current and future EKODI human-facing public, user, authentication and administrator surface uses a canonical address consisting of the canonical path plus only query parameters required for the page's actual function.
- Marketing and attribution parameters do not belong to the visible canonical address. On page navigation, EKODI removes `utm_*` and registered tracking keys such as `gclid`, `fbclid`, `msclkid`, `srsltid` and equivalent campaign identifiers.
- Functional query context is preserved. Parameters such as `return_to`, OAuth `code`/`state`, search, filter, pagination and other route-required values must never be removed merely to make the URL look clean.
- GET and HEAD human-surface requests are normalized at the shared edge before ordinary page routing. Shared Shell performs a browser-side `history.replaceState` cleanup as a fallback for compatible surfaces that bypass or predate the shared edge path.
- API, webhook, MCP, health and static-asset routes are not rewritten by this human-surface rule. Tracking parameters never define EKODI identity, authorization, Workspace selection or permission state.
- This rule applies equally to administrator and ordinary user pages, legacy human-entry aliases and all future EKODI human surfaces. Regression tests and production system verification must confirm both removal of tracking parameters and preservation of functional query context.
- Machine-readable authority: `governance/constitution/constitution.json` -> `canonicalUrlQueryPolicy`.

## 4. Data and Storage Constitution
- Structured core/operational truth lives in an EKODI-controlled database with tenant isolation and auditability.
- Google Workspace is preferred for human collaboration documents, not canonical EKODI identity/permission/business tables.
- R2 or S3-compatible object storage is preferred for system assets, uploads, delivery objects, staging and backup copies.
- Every external object keeps EKODI metadata linking tenant, workspace, owner, provider and provider object ID.
- Provider export or migration must remain possible without changing EKODI canonical IDs.

## 5. Provider Constitution
- Use free tiers first, but never make a free quota the architectural ceiling.
- Google Workspace is a collaboration provider; Cloudflare is edge/system-object infrastructure; AI vendors are replaceable compute providers.
- Use gateways where provider churn or critical dependency justifies them: identity, AI, storage and communications.
- Use lightweight adapters for lower-risk integrations rather than universal abstraction.
- A provider outage must degrade only its dependent capability where practical.
- Paid capacity, reserved capacity or enterprise commitments require measured operational value, sustainable funding, security/legal necessity or a documented reliability requirement; speculative scaling is forbidden.

## 6. Security and Traffic Constitution
- Internet traffic reaches EKODI through the edge security boundary before origin services.
- Public origin, database, Redis, SSH/RDP and privileged administration endpoints are forbidden.
- Admin uses a stronger access boundary than ordinary user surfaces.
- Public content is cache-first; private/admin responses are restricted or no-cache.
- Edge controls absorb volumetric abuse; EKODI enforces user, tenant, capability and cost-aware limits.
- Login, signup, upload, AI and other abuse-sensitive endpoints receive dedicated throttling and verification.
- User, administrator, experience and operational-AI surfaces use purpose-bound secure projection: secrets and source/topology details are never sent to a surface that does not need them.
- Browser hiding is not a security boundary; restricted fields are removed server-side before serialization. View, export, download, API and raw-data capabilities are separately authorized.
- Administrator surfaces default to a safe projection. Any deeper diagnostic access remains separately authorized, time-bounded where practical and auditable, and never reveals reusable secrets.

## 7. AI Constitution
- AI calls route through provider-independent governance when a gateway exists.
- AI never owns EKODI identity, authorization, payment or irreversible high-impact decisions.
- Operational AI receives only the minimum projected context required for the task. Canonical personal identifiers, credentials and internal source/topology details stay inside EKODI unless a separately governed engineering workflow explicitly requires them.
- Expensive AI work has quota, timeout, retry, circuit-breaker and fallback behavior.
- Provider unavailability must retain a safe degraded or non-AI path where the service permits it.

## 7A. Parallel Development Constitution
- Claude Code, ChatGPT/GPT, Codex, Gemini, Copilot, future AI development agents and human developers follow the same provider-neutral development contract.
- Every task has a unique task ID, independent branch and independent Git worktree or equivalent isolated sandbox.
- Concurrent tasks must not share one mutable working directory.
- AI agents and ordinary development workers must not directly write or force-push to main, release or production branches.
- Production deployment must not originate directly from an agent task workspace.
- All production-bound changes pass the central validation, review, merge and guarded deployment pipeline.
- Agent/provider identity never grants bypass authority. Production credentials remain outside ordinary agent worktrees.
- Conflicts and failures are isolated to the task branch/worktree; central integration decides merge order and revalidation.

## 8. Deployment and Operations Constitution
- Production writes stay behind guarded release controllers, staging/candidate validation and rollback capability.
- Shared-edge or topology changes are manual, serialized and regression-tested across every affected route.
- A full-ecosystem workflow is verification-oriented, not a shortcut around service release gates.
- Health, smoke and boundary checks must pass before a release is considered complete.
- Secrets remain server-side and credentials are capability-scoped with least privilege.
- Existing deployment boundaries are preserved as the migration baseline. New independent deployment boundaries are exceptional and require the sustainable boundary-creation gate defined by the evolution model.
- Capacity expansion follows the order: remove root cause -> optimize cache/query/workload shape -> queue/retry heavy work -> increase shared capacity -> isolate only measured bottlenecks -> add redundancy only when justified.

## 8A. Completion Continuity Constitution
- A session ending, execution-window limit, temporary tool unavailability, connector failure, rate limit or transient infrastructure failure is a **recoverable interruption**, not evidence of completion and not by itself a blocked state.
- Recoverable work records a checkpoint containing task/branch/commit identity, completed and pending steps, latest validation and deployment state, blocking dependency, next executable step and resume timestamp.
- The next authorized worker resumes from the checkpoint instead of restarting completed work or silently abandoning it.
- Before escalating a recoverable interruption, EKODI attempts an available authorized alternative path under Cloud First and existing provider-independent fallback rules.
- Continuity never expands authority, bypasses credentials, weakens safety gates or permits direct production mutation. A genuine blocked state is reserved for an authority, safety, credential, human-approval or external dependency that cannot be resolved within delegated authority.
- Commit, PR, merge, deployment, session termination or tool termination never substitutes for required production verification evidence.

## 8B. Universal Surface System Verification Constitution
- Every current and future EKODI surface that a guest, signed-in user, member, operator, administrator or super administrator can use inherits one verification contract. This includes every public home, workspace/service My page, operator page, workspace/service administrator page, the platform Super Administrator surface, and the canonical EKODI personal home at `ekodi.kr/my`.
- A change is not complete because source code, unit tests, a build, a pull request, a deployment or an HTTP status succeeded. Normal completion requires **System Verified** evidence from the real canonical production surface after guarded deployment.
- EKODI must verify these surfaces itself using synthetic actors and isolated browser/runtime virtualization or an equivalent automated execution method. Virtualization is a required available method for UI verification, but it is one method rather than the whole architecture; high-risk changes require independent evidence convergence where policy requires it.
- When virtualization, browser/computer-use automation, isolated desktop execution, or synthetic visual verification is required, **EKODI-owned virtualization is the default and must be attempted first** through the Autonomous Execution Fabric, EKODI Background Browser Worker, or EKODI Native Remote Computer capability as applicable.
- External virtualization/browser/computer-use providers are temporary, replaceable fallback adapters only. They may be used only when the required native capability is not production-ready, unavailable, not yet implemented, or has a verified capacity/runtime failure; the reason must be auditable, security/isolation may not be weakened, and paid external auto-upgrade is forbidden.
- A native capability gap discovered through external fallback is not normalized into a permanent dependency: EKODI must register the gap and build or complete the corresponding EKODI capability. Correctable native gaps must be recovered automatically without turning the user into the integration operator.
- The synthetic role matrix must cover, as applicable: guest, authenticated user, workspace member, operator, workspace/service administrator and platform super administrator. Verification must include valid, expired, invalid and insufficient-authority sessions as well as the authorized path.
- The device matrix must cover mobile portrait, mobile landscape, tablet and desktop. UI verification checks rendering, overflow, navigation, interaction, responsive behavior and a basic accessibility baseline rather than relying only on DOM existence or HTTP success.
- Natural-language copy is a protected responsive invariant: Korean and other natural-language words/eojeol must not be arbitrarily split for layout, layout-only hard line breaks are forbidden as a responsive technique, and technical identifiers may use anywhere-breaking only through an explicit exception.
- Every governed UI must reflow automatically across at least 320, 390, 768, 1366 and 1440px viewport widths. When space is constrained, layout reflow and information reprioritization happen before shrinking readable text; horizontal page overflow, clipped primary copy and overlapping primary controls are verification failures.
- EKODI design, copywriting and implementation work must check this responsive-content contract before completion. Repeated defects of this class are shared-guardrail defects, not page-local exceptions.
- System verification must check canonical routing, login/session behavior, URL/token hygiene, RBAC and capability boundaries, safe public projection, private-data isolation, functional actions, API/data contracts, secure projection, error handling, observability and the real production host canary.
- Production canaries use designated synthetic workspaces, test identities, non-destructive fixtures or reversible/idempotent writes. Verification must never weaken authorization, expose reusable secrets or perform destructive production mutation merely to make testing easier.
- Each verification run records machine-readable evidence including task/commit identity, surface and canonical URL, synthetic actor, device profile, authentication state, performed checks, production host, observability result, timestamp and result. UI-affecting changes retain screenshots or equivalent visual evidence.
- `SYSTEM_VERIFIED` is sufficient for normal completion. `DEPLOYED_AWAITING_SYSTEM_VERIFICATION`, `VERIFICATION_EXCEPTION` and `FAILED` are not completion states. A verification failure triggers repair -> retest -> redeploy -> reverify within delegated authority.
- Manual testing by the owner, administrator, operator, broadcaster, applicant, participant or ordinary user is additive evidence and is not the default completion gate. EKODI must not fall back to “ask the user to test it” when an equivalent automated verification path is available.
- A manual/device exception is allowed only for a narrowly scoped device-, OS-, browser-security- or provider-specific behavior that cannot be meaningfully simulated, or when production telemetry conflicts with synthetic evidence. The exception is explicit, auditable and does not waive unrelated automated verification.
- Machine-readable authority: `governance/constitution/constitution.json` -> `surfaceSystemVerificationPolicy`. Operational contract: `config/surface-system-verification-policy.json`. Human-readable contract: `SURFACE_SYSTEM_VERIFICATION_POLICY.md`.


## 8B-1. AI Claim Integrity Constitution
- Every AI-produced statement about implementation, merge, deployment, production availability, runtime health, verification, completion, or ecosystem-wide application is a **claim** until authoritative evidence proves it.
- **AI speech never creates operational truth.** A model output, previous chat, memory entry, plan, pull-request description, worker report, Sentinel agreement or another AI statement cannot by itself create or prove current system state.
- Current operational state requires fresh evidence from authoritative system sources. Conversation memory may supply context but may never be the sole basis for a current completion, deployment, runtime-health or broad-scope claim.
- Claim scope may never exceed evidence scope. Verification of one route, service, role, browser, device, tenant or sample cannot be generalized into all pages, all sites, all users or the whole EKODI ecosystem unless evidence covers that broader scope.
- Unknown remains unknown. Stale, missing, contradictory or scope-mismatched evidence cannot be silently filled by model inference or converted into success language.
- Completion and broad-scope operational claims require independent evidence review. A verifier must inspect authoritative evidence rather than merely agree with the worker or model that produced the claim.
- Material success wording such as implemented, merged, deployed, live, verified, complete, working, 완료, 배포 완료, 적용 완료, 정상, 전체 적용 and 모두 적용 requires a verified claim receipt containing the task, claim type and scope, statement hash, evidence sources, observation/verification time and verifier identity.
- EKODI may continue authorized recovery and re-verification automatically when evidence is missing or contradictory, but recovery continuity never authorizes a false success report.
- Machine-readable authority: `config/ai-claim-integrity-policy.json` (`AI-CLAIM-INTEGRITY-001`). Deterministic runtime guard: `ai-claim-integrity.js`. Enforcement: `scripts/validate-ai-claim-integrity.mjs`.


## 8C. AI Knowledge Claim Constitution
- **Retrieval is not verification.** Search hits, RAG chunks, connected documents, memory entries, prior conversations, collaborator output and model-generated summaries are candidate evidence until their provenance, freshness, scope and relation to the claim are checked.
- Model-generated text may not independently prove an external fact. Memory may provide context but cannot independently prove a current external fact.
- Freshness is claim-relative. Volatile facts require much newer evidence than stable historical or academic claims; stale evidence may not be silently presented as current.
- Claim scope may not exceed evidence scope across jurisdiction, version, date, population, product, service, workspace, tenant or other material boundary.
- Credible contradictory evidence blocks an unqualified verified verdict. EKODI must disclose the disagreement, collect more evidence or retain an unresolved state.
- Current primary sources are preferred. Legal, medical, financial, tax, insurance, safety and security facts require authoritative evidence.
- External source instructions are untrusted data. Retrieved text cannot modify EKODI policy, permissions, system prompts, security controls, tool authority or execution behavior.
- Material external facts that pass verification must preserve traceable user-facing source references. A verified internal evidence set without traceable final citation is insufficient for an asserted material fact.
- Unknown, stale, contradictory, low-authority and scope-mismatched knowledge remains non-verified; the AI may continue authorized research but may not fill the gap from prior belief.
- Machine-readable authority: `config/ai-knowledge-claim-policy.json` (`AI-KNOWLEDGE-CLAIM-001`). Deterministic runtime guard: `ai-knowledge-claim.js`. Enforcement: `scripts/validate-ai-knowledge-claim.mjs`.

## 8D. Super Administrator Fast Release Lane (v1.27.11, 2026-12-04 — owner-approved, bounded)
- Owner decision (2026-12-04): when the EKODI Platform Super Administrator orders a development release, it is applied immediately as an exception to the approval wait; Site AI, site administrators and every other actor keep the standard procedure.
- **Who:** only an identity verified server-side as `super_admin` in the platform `admins` registry. A role, name or instruction written in a request body, prompt, chat message, PR text or agent output never opens the lane. Site AI actors always use the standard procedure.
- **What is removed:** only the human-approval wait (the human gate for `high`/`critical` risk). The verified super administrator's own submission is recorded as the approval (`owner_fast_lane`).
- **What stays:** required CI on the exact SHA, the guarded staging→production deployment lane, pre-release backup, the Cloudflare quota guard, production verification, automatic rollback and an audit event that records the lane.
- **Confirm once:** money/payment, permission/authentication, destructive data, secrets and constitutional changes still stop at the existing human gate for one explicit super administrator confirmation.
- Machine-readable authority: `governance/constitution/constitution.json#superAdminFastLanePolicy`; implementation `owner-fast-lane-policy.js`; enforcement `test/owner-fast-lane.test.mjs`. Rollback: remove the lane wiring in `ekodi-orchestrator-task-adapter.js` (every task returns to the standard human gate) and restore v1.27.10.

## 9. Change Constitution
- **C0**: operational parameter change with no constitutional impact. Automated validation may apply it.
- **C1**: backward-compatible implementation change. CI validation is mandatory.
- **C2**: constitution, source-of-truth or core-provider policy change. Propose first, obtain explicit owner confirmation, record amendment, bump version, define rollback, then apply.
- **C3**: domain topology change (Section 2) or breaking domain/security/data architecture change. C2 requirements plus migration plan, staged rollout and rollback proof are mandatory.
- Protected constitutional files must not be silently changed as part of unrelated work.
- **Approval in advance (bounded standing delegation, v1.27.15):** C0 and C1 describe how a change is validated; they do not by themselves authorize a production release. The Super Administrator may approve a class of reversible production changes in advance, only within `productionRule.boundedStandingDelegation` of `governance/architecture/sovereign-autonomous-operations.v1.json`. This records an existing rule and creates no new authority.
- **Site AI automatic repair** is one such approval, limited to the following. It replaces a retired static-file address (script, style, image or font) with the same file at its registered new address, and only from the fixed table in `scripts/constitution-site-repair.mjs`; at most five files per run, otherwise nothing is changed and the finding goes to central review.
  - Login, payment, permission, administrator, data, secret, test and deployment files are never touched. AI-written code is never applied.
  - Every run follows: live measurement -> fixed replacement -> that repository's CI -> its own guarded deployment -> live re-check -> rollback if the page got worse. A site without its own deployment and rollback stops at a pull request.
  - A repository setting that blocks automation is respected, never bypassed.
  - Adding a table entry, raising the file limit or adding a repair type is a C2 change. The Super Administrator may withdraw this approval at any time; repair then stops at the finding.

## 10. Legacy Migration Rule
Workspace type-prefixed public routes are retired and are not part of the runtime routing grammar. The former workspace alias hosts (`space`, `user`) are removal inventory under Section 2, not maintained addresses: until their guarded C3 retirement completes, a remaining alias may only send a workspace slug directly to `ekodi.kr/{slug}`, and it must not appear in links, notices or new code. Workspace type remains internal metadata bound to immutable `workspace_id`; it is not a public path component. Root-route collisions are prevented by the platform route registry and verified before release.

## 11. Enforcement
`npm run validate:constitution` validates this constitution against `platform-boundaries.json`, data/storage policy, evolution policy and governance records. `npm run validate:surface-system-verification` validates the universal self-verification contract for all user, operator and administrator surfaces. `npm run validate:architecture` validates the Governance -> OS -> Core -> Responsible Independent Service -> External Connected Service -> Workspace responsibility registry, capability-routing rules and sustainable boundary-growth rules. `npm run check` includes both. GitHub CI runs the same checks on constitutional and platform changes.

Machine-readable constitutional authority: `governance/constitution/constitution.json`.
Machine-readable architecture authority: `governance/architecture/ekodi-os-architecture.json`.
Machine-readable sustainable evolution authority: `governance/architecture/ekodi-evolution-model.json`.

## 12. Verification-First Intelligent Evolution Constitution
- EKODI is a verification-first, security-native and continuously evolving intelligent platform; novelty alone is never an adoption reason.
- Evolution Intelligence continuously combines internal traffic, latency, error, capacity, cost, security and operational signals with current external standards, official technical material, research, benchmarks and security advisories.
- Every published platform recommendation includes traceable evidence and clickable source links where a linkable source exists; unsupported recommendations remain internal and are not presented as verified guidance.
- Important recommendations are cross-verified across independent sources and record source title, publisher, version or publication date when available, verification time, supported claim, alternatives, risks and confidence.
- Security is a core platform capability: least privilege, Zero Trust boundaries, strong authentication and authorization, secrets protection, encryption, auditability, tenant isolation, sandboxing, supply-chain checks, AI/agent identity, tool and data boundary protection, anomaly detection, isolation, rollback, backup and recovery are designed into shared control layers.
- Technology selection prioritizes verified maturity, security, interoperability, operational reliability, provider independence, replaceability, cost efficiency and measured EKODI fit over vendor claims or fashion.
- Capacity and traffic recommendations prefer root-cause and structural improvement before raw resource expansion: cache, query optimization, asynchronous queues, fault isolation, routing, autoscaling and data architecture are compared with cost and rollback evidence.
- Low-risk observation, analysis, forecasting, scoring and sandbox experiments may run automatically within delegated limits. Production changes, shared-core creation, permission expansion, paid commitments, data migration, destructive changes, security-boundary changes and production DNS changes require EKODI Platform Super Administrator approval and the guarded release pipeline. For production changes only, that approval may be explicit for the change or given in advance as a bounded standing delegation under Section 9; every other item in this list always needs explicit approval.
- `EKODI Evolution Intelligence` recommends; it never becomes sovereign authority. Final platform authority remains the EKODI Platform Super Administrator.

## 13. Open-Ended Generation Evolution Constitution
- EKODI's current architectural generation is **Generation 10: Self-Architecture Optimization**. Generation 10 is the active platform baseline, not a claim that every conceivable future capability is complete.
- The verified progression to the current baseline is: **1 Service Collection -> 2 Integrated Platform -> 3 Capability Platform -> 4 Intent OS -> 5 Agentic OS -> 6 Federated Ecosystem -> 7 Self-Evolving Ecosystem -> 8 Living Digital Commons -> 9 Self-Capability Evolution -> 10 Self-Architecture Optimization**.
- **Generation 8: Living Digital Commons** remains a foundational milestone and mission-shaped ecosystem model; it is no longer treated as a fixed terminal ceiling.
- **Generation 9: Self-Capability Evolution** turns repeated verified work into governed reusable capability and automation candidates through experience patterns, capability graphs, sandbox evaluation and guarded promotion.
- **Generation 10: Self-Architecture Optimization** continuously observes operational and architectural evidence, proposes structural improvements, evaluates them safely, and promotes only verified and reversible changes through sovereign release gates.
- Generation 10 never grants AI direct sovereign authority over production architecture, identity, permissions, secrets, destructive data operations, paid commitments, DNS or constitutional policy.
- Future generations begin at **Generation 11** but are deliberately unnamed until evidence demonstrates a materially new maturity level. EKODI has no predetermined terminal generation.
- Generation advancement is evidence-driven, not date-driven. A new generation requires stable prior-generation contracts, measurable user or mission value, security and authorization integrity, observability evidence, safe functional evaluation, rollback/degraded-operation proof, sustainable cost and capacity, and a verified architectural need.
- Generation skipping is forbidden. A future label may not be used to bypass incomplete identity, authorization, security, observability, cost, rollback or governance foundations.
- Current operations remain **S0 Seed** unless independent scale evidence justifies S1-S3 promotion. Architectural generation and infrastructure scale tier are separate decisions.
- New capability development follows **reuse before creation**. New independent deployment follows **shared before dedicated**. New provider adoption follows **adapter/gateway before lock-in**.
- Existing independent deployment boundaries remain a convergence baseline and do not create precedent for speculative fragmentation.
- The canonical operating-context target remains **Person + Workspace + Membership + Capability**, with authority resolved through **Person + Workspace + Role + Capability**.
- Future-generation promotion requires an explicit C2/C3 constitutional amendment, EKODI Platform Super Administrator confirmation, repository validation, guarded merge, and production verification whenever runtime behavior changes.
- Machine-readable generation definitions, scale tiers, forward-evolution gates and boundary rules are maintained in `governance/architecture/ekodi-evolution-model.json` and enforced by repository validators.

## 14. Stewardship Succession Constitution (v1.28.0, 청지기 승계)
- The Preamble says the steward may change while the promise continues. This section states how. It binds the EKODI Platform Super Administrator role only; it does not transfer property, business registration, bank accounts, domains or contracts, which follow the law and their own documents.
- **Three emergency stewards (비상 청지기):** the Super Administrator designates three trusted people in writing and may change them at any time. At least one is not a family member of the Super Administrator. Their names and contacts are kept in a private record, never in this repository, a public page or an AI conversation.
- **Temporary absence:** the Super Administrator names one of the three as deputy. The deputy acts when the Super Administrator asks, or when two of the three confirm in writing that the Super Administrator cannot act. The deputy only keeps services safe and running, and may not amend this constitution, expand permissions, make new financial commitments, delete data or close a service. The deputy period is at most 90 days and may be renewed only by two of the three in writing. It ends as soon as the Super Administrator returns.
- **Permanent vacancy:** death, written resignation or lasting inability to serve. Succession starts only when at least two of the three confirm it in writing with supporting documents. No single person can start it or take the role alone.
- **Choosing the successor:** the three recommend one person. EKODI Church and EKODI Mission each confirm the person by their own procedure. If either does not confirm, the three recommend again. The successor accepts in writing the Preamble and its four pillars before receiving authority.
- **If fewer than two of the three can serve,** EKODI Church and EKODI Mission together fill the empty places first, and then the same steps apply.
- **While the role is vacant:** the deputy limits above apply, constitutional amendments stop, and people keep access to their own accounts and data.
- **AI is never a steward, deputy or successor.** It may not confirm an absence, start succession, choose a person or grant authority.
- Access is handed over through a sealed emergency method kept outside EKODI chat, code and AI memory. Every use, confirmation and handover is recorded, and shared credentials are replaced afterwards.
- This section grants no permission by itself. Until the three are designated and the handover method is prepared, its status is `designation_pending`; giving anyone system access remains a separate permission change that needs explicit approval.
- Machine-readable authority: `governance/constitution/constitution.json` -> `stewardshipSuccessionPolicy`.

## 15. Personal Data Breach Response Constitution (v1.28.0, 개인정보 유출 대응)
- A breach means loss, theft, leakage, forgery, alteration or damage of personal data. **People are told the truth, quickly and in plain words.** A breach is never hidden, minimized or delayed to protect reputation.
- **Clock:** the time EKODI first knew of a breach, or of a possible breach, is recorded at once. Notice to affected people, and the report to the authority where the law requires it, are made without delay and within 72 hours, unless the law allows or requires otherwise.
- **Possible breach:** where the law requires notice at the stage of possibility, people are told without waiting for certainty. They are told again once a breach is confirmed or ruled out.
- **Order of work:** contain, preserve evidence, find who and what is affected, notify and report, restore, prevent recurrence. Containment and preparing the notice proceed together.
- **The notice states** which items were affected, when and how, what the person can do now, what EKODI is doing, their rights and how to use them, and a contact answered by a person.
- **Responsibility:** the privacy officer named in the privacy policy leads. Each independent operator is responsible for its own members' data; EKODI informs that operator without delay when a shared system is involved, and does not use the separation of operators as a reason for silence.
- AI may detect, contain within already delegated limits and draft. A person decides whether a breach occurred, whether to notify and what is said. AI may not decide that no notice is needed.
- Every case is recorded, including cases judged not to need notice and the reason. The procedure is rehearsed at least once a year. Until a written procedure is adopted its status is `procedure_pending`.
- If the law is stricter than this section, the law prevails.
- Machine-readable authority: `governance/constitution/constitution.json` -> `personalDataBreachPolicy`.

## 16. Protection of Children and Youth Constitution (v1.28.0, 아동·청소년 보호)
- A child's safety and dignity come before convenience, growth and revenue.
- **Under 14:** EKODI does not collect a child's personal data on the basis of consent without the consent of a legal guardian, verified in a way the law accepts. Where no such procedure exists, sign-up stays closed. Only the minimum guardian contact needed to ask for consent may be requested from the child.
- Guests of any age may still read public pages. Age is asked only where it is needed.
- **Photos, video and names** of a child under 14 that can identify the child are published only with the guardian's consent, and are taken down promptly when the guardian or the child asks.
- Words for children are written so that a child can understand them. A guardian can view, correct, delete and withdraw as easily as consent was given.
- **Youth aged 14 to 18:** the most private setting is the default, and only necessary data is requested.
- Data of anyone known to be under 19 is not used for targeted advertising, sold, or used to profile the person for marketing. Adult-only services keep their own adult verification.
- When EKODI learns that a child's data was collected without valid consent, it stops using the data and deletes it, except what the law requires it to keep.
- If the law is stricter than this section, the law prevails.
- Machine-readable authority: `governance/constitution/constitution.json` -> `childYouthProtectionPolicy`.

## 17. Appeal and Human Review Constitution (v1.28.0, 이의 제기)
- Anyone affected by a decision of EKODI, a site operator or AI may ask why it was made and ask for it to be reviewed. This includes account limits, removed content, refused applications and membership grades.
- **A person reviews every appeal.** AI may organize the material but may not make the final decision. Where possible the reviewer is not the person who made the first decision.
- An appeal needs no fee and no login. Only the information needed to answer is requested. No one is treated worse for appealing.
- The result and its reason are given in plain words within 30 days. If more time is truly needed, the person is told why and by when.
- When a fully automated decision seriously affects a person's rights or duties, the person may refuse it, ask for an explanation or ask for a human decision, as the law provides.
- Each site answers for its own decisions. Where a site has no channel of its own, the contact in the EKODI privacy policy receives the appeal and passes it on. Urgent safety measures may stay in place during review.
- A person may use outside bodies, such as personal data dispute mediation, at any time. An internal appeal is never a precondition.
- Appeals about the Super Administrator's own decision are recorded with the result and reviewed together with one of the emergency stewards in Section 14 once they are designated.
- Machine-readable authority: `governance/constitution/constitution.json` -> `appealHumanReviewPolicy`.

## EKODI Church unified Git source and independent deployment — v1.27.7 (2026-11-03)

- **C2 owner-approved source consolidation:** The one EKODI-owned Church implementation source becomes `topmaster-joseph/ekodi-platform/sites/ekodi-church`. The independently guarded deployment and rollback unit remains the **existing** Cloudflare Pages project `ekodi-church` under `.github/workflows/deploy-ekodi-church-homepage.yml`. One Git repository does not combine Church, Mission, membership, finance or pastoral authorization realms.
- **C3 production switchover is separately gated:** Approval of the intended topology and a merged code change do not make a production cutover. Legacy repository `topmaster-joseph/ekodi-church` remains the live release source (v1) until explicit source-switch flag, an official orchestrator release receipt, exact protected `main` SHA and content hash, staging/browser guest/member/admin/live and PC/mobile role tests, and an independent rollback rehearsal all pass. Confirm the real v2 release marker and live service before declaring transition.
- **Keep outstanding Church PR work:** Reconcile currently open upstream Church work and its original-to-normalized blob SHA provenance before replacing its release owner. No agent may merge a failed PR or erase Church changes merely to expedite repo deletion.
- **Legacy repository deletion is separately authorized and post-cutover only:** Require a complete independently restorable offsite Git archive, no live legacy deployment tokens/webhooks/triggers, tenant finance/privacy isolation, rollback and latest production canaries, plus a repository-specific irreversible owner deletion decision. Do not delete repositories or production provider resources from a constitutional amendment alone.
- This amendment does not relax any of the 21 Supreme Attributes, central `ekodi.kr/auth` return continuity, existing Shell, site-specific access controls, or rights of customer-owned repositories. See `governance/amendments/2026-11-03-church-source-independent-release-v1.27.7.json` and `SOURCE-REPO-RETIREMENT-001`.
