# PipeSpec SVG and database reconciliation
## 0. PR Mission Control
| Mission | Source | Branch | Base | PR | Stage | Status | Next |
|---|---|---|---|---|---|---|---|
| Selected-row SVG identity and truthful completeness | Owner eight screenshots 2026-12-09 | fix/pipespec-svg-selected-identity | befecdb149c18f8e247a7ed2901f70504710feb5 | Pending | 1 | INVESTIGATING | Implement common SVG title block and stale-render isolation |
### Handover in 60 seconds
Index has 13022 rows, 12982 drawing matches including 946 reference-only, 38 PSV and 2 support unmapped. Mapping is not dimension completeness. Earlier return mapping now exists on main. Source-backed data must remain unchanged; do not invent missing dimensions. Highest risk: missing source fields and physical anchor coverage. No merge authorized.
## 1. Mission and Engineering Intent
Display exact selected component identity in SVG (including separate PSV ports, rating, facing, schedule), preserve original CAD and NTS status, prevent asynchronous stale mounts. Distinguish reference drawings and source field gaps. Non-goal: inventing manufacturer dimensions or declaring geometric scaling from an NTS profile.
## 2. Mission Status
| Work | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Identity and lifecycle | P0 | ACCEPTED | 1 | dxfSymbolEngine.js and render.js inspected |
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
