# R02 — In-place piping optimization

## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Optimize existing Loop, Bundle and Simplified 3D; hide advanced UI reversibly |
| Source | Owner R02 authorization, https://docs.google.com/document/d/1EnVA7QdowmsoZ3elE_Q98BHKDyrE4BM7GcLlDutDM9I/edit |
| PR | #35 |
| Branch | fix/basic-analysis-optimization-r02 |
| Base | d9afbffbe83ecd17174ba237b2e2cc33682c344b |
| Current HEAD | b153bd5c1d9b4809f619ffbc87e482f3b0b24d4c (verified code revision; successor report-only) |
| PR status | OPEN / DRAFT, unmerged |
| Current stage | Stage 11 R03-B0 common diagnostic recovery |
| Last completed stage | Stage 9 R03-A2 navigation correction |
| Engineering status | Navigation 7/7 recovered; 6/7 diagnostics complete; active-project method contract defect open |
| Validation status | b153bd5: 5/5 workflows, 709/709 engineering, 109/109 repo, 380/380 span, 5/5 static Chromium; one non-gating failure |
| Current blocker | No local GitHub network/D: access; use real Chromium in existing CI; no release gate added |
| Exact next action | Implement method-aware diagnostics from compiled force-method loads and source mass, preserve reference solver path |

### Handover in 60 seconds
Actual Windows job 148900074618 at b153bd5 confirms all seven old navigation timeouts are gone; six diagnostics finish, active-project validation now fails on missing applied mass (expected 85.1 kg). Signed reactions checked before this failure matched for the first workspace. Root source discrepancy: canonical physical force output carries inputRecords/physicalProject/totalMassKg/massCoverage and force-method residual diagnostics; validator reads spatial-only massProperties/elementResults/freeResidualMax/equilibriumWrench and six-vector displacement. Network validation whitelist also omits physical method IDs. No solver substitution, assertion relaxation or invented ledger. R03-B0 needs method-aware audit using actual load ownership and native compatibility/force recovery; independent signed mass/wrench checks. Then actual loop gravity and rigid bodies. No merge.

## 1. Mission and Engineering Intent
Keep routine linear-static piping work accessible and accurate while deferring general 3D/dynamic/nonlinear expansion. No new workspace, engine, architecture revamp, mocks, or qualification gates. Preserve explicit archived methods, data and existing advanced tests. Use warnings and allow save/export. Configurable defaults. Modules <600 lines, target 300.

## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| OPT-01 reversible visibility | P1 | IMPLEMENTED | 2 | 0818541, 8694d60; CI pending |
| OPT-02 common method selection | P1 | IMPLEMENTED | 2 | Loop/Rack/Bundle propagation; full 18-scenario matrix pending |
| OPT-03A nominal loop | P1 | VALIDATED | 3 | 646/646 engineering suite including 8 loop cases at 43b08a5 |
| OPT-03B curved loop, guide, factor | P1 | VALIDATED | 4 | 15/15 loop tests at de2b2c8 |
| OPT-04 bundle | P1 | VALIDATED | 5 | 11/11 bundle cases at 80a3334 |
| OPT-05 simplified 3D | P1 | VALIDATED | 6 | 10/10 dedicated engineering and actual browser passed at d0adb55 |
| OPT-06 verification | P2 | VALIDATED | 7 | 32/32 engineering, 2/2 new Chromium, 5/5 workflows at 0517ca7 |
| OPT-07 performance | P2 | VALIDATED | 8 | 69e0fcd9: 30 timing records, ten view edits unchanged and ten physical edits solved |
| R03-A2 browser reconciliation | P0 | VALIDATED | 9 | All seven original hidden-selector timeouts resolved |
| R03-A3 runtime verification | P0 | DONE | 10 | Six of seven full diagnostics pass; ISS-012 open |
| R03-B0 active project validation parity | P0 | IN_PROGRESS | 11 | Physical result contract mismatch; next correction |
| R03-B1 physical mechanics | P0 | NOT_STARTED | 12 | Actual loop gravity and rigid component reuse |

## 3. Engineering Item Register
| ID | Type | Severity | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | high | IMPLEMENTED | Advanced routes reachable from restored state and linked views | Yes |
| ISS-002 | defect | high | IMPLEMENTED | Loop implicit reference dispatch differs from selected static method | Yes |
| RISK-001 | risk | high | ACCEPTED | Saved advanced inputs or method intent must not change | Yes |
| IMP-001 | improvement | high | IMPLEMENTED | Loop 90-degree source-backed factor screening; simplified SIF remains deferred | Yes |
| ISS-003 | defect | medium | VALIDATED | app.js line-count correction | Yes |
| ISS-004 | defect | high | VALIDATED | Explicit advanced regression fixtures restored | Yes |
| ISS-005 | defect | medium | IMPLEMENTED | Existing PipeSpec 313-line module extracted lightbox | Yes |
| RISK-002 | risk | high | ACCEPTED | B31J unpressurized screen only; pressure/contact/full code assessment outside scope | Yes |
| DEC-001 | decision | high | ACCEPTED | In-place optimization; no registry rewrite | Yes |
| ISS-008 | defect | high | IMPLEMENTED | Rack top-level vs nested static method divergence; unified precedence and synchronized edits | Yes |
| DEBT-001 | debt | medium | ACCEPTED | Existing session omits derived history; preserve behavior | Yes |
| ISS-011 | defect | high | VALIDATED | Seven Playwright advanced diagnostics assume visible legacy navigation | Yes |
| RISK-004 | risk | medium | INVESTIGATING | Main has three independent commits; no overlap in four changed paths | Yes |
| IMP-004 | improvement | high | DEFERRED | Physical loop weight and existing rigid-component integration | Follow-up |
| DEC-002 | decision | high | ACCEPTED | Use real UI opt-in, preserve all assertions and non-gating policy; no main merge | Yes |
| ISS-012 | defect | critical | INVESTIGATING | Active-project validator assumes spatial solver result contract; physical method mass unavailable | Yes |
| ISS-013 | defect | high | INVESTIGATING | Network validator only accepts spatial-frame-3d/piping-load-cases; physical dispatch and cases need parity | Yes |
| RISK-005 | risk | high | INVESTIGATING | Physical equilibrium and 3+3 displacement/rotation need native diagnostic handling | Yes |

## 4. Validation plan
C1 hidden routes/jobs; C2 matched static methods; C3 persistence and restore; G1 existing UI and save; G2 worker/foreground and advanced regression. No tests executed at Stage 1.

## 5. Stage 2 — PR #35 and implementation
PR: https://github.com/reallakshman19/PipeComponentData/pull/35
Stage 1 report commit 2bc7e951b7587cd832ca32fa48945df718068158; OPT-01/02 implementation 081854133088e5d99bd92d1832eb7db865bd99e5; integration and tests 8694d601b89fa9e797b73fd8d84760e3f1fcfc75. Rename pending report to PR35_workreport.md in this commit. No merge authorization.
- Existing settings and navigation filtered; shared project review guarded; session restore redirects navigation without overwriting advanced solver input. Advanced re-enable restores functionality. Static reference remains explicitly selectable for linear-static comparison; no advanced-only eager import optimization claimed.
- Existing loop geometry forwards requested method; Rack loop sizing and Bundle handoff forward source method; new Bundle/Rack default configurable. Prior explicit methods preserved; legacy absence retains prior fallback where applicable. SIF remains nominal pending OPT-03/05.
- Tests: basic-analysis-optimization.test.mjs and basic-analysis-optimization-browser.mjs registered in existing PipeTools CI. Existing full-workspace test harness opts into advanced visibility; new test starts with unmodified settings. No mocks.
- Local git ls-remote failed DNS; no local Node/Chromium execution claimed. Five falsifiers pending runtime evidence; CI read-only check required. No added release gates.
- Remaining: complete 12/18 scenario matrix, review actual CI results, independently verify loop engineering results and reconcile any defects; then OPT-03 loop (8 engineering cases), OPT-04 bundle (10 models/transfer cases).

## Stage 3 — OPT-03A and Batch 1 regression correction
Previous head 23033df8e5de55e6ee86961656f10291428bfdf4: 4/5 workflows passed; PipeTools CI foundation 631/638, repository verification 105/109. New Chromium visibility/restore test passed. ISS-003: app.js 303 lines; corrected to 300 without changing existing test. ISS-004: seven existing advanced review test fixtures lacked visibility preference; set explicit Advanced setting without relaxing engineering assertions. OPT-03A: existing nominal loop now reports signed six-component anchor reactions, actual method, free/anchored end option, displacement, actual thermal input basis and partial status; guide distance explicitly legacy only; missing reactions no longer throw. Added eight real kernel benchmarks to existing CI. No SIF or bend flexibility claim; existing nominal geometry remains and OPT-03B will address source-backed elbows and actual guide geometry. No tests executed locally; new candidate CI pending. No merge.

## Stage 4 — OPT-03B physical loop geometry
Previous exact head 43b08a5c06e5fa56b376fac47002fe01daa67317: engineering foundation 646/646 passed, new and retained Chromium static tests 2/2 passed. Repository verification 107/109 failed on pre-existing pipespecDetailActions.js 313 lines (identical blob a3d0646b on baseline and candidate). ISS-005: extracted unchanged SVG lightbox into separate module; no production behavior change intended. OPT-03B: four tangent 90-degree arcs, optional asymmetric left run, two optional guide locations with explicit transverse translations, actual developed length and route canvas, source-backed existing B31J-2017 unflanged elbow factor choice (explicit no pressure correction), nominal fallback/partial where source rule unavailable. Preserved legacy canvas path and solver. Seven new real tests in existing CI; execution pending. No claim of code compliance or pressure/contact analysis. Remaining next: OPT-04 bundle inputs, source geometry and signed load transfer; verify actual CI and browser interaction. No merge.

## Stage 5 — OPT-04 bundle
80a3334551c74f5bdd2b1e663537b0c3366bcb0f: all five workflows passed, 664/664 engineering, 109/109 repository and 11/11 bundle cases. ISS-006: per-line geometry and methods, actual station load ledger, configurable clearance and density, signed thermal loads, source transfer. No coupled structural/collision assessment.
## Stage 6 — OPT-05 simple route
9b6eb7d64ab3054c1dd9ba6a13b61cba415cf341: actual intermediate support, catalog section overrides, reducer geometry/mass, tangent elbows and B31J reuse, nodal point mass and forces, prescribed movements, explicit gravity and pressure membrane screening. Existing worker payload and canvas retained. Ten engineering cases and new actual Chromium input/worker/restore test wired into existing CI. Mechanical fields explicitly SI across unit changes. ISS-007: original editor lacked physical inputs. IMP-002: expose existing kernels without another engine. RISK-003: valve represented by added point mass only; local reducer SIF, pressure thrust and full code compliance not claimed. No new release gate; no merge. Latest validation pending.

## Stage 7 — OPT-06 integrated verification
Verified exact head d0adb5594aba58a550a53c31261df015e0e793f3: 5/5 workflows, 674/674 engineering, 109/109 repo, 3/3 static Chromium incl new simple route worker+restore. Existing execution matrix 36 size/case/mode combinations and six race/reuse cases logged. ISS-008: rack method nested vs top-level inconsistent. Reconciled owner method through rack project, loop, linked and handoff; added visible basic rack method selector; preserved archived nested precedence and no-owner legacy behavior; no solver changes. 12 visibility scenarios, 18 actual calculation paths (Loop/Bundle/Simplified/Analytical 2D/Rack/Linked x Auto/Physical/Reference), 2 additional persistence/ownership tests, two actual Chromium viewport cases wired to existing CI. Candidate validation pending, no local Windows access and no new qualification/release gates. Next OPT-07 measured performance and merge recommendation only after actual evidence, no merge authorized.

## Stage 8 — OPT-07 performance and final reconciliation
Verified predecessor 0517ca787a804785d548c011d0657d2adf753ebf: 5/5 workflows, 706/706 engineering (12 visibility, 18 method, 2 persistence new), 109/109 repo, 5/5 static Chromium. ISS-009: repeated Loop, Bundle, section layout and loop sizing on presentation render; stale imported/derived loop results could bypass new source revision. Exact input+catalog content cache per owner/surface, current calculation used in rendering/export/handoff; no unsafe object identity optimization, no change to common solver. ISS-010: missing bState parameter in loop input binder, repaired. IMP-003: cancel stale canvas mount and disconnect replaced observers. Three new tests, 30 actual timing samples and 10+10 browser edits on existing Windows D: Chromium workflow; non-gating performance diagnostic. Measurements pending; no percentage claim. Independent IR authorized by Owner; source-first cold assignment separate from withheld candidate briefing. No merge.

## Stage 9 — R03-A2 pre-implementation record
Owner authorized continuation after R03-A/S1. Candidate 69e0fcd9 and main 85e2c1ae verified. Source compare: main-only gates/db-phase-15-index-catalog-alignment.gate.test.js, gates/phase-07-uxml-roundtrip.gate.test.js, pipetools/js/loaders/catalogLoader.js, src/parse/fromUxmlXml.js; no overlap with candidate 49 paths. No branch merge or rebase without authorization. Exact Windows job 148878486372: static-route-roundtrip and calculation-execution time out on structural3d; engineering-e07-e08, active-project-validation, non-fea-workstation, e7-rack-network, workstation-render time out on 3D Stress & Network. All seven exit 1. analysisVisibility.js intentionally hides controls; Settings renders showAdvanced3d select; existing CDP suite explicitly opts in. Planned correction: one shared Playwright helper using real settings UI (legacy visible navigation is a no-op), seven calls before advanced use, seeded session restoration preserved, no solver/production/default/workflow changes. Falsifiers: exact seven callsites; no weakening engineering assertions; helper verifies persisted true preference and visible navigation; original basic-mode test unchanged; main/candidate path disjointness. Runtime tests pending. Source/CI report https://docs.google.com/document/d/1adBptexDfH_gkzlTQlDkmDb7LAWkXSO-8vCBbwPefR0/edit.

### Stage 9 implementation record
522eab6389e8e3269ebebb05bf56a787128511b0: seven existing Playwright scripts updated, one shared browserHarness helper (149 lines total); 31 test additions and 13 deletions, no production changes or workflow modification. Helper uses actual Settings select/change, then requires attached Network module and persisted showAdvanced3d=true; legacy visible navigation returns without modifying baseline. Seeded routes enable before saving their authored state; normal reload continues to exercise persistence. Source falsifiers: all seven exact replacements and reverse-transform equality (all assertions unchanged); readback helper matches Settings change handler; production visibility/defaults and original basic-mode regression byte-identical; four main-only paths disjoint from original 49 candidate paths. All five source-level checks passed, native browser falsifiers and 12 production numerical comparisons NOT_RUN. Local git ls-remote again failed DNS; Node and Chromium present, repository checkout unavailable. CI status must be read at report successor head; no approval or merge. Next two: (1) reconcile seven diagnostics and 36 execution/30 cache records, then repeat 12 numerical comparisons and 45 timing samples per strategy; (2) actual loop gravity and existing rigid component integration, two surfaces/12 load cases/9 loop configurations. Prioritize meaningful numerical and interaction evidence over new architecture. Existing producer evidence remains separately labeled.

## Stage 10 — R03-A3 runtime verification (read-only engineering check)
Exact b153bd5c1d9b4809f619ffbc87e482f3b0b24d4c: five workflows success (48472541523, 48472541482, 48472541440, 48472541555, 48472541451). Foundation job 148900074934 logs: 109 repo, 380 span, 709 foundation, 5 static Chromium, 1 5000-member diagnostic passed, zero failures in these suites. Windows job 148900074618 logs: 8 handoffs (four routes x two viewports), 48 E07 cases (six benchmarks x four routes x two viewports), 521/521 checks and 288/288 signed reactions per viewport in existing Validation button; non-FEA, whole-rack 15 groups, 36 execution combinations + six race checks and three consumer selectors all pass. Render 120 records (60 candidate/60 comparison baseline 3ca0c02), 12 size/viewport combinations per version, no baseline import failure; 1000-member median 96.9 vs 192.9 ms, median DOM 9445 vs 36354, zero overflow in observed records; 3 search/page/export checks. Cache 30 records, 2/5/10 pipes direct medians 6.3/11.7/19.1 ms, cached medians below timer resolution, ten presentation changes held solve count 1 and ten physical edits advanced to 11. 1000-member x10 cases wall: foreground 1103.1, worker 1656.2, auto 1590.1 ms (one observation each). No generalized speed guarantee.
ISS-011 closed for original hidden-control failure: zero timeout occurrences in these seven scripts. Six complete successfully; active-project-validation-browser.mjs:41 fails in first authored catalog adoption, applied mass undefined != 85.1 kg; reaction assertions precede mass and passed at that point. Expected rate 42.55 kg/m x2 m = 85.1 kg, force Rz 1851 N and moment My -2851000 Nmm at acceleration -10000 mm/s². Source RCA: src/validation/projectDiagnostics.js reads r.massProperties and spatial elementResults; canonicalProject.js provides r.totalMassKg/massCoverage/inputRecords/physicalProject and distinct residual structure, not that ledger. Additionally pipetools/js/reports/activeProjectValidation.js whitelist excludes physical method; physical result nodes have displacement (3) and rotation (3), validator assumes displacement (6). The log does not directly identify frame method for the failing exported record; artifact JSON not inspected. Do not merely synthesize spatial audit fields, force reference solver, drop assertions or claim complete physical audit. Next R03-B0: shared method-aware diagnostic adapter using compiled actual loads and masses, native signed equilibrium and compatibility, preserve unknown mass and source ownership, compare 16 real authored browser cases (8x2 viewports) and 3 consumers x2 method families; then R03-B1 actual loop gravity and rigid body, 12 load cases/9 configurations. Falsifiers actual: C1 eight signed archive/handoff routes pass; C2 48 shared cases and two 288-reaction sets pass; C3 authored mass fails, subsequent authored cases not run; G1 36 execution and six lifecycle pass; G2 30 cache and 20 edits pass. Overall four categories pass, one fail. Separate 12 fresh oracle-to-production comparisons and 45 repeated large-model timings per strategy NOT_RUN. No production code change, no merge. Coordinator review, not cold IR.

## Stage 11 — R03-B0 implementation intent
Owner authorized continuation. Existing validator will branch on actual force-method frame ID, not a UI method label. Use compiled physical member and node masses, cross-check solver mass and coverage, independently accumulate actual nodal and distributed/point load wrenches with existing physicalPath/memberEndLoad and auditGlobalWrench. Check native dimensionless equilibrium and scaled compatibility, actual support motion and recovered end motion; no fabricated stiffness energy. Missing evidence remains NOT_RUN or explicit failure, incomplete mass WARNING. Preserve all twelve rows and reference path. Network case dispatch will consume physical-flexibility-cases without substitution. Extend existing engineering-e07-e08.test.mjs with real authored both-method consumers and adverse mass/reaction/motion tests. No workflow, visibility, solver numerical algorithm or release policy change. Runtime via existing CI; original 16 authored browser cases retained. Stage 10 report is preimplementation baseline.
