# PipeSpec SVG and database reconciliation
## 0. PR Mission Control
| Mission | Source | Branch | Base | PR | Stage | Status | Next |
|---|---|---|---|---|---|---|---|
| Selected-row SVG identity and truthful completeness | Owner eight screenshots 2026-12-09 | fix/pipespec-svg-selected-identity | befecdb149c18f8e247a7ed2901f70504710feb5 | #34 draft OPEN | 3 | IMPLEMENTED | Verify exact-head Chromium and source regression |
### Handover in 60 seconds
Index has 13022 rows, 12982 drawing matches including 946 reference-only, 38 PSV and 2 support unmapped. Mapping is not dimension completeness. Earlier return mapping now exists on main. Source-backed data must remain unchanged; do not invent missing dimensions. Highest risk: missing source fields and physical anchor coverage. No merge authorized.
## 1. Mission and Engineering Intent
Display exact selected component identity in SVG (including separate PSV ports, rating, facing, schedule), preserve original CAD and NTS status, prevent asynchronous stale mounts. Distinguish reference drawings and source field gaps. Non-goal: inventing manufacturer dimensions or declaring geometric scaling from an NTS profile.
## 2. Mission Status
| Work | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Identity and lifecycle | P0 | IMPLEMENTED | 3 | SVG title strip, mount ownership and exact UI host guard |
| Dimension anchor coverage | P0 | INVESTIGATING | 1 | Owner screenshots |
| Source completeness | P0 | INVESTIGATING | 1 | 13022 index rows not completeness |
## 3. Engineering Item Register
| ID | Type | Severity | Status | Summary | Current PR |
|---|---|---|---|---|---|
| ISS-001 | defect | P0 | ACCEPTED | SVG does not display exact row identity | yes |
| RISK-001 | risk | P0 | ACCEPTED | Async render may commit stale result, including same-ID remount | yes |
| ISS-002 | defect | P1 | INVESTIGATING | 38 PSV mappings absent | follow-up |
| ISS-003 | defect | P1 | INVESTIGATING | available DB dimensions not mapped | follow-up |
| RISK-002 | risk | P1 | INVESTIGATING | partial rows and unsupported combinations | follow-up |
| DEC-001 | decision | P0 | ACCEPTED | NTS source geometry unchanged; explicit identity title and source provenance | yes |

## Stage 2 — PR assignment
PR #34 created draft; report renamed from PR_PENDING; base befecdb149c18f8e247a7ed2901f70504710feb5. Implementation head 622fc76a0adb2cb098b373370327a73e6f1c1557. No merge.

## Stage 3 — Implementation
Shared identity projection uses existing catalog and property paths; SVG title strip extends viewBox without modifying original CAD primitives; loading and unavailable panels retain identity. WeakMap mount ownership and exact DOM host guard reject stale async results. Diagnostics separately expose non-alternative unavailable fields and available active dimension mapping. Browser assertions added to existing real workspace suite. Engineering source values unchanged.
### Falsifiers (pending execution)
Critical: exact selected row ID matches mounted SVG on actual row changes; same-size different facing/end cannot retain earlier title; unavailable PSV retains inlet/outlet and class without false drawing. General: title lies above original geometry and inside viewBox; earlier return dimensions, native profile, no request errors, and reference drawing classification remain intact. No claims of browser pass until logs inspected.
### Next two work packages
SVG-R05A: verify current exact-head Chromium and audit 38 PSV rows/2 support records for source drawing recovery; no substitute generic geometry. SVG-R05B: full 13,022-row data/anchor reconciliation with focus on 946 reference drawings; classify missing, alternative, unbound, source-inconsistent, not applicable. Prefer existing source DXF and explicit physical anchors to generic SVG guesses.
