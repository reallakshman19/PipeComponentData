# Pipe and Fitting data — PR39 R05-E workreport
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Source-backed engineering table and SVG; mobile-first readability and usability |
| Source task | Owner: three real samples per subtype; missing source facts/SVG; rename; consistent SVG fonts and dedicated phone UI |
| PR | #39 draft OPEN, not merged |
| Branch | fix/pipe-and-fitting-data-r01 |
| Base | d396b5d5cc124c5913fd5639fd8584ea7d5da853 |
| Current code checkpoint | R05-E consolidated commit; predecessor cd90daaf |
| Current stage | 2 — production implementation and validation |
| Last completed stage | 1 — baseline mission definition |
| Engineering status | IN_PROGRESS; R05-D source/build passed, exact browser still running at R05-E start; R05-E candidate unverified |
| Exact next action | Inspect exact R05-D/E browser logs, fixed metrics and 34 owner cases, review 76 references, independent geometry and IR findings. |
### Handover in 60 seconds
R05-D source and build passed; exact browser still running at R05-E start. R05-E adds ten BS10 tables/321 original rows/23 cols, source-specific material thickness and duplicate weight columns, 48 raw weight-cell differences; 76 reference tables (1347 mixed rows expected), no normalized changes. Shared DOM order reader/focus, source sheet actual 12px reader count, all three preferences plus reload persistence at four widths, line/polyline/polygon clearance and positive-growth measurement including static labels, partial pack availability with warning and retry. Seven tests added. 125 remaining candidates expected; 172 prior branch unresolved units, 40 physical gaps/8 symbols and ARC baseline still unresolved. No IR receipt, no merge.

R05-B exact run 48942500111: 170 source tests, 1080 matrix, 999 integrated, 4 pinch pass; 124/720 mobile under10px, 207/720 under12px, 315 preferred-target limited, minimum 4px. Owner UI only two measured desktop cases; mobile premature dock copy icons counted as SVG (dock itself was prematurely mounted), desktop bottom reference intercepted by source metadata. Workspace stale identity assertion expects removed visible source mode. R05-C reserves reference row, suppresses dock until drawing host, corrects explicit provenance assertions, mounts source fact sheet before measuring title, prioritizes constrained dimensions in existing readable HTML reader, aligns matrix controls to real settings, preserves source schedule/construction labels. New verification pending; no physical geometry invented.

R04 exact CI 48937553138: 148/149 source; matrix 1080/1080, zero reported collisions/clipping/hidden body, 134/720 mobile space-limited, 5px minimum; R05b 995/999 (4 support fact-count failures). 450 groups/1344 samples, 1621 exact and numeric direct comparisons, zero differences; 63 source refs/996 rows. R04-B repairs support markers, adds explicit source column evidence and candidate peer duplicates, conservative straight-line clearance, tagged static font fitting, midpoint anchored touch and actual CDP phone tests. No new geometry inferred; highest risk readability/interaction; new results pending. ARC source test identical to exact main base, baseline execution not proved.

R04 initial batch: 56 branch source tables / 804 raw nonblank rows / 168 source sample witnesses; corrected browser selector; common oriented glyph measurement, configurable Uniform font family/weight; variant-aware audit; PSV/support source-sheet improvements. Full browser and CI results outstanding; source references are not normalized catalogue additions. Highest remaining risk: actual mobile geometry/interaction; next action inspect exact CI then fix measured failures.

### R03 historical checkpoint
R02 135/135 source checks; 230 sampled records in 78 configurations, no missing available table property, 253/253 explicit CSV column matches, 201 candidates (1 exact duplicate). R02 browser failed: HUD intercepts dimension reader click. R03 separated phone layout into natural flow, added actual filter sheet, rotation-aware bounded font fit, dimension reader for reference sheets, exact 7 FLOM source tables (192 rows) as separately labeled source references. New 7-test step passed on 4384c380, browser still running. Final ref eea9948ae9d212c8ccfff0ec9ecee06a17bbbeaa extracts offset export to 293-line action module. Highest risk is remaining phone layout and unverified engineering identities. No merge, no inferred values or geometry.
## 1. Mission and Engineering Intent
Three actual samples per subtype and connection/facing/standard configuration, exact source-to-table-to-SVG reconciliation. Keep source-only references separate from engineering catalogue and distinguish from fabrication drawings. Mobile independent interaction with shared data state, readable text, preserved original CAD anchors and dimensions, user-controlled typography. No new runtime restrictions, no fabricated facts, no unrelated solver changes, no merge.
## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| R04-01 | P0 | IMPLEMENTED | 2 | Scoped selector, independent matrix execution; CI pending |
| R04-02 | P0 | IN_PROGRESS | 2 | Common glyph metric, configurable fonts and weights; leader/body clearance and static font refinement open |
| R04-03 | P0 | IN_PROGRESS | 2 | 56 source references, 804 raw rows, 168 witnesses; normalized engineering interpretation open |
| R04-04 | P1 | IN_PROGRESS | 2 | 40 source/project sheets and 8 reference entries reviewed; physical recovery open |
| R04-05 | P1 | IN_PROGRESS | 2 | Expanded sample grouping and 7 tests; CI pending |
| R03-01 baseline/failure RCA | P0 | IMPLEMENTED | 2 | R02 logs, HUD overlap corrected; recheck Chromium |
| R03-02 typography | P0 | IMPLEMENTED | 2 | oriented glyph fit search; actual reference value reader |
| R03-03 mobile | P0 | IMPLEMENTED | 2 | natural layout, filter bottom sheet, escape/backdrop, retained selection; four-width checks added |
| R03-04 source | P0 | IMPLEMENTED | 2 | 7 previously unreferenced FLOM tables, 192 rows, 21 samples; 194 other candidate files not newly integrated |
| R03-05 integrated verification | P0 | IN_PROGRESS | 2 | R03 7 targeted tests passed on 4384c380; 1080 matrix target not yet proven |
| Code module size | P1 | IMPLEMENTED | 2 | 301 to 293 lines, extracted export helper; latest workflow pending |
| ARC assessment RCA | P1 | INVESTIGATING | 2 | R01/R02 foundation 1179/1180, independent solver scope; no change |
## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | P0 | VALIDATED | BW alias symmetry; 1093/1093 | yes |
| ISS-002 | gap | P1 | INVESTIGATING | 38 PSV source sheets not physical drawing | yes |
| ISS-003 | gap | P0 | IN_PROGRESS | 201 candidate source CSVs; 7 FLOM reference tables integrated, one exact duplicate previously detected | yes |
| ISS-004 | gap | P1 | INVESTIGATING | reference-only drawing entries; two project support records | yes |
| ISS-005 | defect | P0 | IN_PROGRESS | R01 minimum 6px and 36 constrained cases; orientation-aware fit R03 | yes |
| ISS-006 | defect | P0 | IMPLEMENTED | R02 mobile HUD pointer interception; natural-flow fix | yes |
| ISS-007 | defect | P1 | INVESTIGATING | ARC curved-equation assessment TypeError test 119 | no |
| ISS-008 | defect | P1 | IMPLEMENTED | R02 301-line action module exceeded existing 300-line tests; extract helper, 293 lines | yes |
| IMP-001 | improvement | P0 | VALIDATED | exact columns: zero sampled available properties omitted, 253 exact source column matches | yes |
| IMP-002 | improvement | P0 | IMPLEMENTED | 192 real source-only orifice-meter flange records | yes |
| DEC-001 | decision | P1 | ACCEPTED | retain stable internal PipeSpec DB module ID | yes |
| DEC-002 | decision | P0 | ACCEPTED | preserve geometry, use readable HTML and focused labels when crowded | yes |
| DEC-003 | decision | P0 | ACCEPTED | source-only FLOM records separately labeled; source headings lack explicit units/standard; no substitution | yes |
| RISK-001 | risk | P0 | INVESTIGATING | local checkout DNS unavailable; Windows real Chromium evidence | yes |
| RISK-002 | risk | P0 | INVESTIGATING | R03 browser still running; no claim of visual pass | yes |
## 4. Next five tasks — R04 reconciled
1. Read R03 full Chromium output, resolve measured remaining layout/interaction defects: 1080 planned renders, 4 phones × 3 panes, 7 source checks. Prefer fixing production geometry/layout over disabling tests.
2. Improve dense SVG source labels (36 prior constrained mobile cases; 4 widths), track local glyph minima/maxima and collisions; preserve CAD anchors, prefer measured fitting and focus over blanket resize.
3. Complete source-reference inventory for 194 remaining candidate files (one prior exact duplicate); prioritize 24 Wbol and 32 Wbpi tables, exact identities/headers and three real samples each before promotion. Prefer source-specific records to generic mapping.
4. Reconcile actual physical drawing gaps and source role: 38 PSV, 2 support records and 8 reference-only entries; 3 samples per available variant, no fabricated geometry; improve supported original geometry only.
5. Complete integration and regression evidence: 78 configuration groups / 230 real base samples, 7 newly published tables / 192 rows, desktop/phone screenshots, independently investigate ARC failure without altering unrelated mechanics. Keep draft unmerged.
## 5. Validation notes
R01 128/128 and 540/540 render cases, 36 constrained, min 6px. R02 run 48933746017: 135/135; 230 real samples, 78 groups, 4 unfilled slots, no route gaps including reference sheets, 0 unavailable exposed property paths, 253/253 exact column matches, 201 candidates, 1 exact content duplicate. Browser failed real tap on reader summary because Socket bore HUD intercepted pointer. Broader CI 48933746049: 1179/1180 engineering foundation, ARC test failure, plus two existing code-size tests fail 301-line module; R03 extracted export helper. R03 exact checkpoint 4384c38014b6ead95091c8d35905d04e059c4711 run 48934791002 source/geometry test step, audit and Pages build all SUCCESS; 7 R03 checks: F01 exact source regeneration seven tables, F02 192 rows/21 distinct sample witnesses, F03 RF/RTJ distinct, F04 no main flange substitution, F05 measured oriented font fit, G01 preserve absent source values, G02 raw source publishing exclusion. Browser executing, not yet 1080 matrix result. Final code checkpoint eea9948ae9d212c8ccfff0ec9ecee06a17bbbeaa new run 48934924035 queued at last observation. New source-only reference table counts 32/32/32/32/31/19/14 (source designations 150/300/400/600/900/1500/2500). No runtime main index increase (13022).
## 6. Shared concept
Update existing concept note in Drive (preserve prior history): https://docs.google.com/document/d/14tbpNHWP412WACfcBgcWAV2501DbBrzJ/edit.

## 7. R04 consolidated initial implementation
Owner approved all five tasks; audit https://docs.google.com/document/d/1EbPKK3DVZUgkhsNqnUiXIk2L6tg-cSdMLkDT2Qh73Ww/edit. R03 142/142 source checks, browser failed on ambiguous FLANGE selector after four-width navigation. R04 corrects selector and runs matrix even if workspace scenario fails. 56 actual Wbol/Wbpi CSVs, 804 raw nonblank rows (headers included), 168 sample row witnesses, separate source-reference table; no inferred engineering mapping. Common oriented glyph height, configurable Uniform font family and weight, static text measurement; expanded geometry signature. Rating/schedule/port variant grouping, separate drawing/reference counts. PSV source sheet includes inlet/outlet rating; support sheet includes unavailable values. Reviewed 8 reference symbol reasons and 40 records; no physical geometry promotion. Added 5 critical + 2 general tests to existing CI. Full Chromium, leader/body collisions, touch gestures, independent unit conversion and ARC baseline remain unproved. No merge.

## 8. R04-B checkpoint
ISS-009: unavailable support facts erroneously had available marker; 1 source + 4 browser failures. Separate unavailable marker, preserve visual row and original available facts. ISS-010: 134 constrained phone renders; guard straight line clearance, safe static labels and no small-label shrink, maintain immutable anchors. IMP-003: header/column unit evidence for 56 branch tables, explicit unit only; no standards guessed; classify exact duplicate peers for 201 candidates. IMP-004: midpoint anchored pinch, prevent multi-pointer pan reset, 4 actual CDP touch cases. Physical gap unchanged 38 PSV + 2 supports + 8 refs; existing source sheets preserved. ARC test identical main vs candidate; solver scope untouched. Windows workflow remains single consolidated execution. Seven additional tests. No merge.

## 9. R05 owner UI batch
Owner approved screenshot-driven roadmap; original annotated images https://drive.google.com/file/d/1Z_0ltnRy6qiTTQaMB1y1m6OM1AHS4Y6J/view and https://drive.google.com/file/d/1c8QTQHPm9NuFVLhP09XsNnayNCBzcUMl/view. New compact logo, disable Support component buttons without deleting records, bottom references (63 tables), compact scrollable desktop filters, mobile single-row six controls and secondary overflow, explicit row-click selection before inline drawing (no initial mobile mount), natural scrolling table/drawing/inspector, font boost configurable default 2pt and removed source/status line (metadata retained), intrinsic Inspector layout and provenance section. Existing data unchanged. R04-B 1080 matrix + 999 integrated + 4 touch passed; 236 constrained / min 4px; target improve. Added seven structural checks and six real viewport scenarios; further visual/32-case inspector evidence pending. No merge.

## 10. R05-B measured follow-up
R05 exact run 48941358726: 163/163 source, 1080/1080 SVG with zero reported collisions/clipping/hidden body, 999/999 integration, 4/4 actual pinch, 0/6 owner UI. 315/720 preferred-target limited vs 236 R04-B; min 4 px. Target rose by 2 pt, so counts not directly comparable. Inspector percentage tracks plus gap caused potential overflow; closed provenance content also polluted prior bounds check. CSS gap-aware tracks, intrinsic value wrapping and explicit closed row display, real visible row and range metrics with provenance open/closed. Capture failure screenshots. Improve quantized font fitting candidate search and source face fallback, preserve CAD geometry, fixed under10/under12 metrics. Title exact width measurement. 32 mobile family/width scenarios plus two desktop, both themes, all 63 references at each width where applicable, retain source records. Seven more source checks. New run pending; no claim of visual success or merge. Existing ARC baseline remains unproved.

## 11. R05-C continuation
R05-B Windows source/build succeeded; actual browser owner scenarios incomplete, 40 aggregate straight-line ink increases reported (not strict zero). Corrected actual pre-selection dock and bottom source reference obstruction, source-mode assertions now verify metadata; source sheet identity attached after mount for measurable bounds. Existing read/focus actions retained; smallest glyphs listed first in readable reader, preserving source indices, mobile reader opens when below 12px. Matrix uses complete typography settings rather than first select only; compare new results carefully against fixed thresholds. Source Wbol/Wbpi header evidence carries exact schedule and construction tokens without unit invention. Reviewed three API6B source headers (2000/3000/5000 psi), mixed inch-based bolt values and unspecified units; not promoted. 138 candidates, 172 ambiguous unit columns, 40 physical gaps and 8 reference symbols still open. Seven additional checks. No merge.

## 12. R05-D continuation and independent reviewer preparation
R05-C source and production build passed; Chromium run 48945959932 was still executing when reviewed. R05-D: allocate aggregate straight-line ink budget across labels, configurable dimension reader with persisted Auto/Open/Closed and refreshed actual glyph ordering, actual filter drawer navigation in owner UI test, three API6B source tables (30 data rows, 43 columns, pressure headers 2000/3000/5000 psi; exact raw headers and cells, no conversion or inferred geometry), source audit integration. Reference count becomes 66 (66 files, 1026 rows, 135 remaining candidates if all original classifications unchanged). 40 geometry gaps and 8 reference entries remain unresolved. Added seven falsifiers, new CI pending. IR prompts prepared separately using Common/onboard-ir controlled disclosure. Stage 1 only original intent/base and sources; Stage 2 candidate, prior results and limits, not sent to a reviewer yet. Do not merge.

R05-C run completed after R05-D was committed: 177/177 source, 1080/1080 matrix, 999/999 integration, 4/4 touch; 34 measured owner scenarios, 24 fully completed, 10 strict locator ambiguity failures on nested source-note summary. Fixed direct outer summary locators and retain original assertions. R05-C fixed thresholds: 104/720 below10px,148/720 below12px, min4px,43 aggregate ink increases. Matrix controls changed vs R05-B so comparison is not isolated production gain. R05-D source/audit/build passed on 1276d28; updated runtime exact HEAD still needs verification. No merge.

## 13. R05-E continuation
R05-D exact runs still active when this batch started. Ten BS10 original sources expose 321 rows, 23 fields each; 48 raw weight-cell differences retained rather than normalized. Source column evidence records duplicate column positions and explicit kg labels; uncertain units not inferred. Partial pack failure no longer hides other successful references. Reader and indexed focus consume shared source-node order (reference/source sheet values included); reader count uses actual glyph height, persistent open/closed/auto exercised in real browser and reload. Clearance extends to polylines/polygons, positive growth includes static labels; curves and stroke thickness remain unproved. No fabricated physical geometry. New 7 tests, exact runtime pending. IR Stage1 preserved, Stage2 delta planned.
