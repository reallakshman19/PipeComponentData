# Pipe and Fitting data — PR39 R02 workreport
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Source-backed catalog tables and original SVG, consistent readable typography, dedicated mobile UI |
| Source issue/task | Owner PipeSpec B: three real samples per subtype; source vs table vs SVG; rename; mobile typography and dedicated UI |
| PR | #39 draft OPEN, not merged |
| Branch | fix/pipe-and-fitting-data-r01 |
| Base | d396b5d5cc124c5913fd5639fd8584ea7d5da853 |
| Current code checkpoint | 9667e27b7b9b70253f4a538bebc48e57eae19e3d |
| Current stage | 2 — implementation and engineering validation |
| Last completed stage | 1 — baseline / mission definition |
| Engineering status | IN_PROGRESS; R01 validated, R02 source tests passed, browser executing |
| Exact next action | Read R02 Windows run 48933746017 final logs/artifacts; inspect uniform glyph and mobile results, then repair measured deficiencies. |
### Handover in 60 seconds
R01 passed 128/128 source checks and 540/540 rendered samples, but 36 phone render cases remained typography-limited (minimum 6 px). R02 adds rotation-aware glyph sizing, safe fitting, actual source-dimension reader/focus, dedicated expanded mobile drawing, exact source property columns and duplicate CSV detection. R02 source/geometry tests, advisory audit and Pages build passed at checkpoint; browser still running. Highest risk: dense CAD text and unclassified source ownership. 201 source candidates and four unsupported sample slots remain; no fabricated values. Separate ARC curved-equation test failure in broader R01 CI needs RCA, not suppression.
## 1. Mission and Engineering Intent
Three distinct real samples per subtype plus variants; reconcile source CSV, table, and original drawing. Preserve CAD anchors, engineering units, exact source roles, source-only reference sheet honesty and other workspaces. User-adjustable typography; readable mobile navigation, selected identity, expansion and tap-to-focus. No blanket overrides, new runtime gates, fabricated geometry, or unapproved merge.
## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| B-A01-R baseline reconciliation | P0 | VALIDATED | 2 | 128/128 and 540/540, 1093 BW route rows |
| B-A02-R typography | P0 | IMPLEMENTED | 2 | local glyph Y-axis sizing, safe fit and source label reader; R02 browser pending |
| B-A03-R mobile | P0 | IMPLEMENTED | 2 | expand/close, selected identity, exact dimension focus; distinct filter sheet still open |
| B-A04-R source/table | P0 | IMPLEMENTED | 2 | exact columns, explicit column witness, duplicate classification; raw source integration remains |
| B-A05-R integrated verification | P0 | IN_PROGRESS | 2 | 7 R02 tests in successful source step; six-width browser matrix running |
| ARC engineering test RCA | P1 | INVESTIGATING | 2 | R01 foundation 1179/1180; no solver changes |
## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | P0 | VALIDATED | BW connection alias symmetry, 1093/1093 | yes |
| ISS-002 | gap | P1 | INVESTIGATING | 38 PSV source sheets, not physical drawing | yes |
| ISS-003 | gap | P0 | INVESTIGATING | 201 unreferenced source candidates, duplicate/identity audit implemented | yes |
| ISS-004 | gap | P1 | INVESTIGATING | reference-only drawing entries and 2 support sheets | yes |
| ISS-005 | defect | P0 | IMPLEMENTED | R01 36 constrained phone cases, min 6px; R02 orientation-aware fitting | yes |
| ISS-006 | defect | P0 | IMPLEMENTED | mobile expansion and reading; full filter sheet and gestures need testing | yes |
| ISS-007 | defect | P1 | INVESTIGATING | ARC curved-equation TypeError, foundation test 119; scope unrelated | no |
| IMP-001 | improvement | P0 | IMPLEMENTED | complete canonical property columns in All cols | yes |
| DEC-001 | decision | P1 | ACCEPTED | retain internal PipeSpec DB ID, rename visible label | yes |
| DEC-002 | decision | P0 | ACCEPTED | preserve geometry and readable HTML for constrained labels rather than font override | yes |
| RISK-001 | risk | P0 | INVESTIGATING | local clone DNS unavailable, Windows CI actual evidence | yes |
| RISK-002 | risk | P0 | INVESTIGATING | R02 six-width browser not completed; no visual pass claimed | yes |
## 4. Next five production tasks — R03 reconciled
1. R03-01 retrieve exact R02 evidence: 7 targeted outcomes, 1080 planned render cases, actual per-width minima and failure list; fix measured issues, no redundant CI-only updates.
2. R03-02 improve 36 R01 typography-constrained phone cases, 4 widths; geometry invariant, collision-safe font policy; reject blanket overrides.
3. R03-03 mobile selection/filter sheet and expanded drawing, 4 widths × 3 panes (12 navigation paths), actual touch/escape/back and retained selection; reuse shared catalog state.
4. R03-04 classify 201 source candidates, recover usable unique applicable facts; 230 samples / 78 config groups and 4 honest deficits; reject bulk filename import.
5. R03-05 integrated source/table/SVG and reference-sheet verification; before/after browser screenshots and unaffected workspaces; RCA ARC separately, no merge.
## 5. Validation notes and falsifiers
R01 Windows run [48932747500](https://github.com/reallakshman19/PipeComponentData/actions/runs/48932747500): 128 tests passed; 540 render cases passed collision/clip/hidden-body checks; 36 constrained phone cases, smallest 6px. Audit: 13022 indexed records, 78 groups, 230 samples, 4 unfilled slots, 201 source candidates, 0 missing routes including honest reference sheets. 1093 BW records confirmed. R01 PipeTools CI engineering suite 1179/1180: ARC assessment failed, no claim it predates branch.
R02 code checkpoint 9667e27b7b9b70253f4a538bebc48e57eae19e3d: CI 48933746035 success, DXF QA 48933746030 success, Source Expansion 48933746028 success; Windows 48933746017 source test, audit, Pages build, Chromium install success; browser executing at checkpoint; PipeTools CI 48933746049 executing. Current suite exact counts and duplicate breakdown pending logs. F01 all nine families exact property paths; F02 actual PSV column provenance; F03 absent field not substituted; F04 forged socket-bore ownership; F05 rotation-aware glyph height; G01 stable field ordering; G02 canonical count. Source test step success; full browser evidence not yet claimed. Planned matrix 60 symbols × 3 samples × 6 widths = 1080.
## 6. Shared concept
Updated in-place: https://docs.google.com/document/d/14tbpNHWP412WACfcBgcWAV2501DbBrzJ/edit. R01 history preserved, R02 checkpoint and R03 roadmap appended.
