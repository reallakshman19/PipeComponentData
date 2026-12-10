# PipeSpec SVG and database reconciliation
## 0. PR Mission Control
| Mission | Source | Branch | Base | PR | Stage | Status | Next |
|---|---|---|---|---|---|---|---|
| Selected-row SVG identity and truthful completeness | Owner eight screenshots 2026-12-09 | fix/pipespec-svg-selected-identity | befecdb149c18f8e247a7ed2901f70504710feb5 | #34 draft OPEN | 5 | IN_PROGRESS | Inspect candidate c38c42a actual Chromium log and reconcile alternate-cell candidates |
### Handover in 60 seconds
13,022 rows; 12,982 original drawing mappings including 946 reference-only. New BW alternatives use original end planes for 106 records. All 38 PSV + 2 support rows now use honest data sheets, not authenticated drawings. All 46 alternate-unit source files audited by the passing source-test stage; detailed CI log/evidence still pending. No source values promoted without proven applicability. Highest risk: browser rendering of new facts and missing actual PSV/support drawings. No merge authorized.
## 1. Mission and Engineering Intent
Display exact selected component identity in SVG (including separate PSV ports, rating, facing, schedule), preserve original CAD and NTS status, prevent asynchronous stale mounts. Distinguish reference drawings and source field gaps. Non-goal: inventing manufacturer dimensions or declaring geometric scaling from an NTS profile.
## 2. Mission Status
| Work | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Identity and lifecycle | P0 | IMPLEMENTED | 3 | SVG title strip, mount ownership and exact UI host guard |
| Dimension anchor coverage | P0 | IMPLEMENTED | 5 | 106 BW records with explicit long/short alternatives, 134 exact length facts; 40 data sheets only |
| Source completeness | P0 | INVESTIGATING | 5 | 46 alternate valve source files read by passed source suite; candidate review pending |
## 3. Engineering Item Register
| ID | Type | Severity | Status | Summary | Current PR |
|---|---|---|---|---|---|
| ISS-001 | defect | P0 | ACCEPTED | SVG does not display exact row identity | yes |
| RISK-001 | risk | P0 | ACCEPTED | Async render may commit stale result, including same-ID remount | yes |
| ISS-002 | defect | P1 | INVESTIGATING | 38 PSV original physical mappings absent; data sheets implemented | follow-up |
| ISS-003 | defect | P1 | IN_PROGRESS | 106 BW records now expose exact terminal dimensions; other profiles pending | yes |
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

## Stage 4 — SVG-R05A and DB-R05A
Baseline f487c281633ef1cc1db0c8dc3ac81123b7e938b3: all 5 PR workflows passed, Windows source-and-browser job 148559925786, 96/96 source tests, 360/360 browser cases, 0 collisions/clipped/hidden body; 38 PSV + 2 support unmapped. No push runs returned. Candidate 6f9547fd07d077c3cd925cd3afad6bb1eb3e4402: 3 workflows passed, 2 in progress at observation.
SVG-R05A: native butterfly wafer source-bound dimensions ID and body width added across 35 records, exact owner NPS20 CL300 witness 159 F2F, 461 ID, 584 body width. Existing NTS profile retained; original black strokes unchanged. New browser tests not yet validated. PSV source drawing index contains no explicit PSV entry; CSV A/B/C/clearance not enough to establish physical endpoints. No false generic drawing.
DB-R05A: seven metric/imperial flange pairs, 161 metric source rows, 5 candidate cells (Class 2500 RF diameter at NPS 14/16/18/20/24) not promoted because applicability and source consistency unverified. Five CL400 valve files, 108 rows, no positive engineering fields beyond size. Wafer check 1/4 CL900 and FF blind 1/4 CL150 source N/A in both metric/imperial; control 1-1/4 CL1500 source missing dimensions in imperial, weight available. No source values fabricated.
Falsifiers for new candidate: CF1 exact owner source value equality; CF2 missing ID cannot borrow min ID; CF3 body width cannot borrow OD; GF1 360 browser matrix no collision/clipping; GF2 source profiles and row IDs unchanged. Pending actual exact-head results. Next: recover verified PSV outline and reconcile 106 BW ball profiles; audit 46 remaining alternate-unit valve tables and all 13,022 rows for missing applicable fields. No merge.

## Stage 5 — SVG-R05B / DB-R05B initial findings
Baseline 1ec1a49: 5/5 workflow successes; Windows job 148566751512 log 96/96 source tests and 360/360 Chromium matrix, zero collisions/clipping/hidden bodies. Original Vlbw3 source profile welding end planes x=774.54434 and 1158.10554, axis y=-544.89375; left/right lower witness endpoints y=-487.99932 and -488.1125. 106 BW records; long and short pattern not selected, operator unspecified. PSV 38 rows with exact A/B/C/clear/mass; no explicit PSV drawing in SearchFile.csv. Supports two PROJECT_DEFAULT rows, no authentic dimensions. Implement distinct BW alternatives at verified terminals and a source-facts-only SVG for PSV without claiming geometric recovery. Mark support schematic as project-default, not source-derived. Audit 46 alternate-unit valve tables with source column matching and per-row provenance, no blind conversions. Preserve source files and row IDs. No merge.

### Stage 5 implementation and source receipt
Candidate c38c42ad9c979b0ee6fffdec4ebe6e1851a0870f. BW terminal dimension witnesses x=774.54434 and x=1158.10554. Read all 106 actual rows and six original CSVs via connector independently: long 98, short 36, both 28, neither 0, mismatch 0. NPS8 CL300: long 521 mm, short 419 mm; no RF borrowing. Preserve original Vlbw3 profile and reference-only classification; operator and long/short selection not inferred. 38 PSV data sheets retain 190 source values, 2 support data sheets retain legacy project values and provenance; no invented shape or defaults. Source audit parses all 46 original alternate-unit valve tables and aligns exact NPS/DN and unambiguous column labels, records source lines/cells, leaves unit and construction review explicit. No DB value promoted. Five prior CL2500 flange RF diameter candidates (NPS 14, 16, 18, 20, 24) rejected for promotion: both source files have DN, OD, thickness, bolt circle/count and mass absent; an isolated imperial face diameter is not evidence of a valid flange construction. No normalized expanded WN/BLIND row exists for those combinations.
Validation observation at candidate c38c42a: source-and-browser job 148801249937 source checks, packaged build, Chromium install passed; browser still executing at inspection. Three workflows green; other two running at observation. CF1 BW source comparison independently executed 106/106; CF2/CF3/GF1 new source-test step passed; detailed log not yet retrieved (live log 404 while running). GF2 actual browser 146 desktop + 6 mobile plus existing 360 matrix pending. No merge. Next: resolve exact failed browser/job logs if any, then recover authentic PSV/support drawings and review alternate candidates before any import.
