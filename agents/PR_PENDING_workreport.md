# PipeSpec — consistent drawing typography and header-only weight

## 0. PR Mission Control
| Field | Current value |
|---|---|
| Mission | Equal dimension typography per drawing; weight only in title/specs, not dimension field |
| Source | Owner screenshot: WN NPS3 DN80 Class600 RF ASME B16.5, 10.5 kg |
| PR | PENDING |
| Branch | fix/pipespec-uniform-dimension-typography |
| Base | 23682bc6847b0790b6a6cf4c15a4fbd9ca65ac89 |
| HEAD | Pending implementation |
| PR status | NOT_STARTED |
| Current stage | 1 |
| Last completed stage | source RCA |
| Engineering status | INVESTIGATING |
| Exact next action | Shared fit and actual source weight presentation correction |

Handover in 60 seconds: native Auto individually grows labels; template anchors have different base sizes; Uniform independently fits and falls back. Weight template is populated separately from selected identity header. Preserve source geometry and DB, no merge without approval. Highest risk: common size limited by dense anchors; keep user-selectable Original and exact Read/Locate.

## 1. Mission and Engineering Intent
Present an internally consistent engineering drawing rather than giving dimensions arbitrary visual priority. Keep numeric values and original anchors/source CAD unaltered. Weight is a property, not a dimension. Do not remove DB weight or change source units. Source Original option stays available. No new application blocker or mock; use actual WN source and existing matrix.

## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Common typography | P0 | INVESTIGATING | 1 | nativeDimensionLayout source |
| Header-only mass | P0 | INVESTIGATING | 1 | Flan1 Weight anchor + selectedDrawingIdentity |
| Actual WN fixture | P0 | ACCEPTED | 1 | Flg600.csv row12 |
| Broad geometry regression | P0 | ACCEPTED | 1 | existing native matrix |

## 3. Engineering Item Register
| ID | Type | Severity/Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-79-01 | ISS | P0 | INVESTIGATING | Per-label growth and source font fallback create inconsistent sizes | yes |
| ISS-79-02 | ISS | P0 | INVESTIGATING | Weight duplicated in dimension field and header | yes |
| RISK-79-03 | RISK | P1 | INVESTIGATING | Densest anchor can limit shared size; preserve readable focus | yes |
| DEC-79-04 | DEC | P0 | ACCEPTED | Fit one size at a time; original source mode explicit; source geometry immutable | yes |
