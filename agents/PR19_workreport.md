# PipeSpec DB — SVG and specification workspace correction
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Correct dimension-to-geometry associations and expose all source-backed component data without drawing obstruction |
| Source task | Owner screenshots 1–5, 8 Dec 2026 |
| PR number | #19 |
| Branch | fix/pipespec-svg-spec-dock |
| Base commit | 36b565f4108424652d7f751683d4716f7578ed3d (PR 15; screenshot catalog matches 10,741 indexed rows) |
| Current HEAD | Original tested PR19 head ea2c7a1d; stacked merge 10607fa7; integration branch extends that merge |
| PR status | #19 merged into already-merged #15 branch; not integrated into Main; follow-up integration PR to Main |
| Current stage | S08 / OnBoard IR exposed review and Main integration |
| Last completed stage | S06/S07 exact-head source and browser execution |
| Engineering status | Shared UI/property/slot corrections committed |
| Validation status | Original final head 22/22 source tests, 258 matrix cases, zero measured clipping/collisions/hidden source lines; integration SHA not yet tested |
| Current blocker | None for implementation; individual engineering anchor audit remains open |
| Exact next action | Integrate the existing SVG delta onto Main through a draft PR; run its exact merged-tree CI and address 6 px text/semantic oracle gaps |
### Handover in 60 seconds
PR19 merged at 16:40:25 UTC into fix/db-svg-mobile-audit after PR15 had already merged to Main. Main 2b508b2 does not contain the SVG delta or this report; parent branch at 10607fa7 does. Original head ea2c7a1d passed 22 source tests and a 258-case Windows Chromium matrix. 6 px smallest text remains a readability concern; measured collisions/clipping/hidden lines were zero but these observations are not asserted by the matrix. Six reducer records have original OD/H data but no geometry type. Prior exposure to producer findings: not cold or independent. Next: draft integration PR to Main, exact merged-tree tests, then S08 corrective production work; no solver scope.
## 1. Mission and engineering intent
Display traceable physical dimensions and identification for nine catalog families, avoid incorrect interpretation during piping design, preserve source units and explicit unavailable values. No changes to solver or database numbers. No fabricated dimensions or fallback geometry. Keep native original drawings and existing navigation.
## 2. Mission status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| RCA | P0 | ACCEPTED | 1 | Source inspection, screenshot/catalog reconciliation |
| Shared fact display | P0 | IMPLEMENTED | 2 | dimensionDisplay, valveCanvasPolicy, diagnostics |
| Blnu1 slot correction | P0 | IMPLEMENTED | 2 | source SVG coordinates |
| Gflt1 missing thickness distinction | P0 | ACCEPTED | 1 | normalized GASKET FLAT_RING NPS 1/2 CL150 RF |
| Resizable split and HUD | P1 | IMPLEMENTED | 2 | index.html and CSS, auto-fit |
| All-family corpus/browser tests | P0 | IN_PROGRESS | 2 | 10,741 source rows examined; browser pending |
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

## 4. Stage 2 implementation and validation
Production commit: 95b6d92baab9df74c956967132b9de0e95453ca0. PR #19 created with PR #15 as base because main is not the matching catalog. This same report renamed from PR_PENDING. No merge.
### Actual normalized row scan
The exact committed dimensionDisplay and componentSpecFacts source was evaluated against every normalized pack referenced in db-index, de-duplicated by ID. Non-null primitive properties in dimensions, weights, dimensionValues and bolting were independently compared to projected facts by path/key and value (numeric rounding tolerance 0.000501). This checks extraction, not browser rendering or the correctness of original source tables.
| Family | Rows inspected | Facts projected | Missing nested non-null | Mismatch nested non-null |
|---|---:|---:|---:|---:|
| PIPE | 489 | 3423 | 0 | 0 |
| VALVE | 723 | 6935 | 0 | 0 |
| FLANGE | 898 | 12638 | 0 | 0 |
| FITTING | 4384 | 18903 | 0 | 0 |
| GASKET | 675 | 5043 | 0 | 0 |
| LINE_BLANK | 222 | 1554 | 0 | 0 |
| SUPPORT | 2 | 7 | 0 | 0 |
| REDUCER | 3208 | 9624 | 0 | 0 |
| OLET | 140 | 1400 | 0 | 0 |
| Total | 10741 | 59527 | 0 | 0 |
Support identity absent in first scan; corrected by adding supportKind/attachmentRule; reducer/olet/valve subtype fields also explicitly supported. These counts are for the first implementation commit, before follow-up refinements.
### Falsifiers
- Critical F1: Blnu1 center-to-center anchor must align top horizontal dimension, thickness at right vertical, inner diameter on inner span. Source coordinate comparison completed; actual rendered placement pending.
- Critical F2: structured non-null property cannot be omitted or changed. First implementation scan: 10,741/10,741 rows, zero nested omissions/mismatches. Null gasket thickness preserved. Flat top-level fields and final revision remain to re-run.
- Critical F3: HUD cannot intersect drawing region after opening, dragging, resize and zoom. CSS separation implemented, real browser pending.
- General F4: draggable separator changes width, keyboard works and persisted value survives reload. Browser pending.
- General F5: component switching, mobile HUD and copy controls remain usable. Browser pending.
### Decisions / remaining work
No production data values changed. Existing support defaults identified, not introduced. No added runtime gates. No local D: checkout; connector reads/writes available, local Git clone could not resolve host. Use Windows CI browser runner for final verification. Do not use previous PR15 passing checks as proof of PR19. Correct remaining original DXF slot placements only when backed by actual geometry, not arbitrary visual arrows.

### Verification execution
Two DXF Symbol Library QA workflows completed successfully on e1c4d2b773f8a5bc7a9b0f762615192def3bc442; neither proves layout. Added separate non-required real Chromium regression workflow on Windows D: with nine families, zoom/fit, drag, keyboard, persistence and mobile/tablet separation; exact current head results still pending.

## 5. Stage 3 — dimension engineering (owner follow-up)
### Reconciled prior head
4f9e472575db95b77943132060b03cc58bc848b2: PipeSpec workspace regression run 48097901568 job 147588932604 passed all 11 source tests and actual Chromium interaction; 11 evidence files uploaded, artifact 16184935811. Two DXF QA runs 48097912782 and 48097912983 succeeded. This evidence is for the prior head only.
### Additional engineering items
| ID | Type | Priority | Status | Summary |
|---|---|---|---|---|
| ISS-009 | Defect | P0 | IMPLEMENTED | Pipe1 used fixed outer radius 720 and inner radius 515 for every selected OD/schedule; now draws actual selected OD:ID ratio |
| ISS-010 | Defect | P1 | IMPLEMENTED | Flat gasket assembly sketch does not express selected annular proportions; accurate plan view and original source link |
| ISS-011 | Defect | P0 | IMPLEMENTED | Concentric reducer large OD lacked native dimension; witness from actual CAD body (7534,12918 and 7534,17233), not arbitrary template |
| ISS-012 | Defect | P1 | IMPLEMENTED | Fixed CSS 124-unit native label override ignored slot font attributes; source slot typography honored |
| DEC-002 | Decision | P0 | ACCEPTED | Pipe and flat gasket drawings use exact source dimensions; partial rows render only known geometry. No invented bore. Weight stays a DB property. Original DXF link retained. Generic unbound arrows suppressed on the four corrected symbols only; other symbol mappings await full native review. |
| RISK-002 | Risk | P1 | INVESTIGATING | Native label readability across remaining 24 symbols and real viewport text collisions |
### Actual source inspection
All five pipe packs read and de-duplicated: 489 rows, 476 positive OD, 384 positive ID, 380 physically valid OD+ID, 381 positive wall, zero OD/ID/wall conflicts among positive wall and valid OD/ID using existing 0.100001 mm tolerance. Partial records are explicit rather than filled with fabricated bore geometry. Ftbw9 source green length arrows y=11787; black large-end outside straight outline y=12918 and 17233 at x=7534. New witness placement is source-coordinate anchored.
### Implementation and proof plan
Three critical falsifiers: source ratio and dimension tip coordinates match every available pipe/flat gasket record; no bore/physical thickness fabricated on missing/invalid source; concentric reducer new witness begins at verified CAD endpoints and is omitted without source OD. Two general: exact native value labels remain legible/non-overlapping at actual fit; all nine family switching and divider/zoom/mobile regression remains successful. Stage 3 final-head Windows Chromium pending.

### Stage 3 actual source-model execution
Production commit 228ad2b2584bd20a01cc9f3578066fcd62cc6131: directly executed exact section renderer against 489 real pipe rows (380 complete, 109 partial) and 220 flat ring gasket rows (220 complete annular geometries; all 220 have no source axial thickness). Zero invalid ratio/NaN/missing-bore fabrication results in the executed scan. Original reducer source upper/lower witness coordinates independently matched both source black body lines and the generated dimension geometry. Follow-up preserves Save View by versioning only the changed section view layouts: old CAD offsets are intentionally ignored, new user settings retained. No data files changed. Browser label collision assertions and numerical arrow-tip tests added; final-head run pending. Scope remains four corrected source symbols plus shared native typography; remaining 24 source symbols not yet individually geometrically audited.

## 6. Stage 4 — native dimensions and compatibility
Prior head f58f283ec0e8444b81b26ed95b4ee7c13e50ae4e: Windows run 48101203384, job 147600693195, 14/14 source tests and actual browser step passed; artifact 16187210253 (12 files); DXF QA 48101219790/48101219765 passed.
| ID | Type | Priority | Status | Summary |
|---|---|---|---|---|
| ISS-013 | Defect | P0 | IMPLEMENTED | Ftbw6/7 top horizontal dimensions are both run C-E, not branch; native left vertical is branch C-E, new separate run OD uses original end-outline coordinates |
| ISS-014 | Defect | P1 | IMPLEMENTED | Gate/globe/control/swing/wafer/butterfly existing dimensions populated where source fields exist; ball handle dimension remains unresolved |
| ISS-015 | Defect | P0 | IMPLEMENTED | WN weld diameter vs SO bore now explicitly selected, no cross-fact substitution |
| ISS-016 | Defect | P0 | IMPLEMENTED | Forged fitting and lug valve no longer routed to incompatible BW/wafer drawings when explicit connection exists |
| ISS-017 | Defect | P1 | IMPLEMENTED | Anchored slot names unique; stop picking another nearby slot's text; preserve source label prefixes |
| DEC-003 | Decision | P0 | ACCEPTED | Live original DXF geometry only carries mapped dimensions; unbound facts stay in source-backed dock instead of percentage overlay arrows; unsupported native drawing explicitly unavailable; existing support schematic retained |
| RISK-003 | Risk | P1 | INVESTIGATING | Native text collision, partial source availability, ambiguous original ball valve handle and remaining source-specific dimensions |
Source observations: Ftbw6 top arrow endpoints x7678/11585/15492, left vertical y13097..17008; run OD black end tangent at x7871 y14938..19080. Ftbw7 x9710/10803/11896, vertical y14371..15465; run OD x9764 y14886..16045. Valve source blue markers inspected on original 7 assets; added slots use existing CAD dimension scaffold, not estimated coordinates. Flange source properties are not interchangeable. No catalog values altered. No runtime qualification gates added. S04/05 results reconciled below.
### Stage 4 follow-up
Removed legacy valve F2F-only artifact suppression that otherwise removed newly restored native dimensions. Butterfly original top/side dimension semantics remain ambiguous; removed tentative additions rather than label an unverified feature. Ball and butterfly F2F preserved, all other fields in DB dock. Browser matrix selects actual highest/lowest coverage rows for each resolvable symbol, does not fabricate a missing-data row; separately reports symbols without any actual compatible row. Three desktop/tablet/mobile viewport widths measure native text collisions and source-fact availability; source invariants asserted, collision findings recorded for correction. No test result claimed before execution.

### Stage 4 execution and corrective follow-up
Exact head 40461c9 run 48104425532, job 147612182961: 17/19 source tests passed; two failed on invalid empty artifactBoxes in Ftbw6/Ftbw7. Chromium step executed 168 actual-row viewport cases and logged zero collisions and zero original matrix failures, but this result did not assert every expected slot populated, and cannot establish tee completeness. Removed empty array declarations and strengthened the matrix to normalize every binding before selecting rows and compare actual populated slots against available source facts. Direct exact-head pure source evaluation: 4384 fitting rows, 3934 compatible, 450 unmatched; 2509 tee records, 1777 unequal run/branch values, zero semantic mismatches; 723 valve rows, 688 compatible, 35 lug rows intentionally unmatched, zero wrong wafer routing. Three DXF asset QA runs successful; final corrected candidate rerun completed below. Matrix catalog also identified 6 reducer records without compatible source mapping and 2 support records handled separately by existing support schematic. No unsupported geometry generated.


### 8 Dec 2026 — exact-head CI and artifact reconciliation
- Stage 3 f58f283ec0e8444b81b26ed95b4ee7c13e50ae4e: 3/3 discovered push/PR workflows passed (48101203384, 48101219790, 48101219765); all three job logs inspected. Windows D: Chromium 134, Playwright 1.51.1, 14/14 source tests, browser script exit success. Stage 3 separately reported direct source-model audit 709 rows, 1676 dimension pairs, zero mismatches; not browser evidence. Downloaded artifact 16187210253, verified SHA256 82a5cbe677a9ef349ff5c0f66ddfdef23c49d6a8a6ba38df140b672d3c9a21d3, 11 PNGs + JSON. Inspected screenshot montage and JSON: 20 layout contexts (9 families twice + tablet/mobile), minimum separation 4 px, three pipe labels pairwise nonoverlapping; OD 10.3, ID 6.84, wall 1.73 mm. Gasket OD 48/ID 21 mm. Saved view version source-section-v1 and scale asserted, divider drag/keyboard/reload and mobile hidden divider asserted by passing browser script. No claim of saved SVG view reload from that assertion alone.
- Production head moved to b856857d6dda51dce0e9db6871afac79d69889fd. Four discovered push/PR workflows passed: 48104926350 (job 147613957287), 48104926530, 48104946614, 48104946527. All four job logs inspected; some step summaries lagged completed logs. Windows source 19/19, native matrix 168/168, 0 failures, 0 collisions. Downloaded artifact 16186123982; SHA256 a1ab08eb4e50046160877cfcfaab1e0e90b67bbb8adfb68e1dd546155b12464a matches; 11 PNGs + 2 JSON. Inspected montage and JSON: 20 layout contexts, min separation 4 px; 56 selected real rows across 28 symbols and three widths, 168 OK, zero overlaps/unbound labels, 483 populated and 147 not-populated slot observations (not automatically defects). No unrepresented symbol in matrix; 493 unmapped rows (450 fittings, 35 valves, 6 reducers, 2 supports). Current fitting screenshot explicitly shows unavailable SVG, unlike prior elbow screenshot; support schematic retained. Matrix is sampled browser evidence, not independent engineering certification of all anchors.
- Critical falsifiers: (1) pipe label collision/incorrect annulus: no measured collision, 6.84/10.3 matches inner/outer ratio; source model scope separate. (2) wrong or fabricated source mapping: 168 matrix cases pass expected slot checks, 493 unmapped rows remain explicit; 24-symbol independent geometric audit still open. (3) HUD overlap: 0/20 measured intersections on each archive, minimum 4 px. General: (4) divider drag/keyboard/reload and saved view version/scale passed browser assertions on Stage 3; (5) nine family switches, tablet and mobile separation passed; no exhaustive mobile interactions claimed.
- RISK-004: test tooling npm reported one high severity vulnerability on Stage 3; inspect dependency advisory, update compatible Playwright version separately; runner Node action deprecation also noted. No production dependency change in this reconciliation.
- Next 1: independently audit 24 remaining original source symbols against CAD anchor semantics; prioritize ball/butterfly ambiguity rather than treating asset QA as engineering proof. Next 2: classify 493 unmapped rows by connection and source availability, implement only supported mappings and repeat 168-case matrix plus 20 layout checks; preferable to forcing incompatible drawings. Stage 3/4 CI evidence validated; engineering audit remains in progress. Draft remains stacked on PR15; no merge. This documentation commit changes SHA and does not itself inherit exact-head CI status.

## 7. S06 — actual original CAD coverage
Owner authorized OnBoard IR continuation. Read SKILL, PROTOCOL, METHODOLOGY, CHECKLIST from Common/main; producer has prior exposure, hence SELF_REVIEW, not independent Stage 1. Baseline e3623a974fd4b5c58fcb9ff15c000c46f6c7678f. Original normalized source and CAD paths and exact blob identities retained in source-expansion-index.json. 450 forged rows: 198 threaded +252 socket weld; 35 lug valves. Converted 15 actual source DXFs; only model LINE entities (two non-plot VIEWPORT entities in lug file), source body 7/4 color coordinates unchanged apart from Y orientation and 5-decimal serialization. Original dimension region selections explicitly recorded; unbound markers/scaffolds omitted, all data retained in dock. Street elbow reference-only because source dimension semantics are not resolved; no invented values. 6 UNKNOWN reducer rows from Reducers80.csv have no shape-type column. Do not infer concentric/eccentric; provide DB facts and explicit unavailable geometry. No new database defaults. ISS-018: missing compatible forged and lug drawing; implemented. RISK-005: precise semantics of remaining source dimensions and native label clipping; validate via real browser. ISS-019: generic missing-slot geometry cleanup may erase body; new source groups hidden by exact slot identity only. DEC-004: source-preserving LINE conversion instead of a substitute schematic. IR independent review still not executed. Exact-head validation pending.

## 8. S07 — source dimension identity and sheet readability
S06 production head dae3fb508dac7b4a2819ae32706cf7fef0322cb2 adds 15 source-derived assets, 2,827 original body LINEs, 23 explicitly positioned native slot bindings. Direct live selection execution on 5,018 unique fitting/valve records from the four inspected packs found zero missing/wrong connection routes; full 10,741-record CI census added, not yet executed on new head. S07 corrects HUD identity by source path rather than human label, counts distinct mapped facts separately from repeated dimension occurrences, preserves DB-only properties, and expands mounted viewBox to include measured native glyph bounds without changing geometry/anchors. Original converted assets use their own scale-relative viewBox instead of 450-unit fixed padding; legacy original assets use relative padding. Browser matrix extended from 28 to 43 symbols (target 258 sampled actual-row viewport cases), records clipped text, minimum glyph height and hidden source body lines. Collision/clipping observations must be reconciled, not assumed absent. Independent raw DXF scanner test compares every retained original body line coordinate and reproducible asset/slot output; full-catalog source compatibility/DB visibility tests added. Three critical falsifiers: wrong source family, altered native body geometry, missing/false source fact identity; two general: actual text fit, HUD/resize/mobile. Latest exact-head results pending. Six reducer types remain UNKNOWN in original matrix; no invented shape. Prior authorship disclosed; independent cold reviewer not dispatched.

## 9. S08 — exposed review and delivery reconciliation (2026-12-08)
Original candidate ea2c7a1d9fcd191c91469f381afc7012cc12c2c7, stacked merge 10607fa71aa05b6f3d9470aa129882deb26f2e3b, Main at inspection 2b508b209a7792f28efc03a43870a99721bc5fcb. Compare Main...stacked merge: 13 ahead, 23 behind; the listed changed paths on opposite sides do not overlap. PR19 closed/merged to the parent at 16:40:25 UTC; PR15 had merged to Main at 15:57:38 UTC. This is a delivery defect, not a reason to discard the SVG implementation. Follow-up integration branch fix/pipespec-pr19-main-integration preserves all history; no merge authorization inferred. No production code changed in this review update.

| ID | Priority | Status | Finding and next action |
|---|---|---|---|
| ISS-020 | P0 | IN_PROGRESS | PR19 not reachable from Main. Integrate same WBS via follow-up PR against Main and verify merged tree. |
| ISS-021 | P1 | INVESTIGATING | 6 px minimum actual glyph height; nativeLabelBounds expands viewBox without readability optimization. Measure per-symbol/per-width glyph distribution and implement non-overlapping adaptive dimension layout rather than arbitrary enlargement. |
| RISK-006 | P0 | INVESTIGATING | tests/pipespec-symbol-matrix.mjs computes expected facts with production factForSlot and selectDxfSymbol; wrong but internally consistent dimension association may pass. Independently derive source-column/arrow endpoint cases and seed swapped paths. |
| RISK-007 | P1 | INVESTIGATING | matrix reports collision/clipping/hiddenBody but asserts failures only; actual run measured zero. Add independent regression checks without production admission restrictions. |
| QST-001 | P1 | INVESTIGATING | Six UNKNOWN rows in reducers-sch80-wave1.json source Reducers80.csv blob 33a85630d2aa8b5e1f258ab0d9d648bcc4b91acc has duplicated size/OD header, length and weight matrices, no concentric/eccentric designation. Do not infer type; locate authoritative source or permit explicit user type selection with provenance. |
| RISK-008 | P1 | INVESTIGATING | Coverage is native asset selection, not complete dimension annotation. Ftsc5 reference-only has zero bindings; 2,704 missing slot observations and 21,358 DB-only facts require source semantic classification, not fabricated arrows. |

### Exact-head validation and falsifier reconciliation
Windows D: workflow 48108355400, job 147626192272, exact candidate ea2c7a1d: 22/22 source tests, 258 cases, 0 failures, 0 collisions, 0 clipped, 0 hidden source body lines, minimum glyph height 6 px. Artifact 16188243473 recorded SHA256 713f68051d5ab943bd4a4ddd9801dea386c5a25d63f3ff98927274d87e44d90a (archive metadata only; bytes not independently downloaded here). PR DXF QA runs 48108374602 and 48108374599 succeeded. 10,741 records; 10,733 native mapped, 2 separate supports, 6 unknown reducers; coverage 10,733/10,739 = 99.9441% excluding supports (10,733/10,741 = 99.9255% including supports). 43 represented symbols, 485 expansion records, 34,296 expected native slot observations, 2,704 missing, 21,358 DB-only facts.

Critical C1 wrong source family: exact-head source test passed 485 expansion mappings and six unknowns; original reducer CSV inspected, no type column. Critical C2 source-body mutation: exact-head test independently scans 2,827 original color 4/7 LINE members and coordinate parity; browser measured zero hidden source lines. Critical C3 wrong dimension identity: source tests and browser expected-slot assertions passed, but independent swapped-path negative control NOT_RUN; same matcher used by expected and actual, so physical semantics not fully proven. General G1 clipping/collision: zero observed across 258 cases, readability remains open at 6 px; deliberate seeded clipping NOT_RUN. General G2 integrated HUD/zoom/divider/keyboard/reload/mobile: workflow browser step successful, script assertions inspected; integration SHA not yet tested. No independent cold Stage 1: reviewer has seen candidate and producer assertions. Review type exposed SELF_REVIEW; no Owner acceptance or release claim. Preserve exact original and candidate identities for a genuinely cold reviewer.

Next 1: integrate 82 changed paths from stacked PR19 without replacing Main's unrelated 23 commits; run 22 source tests + 258 sampled browser cases on actual merged tree. Next 2: S08 adaptive readable dimension layout and independent semantic controls covering 43 symbols/23 new bindings/6 unresolved reducers. Prefer this to arbitrary font enlargement or invented geometry. All changes remain within PR19 WBS; follow-up PR is delivery vehicle, this file remains native report.

## 10. S08-B — implementation start
Stage 1: inspected PR20 integration CI, exact candidate a4a98052; five PR workflows succeeded but dedicated workspace workflow only triggers on push to old PR19 branch or manual dispatch, so 258 cases were not executed on merged tree. ISS-022 P0: wire workspace workflow to PR changes (test only, not required branch protection). ISS-021: adaptive native text sizing using mounted measured bounds, preserve source anchor coordinates and source geometry, compare label collisions and host clipping before accepting each growth. User control allows original size, automatic UI font target, or selected pixel target; no engineering defaults. Re-evaluate at fit/HUD resize, keep pan/zoom interactions. Independent source semantic check for unequal tee run/branch and swapped paths; seeded clipping/collision/hidden-body checks at actual browser boundary. No unrelated solver changes. Existing PR19 report remains authoritative.

### S08-B production changes
Adaptive native label growth in measured screen space; source anchors, geometry, text and value paths unchanged. Original/Auto/12/16/20 px user preference persisted; Auto derives from UI font, not a physical default. Limited labels stay visible with advisory readout and zoom/Open available; no forced growth. Recompute on mounting, HUD/host resize and Fit/Reset; stale async mount callbacks ignored. Matrix now asserts measured clipping/collision/hidden-body regressions and exercises negative checker controls on actual observation copies; these are not seeded DOM mutation tests. Tee tests compare both run values against independent raw run field and deliberately swap branch path on unequal real record. Workflow PR paths enabled for merged-tree CI; no branch protection added. Production code and test changes in same atomic commit; execution pending. Remaining: actual UI measurement under saved manual zoom, independent all-symbol anchor audit and six unknown reducers. No merge.

## 11. S09 — physical dimension reconciliation
Stage 1: S08 exact merge 097401c5 passed 27 source tests and 258 browser cases; 51 adaptive cases, 30 limited, minimum 9.99998 px, zero measured clipping/collision/hidden lines (workflow 48111381924). ISS-023 P0: original Ftsc5 CL3000/6000 metric CSVs contain independent female A/FMCtrToEnd and male J/MCtrToEnd columns, all 18 normalized rows omit both. DXF female end vertical centerline x789.54, y740.55 with larger threaded outline; male horizontal end x1130.94, y440.55 with smaller outline; green handles 2A9–2B3 horizontal C-E, 2AB/2AC and 2B4–2BD vertical C-E. Restore both source columns, preserve original IDs/units/weight, regenerate only changed rows and drawing with original scaffolds. ISS-024 P0: socket diameter from source SocketDia is labeled OD by dimensionDisplay; correct semantic presentation without changing persisted legacy field. S09 is exposed review, not independent approval. Falsifiers: unequal female/male source values, wrong path/anchor, changed original geometry, source-catalog identity/weight preservation, real UI at three viewport widths. Next investigate residual text fit and remaining unbound source-backed facts; no guesswork or solver changes.

### S09-B production changes
Recovered both source A/FMCtrToEnd and J/MCtrToEnd values in parser and all 18 committed metric street-elbow rows; 36 previously discarded values restored, original IDs/source row numbers/weight preserved. Source completeness status now uses both end lengths, not a nonexistent generic C-E. Reproduced Ftsc5 original DXF asset before change, then retained 217 original body LINEs plus 19 green scaffold LINEs in 2 distinct groups. Horizontal male witness x789.54–1130.94 and vertical female witness y440.55–740.55; top larger female threaded end and smaller right male end per original linework. 2 strict source paths, no fallback. 252 socket-weld source SocketDia fields now display Socket dia while preserving legacy field and units. 25 original expansion bindings total. Tests compare actual CSV rows/columns, distinct raw values, swapped/missing source paths, source arrow endpoints and full regenerated assets; live preference control checks source geometry invariance. Existing report retained, unrelated data untouched. S09 execution pending; no independent cold verdict or merge. Remaining 43-symbol full physical audit and 30 space-limited cases are not claimed closed.

### S09 CI reconciliation and derived search index correction
Exact candidate fcbb5727, tested merge 7f695d43, Windows run 48114625802/job 147648567654: 31/31 source tests, 258/258 browser cases; 2,827 original body LINEs, 25 bindings, 34,332 expected populated slots (+36), 2,704 unavailable slots, 21,358 DB-only facts; zero collision/clipping/hidden source body/failure; 53 adaptive cases, 30 limited, minimum 9.99998 px. Pipe Span browser job passed. PipeTools foundation failed solely at preexisting generated search index sync because restored street-elbow completeness changed 18 dataStatus values. ISS-025: update exactly 18 search entries to source-derived READY, leave 10,723 other entries byte-equivalent after JSON parse and preserve all IDs/order. DB family index counts unchanged. Follow-up candidate requires exact merged-tree rerun; no test suppression. Prior S08 evidence ZIP 16188539665 downloaded and independently SHA-256 verified 3d503aa1223811d8712e244df10916be84e59be638ae24ca62c9e35ec7b8e2f5; all 30 limited cases occur at width 390 in 21 symbols. Matrix harness Auto target 13 px differs from real toolbar CSS 11 px; do not interpret matrix as exhaustive real pane fit proof. Next focus actual mobile layout/readability and remaining source binding audit. No merge.
