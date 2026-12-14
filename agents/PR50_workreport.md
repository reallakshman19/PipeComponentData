# PipeSpec — consistent drawing typography and header-only weight

## 0. PR Mission Control
| Field | Current value |
|---|---|
| Mission | Equal dimension typography per drawing; weight only in title/specs, not dimension field |
| Source | Owner screenshot: WN NPS3 DN80 Class600 RF ASME B16.5, 10.5 kg |
| PR | 50 |
| Branch | fix/pipespec-uniform-dimension-typography |
| Base | 23682bc6847b0790b6a6cf4c15a4fbd9ca65ac89 |
| HEAD | 4f1db40495c977ac6dc565ffa2180642781a848d (implementation; see PR for report revision) |
| PR status | Draft OPEN |
| Current stage | 2 |
| Last completed stage | source RCA |
| Engineering status | IMPLEMENTED |
| Exact next action | Fresh packaged Chromium WN3 CL600 + full native matrix |

Handover in 60 seconds: native Auto individually grows labels; template anchors have different base sizes; Uniform independently fits and falls back. Weight template is populated separately from selected identity header. Preserve source geometry and DB, no merge without approval. Highest risk: common size limited by dense anchors; keep user-selectable Original and exact Read/Locate.

## 1. Mission and Engineering Intent
Present an internally consistent engineering drawing rather than giving dimensions arbitrary visual priority. Keep numeric values and original anchors/source CAD unaltered. Weight is a property, not a dimension. Do not remove DB weight or change source units. Source Original option stays available. No new application blocker or mock; use actual WN source and existing matrix.

## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Common typography | P0 | IMPLEMENTED | 2 | nativeDimensionLayout source |
| Header-only mass | P0 | IMPLEMENTED | 2 | Flan1 Weight anchor + selectedDrawingIdentity |
| Actual WN fixture | P0 | ACCEPTED | 1 | Flg600.csv row12 |
| Broad geometry regression | P0 | ACCEPTED | 1 | existing native matrix |

## 3. Engineering Item Register
| ID | Type | Severity/Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-79-01 | ISS | P0 | IMPLEMENTED | Per-label growth and source font fallback create inconsistent sizes | yes |
| ISS-79-02 | ISS | P0 | IMPLEMENTED | Weight duplicated in dimension field and header | yes |
| RISK-79-03 | RISK | P1 | INVESTIGATING | Densest anchor can limit shared size; preserve readable focus | yes |
| DEC-79-04 | DEC | P0 | ACCEPTED | Fit one size at a time; original source mode explicit; source geometry immutable | yes |

## Stage 2 — R79 implementation
Shared measured font em target for all source-backed dimensions/static native labels; common face and weight, geometry/anchors unchanged, original remains explicit. Measured whole-drawing safety against peer/static text, bounds and line clearance. No individual fallback sizes except explicit reported source-original fallback if no common size can be found. Spread copies inherit same effective font. Remove exact source weight slot text before native bounds/identity assembly; mark original mapping presentation identity and retain DB spec (no false SVG Locate). Actual WN3 Class600 RF Flg600.csv row12 verified 210,31.8,127,7,168.3,8,20,117,88.9,83,10.5kg. Four-width witness, five modes plus Original and repeat Auto; source facts, common font and geometry, header mass and export absence. Broad 1134 native matrix now checks same em/face/weight and no mass in dimension field rather than requiring independent Auto growth; collision/clipping/body tests unchanged. Three shared search unit tests. CI pending; no merge.

## R80 — first actual Chromium results and exact test corrections
Exact R79 head 76a8be6304e322d3c705683d369022cd6b62b5b8, workspace 49298291309/job 151683481938 completed failure only because two test assertions. 224/225 native tests: F02 still asserted removed source-code expression rather than the relocated shared per-label budget. Production equivalent .5/records.length preserved; named helper and 6 population sizes with positive/negative actual lineClearance cases replace stale assertion (total .5 unchanged). Actual WN3 320px: all 10 engineering values, common em/face/weight across 5 modes, one header 10.5kg, no duplicate, serialization and geometry preservation passed before final strict float repeat assertion. Exact Auto repeated em 4.958798283800622 vs 4.958801452791189, delta 0.00000316899 CSS px. Keep exact nonnumeric identity and compare em within 0.01 CSS px; record screenshot/receipt before assertion; continue across all four widths and assert accumulated failures. 1,134/1,134 native matrix, zero collision/clipping/hidden body, 1,128 sheets measured line clearance, 0 positive-growth budget breaches; 999/999 component, rack race scenarios passed. Mobile under10 cases 48/189 at320, 29/189 at375, 28/189 at390, 24/189 at430; minimum glyph 4 px remains advisory (actual WN3 320 common em ~4.96px). No claim of readable mobile WN3 yet; inspect desktop and mobile captures and consider layout if limited. No change to numerical dimensions, weight, CAD or solver. Fresh exact-head CI pending; no merge.

## R81 — verified exact flange and whole-drawing Read action
R80 head 5c4751d9f4459362b626b12ebdbf9aa550850e64: 225/225 source, 1134/1134 native, 999/999 component, 36/36 owner, zero overlap/clipping/hidden geometry/new line budget breach; exact four-width WN3 all five normalized settings + Original/repeat passed, no duplicate mass, geometry unchanged. Auto common em at 320/390/768/1440 = 4.9588/6.0473/14.9176/15.6667 px; zero within-drawing variation. Four actual screenshots reviewed, 320/390 visibly constrained; desktop satisfactory. Add explicit Read drawing action to existing menu, using selected text target (12/16/20 or existing Auto/Uniform preference) and measured minimum glyph height, common viewport scale, centering on label bounds, existing max zoom and Fit. No change to fit algorithm, CAD, DB, label anchors or individual font sizes; oversize view intentionally pans. Actual packaged full application owner flange x4 widths with 12px minimum target, equal em, unchanged local typography/geometry and Fit recovery; evidence and failures captured. One additional numerical minimum-height check; fresh validation required. No merge. R80 full workspace success; four of five workflows complete, full engineering foundation complete, Chromium final diagnostics running.
