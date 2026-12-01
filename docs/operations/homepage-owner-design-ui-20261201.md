# Homepage owner UI verification and default parity

Task #10713 continues the deployed design library (#10705). Production public desktop/mobile proof and transactional SQL contracts already exist; this slice verifies the real owner editor behavior without writing customer records.

A concrete default mismatch was found for the inert test slug: the renderer selected serif and contact/gallery/events/news ordering, while the editor offered sans and gallery/contact/events/news. Saving without deliberate changes could change appearance. The renderer and editor now share canonical section-order and default-style helpers. Non-editable section positions are retained when ordering visible sections. Module IDs, catalogue counts, plan entitlement enforcement, pricing, schema, authorization and publication stay the same.

`Verify Homepage Owner Design UI` uses EKODI-owned isolated Chromium:
- PR mode serves the repository HTML inside an intercepted context and blocks all live network traffic.
- Main mode loads the real deployed homepage assets. It waits for an explicit expected owner-editor version, so old assets cannot produce a pass for the new code.
- Sessions and exact homepage RPCs are inert browser-only fixtures. All unknown provider reads and writes are blocked, and fixture tokens cannot be forwarded. This is not real account authentication or production persistence proof.
- Four plans exercise renderer/editor default parity, no-op save, field/index/style choice, reloading saved state, one-step restore, revision-conflict error, entitlement controls and horizontal overflow at 360/390/768/1366px.
- Reports explicitly record asset source, `realAccountAuthentication:false`, `fixtureRpcOnly:true` and `liveCustomerWrites:0`. Screenshots show labeled fixture data only.

Real server authorization, actual stored-plan enforcement, optimistic conflicts and restore remain separately verified by the existing transactional pgTAP contracts. Browser fixture evidence must not be presented as a real subscriber login, actual database write, payment or new application.

The standalone workflow supports protected-main owner-source changes and manual dispatch. GitHub-token merges may not emit a push run, and workflow-run chaining is not a reliable release dependency. Task #10731 therefore also invokes the same verifier as the final production-only step of the existing reusable Admin UI verification job inside the guarded Core release DAG. Existing predecessors must succeed, quota failures stop the sequence, and the final release receipt includes failure through that job. The verifier waits up to ten minutes for its exact deployed version; it makes no live customer writes. Its labeled report and screenshots are retained with the release evidence. Desktop/mobile source and server tests remain required. Rollback is reverting the owner-default/helper changes through the guarded release; no records or schema need deletion.
