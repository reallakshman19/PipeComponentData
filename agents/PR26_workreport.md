# PipeSpec DB corrective programming — PSDB-R01

## 0. PR Mission Control
| Mission | Source task | PR | Branch | Base | Status | Stage | Next action |
|---|---|---|---|---|---|---|---|
| Exact engineering selection | PipeSpec DB audit | 26 | fix/pipespec-r01-engineering-query | 180a66e0189f2a41dcffec7ec379c4bdce7880be | OPEN | 4 | R03 catalog health |

Handover in 60 seconds: R01 and R02 validated by exact-code CI; R03 not started. R02 code b86f11e2, tested synthetic merge 7a55f28 (base 180a66e0); observed head d1320b8a differs only in this report. Windows PipeSpec and Pipe Span browser jobs passed. Do not assume merge, deployment or complete catalog coverage. Highest remaining risk: catalog inventory scope and cache consistency. Next: R03 catalog health.

## 1. Mission and engineering intent
Prevent incorrect selection of nominal size, class, connection and subtype. Preserve native drawings and normalized data; no invented values, mocks or new qualification infrastructure. Search and dashboard must agree. Retain existing documented shorthand where safe.

## 2. Mission status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| R01 query and filtering | P0 | VALIDATED | 3 | 55 query oracles, source/index and dashboard parity; packaged browser passed |
| R02 property resolver | P0 | VALIDATED | 5 | exact-code Linux and Windows CI passed |
| R03 catalog health | P0 | NOT_STARTED | future | mismatched inventory scopes |
| R04–R07 | P1/P0 | NOT_STARTED | future | audit register |

## 3. Engineering item register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | P0 | IMPLEMENTED | DN token interpreted as NPS/class | Yes |
| ISS-002 | defect | P0 | IMPLEMENTED | unknown text matches all rows | Yes |
| ISS-003 | defect | P0 | IMPLEMENTED | flange facing lost | Yes |
| ISS-004 | defect | P0 | IMPLEMENTED | half coupling and spectacle blind misclassified | Yes |
| ISS-005 | defect | P0 | IMPLEMENTED | duplicated search and dashboard predicates | Yes |
| ISS-006 | defect | P1 | IMPLEMENTED | compound reducer selector exposes only large size | Yes |
| ISS-007 | defect | P0 | IMPLEMENTED | index failure silently restricts search | Yes, warning |
| ISS-008 | defect | P0 | IMPLEMENTED | inconsistent property units/coverage | R02 |
| ISS-009 | defect | P0 | DEFERRED | index coverage labelled source health, cache conflicts | R03 |
| ISS-010 | defect | P0 | DEFERRED | handoff geometry not consumed by bundle | R06 |
| IMP-001 | improvement | P1 | DEFERRED | family columns and native dimension semantics | R04/R05 |
| RISK-001 | risk | P1 | INVESTIGATING | stale searches can race manual filters and family loads | Yes |
| DEC-001 | decision | P0 | ACCEPTED | retain actual native SVG and catalog source; consolidate match predicates instead | Yes |

## Stage 1 — recorded before production implementation
Base reconciled. Source inspected: parser, aliases, inference, filters, state, search controller, facet UI, index loader, existing tests and committed pipe/forged-fitting/lineblank packs. Validation: existing search suite plus real catalog benchmarks, source/index parity, UI flows in existing Chromium workflow. No merge implied.

## Stage 2 — PR assigned and workreport renamed
PR: https://github.com/reallakshman19/PipeComponentData/pull/26
Production candidate: 75ff1b20ec79fb5543137f526fd85c22186aee8e
Current stage: candidate CI verification; last completed stage: implementation and PR creation. Engineering status: IMPLEMENTED. Validation: 114 direct assertions at cbc6f3e9 passed, full Node/browser pending. Current blocker: none to development; live release not yet verified. Exact next action: reconcile current PR head and inspect actual CI jobs. Eight source-backed falsifiers include DN role isolation, unknown query, facing state, distinct half coupling, spectacle blind, conflicting class, compound size and facet replacement. Source/index parity over 35 packs is implemented in the existing test suite but not yet executed. No merge authorization.

## Detailed closure evidence
ISS-001/002: parser consumes explicit numeric roles before alias matching; unknown-only results 0; partial queries warn. ISS-003/005: shared predicate and facing applicability; RF state retained. ISS-004: exact subtype aliases; 60 half couplings and 222 line blanks resolved in committed index. ISS-006: pair-preserving row size key and fractional matching. ISS-007: visible selected-family warning; complete global index recovery belongs to R03. RISK-001: manual actions cancel pending debounce and reconcile token; browser races require further verification. Alternatives rejected: isolated regex patches and duplicated predicates; these would leave inconsistent selection semantics.

## Stage 3 — CI reconciliation, 2026-12-08
PR open, mergeable, not merged. Main 180a66e0189f2a41dcffec7ec379c4bdce7880be; tested PR head 483be0ad64bbb30fafbea31b4ef4a57fe0c9f82a (5 ahead, 0 behind); actual checkout a873adca1ee7710aecdaf6b2aa4e22e83fab39e1 (synthetic PR merge). Production SHA 75ff1b20ec79fb5543137f526fd85c22186aee8e differs from tested head only by workreport rename/update. This subsequent report commit is documentation only and is not itself tested.

- CI 48141212882: Node 20 and 22 each 377 passed, 0 failed; coverage map success.
- PipeTools CI 48141213174: suites 228, 109, 26, 122 passed, zero failed; R01 test 103 passed. Pipe Span actual D-drive browser 25 checks passed.
- DXF QA 48141213040: 43 manifest entries and 43 SVG files validated.
- Packaged Windows Chromium 48141212932: 48 source tests passed; D:\\pipespec-workspace; native matrix 258 cases, zero failures/collisions/clipping/hidden body. Six search assertions and RF active-card assertion are awaited before the native matrix in the tested script; job completed. Evidence artifact 16205001085 uploaded, not independently unpacked in this review.
- Source Expansion Wave 1 48141212990: workflow success (job logs not inspected).

### Falsifier evidence
Critical: (1) explicit DN/NPS conflict and impossible schedule/class return no rows; (2) unknown-only query returns zero and partial query warns; (3) 55 exact query ID sets match source-derived predicates and normalized source/index query results; all applicable nonconflicting, nonambiguous structured dashboard comparisons passed. DB index contains 35 packs, 9 families, 10,741 unique IDs. General: (4) packaged browser expected counts 18,18,0,60,222,1 and RF active state; (5) existing Node suites and 258 native symbol cases pass. RF browser assertion checks active state, not every displayed row; separate Node assertion verifies RF row IDs. No new independent execution in this review; evidence is exact checkout logs plus inspected test source.

### Remaining findings / next action
RISK-001 remains investigating: rapid asynchronous manual/search races not explicitly stress-tested. Existing catalog audit reports 2,534 missing expectations, 8 geometry inconsistencies, 2 unmapped SUPPORT and 6 REDUCER rows; mobile text minimum ~10px vs 13px target. These are not evidence of an R01 regression; retain for R02/R03 and later drawing work, without source substitutions. R02: resolve wafer bolting and property units/coverage across 9 families with source provenance and negative cases; preferable to adding guessed defaults. R03: reconcile 35 packs / 10,741 records, missing expectations, inventory scopes and cache conflict behavior; preferable to hiding warnings or rewriting the index blindly. No production fix justified by passing R01 logs; no other tabs changed in this reconciliation. No merge or deployment.

## Stage 4 — R02 engineering intent, before implementation
Main unchanged; PR head dfc2b3bac6baf5ab0a85cda6c803902e35322e9f, all five exact-head workflows completed successfully (48145164642, 48145164427, 48145164494, 48145164486, 48145164381). Continue the same PR, not a parallel dependent branch. R02: one canonical fact constructor with raw value, formatted value, units, source row/column, basis, applicability; retain established native DXF slot keys and exact path attribution. Table and inspector must select active construction F2F/mass, not first non-null alternative; pitch diameter must never substitute for OD. Preserve every source-backed property (including nulls) in structured inspector and dock. Keep 43 existing drawing bindings and engineering source values intact. Add real catalog tests across 35 packs and actual browser selected-row witnesses. R03 cache/health, R04 expanded columns, R05 detailed drawing mapping, R06 solver handoff remain separate. No merge authorized.

### R02 implementation and direct evidence
Shared fact construction now records raw source value, display precision, units, applicability, basis, source row/column/cell. Table, inspector, specification dock and native SVG slot selection consume shared property logic. Actual 35 normalized pack direct inspection: 10,741 unique records, 59,579 property facts before projected reducer enrichment, 7,730 unavailable, zero raw-value or kg/mm mismatches. Gate RF 140 mm/6 kg, alternatives 151 mm/140 mm/11 mm/5 kg; wafer bolting 127 mm/14 mm/1/2 in, raw ID 48.41875; six-inch pipe 28.26 kg/m. First R02 CI ad1f145: core CI and DXF QA and source expansion passed; PipeTools CI failed obsolete helper-name assertion, browser 6/258 failed reducer provenance title label (CSV row changed to Source row), no collisions/clipping/hidden body. Corrected semantic tests and CSV provenance wording; new integrated tests pending. No source changes. Existing R01 tests retained.
### Candidate validation, exact code SHA b86f11e2d5ba216625aba7c00d37e22ff5e2a057
Direct execution of fetched functions against actual catalog: 10/10 additional assertions passed (RF selection, unavailable RF with BW alternative, generic wafer F2F, kg/m, no pitch diameter as OD, raw precision, UNC format, row provenance, four alternatives and null preservation). First Linux foundation job 147895737292 completed: 228+109+26+122=485 tests passed; R02_PROPERTY_RECONCILIATION {"rows":10741,"total":62787,"unavailable":8154}; all 35 normalized packs exercised after reducer projection. CI 48184469963, DXF QA 48184470008, Source Expansion 48184469942 successful. PipeTools CI 48184469989 foundation passed, Pipe Span Chromium pending; PipeSpec workspace 48184469932 source checks, build and Chromium install passed, browser execution pending. Current engineering status IMPLEMENTED; direct and foundation validation passed, final browser reconciliation outstanding. No production code added by this report commit. Remaining work R03–R07 unchanged.

## Stage 5 — R02 CI reconciliation, 2026-12-09
Observed PR head d1320b8a21914394d4809d815d286f088325ad78, open, not merged. GitHub compare confirms exactly one descendant commit, only agents/PR26_workreport.md changed (5 additions, 3 deletions). Tested code b86f11e2d5ba216625aba7c00d37e22ff5e2a057; Windows checkout log identifies synthetic merge 7a55f28 into 180a66e0189f2a41dcffec7ec379c4bdce7880be. This update is also report-only, not a new tested SHA.
- Windows PipeSpec run 48184469932 / job 147895736871: success, 48/48 source tests, actual Chromium on D:/pipespec-workspace, 258 native cases, zero failures/collisions/clipping/hidden body, 13 PNGs uploaded. Three visual negative controls. Reducer witness groups confirmed at 1440/1024/390 widths.
- PipeTools run 48184469989 / foundation job 147895737292: success, reconciliation 10,741 rows / 62,787 facts / 8,154 unavailable; 485 foundation tests as previously recorded, additional Pipe Span tests successful. Browser job 147895737793: success, 25 checks on D:/pipe-span-ir, desktop/mobile, project roundtrip, exports, variable sections, invalid geometry no stale SVG.
- Critical falsifiers: (1) source property reconciliation must retain unavailable facts: passed counts; (2) reducer OD witness groups must preserve native profile and provenance: matrix zero failures, 12 reducer browser cases logged; (3) Pipe Span physical beam hand proof HC01 reaction 4729.629582 N each, deflection -1.276437595 mm, equilibrium residuals zero. General falsifiers: (4) native matrix collisions/clipping/hidden body all zero, three visual negative controls; (5) Pipe Span browser 25 checks passed including reload and invalid geometry. Gate/wafer and raw copy individual browser assertion execution not separately printed in logs; prior direct assertions and successful overall browser job are not independent per-assertion proof. No new production changes justified by observed CI.
- Remaining findings: 2,534 missing expectations, 8 geometry inconsistencies, 2 SUPPORT and 6 REDUCER unmapped, 15 mobile typography limited cases (minimum ~10px vs 13px target). These remain visible; no invented data. Engineering status VALIDATED for exercised R02 scope; no live deployment or merge.
- Next R03: reconcile 35 packs, 9 families, 10,741 records and 2,534 missing expectations; distinguish source availability, geometry coverage and cache state; exercise at least 3 cache scenarios. Prefer explicit scope reconciliation over hiding warnings or regenerating data blindly. R04: family-specific columns across 9 families, 62,787 facts including 8,154 unavailable; verify at least 3 viewport widths and 5 falsifiers. Prefer shared fact projection over a universal wide table or duplicated property mappings.
