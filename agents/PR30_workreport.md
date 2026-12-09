# Non-FEA network reconstruction — Stage 8 / final linear-static scope
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Independent physical-component flexibility solver |
| Source | Owner 2026-12-09; Drive R01 |
| PR | 30 |
| Branch | feat/non-fea-network-reconstruction |
| Base | 5cb45b05d069c20254480c3d189f69eaf96468df |
| Current HEAD | 40360ff6710278ef1202814a3f89cb1253129ae0 + closure-report / browser-test successor |
| PR status | Draft open |
| Current / last completed stage | Stage 8 / Stage 7 |
| Engineering | N01–N09 implemented; linear-static scope only |
| Validation | Prior 359/359 native, 4/4 workflows, actual Windows browser PASS; N09 12/12 isolated families and 1281 assertions; final native/browser pending |
| Current limitation | No nonlinear, dynamic or piping-code certification; numeric extrema/clearance estimates not certified bounds |
| Exact next action | Read exact-head native and actual browser logs; close N09 if verified; no further feature work or merge without authorization |
### Handover in 60 seconds
N01–N09 implemented: shared selectable physical force/flexibility solver across Network, Section Designer, Simplified and linked rack. All automatic linear-static paths now use rooted or sparse physical force equilibrium; dense retained only as an explicit reference. Current N09 isolated benchmarks: six distributed-restraint configurations, two negative mechanism controls, serial-loop comparison and 100/500/1000 physical members (25/125/250 loops), 12/12 families and 1281 assertions. Native previous head 359/359 and real Chromium PASS; final exact-head CI pending. New browser test exercises actual partial-restraint JSON, background worker, export and extrema UI. Do not infer universal performance or certified code stress. Legacy FEA method/default retained, no nonlinear mechanics, no new task batch, no merge. Highest-risk remaining item: final native/browser verification of N09. Next: reconcile actual logs and close bounded linear-static work.
## 1. Mission and engineering intent
One static non-FEA engine for Network, Section Designer, Simplified Analysis and linked rack. Force-based compatibility with physical members, explicit section properties and restraints, signed forces and displacement recovery. No hidden assumptions, mocks, extra gates, or advanced dynamics.
## 2. Mission status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| N01 contract | Critical | VALIDATED | 3 | common registry and physical input contract |
| N02 independent kernel | Critical | VALIDATED | 3 | native analytical regression |
| N03 physical compiler | Critical | VALIDATED | 4 | canonical inputs and case tests |
| N04 workstation | High | VALIDATED | 5 | actual Windows Chromium prior head |
| N05 four consumers | Critical | VALIDATED | 5 | 96 signed and 8 motion comparisons |
| N06 recovery | High | VALIDATED | 6 | 339/339 native |
| N07/N08 sparse anchored / extrema | High | VALIDATED | 7 | 359/359 native; numerical extrema |
| N09 general sparse | Critical | IMPLEMENTED | 8 | 12/12 isolated families; 1281 checks; native and partial-restraint browser pending |
| Nonlinear / dynamic / code certification | Non-goal | DEFERRED | 8 | owner explicitly excludes nonlinear; no new development |
## 3. Engineering item register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | Critical | IMPLEMENTED | Separate selectable non-FEA path; legacy default intentionally retained | yes |
| ISS-002 | defect | High | IMPLEMENTED | shared selectable static workflow and project handoff | yes |
| RISK-001 | risk | Critical | VALIDATED | rank-deficient and nonunique support systems detected | yes |
| RISK-002 | risk | High | VALIDATED | signed recovery and 100/500/1000 sparse benchmarks | yes |
| DEC-001 | decision | High | ACCEPTED | preserve legacy FEA separately | yes |
| QST-001 | question | High | DEFERRED | local fitting/code stress and nonlinear contact outside final scope | no |
| ISS-003 | defect | High | VALIDATED | Model tab pointer interception corrected, actual Chromium PASS | yes |
| DEC-002 | decision | Critical | ACCEPTED | N09 final linear-static scope; no nonlinear development | yes |
| RISK-003 | risk | High | ACCEPTED | loop-heavy scale shown on serial diamonds, not universal fill or browser throughput | yes |
Source: ui.js 64–74 FEA default; gc3d.js 148 and rackProject.js 94–95 invoke frame; solveSpatialFrame.js 189 meshes. Build explicit input contract, equilibrium/nullspace, complementary energy, analytical falsifiers, then adapter/UI migration. Ordinary tests, advisory diagnostics; no new gates.

Stage 2: PR #30 created and scoped pending report moved here; unrelated inherited report preserved.

## Stage 3 — production implementation and runtime evidence
Core production commit a0a7b50b933e63af43711d2cb44bcaf81a7bc115; registry/network benchmark extension 183c7f354f1f100469c68d621934a2f4088f0c6d; this successor adds local-coordinate integration, translation check and existing CI test list. Actual committed code loaded in an isolated JS runtime and tested with the committed benchmark bodies (except full registry test). 18/18 families, 56 assertion calls. Results:
- cantilever force, moment, rotation: PASS
- free thermal: PASS
- restrained thermal: PASS
- spring: PASS
- torsion: PASS
- uniform distributed weight: PASS
- coordinate covariance: PASS
- partition invariance: PASS
- mechanism and missing properties: PASS
- native circular arc: PASS
- prescribed displacement: PASS
- parallel physical paths redundant: PASS
- actual symmetric tee: shared root, two equal branches: PASS
- closed diamond ring: reflection and applied wrench: PASS
- tapered circular pipe: axial compliance logarithmic reference: PASS
- rigid offset: exact lever arm and torsional motion: PASS
- simply supported beam: central point load: PASS
- translated native arc and distributed load: PASS

Critical falsifiers: fully restrained thermal force −240 kN; spring compatibility; closed diamond ring load division and compatibility. General falsifiers: rigid offset wrench/motion and physical partition/rotation/translation invariance. All calculated tests above use explicit analytical inputs, not mock production data. Initial prepublication test fixture mutated a shared section object; fixed by cloning per model. No local full repository checkout or browser verification (network DNS unavailable). Full Node registry and CI pending. No consumer switched yet; dense equilibrium/nullspace representation not established at industrial scale; nominal stress only, distributed uniform loads, circular isotropic flexibility, no contact/pressure case compiler yet. Explicitly defer QST-001 to N03, maintain RISK-001/RISK-002 until real project replay; no hidden FEA fallback. Existing FEA path untouched. N03/N04: common physical compiler, unified five-tab workstation. N05: migrate four consumers with exact same input/result parity. No merge.

## Stage 4 — N03/N04 production implementation
Previous native CI: three workflows passed; PipeTools CI failed the existing strict <200 engine-file line-limit (203 lines), not mechanics. Split kernel (146 lines), physical member (71 lines), vector (10 lines); 21 families / 63 isolated JS assertion calls passed. Added physical interior point loads, quadratic distributed straight load, directional bending, station-side recovery, explicit local mass/pressure/catalog compilation and case registry. New selectable five-tab workstation uses the original physical route editors, one explicit Calculate request, revision-keyed result and signed JSON download. Legacy default retained intentionally pending native integration; no hidden FEA fallback in the new path. CI now includes seven canonical integration tests and one real Chromium workflow in existing diagnostics. These new suites are authored, not yet run at this report's revision. Known gaps: unilateral contact, wind, actual joint compliance and rigid arms, continuous extrema and exact displaced curve, sparse large-network scaling, common consumer migration, code-specific stress; no artificial qualification gates. New UI is selectable from Network strip, not yet default. Existing production model editing and export remain available. Source code heads db712b7, 823b1cb, 607f434 and this successor. Next: resolve native CI and actual browser findings, then migrate four consumers to the common method.

## Stage 5 — N04-R and N05 common static consumer migration
Prior 850d1f2: four workflows green, native regression 322/322; actual D: Chromium diagnostic failed after export: component tree intercepted Model tab. ISS-003: reused two-row grid with too many children; replaced with fixed header/tabs and one scroll body. Added genuine pointer hit, stale result rejection, worker recalculation and second export. N05: shared dispatch for rack, linked rack, standalone Simplified and Network; selectable project method; no silent fallback. Signed result and handoff adapters updated. Exact displaced clearance and range stress remain unavailable. New parity tests cover 96 signed components plus 8 motions and invalid/legacy controls; authored, native execution pending. No merge. Next: inspect exact-head logs, correct defects, then physical recovery and scale.

Stage 5 native receipt c28b32a: 326/326 foundation regression, including 96/96 signed and 8/8 motion comparisons across four consumers, plus invalid input/explicit legacy controls. Repository verification 108/109 in one suite: existing legacy Connected Frame heading assertion failed solely because heading changed. Restored original legacy label and retained distinct non-FEA label without weakening the test. Successor CI pending.

## Stage 6 — N06 physical recovery and performance
Prior exact 4787335: all four workflows passed, native 326/326, real D: Chromium NON_FEA_WORKSTATION PASS. New recovery integrates axial strain and curvature along physical straight/curved/tapered routes; serializable arbitrary stations and physical port wrenches, sampled integrated displaced SVG/clearance, signed force range. Rooted physical forest uses equilibrium traversal with one full fixed support per component; redundant/loop dense solver retained, direct gradient removes prior pivot-basis allocation. Prior 21 families/63 isolated checks passed. New isolated tests 13 families and 82 assertion calls; N06_SCALE {"members":100,"ms":81,"tipMm":0.5000000000000003,"residual":0} | N06_SCALE {"members":500,"ms":432,"tipMm":2.499999999999969,"residual":0} | N06_SCALE {"members":1000,"ms":875,"tipMm":4.999999999999916,"residual":0}. Native CI wired; new head execution pending. Clearance and stress extrema remain sampled; no code compliance inferred. Scale claim limited to rooted trees/forests, not general redundant networks. Existing FEA default remains selectable and unchanged. No merge. Next: exact CI/browser evidence, then sparse redundancy and continuous extrema.

## Stage 7 — N07/N08 sparse redundant force and section extrema
Prior exact 3b69fa4: native 339/339, 4/4 workflows, actual Windows NON_FEA_WORKSTATION PASS. N07 multi-anchor forest cuts physical chords and non-root support DOFs; local virtual paths assemble sparse complementary flexibility, scaled sparse LDL elimination, no mesh. Dense remains for networks without full anchors or explicitly requested reference. N08 evaluates continuous section quantities by load-region numerical search with explicit cut sides and no certified-bound claim. New isolated results 20/20 families / 674 successful assertions; failures []; N07_SCALE {"members":100,"ms":199,"algorithm":"SPARSE_ANCHORED_FORCE_METHOD","rank":606,"redundants":60,"physicalMembers":100,"equilibriumResidualScaledN":3.306816626080786e-14,"relativeEquilibriumResidual":1.6534083130403942e-19,"compatibilityResidualScaledMm":5.684341886080802e-14,"relativeTolerance":1e-10,"quadrature":"GAUSS_16","lengthScaleMm":1000,"flexibilityNonzeros":100,"factorNonzeros":80,"minScaledPivot":1,"rootAnchors":11} | N07_SCALE {"members":500,"ms":945,"algorithm":"SPARSE_ANCHORED_FORCE_METHOD","rank":3006,"redundants":300,"physicalMembers":500,"equilibriumResidualScaledN":3.306816626080786e-14,"relativeEquilibriumResidual":1.6534083130403942e-19,"compatibilityResidualScaledMm":5.684341886080802e-14,"relativeTolerance":1e-10,"quadrature":"GAUSS_16","lengthScaleMm":1000,"flexibilityNonzeros":500,"factorNonzeros":400,"minScaledPivot":1,"rootAnchors":51} | N07_SCALE {"members":1000,"ms":1765,"algorithm":"SPARSE_ANCHORED_FORCE_METHOD","rank":6006,"redundants":600,"physicalMembers":1000,"equilibriumResidualScaledN":3.306816626080786e-14,"relativeEquilibriumResidual":1.6534083130403942e-19,"compatibilityResidualScaledMm":5.684341886080802e-14,"relativeTolerance":1e-10,"quadrature":"GAUSS_16","lengthScaleMm":1000,"flexibilityNonzeros":1000,"factorNonzeros":800,"minScaledPivot":1,"rootAnchors":101}. Earlier 21 kernel families/63 checks passed after sparse change. Native CI newly wired; pending. Sparse performance measured on repeated anchored spans only; loop-heavy fill and partial-restraint-only networks still need work. No global default switch or merge.

## Stage 8 — N09 final linear-static scope
Owner explicitly excluded nonlinear mechanics; no N10 development. Preceding exact 5bd380b: 4/4 workflows, native 359/359, actual Windows NON_FEA_WORKSTATION PASS. General force basis selects six independent actual support wrench directions per connected component, computes support reactions by six-dimensional rigid-body balance, and recovers the physical rigid-body motion from support compatibility. Cycle virtual cuts stop at common ancestor (no spurious root resultant); same sparse complementary factorization. Dense retained only as explicitly selected reference; no default dense fallback. Isolated N09 12/12 test families, 1281 assertions, no failures. N09_SCALE {"members":100,"loops":25,"ms":181,"tipMm":4.385618083164123,"referenceMm":4.38561808316412,"algorithm":"SPARSE_GENERAL_FORCE_METHOD","rank":456,"redundants":150,"physicalMembers":100,"equilibriumResidualScaledN":0,"relativeEquilibriumResidual":0,"compatibilityResidualScaledMm":8.881784197001252e-16,"relativeTolerance":1e-10,"quadrature":"GAUSS_16","lengthScaleMm":707.1067811865476,"flexibilityNonzeros":450,"factorNonzeros":300,"minScaledPivot":0.25112331502745855,"rootAnchors":0,"physicalSupportBasis":"DISTRIBUTED_SIX_WRENCH_DIRECTIONS"} | N09_SCALE {"members":500,"loops":125,"ms":1043,"tipMm":21.928090415820613,"referenceMm":21.928090415820602,"algorithm":"SPARSE_GENERAL_FORCE_METHOD","rank":2256,"redundants":750,"physicalMembers":500,"equilibriumResidualScaledN":0,"relativeEquilibriumResidual":0,"compatibilityResidualScaledMm":3.552713678800501e-15,"relativeTolerance":1e-10,"quadrature":"GAUSS_16","lengthScaleMm":707.1067811865476,"flexibilityNonzeros":2250,"factorNonzeros":1500,"minScaledPivot":0.25112331502745855,"rootAnchors":0,"physicalSupportBasis":"DISTRIBUTED_SIX_WRENCH_DIRECTIONS"} | N09_SCALE {"members":1000,"loops":250,"ms":2095,"tipMm":43.85618083164124,"referenceMm":43.856180831641204,"algorithm":"SPARSE_GENERAL_FORCE_METHOD","rank":4506,"redundants":1500,"physicalMembers":1000,"equilibriumResidualScaledN":0,"relativeEquilibriumResidual":0,"compatibilityResidualScaledMm":7.105427357601002e-15,"relativeTolerance":1e-10,"quadrature":"GAUSS_16","lengthScaleMm":707.1067811865476,"flexibilityNonzeros":4500,"factorNonzeros":3000,"minScaledPivot":0.25112331502745855,"rootAnchors":0,"physicalSupportBasis":"DISTRIBUTED_SIX_WRENCH_DIRECTIONS"}
Scope closure after exact native CI/browser evidence; no merge authorized. Linear-static nominal screening only, no nonlinear/dynamic/code certification. Existing method selection preserved.

Closure reconciliation: exact previous 5bd380b native 359/359, all 4 workflows and actual NON_FEA_WORKSTATION PASS. Added N09 browser negative/positive partial-restraint geometry and actual export, not executed yet. Only verification remains for agreed bounded scope; no additional engineering feature packages. Existing FEA default not changed; application method selector explicit. No merge.
