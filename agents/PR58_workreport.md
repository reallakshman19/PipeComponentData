# 3D Iso Draw — draft PR 58 engineering work report

- Owner assignment: P0–P7; no merge, deployment or solver-default change.
- Base: `1e2c7063c445b6e4d9551a4b8bf89a9cd646f04b`; branch `feat/iso-draw-p0-p7`.
- Master Index: https://docs.google.com/spreadsheets/d/1bOvI4ePx7P_4yBbsH6y482hrM2IVo8BXAcRxlopXEl0/edit#gid=251218
- Owner confirmed Basic Coding Hygiene. No timed Owner Input observed.

## Status — implementation checkpoint, not P0–P7 closure

| Phase | Actual engineering scope | Status |
|---|---|---|
| P0 | Historical and live baseline replay, original fixture exact, 105 static action attributes catalogued | Partial; browser unavailable |
| P1 | Source identity, line refs, support station custody, branch move, physical split, virtual support station, process and append exchange, loss receipt | Partial; complex fitting edits and cross-app reopens pending |
| P2 | Actual workbench controls, locked draw tray, unit draft, gesture preferences, focus, 44px targets | Partial; responsive evidence pending |
| P3 | Gesture cancellation, pinch anchored zoom, selection/pointer lifetime, right orbit/middle pan, configurable thresholds, signed axis rejection | Partial; real gesture replay pending |
| P4 | Catalogue/import request ownership, source-checked support host and station, no invented spring stiffness, explicit support proposal | Partial; row provenance, rack and support edit matrix pending |
| P5 | Isolated per-state worker, freshness identity, cancellation, stale overlay, JSON/CSV receipts, native worker thread replay | Partial; browser race and all modes coverage pending |
| P6 | Cleanup, resize cancellation, bounded grid generation, screen-space index, existing history/recovery retained | Partial; performance scale, reload/recovery replay pending |
| P7 | H1–H6 direct isolated kernel analytical comparison | Partial; UI and matched field evidence pending |

## Reproduction at candidate tree

```sh
node --test tests/iso-draw-*.test.mjs tests/pipetools-iso3d-uxml-roundtrip.test.mjs gates/pipetools-iso3d-draw.gate.test.js tests/pipetools-iso3d-draw.test.mjs tests/pipetools-iso3d-geometry-adoption.test.mjs
node scripts/iso-draw-analytical-benchmark.mjs
node scripts/iso-draw-replay.mjs iso-draw-replay
python scripts/iso-draw-independent-replay.py pipetools/data/samples/WT01_C2.uxml iso-draw-replay/WT01-reopen-1.uxml iso-draw-replay/WT01-reopen-2.uxml
```

33/33 targeted tests; 36/36 existing rack/catalogue regression tests; 11/11 scoped source falsifiers (not the seven full UI falsifiers); H1–H6 36/36 runs, 106/106 scalar checks at <=1% and explicit absolute zero tolerances; all 36 global wrench checks. Source totals 36 physical components, 69 anchors, 55 ports, 32 segments, 11 supports, 3 lines (27/6/3), 40 editor nodes and 39 editor spans. Independent Python XML decode compared 11 record sections at both reopened cycles. Spring with unknown stiffness is retained as source but not applied; warning. Four source REST restraints are explicitly bilateral screening approximations; one additional guide gap is not applied. No reference WT01 numerical agreement asserted. Branch endpoint length 3170 mm, deliberate split 375.4+375.4 mm, virtual guide station 375.4 mm adds one support and no physical pipe. 700 projected positions in seven orientations, 1400 mouse/touch exact comparisons; 10 native-thread replacement cycles and independent two-state job test. Not browser proof. No invented code allowable/ratio in Iso overlay.

Browser Playwright execution attempted; local browser binary absent; no claimed device, visual or UI journey passes. Field references and reserved holdouts not supplied; no 85–90% field agreement claim. Source reconstruction for non-qualified edits emits a warning and regenerates geometry; this is not a full-fidelity structural-edit solution. Source-backed uniform edits are limited to implemented process fields, append and physical split to supported straight spans, virtual stations to supported source parents. Unsupported source geometry still exports with a loss receipt. The existing worker solver mechanics/defaults have not been changed. Existing solver computation not changed. UI is wired in production modules, not an auxiliary demo; actual browser behavior remains unverified.

## Next five batches
1. Physical topology edit identity and host custody: 24 edits, 2 cycles each, 3 external readers.
2. Responsive and gesture proof: 120 journeys, 2 physical phones when available, 5 critical + 2 general planned falsifiers.
3. Catalogue/rack/recovery: 20 selections, 12 race sequences, 10 reopen/recovery sequences.
4. Worker result & performance: 20 stale/cancel races, 30 timing pairs per applicable size, 100/1k/5k/10k spans.
5. Matched external numerical evidence: 12 reference models, 4 reserved, 100 comparisons per output family.

Priority rationale: recover and preserve physical identity before more feature breadth; browser proof before visual refinement; external comparisons only after input and result-definition match. No merge without explicit owner authorization.

## 2026-12-18 — slider/overlay adoption and rack identity continuation (draft)
Owner supplied `iso3d-slider-edit-and-wall-overlay-plan.md`; inspected the exact 77e0ead baseline. Adopted the proposal's main interaction and overlay changes, with engineering corrections: existing coordinate precision (0.0005 mm no-op, not 0.5 mm); explicitly absent pressure distinct from zero; Code Wall only for full valid supplied equation basis, not nominal thickness alone; separate peak arc stress and ratio with member provenance; no new solver defaults. View retains hidden mutation controls. Existing strict module limit retained.
- Integrated actual Add/Edit bottom range, independent draft, dynamic bounds and both anchors, preview before commit; manual Add stays on same selection; selection/model changes invalidate draft/jog; calm no-op does not mutate history; undo/redo banners; rack imported with an actual segment selection. Overlay thickness, OD+wall, missing P/S/factor/invalid basis, responsive multi-row swatches, Unset count; parent arc peak and separate exact submember receipts; preview label mobile sizing.
- Broader regression exposed inherited generated support station/host error and coincident independent rack lines collapsing on external-format reopen. Writer now uses actual incident member endpoint and existing directional restraint axis; explicit editor node IDs carried only for this writer's generated anchors. Reader uses identity, not cross-line coordinate matching, for these records. Original WT01 reader/fixture source untouched. Unknown/ambiguous support still warned rather than inferred. No attempt to reconstruct unsupported complex source-backed geometry.
- Cumulative 91 tests passed: all four iso gate files, Iso source/worker/pick/geometry and rack/catalogue tests, 10 new targeted tests including 5 critical +2 general scoped falsifiers. 24 actual WT01 free-end edit variants ×2 external-format reopens, 12 actual rack single/all exchanges (3 presets ×2 selections ×2 reopens); two rack models also 2 solve reopens with parity within 1e-4 mm/MPa. 36/36 H1-H6 runs, 106/106 comparisons and independent XML source replays rerun. Source oracle: independently derived parent length from coordinates, original unknown length not invented.
- Local Chromium executable missing and approved Playwright download rejected HTTP 403. No real local browser claims. Existing Windows D: workspace CI now includes an advisory two-viewport Chrome replay and screenshot/receipt artifact. CI result only after observed. No merge/deploy.
- Remaining: complex topology/fitting/source geometry preservation, 3 external readers, real device/UI gesture and isolation audits, DB provenance/modes/large field/reference models and independent assessment. The expanded checks do not close all P0–P7.

## Independent review response — subsequent candidate tree
Independent Stage 1 SHA256 9383d2a213343e7b948533dd31e1dde61617ad0981eff4298aca06980e2c154e, independently parsed source and cold hand controls; Stage 2 original candidate a24c523 identified connected resize stale arc centers and full source ID loss, fitting wall misuse, missing requested schedule fallback, clear-pressure loss, chord-based arc pick/deflection. Follow-up implemented in separate checkout while original review remained pinned. Rigid translation now quantizes one shared displacement, tracks world-space arc center. Source-backed geometry reconciliation uses actual editor nodes, explicit elbow route/previous/next design intersections, physical-component translations and support/host station/fraction, OLET centerline, known point attributes; nonqualified topology/metadata still warns on export. 24 real connected S1 edits across both anchor choices, 48 additional reopens preserve 36 component IDs, 69 anchors, 55 ports, 32 source segments, 11 supports and 40/39 editor topology, true 250 mm arc radii. Raw source support fraction intentionally updated after physical length edit, not silently retained. Cleared source process fields delete source spelling/aliases; pressure basis explicitly editable and saved, straight pipe wall calculation only for applicable geometry and no invented factors in spec drawer. Missing requested SCH80 row retains requested schedule, wall unknown with warning and no hidden wrong-schedule substitution; unknown wall explicitly serialized. Source import warnings surfaced in production UI. Actual mesh station results drive arc deformed visualization and projected polyline hit-test; no fake interior curve if actual station data absent. Code defaults not changed. No external field/source-model numerical accuracy claim.
- Scoped 7 independent-review-response tests plus cumulative suite (see exact evidence). Re-review original tree only by IR until follow-up exact tree disclosed.
- Browser local unavailable; Windows browser evidence pending. Existing unrelated catalogue audit failed on prior and prior updated candidate. P0–P7 remain partial; draft unmerged.

## Independent remedy re-audit and residual wall fidelity correction
IR delta candidate `4ce50f237ec5c3b1b90f7086dc7107f85966b550`, native report SHA256 `8bbfdd12c759f75f39c3ecd4e7232523c68f503e3f8cb3b680de155de3c0add1`: all five original decisive defects corrected; independent residual high-severity finding of 4/4 BM03 L6 elbows reopening with unsupported 8.18 mm while 7 straight pipes stayed unknown. Decoupled source-geometry fitting from catalogue selection: exact tangent geometry can be reconstructed when source wall is unknown, preserving explicit unavailable section, no fixed OD/wall fallback and visible import warning. User-selected catalogue fitting validation remains strict. Regression now tests all 11 members (7 pipes + 4 elbows), known SCH80 10.97 mm versus unavailable null, two external-format exchanges each; four arc centers/radii/sweeps maintained and wall utilization remains unassigned when unknown. All 98 cumulative tests passed; 36/36 H1–H6 runs and 106/106 scalar comparisons at prior tolerances. Separate IR spot check requested; browser and matching external engineering reference proof remain open. No solver default, deploy or merge change. No representation of full P0–P7 closure.
