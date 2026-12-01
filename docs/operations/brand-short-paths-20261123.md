# EKODI native-brand short-path consolidation — 2026-11-23

## Owner decision
Use the short, unique **public** path after `https://ekodi.kr` for EKODI-owned brands. Keep official names (e.g. 에코디선교회 / EKODI Mission) and separate persistent tenant keys, Auth site identifiers, workspace slugs, API identifiers, database storage keys, merchant account boundaries and telemetry dimensions.

| Public brand | Current legacy public root | Owner-approved short public root | Cutover gate |
| --- | --- | --- | --- |
| EKODI Mission | `/ekodimission` | `/mission` | Mission / Shared Site two-Worker release, auth/board/apply/live/media/e2e probes |
| EKODI Church | `/ekodichurch` | `/church` | Church Pages and Shared Site route ownership; member, board, pastor admin, worship, LIVE |
| EKODI Biz | `/ekodibiz` | `/biz` | Checkout, refunds, agency API, trade, marketing, sensitive admin |
| EKODI Lab | `/ekodilab` | `/lab` | Pages origin, worker projection, lab admin, SEO |
| EKODI Mall | `/ekodimall` | `/mall` | Existing `/mall` -> `/ekodimall` redirect removal; seller/admin/payment/settlement |

Already concise roots `/edu`, `/publishing`, `/volunteer` are unchanged. Customer-owned brands and tenant routes such as `/cgma`, `/jadam`, `/pizzamaru`, `/yogurt` are not renamed.

## Implementation rules
1. **No external HTTP redirects** (301/302/307/308) for the new short path. Route natively inside the service binding or owning Worker, preserving methods and bodies. The legacy path is transitional only until its links, QR codes, bookmarks, OAuth callbacks, search visibility, queue/webhook producers and user-facing navigation are migrated and proven.
2. Mission: `/mission/**` resolves inside SPACE via the existing authoritative `ekodimission` tenant contract. Browser-facing HTML/JS/CSS/SVG references and canonical URLs use `/mission`; do not mutate the `ekodimission` workspace key.
3. Keep read and write ownership at the original Worker. Never bypass authorizer, CSRF, origin, role or payment checks via short-path routing. Do not copy private data between services.
4. Production cutover requires CI, staging native deep-link E2E, Cloudflare rule ownership, `/mission` 200 no redirect, all subpages and linked assets, public/manager access, activity application POST, collaboration, share tokens, media uploads, footer statistics, and LIVE.
5. Advance each remaining root in its own guarded owner-specific release; do not substitute a broad global string-replacement or a catchall redirect. Block full-completion status until all five roots and external links are tested.

## Operational caveats
The Shared Site `assets.run_worker_first` list contains 100 rules. Preserve the existing Church legacy routing during the Church migration. Mission has its own `ekodi.kr/mission*` custom route, dispatched in Shared Site before static asset fallback; do not add a 101st Worker-first rule. Confirm Cloudflare route ownership and staging response behavior before release.

GitHub change/PR is **not** proof of deployment. Inspect protected checks, promotion run, service-worker release SHA and real production public/request probes before asserting completion.


## 2026-11-29 — phased no-redirect dual-mount pilot (PR protected)

**Continuity contract**: the old address remains a directly rendered site, not a redirect or a disabled placeholder. Its real Pages, SPACE, Biz and Mall owners, admin roles, form/API methods, cookies, identity keys, data stores, OAuth return routes and accounting remain unchanged until each service passes an independent migration gate. Do not auto-retire legacy paths after a pilot passes.

| Short root | Phase 1 scope | Legacy owner | Gate to advance |
| --- | --- | --- | --- |
| `/mission` | Native production on SPACE; old `/ekodimission` remains | SPACE / ekodimission | POST persistence, role checks, LIVE and return_to regression |
| `/church` | **GET/HEAD homepage pilot only** via trusted Church Pages origin; relative assets and navigation continue under `/ekodichurch`; noindex | Church Pages | Dedicated Church Pages route owner, deep links, member/worship/admin/calendar/LIVE and required login validation |
| `/biz` | **GET/HEAD homepage pilot only** via the existing EKODIBIZ service binding; preserve original canonical and outbound links, noindex | EKODIBIZ | Checkout, refunds, tax/accounting, trade/agency and OAuth return E2E |
| `/lab` | **GET/HEAD homepage pilot only** via the existing Lab Pages origin; relative assets and navigation continue under `/ekodilab`; noindex | Lab Pages | Dedicated Lab Pages native child routes, admin and content/SEO acceptance |
| `/mall` | **GET/HEAD homepage pilot only** via the existing Mall Pages origin; preserve relative assets, product navigation and all checkout links at `/ekodimall`; noindex | Mall Pages | Native product/checkout, JSON-LD, order/refund, seller/admin/API/cookies E2E before removing legacy nested 308s |

**Anti-tenant leakage:** `church` and `biz` are now reserved platform roots, not customer workspace slugs. If the owning Pages site redirects, is unreachable, returns wrong branding or non-HTML, a short-path pilot fails closed instead of rendering an unrelated merchant. Probes must independently verify that `/church` and `/biz` no longer show YOGURT PURPLE. Existing customer routes `/yogurt`, `/pizzamaru` and `/cgma` must remain unchanged.

**Security during pilot:** public GET/HEAD only on short-root Pages proxy; do not forward user cookies or authorization to the Pages origin. No short-path proxying of API, admin, login callbacks, checkout, POST or other state-changing requests. The website has no forced redirects from the pilot root. Keep the old-root canonical, noindex new-root homepage until all descendant pages and privileged flows work directly. Never expose Pages origin as a public canonical web URL.

**Promotion:** source changes require protected Orchestrator PR, conflict guard, main SHA receipt, staged test and guarded production promotion. Completion means both old and new homepage open natively, a browser loads relative CSS/JS, auth return_to preserves its original deep link, there is no cross-tenant content, and baseline payment/Church/Lab services continue working. If any gate fails, keep the legacy production owner and roll back only the pilot route; don't disable legacy links. Service-specific branch/PR required for subsequent full conversion.

## 2026-11-29 verification and continuity checklist

Before the first public switch, verify the protected original owner on both paths. The new short home must return HTTP 200 directly, expose the intended EKODI brand (never a merchant storefront), and load CSS/JS from the still-working original path. The existing Church, Biz, Lab, Mall and Mission sites must continue to serve their original deep links, admin flows and data without a redirect. The owner-approved staged root pilot is **not** authorization to expose short-path checkout, authenticated forms, or payment APIs. A failed short-root proof blocks only the pilot; no legacy shutdown or automatic source-domain fallback is permitted.


## Phase 2 — Church public notices and calendar, 2026-11-30

The first Church short homepage is working without an HTTP redirect, and the original Church Pages site remains the authoritative owner. Allow only two additional proven public HTML routes in this phase: `/church/notices/` and `/church/schedule/`. Serve their existing Pages origin views directly via the Shared Site, but keep the actual board read/write APIs, generated CSS/JS, member dashboard, authentication callbacks and calendar data under `/ekodichurch`. The short Church homepage may link to these two explicitly approved public pages. Preserve the old public pages and all their existing external links unchanged.

Each new entry uses `GET/HEAD`, exact path matching, origin identity marker verification, no redirect, `no-store`, and `noindex` until complete E2E. Any origin mismatch, unexpected redirect or failed fetch must **fail closed**. Do not enable the new `/church/devotion`, `/church/my`, `/church/admin`, worship/streaming or board-write paths; their time-dependent login and permission workflows require separate tests.

Acceptance: current `/ekodichurch/`, `/ekodichurch/notices/` and `/ekodichurch/schedule/` must remain fully functional, as must all other brands and customer workspaces. Direct `/church/notices/` and `/church/schedule/` must respond without 30x, visibly show the correct Church brand, load actual CSS/JS and read the same Church board/calendar sources. Confirm the new Church homepage public links, and reject any cross-tenant storefront fallback. Guarded Orchestrator CI, staging, production deploy, and real external browser verification are mandatory.
