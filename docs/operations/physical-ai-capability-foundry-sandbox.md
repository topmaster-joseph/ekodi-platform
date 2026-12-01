# EKODI Capability Foundry — Physical AI synthetic safety trial v0.1

Authorized original EKODI Orchestrator task: `orch_ca0ccbc9-c315-4e19-85bd-1d8fd60ab772`. Source: `ekodi-physical-ai-simulation.js`, tests: `test/ekodi-physical-ai-simulation.test.mjs`. The internal Foundry registry declares `physical-ai.synthetic-safety-trial` as `module_candidate` under `safety_verification` — **not ready for reuse**, service creation or device connection. No new public service/domain is introduced.

## Scope and safety

- Synthetic in-memory grid, deterministic motion only. Rehearses boundaries, obstacles, a limited motion budget, and a one-way emergency-stop latch. The latch is a **software simulator behavior**, not a real emergency stop.
- Requires `context.surface=sandbox`, a `sandbox_...` workspace, `sandbox-executor` role, `simulationOnly=true` and `synthetic_robot` with `hardwareConnected=false`. Rejects hardware adapters/endpoints, arbitrary motion types and invalid commands. All steps are validated before a simulated move.
- Never calls ROS 2, Open-RMF, vendors, a physical motor, a browser, network, APIs or a DB. No credentials, device lease or model-provider API are required. All results explicitly state `deviceActuated:false`, `hardwareCommandsSent:0`, `productionMutationPerformed:false`, `promotionAuthorized:false`, and `physicalEmergencyStopVerified:false`.
- Numerical grid simulation does not establish real-world motion safety, speed limits, perception robustness, human proximity safety, collision avoidance, regulatory compliance or hardware E-stop. Live physical AI requires a separate human approval and hardware-safety engineering plan, physical E-stop/lockout independent of AI, local failsafe and authenticated workspace/device authority.

## Acceptance

Tests cover synthetic success, tenant isolation, refusal of connected hardware/vendor endpoints, diagonal/remote instruction rejection, obstacle/boundary stop, latched emergency stop, validation before movement, invalid scenes, step budget, no hardware safety claims and zero paid provider usage. Run `node --test test/ekodi-physical-ai-simulation.test.mjs` in protected CI. Additional module registration test ensures candidate-only visibility.

For live device integration, create a separately authorized narrow capability adapter under existing Foundry with an independent accredited/competent hardware review, explicit person/workspace/device permission, safety verification and guarded deployment. **Do not turn simulator code into motor-control code by flipping a flag.**
