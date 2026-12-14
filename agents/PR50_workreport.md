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
