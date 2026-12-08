# PipeSpec DB — SVG and specification workspace correction
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Correct dimension-to-geometry associations and expose all source-backed component data without drawing obstruction |
| Source task | Owner screenshots 1–5, 8 Dec 2026 |
| PR number | Pending |
| Branch | fix/pipespec-svg-spec-dock |
| Base commit | 36b565f4108424652d7f751683d4716f7578ed3d (PR 15; screenshot catalog matches 10,741 indexed rows) |
| Current HEAD | 36b565f4108424652d7f751683d4716f7578ed3d at initialization |
| PR status | Not created |
| Current stage | Stage 1 |
| Last completed stage | Initial source inspection |
| Engineering status | RCA recorded |
| Validation status | Source inspection only |
| Current blocker | None for implementation; Windows browser unavailable in this session |
| Exact next action | Implement shared spec model, reserved HUD space, divider, verified geometry bindings |
### Handover in 60 seconds
PR15 is the relevant baseline; main lacks expanded gasket/line blank catalog. The screenshot shows swapped Blnu1 CTC and thickness, OD/ID slot issue, missing source-backed properties, fixed split and overlay collision. Do not assume DB values missing just because a drawing omits them. Preserve PR15 data and solver modules. Highest risk: physical label-to-geometry mapping. Next: correct against actual SVG line coordinates, then run corpus and real browser tests.
## 1. Mission and engineering intent
Display traceable physical dimensions and identification for nine catalog families, avoid incorrect interpretation during piping design, preserve source units and explicit unavailable values. No changes to solver or database numbers. No fabricated dimensions or fallback geometry. Keep native original drawings and existing navigation.
## 2. Mission status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| RCA | P0 | ACCEPTED | 1 | Source inspection, screenshot/catalog reconciliation |
| Shared fact display | P0 | IN_PROGRESS | 1 | dimensionDisplay, valveCanvasPolicy, diagnostics |
| Blnu1 slot correction | P0 | IN_PROGRESS | 1 | source SVG coordinates |
| Gflt1 missing thickness distinction | P0 | ACCEPTED | 1 | normalized GASKET FLAT_RING NPS 1/2 CL150 RF |
| Resizable split and HUD | P1 | IN_PROGRESS | 1 | index.html and CSS, auto-fit |
| All-family corpus/browser tests | P0 | NOT_STARTED | 1 | tests to add |
## 3. Engineering item register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | Defect | P0 | ACCEPTED | Blnu1 CTC and thickness anchors reversed; inner/outer arrows mislabeled | Yes |
| ISS-002 | Defect | P0 | ACCEPTED | Gflt1 thickness null is reported as unmapped; OD/ID now bound correctly on PR15 | Yes |
| ISS-003 | Defect | P1 | ACCEPTED | No draggable split | Yes |
| ISS-004 | Defect | P0 | ACCEPTED | Valve dock deliberately filters F2F/BW/C-E | Yes |
| ISS-005 | Defect | P1 | ACCEPTED | Identity not in dock/HUD | Yes |
| ISS-006 | Defect | P1 | ACCEPTED | HUD oversized, absolute | Yes |
| ISS-007 | Defect | P1 | ACCEPTED | Fit uses entire canvas, not drawing host; saved pan can overlap HUD | Yes |
| ISS-008 | Defect | P1 | ACCEPTED | Fixed fact allowlist and HUD cap hide data | Yes |
| RISK-001 | Risk | P0 | ACCEPTED | Main has drift; PR15 is stacked base, not merge-ready | Yes |
| DEC-001 | Decision | P0 | ACCEPTED | Separate drawing annotation from complete data display; no physical arrow without supported binding | Yes |
| DEBT-001 | Debt | P1 | DEFERRED | Support records are project defaults not approved vendor dimensions; show provenance without adding defaults | Yes |
### Initial evidence
- Blnu1 actual center dimension arrow at y=10100 between x=9510 and 13010; right-hand plate thickness arrows near x=15254; OD arrow x=8175..10844, inner arrow x=8662..10357. Current binding swaps top and right and labels inner value at outer top arrow.
- Gflt1 SVG ID dimension y=17431, OD y=18433; PR15 native anchors correct. NPS 1/2 CL150 RF dimensions OD 48 mm, ID 21 mm, thickness null, weight 0.005 kg.
- Nine runtime families from PR15 index: PIPE 489, VALVE 723, FLANGE 898, FITTING 4384, GASKET 675, LINE_BLANK 222, SUPPORT 2, REDUCER 3208, OLET 140. Counts are index claims, not an executed browser census.
- Pipe weight with water, valve body width/lug dimensions, flange ring number/UNC bolt, line blank web thickness and support dimensionValues not reliably surfaced by existing fixed fact extraction; reducer dual NPS not shown by dock.
- App capture-phase guard suppresses events before HUD controls, including delegated copying. Existing valve mutation observer strips fallback callouts; retain native F2F policy unless geometry verified.
- Validation planned: three critical (correct geometric association against actual SVG, no lost source facts across catalog, no HUD collision even under pan/zoom); two general (divider resize persistence, mobile layout and copy usability). Actual tests pending.
