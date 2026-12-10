| OPT-05 simplified 3D | P1 | IMPLEMENTED | 6 | Ten tests added; CI pending |ndle | P1 | VALIDATED | 5 | All eleven cases passed at 80a3334 |n status | 80a3334: all 5 workflows, 664/664 engineering, 109/109 repository; new head pending |nt stage | Stage 6 OPT-05 simple route implementation |next action | Verify new bundle CI, then implement OPT-05 simple 3D |nt HEAD | aa36f24883c589ea3e18777016c27b8c1746c64f (bundle candidate; successor adds handoff) |n-place piping optimization

## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Optimize existing Loop, Bundle and Simplified 3D; hide advanced UI reversibly |
| Source | Owner R02 authorization, https://docs.google.com/document/d/1EnVA7QdowmsoZ3elE_Q98BHKDyrE4BM7GcLlDutDM9I/edit |
| PR | #35 |
| Branch | fix/basic-analysis-optimization-r02 |
| Base | d9afbffbe83ecd17174ba237b2e2cc33682c344b |
| Current HEAD | 77d11f37ebda4ba0d628ecc98a510ad2c0dbafc1 (physical loop candidate; successor adds actual factor evidence) |
| PR status | OPEN / DRAFT, unmerged |
| Current stage | Stage 5 OPT-04 bundle implementation; validation pending |
| Last completed stage | Stage 3 OPT-03A engineering and static browser tests passed |
| Engineering status | IMPLEMENTED, validation pending |
| Validation status | Previous exact head 653/653 engineering, 109/109 repo verification, 2/2 static Chromium; latest candidate pending |
| Current blocker | No local GitHub network/D: access; use real Chromium in existing CI; no release gate added |
| Exact next action | Verify actual four-elbow factors and full CI; continue OPT-04 bundle engineering |

### Handover in 60 seconds
OPT-01/02 and nominal OPT-03A passed engineering/static Chromium on 43b08a5. OPT-03B adds actual curved loop, optional asymmetric position and linear guides, real factor recovery from kernel, and canvas synchronization. Prior repository-only failure traced to unchanged 313-line PipeSpec file; extracted lightbox. Latest CI is pending, no local test claim. OPT-04/05 still pending. Highest risk: arc/factor and guide behavior across physical/reference solvers. Next exact-head CI and bundle inputs/handoff.

## 1. Mission and Engineering Intent
Keep routine linear-static piping work accessible and accurate while deferring general 3D/dynamic/nonlinear expansion. No new workspace, engine, architecture revamp, mocks, or qualification gates. Preserve explicit archived methods, data and existing advanced tests. Use warnings and allow save/export. Configurable defaults. Modules <600 lines, target 300.

## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| OPT-01 reversible visibility | P1 | IMPLEMENTED | 2 | 0818541, 8694d60; CI pending |
| OPT-02 common method selection | P1 | IMPLEMENTED | 2 | Loop/Rack/Bundle propagation; full 18-scenario matrix pending |
| OPT-03A nominal loop | P1 | VALIDATED | 3 | 646/646 engineering suite including 8 loop cases at 43b08a5 |
| OPT-03B curved loop, guide, factor | P1 | VALIDATED | 4 | All seven new cases passed at de2b2c8 |
| OPT-04 bundle | P1 | IMPLEMENTED | 5 | Eleven cases added; candidate CI pending |
| OPT-05 simplified 3D | P1 | DEFERRED | 1 | Later batch |
| OPT-06 verification | P2 | IN_PROGRESS | 4 | Previous engineering + browser evidence, latest CI pending |
| OPT-07 performance | P2 | NOT_STARTED | 4 | Existing execution suite |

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
| DEBT-001 | debt | medium | ACCEPTED | Existing session omits derived history; preserve behavior | Yes |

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
Prior de2b2c81b36b3583b45df1091bc2bff3b9b3dae9: 653/653 engineering, 109/109 repository verification and 2/2 static Chromium passed; four workflows passed and remaining Chromium job running at inspection. ISS-006: independent maxima, hardcoded drawing clearance and full tributary on residual spans corrected. Existing bundle now uses shared loop solver with per-line geometry, method and thermal inputs, configurable envelope clearance and fallback density, explicit effective section, independent straight-span gravity cases grouped at coincident longitudinal stations, signed thermal pipe-on-support forces/moments per line; no summing maxima. Existing canvas draws physical routes/straight cross-section; no plan collision or coupled rack load claim. Explicit no friction/contact/dynamics analysis; legacy friction/wind/frequency remain labelled estimates. Ten real tests in existing CI (six mixed/uniform 2/5/10 lines, two transfer/unit and two missing/zero). Candidate CI pending. No new engine or release gate; no merge. Remaining OPT-05 simple 3D and OPT-06 end-to-end verification.

Stage 5 continuation: existing Section Designer sync now imports/updates one bundle row by source ID, preserving known dimensions/material/geometry and leaving missing SG and support spacing explicitly blank. New settings migrated only where absent on restore. Added eleventh source transfer assertion. No assumption of coupled support loads or full plan clash detection.

## Stage 6 — OPT-05 simple route
80a3334 all five workflows passed; 664/664 engineering, 109/109 repository, eleven bundle cases passed. Existing signed-axis editor now maps intermediate linear supports, optional catalog section override, actual tapered reducer, optional tangent circular elbow with existing B31J method, point mass and signed force at actual node, endpoint prescribed movements, explicit gravity and membrane pressure to common existing solver. Existing worker payload carries header/segments unchanged. Physical canvas uses solved route. SI mechanical input fields remain explicitly SI across unit toggle. No valve body stiffness, tee, pressure thrust, contact/nonlinear or code compliance claim. Ten authored engineering cases wired to CI, pending actual result. OPT-06 integrated browser/engineering review next; no merge.
