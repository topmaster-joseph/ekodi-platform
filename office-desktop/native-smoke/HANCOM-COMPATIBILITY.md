# Native compatibility verification, 2026-12-01

Actual Windows Node/WASM @rhwp/core 0.9.1 and installed Hancom HWPFrame.HwpObject COM were used with synthetic files only. No registry/security settings were changed; no physical print, real customer files, or production services were touched.

- Native-created synthetic HWP (3584 B): own-engine reopen PASS; Hancom Open with auto and explicit HWP format both returned false.
- Existing repository HWPX template edited with rhwp (7574 B): Hancom Open PASS; expected synthetic text present, one page.
- Hancom saved that synthetic HWPX as HWP (16384 B), then rhwp opened, rendered, inserted text and exported HWP (13824 B). Hancom reopened both original and edited HWP, one page each, expected edit present only in edited file.
- New template-based HWPX helper (create-template-hwpx.mjs): validates exact reviewed fixture Git blob, accepts bounded text, exports and reopens using real engine, verifies input text and renders. Exact template-smoke.mjs executed on Windows: PASS (7621 B, one page, input unchanged). Hancom reopened that output; both English marker and Korean text matched, one page.
- Empty native HWPX direct export still fails charPrIDRef [0]. Preserve existing smoke.mjs failure, do not mark it green. New template helper is a separate creation path and MUST NOT be used as a replacement for imported originals.
- All cases use only synthetic one-page fixtures. Page count and text match do not prove layout, table/image/signature preservation or pixel-level fidelity. Real multi-page and table fixture comparison, independent Hancom reference raster/print, safe desktop editing and installer remain required. Native-created HWP and empty native-created HWPX remain blocked from shipping.

Run from native-smoke after npm ci --ignore-scripts --no-audit --no-fund:
node template-smoke.mjs [new-nonexisting-output.hwpx]
Optional output uses exclusive creation; no overwrites. For independent Hancom testing, open only the synthetic output with normal security policy (do not bypass prompts), verify text and page count, and close without editing the input.
