# Pipe Span PS-C01 corrective engineering — PR #25
## 0. PR Mission Control
| Item | State |
|---|---|
| Mission | Correct FIT ownership, model identities, modal convergence and envelope/export accuracy |
| Source task | PR #21 Stage 2 comment 7527184452 |
| PR | #25, draft open |
| Branch | fix/pipe-span-ir-c01 |
| Base | 9422355d947ee552fdc33111f974080c7bbb8a39 |
| Previous production HEAD | 96ebdaaa1a1e383ecc400f120a03ee0ab4c46aa0 (report-only rename follows) |
| Stage | 8 — Consolidated PS-E04 / final reconciliation |
| Last completed | PS-E03 exact-head closure 49b2337 |
| Engineering | IMPLEMENTED for scoped changes; EI applicability still needs reconciliation |
| Validation | 38459332: 4/4 workflows, 8/8 jobs, 132/132 tests, 75/75 native D-drive interactions. Source correction candidate: 25/25 direct numerical tests; final CI pending |
| Current limitation | No authenticated full EI/QMS source; no independent live application replay |
| Exact next action | Verify the single consolidated E11–E12 candidate end to end |
### Handover in 60 seconds
Owner authorized correction after Stage 2. Four production/test commits; no static/modal kernel replacement; no merge. Direct module validation passed six critical and five general falsifiers. Final test/trace commit awaits native CI. Do not equate local effective gravity-plane zones to proven EI applicability or global bending mode to full 3D frequency. Highest risk: unverified lateral restraints and source applicability; full browser validation outstanding.
## 1. Mission and engineering intent
Keep verified beam/mass kernels, separate physical identifiers from mesh, use reference velocity for conserved mass flow, make advanced representative frequency and structural multiphase density explicit, preserve source snapshots, show mesh convergence and missing envelope coverage without restricting useful editing/calculation/export. No mocks, new qualification infrastructure or merge gates. Scope Pipe Span only. No high-fidelity 3D/modal or fatigue response.
## 2. Mission status
| Work | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| FIT ownership/flow | High | IMPLEMENTED | 2 | aae405dc; 11 direct discriminators |
| Modal convergence | High | VALIDATED | 2 | 4/8 vs 40/80 comparisons |
| Envelope and trace | High | IMPLEMENTED | 2 | d906b23; 96ebdaaa; coverage direct executed |
| Physical identities | High | IMPLEMENTED | 2 | d906b23; duplicate movement directly checked |
| Material and density | High | IMPLEMENTED | 2 | dd3ec982; mixture formula directly tested; full snapshot reopen pending |
| Native test suite | High | IN_PROGRESS | 2 | 10 corrective tests in existing workflow |
| PS-C02 browser integration | High | NOT_STARTED | 2 | 15 tabs ×5 viewport replay |
## 3. Engineering item register
| ID | Type | Priority | Status | Resolution | Current PR |
|---|---|---|---|---|---|
| ISS-001 | Defect | High | IMPLEMENTED | normalize imported/edited UID, warning, retain support properties | yes |
| ISS-002 | Defect | High | IMPLEMENTED | explicit approximation notice + saved original material curves/source blob | yes |
| ISS-003 | Defect | High | IMPLEMENTED | physical section/component UID separate from SEG ordinal | yes |
| ISS-004 | Defect | High | VALIDATED | compare mesh, editable target; no calculation restriction | yes |
| ISS-005 | Defect | High | IMPLEMENTED | effective vertical zones, elastic contacts not rigid, provisional class, explicit whole-line/global mode choices | yes |
| ISS-006 | Defect | High | VALIDATED | reference chainage bore -> conserved mass flow; independent local velocity choice | yes |
| ISS-007 | Defect | High | IMPLEMENTED | explicit operating homogeneous vs declared hold-up; hydro/empty unchanged | yes |
| QST-001 | Source | High | INVESTIGATING | authentic EI/QMS source unavailable, no coefficient/threshold change made | yes/later |
| ISS-009 | Defect | High | VALIDATED | quantity-level coverage retains available results | yes |
| ISS-010 | Defect | High | IMPLEMENTED | structured trace case and physical UID column | yes |
| IMP-011 | Improvement | Medium | DEFERRED | compact FIT ordering implemented; 5 viewports actual UI + browser replay PS-C02 | later |
| RISK-001 | Risk | High | ACCEPTED | vertical rigid/elastic classification is advisory, not actual lateral proof; explicit user override | yes |
| RISK-002 | Risk | Medium | INVESTIGATING | global representative frequency applicability per zone must be declared by user; true mode participation not derived | yes/later |
### Evidence
Direct JS execution of actual immutable retrieved functions at dd3ec982: 11/11 independent challenges, 6 critical, 5 general. Two bays 2m STIFF / 10m FLEXIBLE; explicit whole-line both FLEXIBLE; springs 1 N/mm f1=.734814Hz provisional flexible; reference velocity 5→14.65472 m/s and LOF 23.9306656; explicit independent velocity remains 5; advanced representative f=2 explicitly required; coarse modal mesh change 1.668114%, fine .000200322%; duplicate UID repaired and moved properties preserved; section IDs normalized; missing operating bearing yields PARTIAL; homogeneous density 9.950248756 and hydrotest unaffected. Final changes fix repair warning and include structured export coverage, source fingerprints and regression file. No browser or full ESM test runner replay in local environment; source module wrappers used only to execute retrieved production functions, not mocks. Native CI to run new 10 test cases with existing suite. Earlier source findings and alternatives preserved in PR21 comment; current reviewer contributed production code, scope SELF_REVIEW.
### Decisions
Local effective zones vs blanket global bay: retain explicit whole-line alternative; never infer finite spring as rigid. Global mode vs local pinned formula: explicit chosen representative source, no false mode association. Modal comparison vs replace kernel: retain solver, show selected/comparison frequencies and advisory target. Material snapshot retains original tables, not independent standard validation. Full original EI boundary and absolute correlation benchmarks deferred until authenticated source available, proceed with warnings.
## Stage 2
Draft PR #25 assigned. Rename agents/PR_PENDING_workreport.md -> agents/PR25_workreport.md; current production HEAD 96ebdaaa1a1e383ecc400f120a03ee0ab4c46aa0. Report-only head distinct. Next: exact-head CI reconciliation and PS-C02 integrated verification. No merge.
## Stage 3 — PS-C01-V / PS-C02 integration
Old f0ddac2a: 4 workflows, 2 success/2 fail. Windows D-drive Chromium actual legacy UI passed, foundation and Node 20/22 CI failed at preexisting DB Phase 17 Pages regex before additional Pipe Span tests. Main advanced through merged PR24 (180a66e0). Reconciled all Main content and retained only the additional corrective test in the sole overlapping workflow. Merge commit 2f2572405869ee12d8a901c1eade3576258bdb8b, no Main write. New browser module enters all three regimes, tests flow conservation/local choice, advanced selection, density adoption/case isolation, save/reopen/3 native exports, 15 tabs x 5 viewport interactions; executed by existing browser job, not yet proven. No mocks or new gating infrastructure.
| ISS-012 | Inherited Pages assertion mismatch | IMPLEMENTED by incorporating merged PR24; native verification pending |

## Stage 4 — PS-C02 native completion and PS-C03 source reconciliation
38459332 exact head verified via actions runs 48138020811/48138020608/48138020583/48138020709; eight jobs success. D:\pipe-span-ir\chromium-profile logs: CORRECTIVE_BROWSER_PROOF 75/75 interactions, five widths, all three regimes, case isolation, project reopen and 3 exports. Actual artifact 16203865784 downloaded; SHA256 2335e179a2fc95ed2e53e3aa4dcecc478e06fb6ca0f4c00f94bccc532529db0b matches metadata. Independent parse: 286 CSV data rows, nine modal frequencies equal JSON, 18 case-prefixed traces attributed correctly, saved and reopened report byte-identical. Five static hand samples repeated natively.
Re-extracted original workbook sheet 13 (CRF-4-1 commit 00896fb92a603d122590348ec4df01ecaacd921a; blob d7d4c1a773fe1b2e9791f258b2b7a07e95bdc41e). Compared six standard branch formulas, two advanced and 12 absolute values; four small OD Fv values agree with cached worksheet cells. Valid gas/multiphase cached outputs reproduced; liquid cached output has selector/range inconsistency and conflicting flow inputs; do not use as oracle. No coefficient changes. Publicly indexed 2008 T2.2.3.3 / T2.2.4.1 corroborate longest effective span and f>1, f<=3; official publisher confirms edition Jan 2008 (https://www.energyinst.org/technical/publications/topics/asset-integrity/guidelines-for-the-avoidance-of-vibration-induced-fatigue-failure-in-process-pipework); authenticated full copy and QMS original not available. Not claiming code compliance. New actual source checks 25/25 passed using immutable production module bodies, independent Python-frozen reference values, not native CI yet.
| ID | Finding | Resolution |
|---|---|---|
| ISS-013 | Default local zones can understate whole-line screen | Whole-line longest effective span default, explicit local assumption and advisory shorter-zone warning; historical blank basis now whole-line. No lateral-restraint proof inferred. |
| ISS-014 | 1 Hz incorrectly admitted to advanced correlation | Strict >1 to <=3, direct factor domain check; preserve standard LOF. |
| ISS-015 | Refined subset max omits unrefined rows | Applied governing LOF uses each row's valid refined or standard value; retain separate standard/refined maxima and explicit coverage. |
| ISS-016 | Missing process conditions removed known geometry from FIT rows | Preserve declared geometry and status in output, no invented LOF. |
All eleven Stage2 items reviewed: 01/03 physical identities tested including duplicate/remesh, 02 source snapshot and explicit approximation (grade-specific validity remains owner input), 04 modal comparison passed, 05/06/07 actual browser zones/flow/density passed within vertical screening scope, 08 source transcription tests completed; full authenticated EI/QMS applicability remains open, 09 incomplete envelope native passed, 10 native CSV/JSON identity/case parity verified, 11 75 actual interactions passed. Source correction is additional production work with native regression/browser replay pending. No merge. Reviewer is author for touched scope, SELF_REVIEW. Next exact-head CI and independent handover.

## Stage 5 — PS-E01 planning before implementation
Owner authorized enhancements. Prior closure 918d3cc: 4 workflows, 8 jobs, 157 tests, 75 browser interactions; native artifact 16204827205; closure comment 7534191484. Reconcile new Main 9422355d947ee552fdc33111f974080c7bbb8a39 (12 commits, 25 changed files, no overlapping PR paths in compare). No merge to Main.
| ID | Priority | Planned resolution |
|---|---|---|
| ISS-017 | Critical | Reducer FIT/stress recovery uses midpoint section geometry. Recover endpoint/internal critical stations with actual geometry, not just mesh refinement. Preserve uniform-pipe outputs. |
| IMP-018 | High | Advisory Euler compression screen with actual compression and declared bending-plane boundaries. No nonlinear solver, no invented lateral restraint, no coupled stability certification. |
| ISS-019 | Critical | Distributed applied force incorrectly contributes modal mass if treated as physical weight. Explicit mass ownership, preserve existing declared weight. |
| IMP-020 | High | Add case-specific distributed load regions, signed force vs nonnegative attached mass, editable and serialized, exports. Incomplete draft rows advisory. |
Independent discriminators: 200x10 to 100x5 taper at 5 m/s inlet small-end LOF 159.856105886 vs 8-cell midpoint 122.863465; 6m pinned Euler example N=2564984.492, Pcr=1414223.514; 300kg beam f1=14.3419565 Hz, applied force must retain mass/frequency, attached weight doubles mass -> 10.1413Hz. Uniform geometry split and point force controls. Retain beam kernel. Staged implementation, at least 20 native numerical cases plus browser. Alternative full nonlinear solver rejected as outside scope. No mocks, no new gate, no merge.
### PS-E01 implementation
Core 5b56426 and workstation b6ca97c implement E01–E04. Taper stress critical station roots from solved moment polynomial and varying section modulus; sampled FIT endpoints/interior/class and OD boundaries, not local turbulence prediction. Two-plane pin-pin Euler advisory min EI/max compression; lateral declarations explicit, unbracketed/unknown no fictitious length. Region force/mass ownership and case selection persisted, external force contributes zero inertia, draft regions warn and are omitted. Added 22 native numerical tests and real UI interaction/export/reopen test; exact-head replay pending. No merge.

## Stage 6 — PS-E01 exact-head closure and PS-E02 intent
256adce2: all four workflows success (48210467173, 48210467198, 48210467176, 48210467209). 179/179 native engineering tests, actual D-drive Chromium 75/75 prior tab interactions plus ENHANCEMENT_BROWSER_PROOF: taper LOF 159.856105886, station 6000, external mass 253.063142 kg unchanged by 400N; attached mass 293.837862 kg; case isolation and reopen. No merge.
Owner authorized PS-E02. Preserve current linear kernels; finite explicit candidate search, all three gravity cases per candidate, no claim of global optimum. No automatic modification of model; selected patch uses existing undoable support history. Preserve locked and special-property supports, respect declared prohibited intervals and minimum separation; unknown metrics remain partial. Add governing marker to existing drawing (no second physical SVG) and correct taper stress plotting. Bidirectional rack transfer is a line-owned study snapshot with case/UID/reaction data and source-staleness notice; no assumption that rack frame stations coincide with pipe supports. Batch sizing reuses existing single-pipe sizing for explicit NPS/schedule/service rows and three cases, not continuous-layout cloning. Worker migration remains E10; bounded candidate count and cooperative UI yield now. Minimum 10 arrangements x 3 cases, 3 critical + 2 general falsifiers. No mocks, no gates, no merge.
| ID | Priority | Plan |
|---|---|---|
| IMP-021 | High | Finite support-layout search with locked/special supports and declared exclusion zones |
| ISS-022 | High | Existing plot still uses midpoint Z on tapers: use actual stress recovery and governing markers |
| IMP-023 | High | Line-owned rack study exchange and explicit temperature conversion/source snapshot |
| IMP-024 | Medium | Multi-row three-case catalogue sizing |

### PS-E02 implementation
988646dc finite candidate search and batch sizing, 5469bd67 actual Optimize and batch UI plus taper stress plotting, cedff5dd governing single-SVG marker and study exchange, 67261e43 rack line study UI and reopen. Candidate constraints explicit, special supports protected, three cases per alternative, baseline retained, no automatic apply, undo through existing support history. Case-specific reaction snapshot returned to rack line, not auto-assigned to transverse frame. Source staleness detects line property changes, not external DB changes. Batch DB explicitly uses live catalogue. Added 10 native tests including at least 30 candidate case evaluations, independent closed-form simply supported baseline, protected support and partial results, taper plot parity, actual rack and batch roundtrip browser. Final native CI pending; no merge.
ISS-025 (resolved in code): first PS-E02 foundation run 147996557065 stopped at four inherited module-length assertions because app.js grew to 307 lines. Move rack study action into existing Pipe Span action factory; app.js returns to original 299 lines, no test relaxation. Six direct actual module challenges passed: 12 unique layouts, exclusion/spacing, protected restraint, unchanged source input, impossible-grid baseline, UID retention. Native replay pending.

## Stage 7 — PS-E03 engineering intent
PS-E02 exact 916f502: all four native workflows passed, 189 tests, Windows D-drive 12 layouts × 3 cases; Main 9422355 remains unchanged. E09: actual source blob a48e4c32aeaefad3678de8e0c901640245df45ae matches repository tree. Existing material snapshot stores fingerprint but never checks it, empty table admitted and alias mapping can silently inherit live mappings. Add saved/current audit, explicit property deltas and source-only adoption; retain valid saved values even if edited with advisory warning. Invalid table remains unresolved, manual properties remain available. No cryptographic authenticity claim. E10: existing design and batch loops execute on UI thread between yields. Move both to actual module Worker with progressive results, termination/cancellation, stale generation discard and explicit cooperative fallback using same production engine. Reuse current/case analyses across unchanged render dependencies. Preserve existing source data and solver. Benchmarks 10/50/100 alternatives ×3 cases with worker/direct parity, cancellation and source mutation challenges. No merge, no new qualification gate.
| ID | Priority | Plan |
|---|---|---|
| ISS-026 | High | Verify material snapshot content and alias integrity; show saved/current comparison |
| IMP-027 | High | Worker-backed studies, cancellation, invalidation, cached analysis by explicit dependencies |

### PS-E03 production implementation
Material integrity audit (ef19d197): saved/current raw curve and alias comparison, explicit source-only adoption, advisory edit/unverified/different status; invalid table never fabricated. Worker (2f9b5e17): actual module worker for design and batch; same production task iterator in cooperative startup fallback, progressive result, cancellation, stale owner discard; view dependency cache reuses unchanged solves. Final tests: nine native challenges including 10/50/100 layout case benchmarks, actual browser worker-vs-direct parity, heartbeat, termination after two results, edited-source adoption retaining catalogue snapshot. Native replay pending, no merge.

ISS-028: first native PS-E03 replay 148002264791 passed 195/198; only failures were 11/51/101 returned layouts because the existing user input counts new alternatives in addition to baseline. Preserve semantics, label explicitly and run 9/49/99 new alternatives for total 10/50/100. Harden audit transaction with private Symbol against JSON-provided audit and cache stale callback against caller mutation; two additional critical/general tests. Direct actual material modules passed seven challenges, including 10% altered property and rehash detection. Replay pending.

## Stage 8 — Single consolidated candidate
Owner directed one revision, module by module, end to end. Baseline 49b2337248e37be25356dc97cbad954e90260332, Main 9422355d947ee552fdc33111f974080c7bbb8a39. All four E03 workflows passed; 200/200 tests and actual Windows worker parity 10/50/100 layouts (480 cases), heartbeat 14/32/47, cancellation after two results, material-only adoption. Intent recorded in PR comment 7539446016 before production edits. E11 IMP-029: immutable two-project comparison, separate source records, physical UID/chainage evidence, six case quantities and coverage, worker, reproducible JSON. E12 IMP-030: compact governing panel, same SVG markers, lazy vibration, no new tabs or second drawing. Shared governingMetrics is the only comparison/panel metric contract. No automatic source adoption or new solver. 14 additional tests, including 5×3×6 same-revision engineering checks, independent length scaling, malformed/unknown, source change, identity and worker parity. Actual browser comparison plus five viewport widths and existing full regression. Verification pending. No merge. Residual limitations remain: basic gravity-plane solver, advisory Euler and FIT straight-pipe equivalent screening; finite optimization not global, rack station mapping not assumed, material fingerprint not authentication. New comparisons use selected saved source records, not current live catalogue. Match IDs do not prove common ancestry.

## Stage 9 — IR-C01 shared local section correction
Owner authorized after exposed review 7540019759; intent 7540128965 before coding. Baseline f86afbf, Main 9422355. ISS-031 exact integrated linear annular axial compliance, peak N/A at governing endpoint, combined stress stationary roots for actual solved moment polynomial. ISS-032 integrate actual footprint gravity, split base load at removed-pipe boundaries, matching static/inertial cancellation. ISS-033 contact station OD/wall/effective geometry, preserve step-side checks. Shared sectionProperties module and trace/export changes. Original 28 review configurations plus nonproportional/combined stress, mesh/roundtrip controls and three-case browser proof. Piecewise uniform gravity and constant cell EI remain approximations; no local shell/SIF certification. No gates, no merge. Exact-head CI pending.
