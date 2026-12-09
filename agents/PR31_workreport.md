# UED-R02 — Common engineering ownership
## 0. PR Mission Control
| Item | State |
|---|---|
| Mission | Same physical inputs and provenance for both linear-static solvers |
| Source | Owner-approved UED-R02, R02-A audit and R02-B1 |
| PR | #31 (draft) |
| Branch | feat/ued-r02-common-engineering |
| Base commit | 6e9de9e3e7330028288466fd85c1d2057c077a03 |
| Current HEAD | c2e8185 + C2 execution integration candidate |
| PR status | IN_PROGRESS |
| Current stage | 6 — R02-C2 execution coordination |
| Last completed stage | 5 — C1 validated, B2 browser validated |
| Engineering | Common member and bounded fitting resolution integrated; wider source expansion pending |
| Validation | c2e8185 406/406 native, actual B2/C1/N09 workstation PASS; C2 pending; inherited DB failures |
| Current blocker | None for engineering progress; advisory: unrelated DB manifest regression on advanced Main |
| Exact next action | Execute real worker revision/concurrency/performance benchmarks; complete consumer integration |
### Handover in 60 seconds
B1 verified a471042 (4/4 workflows, 109/109 foundation, 381/381 engineering, actual Chromium). B2 now implemented at 005a292: one bounded fitting resolver shared by both solvers, pressure/attachment/geometry checks, separate compliance and bending-factor recovery, numerical extrema, UI source and export. Actual native 9/9 B2 and 390/390 engineering. New browser test pending. Main advanced from 6e9de9e to ab32baf and introduced valves-ball-expanded; 3 old DB manifest assertions expect 33 files not 34 (PR31 has no DB file changes). Preserve catalog work, no blind edits to unrelated tests. Highest remaining engineering risk: complete project snapshots, legacy adapters and wider fitting/grade data; no claim universal B31J/B31.3 or nonlinear. Next check real Windows B2 result, continue R02-C common method/worker policy.
## 1. Mission and Engineering Intent
Unify section, material, elastic, thermal and mass basis before numerical assembly; retain independent solver mathematics and known physical loads. Preserve source component identity, explicit overrides, missing data warnings and old records. Do not fabricate grade values, replace kernel, introduce qualification gates or duplicate a material database. B1 common physical property boundary; B2 automatic shared fitting rule; C common method/execution; D UI; E sourced data; F integrated verification. Owner roadmap: https://docs.google.com/document/d/1802IgNm8MbNf6uQR9Ah2Q29txeMP4iJtfb4yxD3gfdI/edit
## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| R02-A historical/call path audit | Critical | DONE | 1 | Drive audit, 12 topology probes |
| R02-B1 material/section/mass | Critical | VALIDATED | 3 | exact a471042 all 4 workflows and actual logs |
| R02-B2 fitting rule | Critical | IMPLEMENTED | 4 | 9/9 native; 390/390 regression; actual browser pending |
| R02-C1 analysis method | High | IMPLEMENTED | 5 | 48/48 actual consumer dispatch; 99/99 isolated assertions |
| R02-C2/D/E/F | High | NOT_STARTED | 5 | agreed R02 roadmap |
## 3. Engineering Item Register
| ID | Type | Severity | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | Critical | VALIDATED | Common known mass policy; actual B1 benchmarks | yes |
| ISS-002 | defect | Critical | VALIDATED | Shared bounded material/section/pressure member resolver | yes |
| ISS-003 | defect | Critical | IMPLEMENTED | Shared bounded fitting factors and stress recovery; 9/9 native | yes |
| ISS-004 | defect | High | IMPLEMENTED | Common Auto/explicit/inherited dispatch verified across four consumers | yes |
| RISK-001 | risk | High | INVESTIGATING | Legacy FEA assumptions and test expectations | yes |
| RISK-002 | risk | High | ACCEPTED | PR11 has 72 divergent files; PR29 separate data | no |
| QST-001 | question | High | DEFERRED | Authorized grade and edition source data availability | E |
| DEC-001 | decision | Critical | ACCEPTED | Reuse shared helpers; no new solver, no nonlinear | yes |
| ISS-005 | defect | High | DEFERRED | Main advanced: 3 DB export manifest assertions mismatch ball valve addendum (34 vs 33); catalog reconciliation separate | no |
| RISK-003 | risk | High | ACCEPTED | No full immutable project snapshot or archived replay established yet | yes |
## 4. Stage history
Stage 1: baseline 6e9de9e3e7330028288466fd85c1d2057c077a03; initial findings recorded before production modifications. Original Main pending report retained in base history and restored in Stage 2.

Stage 2: PR #31 assigned; moved UED report to agents/PR31_workreport.md and restored unrelated pending report from Main byte-for-byte.

Stage 3: shared resolvedMemberProperties consumed by both FEA stiffness3d and physical canonicalProject; centralized scalar pressure normalization and missing-density known-load rule in sectionProps. Numeric zero known dry contribution differentiated from unknown actual dry mass; source trace exported in both. Existing configurable CS/70F/nu=.3 screening conventions retained with visible warnings; grade source expansion later. Existing explicit numerical density benchmark now supplies its assumed density explicitly; expected value unchanged. Nine test families registered including actual two-kernel gravity checks. This is member-level common resolution, not yet an immutable whole-project snapshot: geometry/partition, thermal missing-data case policy, fitting factor resolution, rigid-body mass and archived semantics remain to reconcile. No nonlinear or merge. Native CI pending.

Stage 3 follow-up: a3d9233 native logs https://github.com/reallakshman19/PipeComponentData/actions/runs/48312286579/job/148332320616 : all 9 added B1 cases passed, foundation 106/109, engineering 373/380. Ten prior benchmark failures traced to implicit steel density: explicit 7850 supplied in affected known-steel analytical/Reports fixtures only, no expected values, assertions or tolerances changed. New shared source-member normalization and owned mass application remove duplicate catalog/partition and legacy arc interpretation logic. Physical case with missing thermal strain now matches FEA mechanical-only whole-case policy, preserving pressure strain; new mixed-member benchmark. Successor native CI pending. Existing actual 25 isolated production assertions passed. Report does not assert full source grade or fitting parity; B2 remains. No nonlinear development.

Stage 3 validation follow-up: exact 92e3859 native 381/381 engineering, 10/10 new B1; 108/109 foundation. Remaining failing Agent26 line 86 multi-bay rack benchmark passed source geometry but omitted density on six lines (previously assumed 7850). Supply explicit benchmark density for its multi-bay and Section Designer runs; retain expectations. Final rerun pending. Prior Reports browser failure was BM01 (corrected with explicit test input), not the non-FEA workstation. Source https://github.com/reallakshman19/PipeComponentData/actions/runs/48312880355/job/148334443265 .

Stage 4: exact B1 a471042 all four workflows, 109/109 foundation, 381/381 engineering, Windows N09 and NON_FEA_WORKSTATION PASS. B2 extracts existing automatic B31J-2017 unflanged 90-degree and explicit classical screening into common resolvedFittingProperties; case pressure, actual geometry and attached rigid/flange context checked, explicit factors preserved and unavailable rule inputs not fabricated. Non-FEA directional stress recovery uses independent bending SIF only; numerical intensified extrema and source inspector/export wired, legacy FEA screening outputs retained, trace identifies nominal fallback. Eight B2 native test families and actual worker/browser test registered. No local junction flexibility, code allowable or new data authority claimed; no nonlinear work. Legacy guided cantilever approximate path retained separately, no new formula. Final CI pending.

Stage 4 follow-up: 36bca063 first fitting candidate extended to preserve missing directional SIF independently of supplied flexibility, with resolvedFittingStressMPa separate from legacy FEA nominal/factor screen. Simplified GC3D no longer stamps absent scalar SIF/flexibility as explicitly supplied unity in the live adapter. Ninth B2 test tests compliance-only input. Legacy guided-cantilever remains explicitly legacy. No inferred grade allowable, no new standard formula; exact candidate CI pending.

Stage 4 native evidence: tested production head 005a2922357bd0a15d6d210616a6d21cf1484b34, https://github.com/reallakshman19/PipeComponentData/actions/runs/48316346976/job/148346673408 . All 390/390 engineering and 9/9 new B2 cases. Prior 36bca063 389/389 and 8/8. Analytical elbow 100 mm OD, 5 mm wall, R150 mm, 100000 Nmm pure in-plane end moment, E200000 MPa: h=.332409972299169, k=4.96375, i_i=1.8755406440937974, i_o=1.562950536744831; nominal VM 2.961883209619454 MPa, intensified 5.555132342700275 MPa, tip rotation .0003464088397790055 rad. Falsifiers: actual two solver same rule + closed form, k-only changes compliance, SIF-only leaves forces/motion unchanged, unknown pressure/angle/attachment/plane cannot invent factors, JSON replay restores same intensified stress, k-only no SIF remains unavailable. Native workflow fails three unrelated DB Phase 13 cases 59–61 in 225/228 group; same in Node 20/22 CI (https://github.com/reallakshman19/PipeComponentData/actions/runs/48316346996). Main advanced to ab32baf011cda3fba94f80a7882dfbea7e781350; compare original base shows new valves-ball-expanded.json and manifest +5 lines. No database files in B2 diff. Existing manifest expected list/count stale (34 vs 33). Not a fitting regression; no unrelated edits. Browser pending at receipt. B2 incremental production changes 13 files +147/-61 incl tests/report. Next R02-C1 one analysis intent policy with 48 checks; R02-C2 common execution coordinator 36 performance +6 races; wider material/fitting sources and immutable snapshots remain R02-E/F. No merge.

Stage 5: B2 actual Windows failed line 49 source display assertion despite numerical export passing. Scope inspector test to actual visible property cells and wait for render; do not treat green wrapper as pass. C1 common analysisMethod.js owns explicit/Auto/inherited selection, static dispatch and actual Network registry routing; legacy unspecified method remains reference, user-configurable Auto in all three editable surfaces, linked owner inherited. Classifier adds connectivity/cycles/arc count, physical method eligibility, narrows 2D advisory for disconnected/cyclic/curved routes. Auto is linear-static; unsupported physics warnings, no hidden FEA/nonlinear. 12 actual scenarios × 4 consumers, three additional policy tests, real Windows Auto worker/export checks registered. New project legacy default unchanged deliberately for archive/UI compatibility; Auto explicitly suggested, no silent switch. Native/browser pending; Main DB manifest issue unchanged. No merge.

Stage 5 native evidence: 3c75f2b09e92c52aa0377fb215371266504116b7 actual 405/405 engineering (12 four-consumer tests = 48 method dispatch checks; 3 topology/policy tests), https://github.com/reallakshman19/PipeComponentData/actions/runs/48319001425/job/148356066311 ; isolated retrieved production classifier and policy 99/99 across 12 topology cases and four intent variants. Critical: auto routes physical, linked respects owner, explicit archived reference retains reference; general: cycles/disconnected/arcs recognized, advanced unsupported physics advisory only. Main DB Phase13 3 inherited failures remain. Follow-up explicitly labels resolved static fallback for unrecognized stored advanced method, keeps Network advanced choice, exposes actual solved rack line methods and recommendation in UI, fourth policy negative test. Existing defaults unchanged; actual browser pending. Do not imply full support stability assessment in classifier; actual solver determines equilibrium. No nonlinear work, no merge. R02-C2 next.

Stage 6: exact c2e8185 native 406/406, actual Windows B2/C1/N09/NON_FEA_WORKSTATION PASS (148357935994). C2 first integration replaces terminate-on-success worker with idle reuse, exact revision-based catalog transfer, immutable combined live catalog snapshot, per-owner cancellation/late-result protection, editable Auto execution threshold/rate/fallback, observed device cost and stable decision per physical key. Existing explicit Foreground/worker remain; archive execution default unchanged. Network controls/export use coordinator. Other consumer render paths still synchronous pending migration; do not claim all four worker-enabled. Tests registered for policy and catalog roundtrip; real worker benchmarks follow. No nonlinear development or merge. DB Phase13 remains separate.
