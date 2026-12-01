# Homepage design library

EKODI task #10705. Owner's latest request is 500 common modules and about 500 modules per field, adaptive changes while composing, and clear subscription differentiation.

The versioned implementation defines 500 renderable common modules (10 semantic roles × 50 authored spatial profiles) and 500 field compositions for each of 11 fields (50 spatial profiles × 10 field-specific narrative/order definitions), totaling 6,000 definitions. This is a parametric modular design grammar, not 6,000 independently hand-authored layouts or unique photographs. Counts exclude palette-only variations. Tests cover stable IDs, unique spatial/narrative signatures and all 500 common renderers. The library browser paginates; it does not load 6,000 full pages into one document.

Fields: personal, franchise, independent brand/store, food, construction/interior, service/education, agriculture/fisheries, church/nonprofit, institution/school, association/organization, event/project. Existing audience IDs are retained.

Native surfaces:
- `/homepage/designs` offers field compositions and `/homepage/designs?library=common` offers common modules.
- `/homepage?design=food-001&plan=S1` records the preference in existing intake options.
- `/homepage#mine` supplies owner-only design controls alongside existing content editing. No new administrator menu.
- Existing `hp-xxxxxxxx` published sites use the shared renderer and stable per-slug artwork. Real uploaded images take priority. No stock hotlinks or invented proof/testimonials.

| Plan | Field selection | Common selection | Customization |
|---|---:|---:|---|
| S1 | 50 curated | 50 as automatic foundations | Adaptive title/body layout and imagery |
| S2 | 500 | 200 | Per-section common choices in eligible roles, color/font presets |
| S3 | 500 | 500 | Section composition/order and density presets |
| S4 | 500 | 500 | Image ratio, alignment and corner tuning |

Published data is rendered without inventing empty business sections. Long headings change size/text share; long copy switches unsuitable spatial profiles; missing images use per-site abstract graphic artwork. Mobile layout collapses to one content column. Motion reduction and text escaping apply. Availability of a higher-tier design never changes the stored subscription or proves a payment.

Persistence is additive `homepage_sites.design`, previous preferences and optimistic revision. New read projection returns only design metadata when public or owner-authorized. Save reads the actual stored plan and existing `homepage_can_manage` policy; client plan is ignored, unauthenticated/cross-owner requests fail, invalid module roles/tier changes fail, stale revision conflicts, and one-step restore preserves content/publication/plan. Initial preferences are taken from the existing request options. Existing sites remain available with deterministic fallback if the new projection is temporarily unavailable.

The existing guarded Space workflow applies only this named migration in DEV, proves functions exist, then applies it in PROD and proves existence. No direct production DB change from a development workspace. JS tests and 15 transactional pgTAP assertions cover counts, renderers, entitlements, original content preservation, escaping, public/private projection, owner checks, version conflicts and restore. Production rollout requires both Shared Site Core (library/intake/owner UI) and Space (site rendering/schema), then EKODI native desktop/mobile verification.

Rollback is reverting renderer/UI code through the guarded release. New columns can remain unused; no customer content or database records need deletion. The previous-design action reverses a customer's individual design selection.
