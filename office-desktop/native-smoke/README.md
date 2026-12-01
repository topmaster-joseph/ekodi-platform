# Isolated native-engine compatibility smoke

This is a local developer test, not an installed EKODI Office application. The pinned MIT package @rhwp/core 0.9.1 and its npm integrity are in this directory's lockfile. Review all included third-party notices and dependency provenance before redistribution. Do not ship the WASM or change file associations based on this test.

From this directory, run `npm ci --ignore-scripts --no-audit --no-fund` and `npm run smoke`. No customer file is read; the test uses only the repository's pinned Skeleton.hwpx and synthetic ASCII text. The smoke prints JSON and fails the process when any case fails. It uses the actual rendering adapter and checks HWP/HWPX reopen and text roundtrip. It does not mount SVG into any DOM, upload documents, write to a document, or compare Hancom print output.

## 2026-12-01 Windows evidence

On a connected authorized Windows PC (Node v24.19.0, npm 11.17.0), the installed package matched the lockfile integrity; actual WASM initialization succeeded. Exact smoke.mjs and native-fidelity.mjs copied from this branch were executed in an isolated temporary directory:
- HWP create/edit/reopen: pass, one page, 3584 bytes.
- Existing repository HWPX template/edit/reopen: pass, one page, 7576 bytes.
- Empty document native HWPX export: fail, unregistered charPrIDRef [0].
- Smoke exit 1, deliberately preserved. Do not bypass the failed case or claim full fidelity.

Use the existing verified template path for future new HWPX design only after separate approval and compatibility tests; do not substitute it for any imported original. Hancom COM registration and HANBatang/HANDotum font files were detected by read-only checks, not actual Hancom reopening or print comparison. Next release gates: reproduce blank export defect and fix upstream or implement a reviewed template-based creation path; independently compare genuine HWP/HWPX original/edited documents with matching fonts in Hancom; audit package licenses/security; isolated desktop integration and signed installer; protected EKODI release and actual production verification. Never submit sensitive real documents to CI or external services.
