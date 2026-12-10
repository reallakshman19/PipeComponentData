# R02 — In-place piping optimization

## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Optimize existing Loop, Bundle and Simplified 3D; hide advanced UI reversibly |
| Source | Owner R02 authorization, https://docs.google.com/document/d/1EnVA7QdowmsoZ3elE_Q98BHKDyrE4BM7GcLlDutDM9I/edit |
| PR | #35 |
| Branch | fix/basic-analysis-optimization-r02 |
| Base | d9afbffbe83ecd17174ba237b2e2cc33682c344b |
| Current HEAD | d0adb5594aba58a550a53c31261df015e0e793f3 (verified predecessor; Stage 7 successor adds reconciliation) |
| PR status | OPEN / DRAFT, unmerged |
| Current stage | Stage 7 OPT-06 integrated verification |
| Last completed stage | Stage 6 OPT-05 |
| Engineering status | OPT-01–05 validated on predecessor; rack method ownership corrected in Stage 7 |
| Validation status | d0adb55: 5/5 workflows, 674/674 engineering, 109/109 repository, 3/3 static Chromium; new matrix pending |
| Current blocker | No local GitHub network/D: access; use real Chromium in existing CI; no release gate added |
| Exact next action | Verify latest 12 visibility + 18 actual method + two browser viewport tests; then OPT-07 measured performance |

### Handover in 60 seconds
All five functional packages passed d0adb55: five workflows, 674 engineering tests, 109 repository tests and three static Chromium tests. Stage 7 corrects rack method ownership (existing nested explicit owner wins, new edit synchronizes both fields; archived no-owner settings remain). Added 12 visibility, 18 actual-method, two reconciliation/persistence cases and desktop/mobile Chromium. Do not infer full code compliance, physical valve stiffness, coupled bundle or plan clash assessment. New head pending. Next verify CI and measure actual performance.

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
| OPT-06 verification | P2 | IN_PROGRESS | 7 | 32 unit/engineering cases and two viewport tests added; pending |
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
| ISS-008 | defect | high | IMPLEMENTED | Rack top-level vs nested static method divergence; unified precedence and synchronized edits | Yes |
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
80a3334551c74f5bdd2b1e663537b0c3366bcb0f: all five workflows passed, 664/664 engineering, 109/109 repository and 11/11 bundle cases. ISS-006: per-line geometry and methods, actual station load ledger, configurable clearance and density, signed thermal loads, source transfer. No coupled structural/collision assessment.
## Stage 6 — OPT-05 simple route
9b6eb7d64ab3054c1dd9ba6a13b61cba415cf341: actual intermediate support, catalog section overrides, reducer geometry/mass, tangent elbows and B31J reuse, nodal point mass and forces, prescribed movements, explicit gravity and pressure membrane screening. Existing worker payload and canvas retained. Ten engineering cases and new actual Chromium input/worker/restore test wired into existing CI. Mechanical fields explicitly SI across unit changes. ISS-007: original editor lacked physical inputs. IMP-002: expose existing kernels without another engine. RISK-003: valve represented by added point mass only; local reducer SIF, pressure thrust and full code compliance not claimed. No new release gate; no merge. Latest validation pending.

## Stage 7 — OPT-06 integrated verification
Verified exact head d0adb5594aba58a550a53c31261df015e0e793f3: 5/5 workflows, 674/674 engineering, 109/109 repo, 3/3 static Chromium incl new simple route worker+restore. Existing execution matrix 36 size/case/mode combinations and six race/reuse cases logged. ISS-008: rack method nested vs top-level inconsistent. Reconciled owner method through rack project, loop, linked and handoff; added visible basic rack method selector; preserved archived nested precedence and no-owner legacy behavior; no solver changes. 12 visibility scenarios, 18 actual calculation paths (Loop/Bundle/Simplified/Analytical 2D/Rack/Linked x Auto/Physical/Reference), 2 additional persistence/ownership tests, two actual Chromium viewport cases wired to existing CI. Candidate validation pending, no local Windows access and no new qualification/release gates. Next OPT-07 measured performance and merge recommendation only after actual evidence, no merge authorized.
