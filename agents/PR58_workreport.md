# 3D Iso Draw — draft PR 58 engineering work report

- Owner assignment: P0–P7; no merge, deployment or solver-default change.
- Base: `1e2c7063c445b6e4d9551a4b8bf89a9cd646f04b`; branch `feat/iso-draw-p0-p7`.
- Master Index: https://docs.google.com/spreadsheets/d/1bOvI4ePx7P_4yBbsH6y482hrM2IVo8BXAcRxlopXEl0/edit#gid=251218
- Owner confirmed Basic Coding Hygiene. No timed Owner Input observed.

## Status — implementation checkpoint, not P0–P7 closure

| Phase | Actual engineering scope | Status |
|---|---|---|
| P0 | Historical and live baseline replay, original fixture exact | Partial; browser unavailable |
| P1 | Source identity, line refs, support host constraint, property and append exchange, loss receipt | Partial; physical topology edits and cross-app reopens pending |
| P2 | Actual workbench controls, units, focus, 44px targets | Partial; responsive evidence pending |
| P3 | Gesture cancellation, pinch anchored zoom, selection/pointer lifetime | Partial; real gesture replay pending |
| P4 | Catalogue/import request ownership, no invented spring stiffness | Partial; row provenance, rack and support edit matrix pending |
| P5 | Isolated per-state worker, freshness identity, cancellation, stale overlay, result export | Partial; worker/browser race and settings coverage pending |
| P6 | Cleanup, resize cancellation, bounded grid generation, existing history/recovery retained | Partial; performance scale, reload/recovery replay pending |
| P7 | H1–H6 direct isolated kernel analytical comparison | Partial; UI and matched field evidence pending |

## Reproduction at candidate tree

```sh
node --test tests/iso-draw-source-fidelity.test.mjs tests/pipetools-iso3d-uxml-roundtrip.test.mjs gates/pipetools-iso3d-draw.gate.test.js tests/pipetools-iso3d-draw.test.mjs tests/pipetools-iso3d-geometry-adoption.test.mjs
node scripts/iso-draw-analytical-benchmark.mjs
python scripts/iso-draw-independent-replay.py pipetools/data/samples/WT01_C2.uxml <reopen1.uxml> <reopen2.uxml>
```

22/22 tests; 7/7 scoped source falsifiers (not the seven full UI falsifiers); H1–H6 36/36 runs, 106/106 scalar checks at <=1% and explicit absolute zero tolerances; all 36 global wrench checks. Source totals 36 physical components, 69 anchors, 55 ports, 32 segments, 11 supports, 3 lines (27/6/3), 40 editor nodes and 39 editor spans. Independent Python XML decode compared 11 record sections at both reopened cycles. Spring with unknown stiffness is retained as source but not applied; warning. No invented code allowable/ratio in Iso overlay.

Browser Playwright execution attempted; local browser binary absent; no claimed device, visual or UI journey passes. Field references and reserved holdouts not supplied; no 85–90% field agreement claim. Source reconstruction for non-qualified edits emits a warning and regenerates geometry; this is not a full-fidelity structural-edit solution. Source-backed uniform edits are limited to implemented process fields, and append path to supported units/straight spans. Existing solver computation not changed. UI is wired in production modules, not an auxiliary demo; actual browser behavior remains unverified.

## Next five batches
1. Physical topology edit identity and host custody: 24 edits, 2 cycles each, 3 external readers.
2. Responsive and gesture proof: 120 journeys, 2 physical phones when available, 5 critical + 2 general planned falsifiers.
3. Catalogue/rack/recovery: 20 selections, 12 race sequences, 10 reopen/recovery sequences.
4. Worker result & performance: 20 stale/cancel races, 30 timing pairs per applicable size, 100/1k/5k/10k spans.
5. Matched external numerical evidence: 12 reference models, 4 reserved, 100 comparisons per output family.

Priority rationale: recover and preserve physical identity before more feature breadth; browser proof before visual refinement; external comparisons only after input and result-definition match. No merge without explicit owner authorization.
