# PR Mission Control
| Field | Value |
|---|---|
| Mission | Restore source-backed discoverability for every PipeSpec tab/type |
| Source task | Owner: Fitting > Buttweld missing; audit all types |
| PR | #29 (draft) |
| Branch | fix/pipespec-catalog-filter-reconciliation |
| Base | 5cb45b05d069c20254480c3d189f69eaf96468df |
| Current HEAD | DB-B2A.2 elbow/return candidate; exact SHA recorded by Git |
| PR status | Open draft |
| Stage | 7 — DB-B2A buttweld source expansion |
| Last completed | DB-B2A.1 stub ends validated |
| Engineering | 9 families, 12,651 canonical records; 967 new elbow/return records |
| Validation | Stub-end CI 5/5, 74/74 tests, 258/258 browser cases; DB-B2A.2 source facts verified in V8; CI pending |
| Current blocker | None operational; CI evidence pending |
| Exact next action | Verify elbow/return CI; reconcile 10 Ftbw reference tables, then 75 forged/valve/auxiliary candidates |

### Handover in 60 seconds
3,898 BW fitting rows lack end metadata; 2,050 reducing tees have combined NPS; 489 pipes lack subtype; six UNKNOWN reducers are not in index selector; 35 RF lug valves lose facing. Distinguish forged rating from wall schedule without changing source values or IDs. Existing source coverage is incomplete. Do not claim all raw sources promoted or browser verified. Highest risk: search and table diverge. Shared projection, real-data tests and Chromium subtype traversal now implemented. Final production candidate CI passed; DB-B source promotion remains.

## 1. Mission and engineering intent
Make dimensions and weights retrievable under the correct physical component identity. Preserve raw values, provenance and row IDs. No fabricated values, mocks, new gates or solver edits. Explicit non-goals: full raw source expansion (DB-B), merge, numerical requalification of source tables.

## 2. Mission status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Inventory | P0 | DONE | 1 | 9/9 counts match |
| Classification and paired size | P0 | VALIDATED | 4 | 3,898 BW; 2,050 tees; 489 pipe |
| Dynamic facets and facing | P0 | IMPLEMENTED | 3 | 6 unknown reducers; 35 lug |
| Ratings and search parity | P1 | VALIDATED | 4 | mixed schedule/rating |
| Real data and browser | P0 | VALIDATED | 4 | 62/62 source tests; 258 browser cases |
| Source promotion | P1 | IN_PROGRESS | 5 | DB-B, 914 raw CSVs in 34 folders |

## 3. Engineering item register
| ID | Type | Priority | Status | Summary | Current PR |
|---|---|---|---|---|---|
| ISS-001 | defect | P0 | VALIDATED | BW metadata missing | yes |
| ISS-002 | defect | P0 | VALIDATED | combined NPS mismatch | yes |
| ISS-003 | defect | P0 | VALIDATED | PIPE subtype missing | yes |
| ISS-004 | defect | P1 | VALIDATED | UNKNOWN reducer inaccessible via type | yes, expose without guessing |
| ISS-005 | defect | P1 | IMPLEMENTED | LUG RF filter cleared | yes |
| ISS-006 | defect | P1 | VALIDATED | rating and schedule conflated | yes |
| ISS-007 | gap | P1 | DEFERRED | missing raw source component variants | DB-B |
| ISS-008 | defect | P1 | IMPLEMENTED | non-contextual facets | yes |
| ISS-009 | debt | P2 | DEFERRED | older coverage ledger inconsistent | DB-B |
| RISK-001 | risk | P0 | VALIDATED | runtime/search divergence, real browser coverage | yes |
| DEC-001 | decision | P0 | ACCEPTED | project classification at shared read boundary; leave immutable source packs and compact index format intact | yes |

## 4. Implementation stages
Stage 1 findings and intent; Stage 2 rename report after PR creation; Stage 3 production classification, filter/UI/search; Stage 4 real data and browser verification. Test actual catalog IDs, missing/contradictory metadata, paired sizes, RF lug, unknown type and all tab selectors. Proceed with warnings; no gates.

## 5. Stage 2/3/4 evidence and current status
PR #29 created; report renamed to agents/PR29_workreport.md. Production commit 5edf94b, real-data and browser test commit cf9fdd7, reducer source preservation assertion 87530f8. Exact candidate JS declarations evaluated with real repository packs and compact index in a V8 isolate (not full Node/Chromium): BW 3898/3898 local and global, SW 252, threaded 234; reducing tee exact pair 2050/2050 and run size 2050/2050, zero unexpected reversed pairs; reducer UNKNOWN 6, compact Pipe 489, compact RF Lug 35; Fitting/Reducer 7592 identity records with zero parity mismatch; forged rating totals 48/177/177/84 for 2000/3000/6000/9000. No raw dimension changes. CI started on prior candidate; final candidate CI pending. Added RF Lug search inference correction. Local git checkout unavailable (DNS); existing Windows D: CI executes real Chromium. No new operational gates. No merge. DB-B remains: all 914 original CSVs; identify unrepresented types, physical source values and downstream coverage.

## 6. Final production candidate CI — 2026-12-09
Head 805df70639b5afc674b1b2f1537ef5479dc5fd54; tested PR merge ref 5f0f566136a1ab06e38f49d2666a4c544e796ba0 against base 5cb45b05d069c20254480c3d189f69eaf96468df. All five workflows and nine jobs succeeded: DXF 48271404283, CI 48271404572, source expansion 48271404158, workspace 48271404266, PipeTools 48271404423. Windows D:\pipespec-workspace job 148189919872: 62/62 Node tests, zero failed/skipped; Chromium 134, 258 native matrix cases, zero failures/collisions/clipping/hidden bodies; 10,741 rows, no unrepresented types, eight unmapped native records (2 support, 6 reducer). Three visual negative controls; 52 adaptive cases, 15 typography-limited cases (minimum ~10px). Source diagnostics: 2,534 missing expected slots, eight geometry inconsistencies, 424 typed reducers missing small OD; no full physical source certification. One high-severity npm audit warning in browser tooling, identity not established; Node action deprecation warnings. Artifact: https://github.com/reallakshman19/PipeComponentData/actions/runs/48271404266/artifacts/16267948410 (13 files; upload verified, contents not independently inspected). No merge or production edits. Next: DB-B inventory 914 CSVs, then reconcile 8 geometry inconsistencies and 424 missing reducer small OD records against sources, retaining unresolved values. This report-only successor is not itself the tested SHA.

## 7. DB-B Stage 5 intent (2026-12-09)
DB-A latest head ed413ba passed five exact-head workflows. Owner authorized proceed. Continue PR29 without merge. 914 CSVs in 34 folders; 374 filenames identify alternate imperial units; 35 runtime packs, 250 source references including two project support defaults. Produce a deterministic source-path coverage inventory (do not mistake represented files for cell completeness). Prioritize explicit missing source variants: Fswa1/Fswa2 swage and nipples, Blnu3 paddle variants where individually sourced weights exist, Wbol EOL6000 and LOL3000/6000; keep contradictory values and unknown classification visible with warnings. Do not assign ambiguous small-bore valve subtype from filename alone. Existing native geometry must not be reused for unsupported variants. Keep all source data, IDs, units and existing tests; reconcile inventory and runtime search together. Separate deferred specialized flanges, small-bore valve identity, pipets, additional forged fittings, auxiliary DBs and unresolved reducer source cells into next waves.

## 8. DB-B1 implementation and measured reconciliation
Production a7d7fdc8: 817 rows from 11 raw CSVs; Fitting +568 (508 swage nipple, 60 nipple); Line Blank +220 (110 paddle blank, 110 paddle spacer); Olet +29 (7 Elbolet CL6000, 22 Latrolet). Total 11,558, five additional subtype entries. All new rows marked PARTIAL with source warnings; no inferred end/facing/standard, nipple total mass, or blank OD. Raw Latrolet NPS10 class3000 hole 39370 exceeds OD 449.26; keep sourceCell and UNAVAILABLE. Source regression reported 5,176 numeric facts and 394 unavailable facts. Full raw path audit 914 CSVs: 259 directly referenced, 374 alternate-unit candidates, 9 auxiliary unreferenced, 272 unreferenced component/other candidates. All 11,556 non-project rows reference actual CSV paths; 2 support project defaults explicit. This is file-level lineage, not proof every source cell promoted or alternate unit equivalent. See data/audit/pipespec-source-path-inventory.json and scripts/audit-pipespec-sources.mjs.
First candidate Windows workspace run 48278334568 failed preexisting native coverage assertion (568 intentionally unmapped fitting records, no geometry fabricated); build skipped, Chromium reported artifact 404 as secondary consequence. Corrected test keeps original 5,107 fitting/valve mappings strict and separately verifies all 568 new fitting identities have no wrong symbol; 810 new records need native drawing integration, seven Elbolet rows reuse validated matching Wbol2. New regression tests verify all five new subtype identities, 11 source tables, every source fact, source warnings and no incorrect SVG. Remaining source groups: 112 fitting candidates (Ftbw 64, Ftsc 28, Ftsw 20; plus FswaPipeTable auxiliary candidate), 26 valve candidates, 52 specialty flange candidates including Flom, 56 Olet/Pipet candidates, strainers/bolting/orifice outside current scope. Exact breakdown in inventory. No merge.

## 9. DB-B1 verified CI — 2026-12-09
Tested head 12912089e7fba82a7257b4f4fe8b9aac03457c78; checkout merge ref 1f702d4d4b65194e2e3b1ee3a3b1d7c3b20e6178 against base 5cb45b05d069c20254480c3d189f69eaf96468df. Five workflows, nine jobs successful: DXF 48278943366, CI 48278943386, source expansion 48278943518, workspace 48278943400, PipeTools 48278943524. Windows D:\pipespec-workspace job 148216033414: 68/68 tests, zero failures/skips; DB-B1 CF01–03 and GF01–02 all passed, inventory test passed (914 paths; 259 referenced, 374 alternate-unit candidates, 9 auxiliary, 272 component candidates; 11,556 linked rows and two project defaults). 817 new rows from 11 tables, 5,176 numeric and 394 unavailable facts. Chromium 134 packaged workspace step passed including scripted subtype traversal and six search cases; native matrix 11,558 rows, no unrepresented types, 258 cases, zero failures/collisions/clipping/hidden bodies. 818 unmapped overall: 810 new (568 fitting, 220 line blank, 22 olet), eight legacy; seven new Elbolets mapped. No claim of individually rendered unavailable UI for all 810 rows: null mapping tested exhaustively, browser traversal sampled. Prior job 148213909789 failed inherited assertion 568 != 0 at native-dimension-semantics.test.mjs:52; subsequent 404 for /src/db/reducerMatrixDimensions.js after skipped build was secondary. Corrected run retains 5,107 strict legacy connection checks and zero unexpected unmapped. Warnings: 2,534 missing slots, eight geometry inconsistencies, one high severity npm vulnerability (identity not established), Node action deprecation. Artifact uploaded: https://github.com/reallakshman19/PipeComponentData/actions/runs/48278943400/artifacts/16271860408 ; archive contents not independently inspected. Next: audit 112 fitting + 26 valve source candidates; separately reconcile native drawing coverage for five new subtypes (810 rows). No merge; report-only successor not itself tested.

## 10. DB-B2 / DB-C continuation intent
Owner authorized continuation on PR29. Reconcile 112 fitting component candidates, one auxiliary size table and 26 valve candidates without guessing identity. Initial raw witness: Reducers100.csv left OD unavailable for NPS 1/2, right-half same-file size/OD cell 21; investigate independent source-half identity, conflicts and physical applicability before projection. Preserve raw packs and IDs. Prefer explicit source-backed corrections over cross-schedule borrowing. Inspect actual source header/rows, then add reproducible tests; existing Windows workspace CI is the browser environment because local git DNS is unavailable. No merge.

## 11. DB-C reducer matrix correction
ISS-010: 17 raw matrices inspected. Four schedules (20/60/100/140), 44 size cells have explicit same-file right-half OD with matching NPS/DN; four NPS5 cells have conflicting DN125/130 and are not recovered. Production projection uses same-file exact row/size/DN only where left OD unavailable; existing populated values, identities, weights and lengths unchanged. V8 executed production projection on 3,208 unique rows: 384 small OD recoveries, 304 large OD recoveries, 40 typed small OD unavailable, 32 conflicting small-OD identities, 2 non-reducing geometry warnings; 0 changed IDs/weights/lengths. Tests updated with raw matrix scanner and negative controls; full native CI pending. DB-B2 sampled 14 raw files, confirms distinct BW return/elbow/stub, forged matrix, small-bore valve and reference layouts; full production expansion remains. No merge.

## 12. DB-C corrective validation (2026-12-09)
Candidate b55a37d520e9348c479039c299b8a845394c7bab: 4/5 workflows, 8/9 jobs, 67/69 source tests. Workspace run 48291755950 job 148260753318: step 4 source tests failed, step 5 build skipped, step 6 install passed, step 7 browser failed module 404. ISS-011 confirmed inherited exact raw-vs-projected assertion for recovered large OD. Replace only this narrowly identified case with an independent original CSV row, NPS, DN, column and exact fact-object comparison; all other original dimensions and weights retain strict deep equality. ISS-012 missing generated right-table import corrected; add exact canonical recovery counters 384 small, 304 large, 3162 typed mapped, 40 unavailable, 32 DN conflicts, and immutable identities/weights/lengths. ISS-013 CI build now executes independently of source-test failure, browser requires a successful build and real Chromium installation; no application gates or fallback artifacts. Re-executed exact generator logic in V8 with all 17 original CSV contents; byte-identical generated module confirmed (not native Node test). Current corrective SHA requires fresh actual CI. DB-B2 remains 139 candidates. PR remains draft, no merge.

## 13. DB-C verification and DB-B2A intent
Exact f524e21be2cd0c088a824b55f942960b278fb56a: five workflows successful; Windows workspace 48298413553 job 148283858997 logs 69/69 tests, 384 small/304 large OD recovered, 3162 typed mapped/40 unavailable, 32 DN conflicts, 258 browser cases zero failures/collisions/clipping/hidden bodies; 1846 missing slots and eight geometry inconsistencies. DB-B2A: 64 Ftbw candidates include 3 stub-end tables, 51 schedule-specific elbow/return tables and 10 reference-coded tables. First implement short/long stub ends using actual source columns and distinct identities; no substitute SVG. StubEnd5S uses 'od' while 10S/40S use 'do'; source values and column positions retained. Other candidate groups remain pending. No merge.

## 14. DB-B2A stub-end source expansion
126 source-backed rows from StubEnd5S/10S/40S.csv: 63 SHORT, 63 LONG; 21 sizes per schedule and pattern. Exact source columns preserve pattern-specific length and mass, end OD, lap OD, min/max OD and radius; 882 numeric facts independently reconciled in V8, no unavailable facts among promoted rows; no wall thickness or standard fabricated. Source-index totals: 11684 rows, 5078 fittings, 4024 BW; 262 source files referenced, 269 unreferenced component candidates. Native drawings pending for 126 new identities; no borrowed drawing. Dedicated source generator, full-row search aliases, aggregate generic stub-end search, subtype table columns, source tests, browser query cases and count reconciliation. No merge. DB-B2A remaining 51 elbow/return schedule files plus 10 reference-coded tables; DB-B2B 75 files. Full Node/Chromium CI pending.

## 15. DB-B2A.1 CI closure and DB-B2A.2 intent
Exact 9f31a1e98bc4e75aef4c013319df061c4ada26bc: 5 workflows successful. Windows job 148294810793 run 48301534435: 74/74 source tests, 258 browser cases, no collisions/clipping/hidden bodies; 126 stub ends, 882 facts, 11684 catalog rows. Owner authorized next. Import 51 explicit schedule tables in three distinct subtypes: ELBOW_90_SR, RETURN_180_LR, RETURN_180_SR. Preserve raw OD, center-to-end, flat-to-back and total as separate named source dimensions; unlabeled elbow column is not radius or wall. Do not assign governing standard or mass from another schedule. Retain inconsistent source cells with warnings; no generic drawing. Ten reference-only candidates remain for separate reconciliation. No merge.

## 16. DB-B2A.2 elbow and return source expansion
51 original schedule-specific tables parsed: 311 short radius 90 elbows, 345 long radius 180 returns, 311 short radius 180 returns; 967 distinct records. 4042 numeric facts and 171 unavailable facts checked against original CSV row/column in V8; no inferred wall, radius, developed length or standard. Original unlabeled elbow column retained as raw provenance. Return total kept under its own source role, not renamed to developed length. Source geometry convention warnings remain advisory. Index totals 12651 rows, 6045 fittings, 4991 BW; referenced files 313, unreferenced component candidates 218. Three modular packs, reproducible generator, search aliases and exact subtype-specific table fields; no substitute drawing. Native drawing work now includes 967 additional identities. Node/browser CI pending; no merge. DB-B2A.3 remaining ten reference tables; DB-B2B 75 candidates.

## 17. DB-B2A.3 / DB-B2B continuation
Owner authorized both 10 BW reference and 75 remaining forged/valve/auxiliary candidates. Prior 4851f89 4/5 workflows; 79/79 source tests; workspace browser failure under investigation. Reconcile reference dimensions without duplicating schedule rows, promote only source-identified physical families, retain ambiguous coded tables with explicit dispositions and raw lineage. No merge.
