# UED-R02 — Common engineering ownership
## 0. PR Mission Control
| Item | State |
|---|---|
| Mission | Same physical inputs and provenance for both linear-static solvers |
| Source | Owner-approved UED-R02, R02-A audit and R02-B1 |
| PR | #31 (draft) |
| Branch | feat/ued-r02-common-engineering |
| Base commit | 6e9de9e3e7330028288466fd85c1d2057c077a03 |
| Current HEAD | a471042 + B2 fitting integration successor |
| PR status | IN_PROGRESS |
| Current stage | 4 — R02-B2 common fitting resolution |
| Last completed stage | 3 — B1 validated |
| Engineering | Common member and bounded fitting resolution integrated; wider source expansion pending |
| Validation | a471042 4/4 workflows; 109/109 foundation, 381/381 engineering, Windows actual PASS; B2 native/browser pending |
| Current blocker | None for coding; exact-grade source coverage remains separate |
| Exact next action | Check B2 native two-kernel and actual worker/browser evidence; continue R02-C |
### Handover in 60 seconds
PR30 merged, PR11 and PR29 remain open and untouched. Main has separate FEA and non-FEA material/section/mass property resolution. Missing density gives 16.07549 kg/m in legacy helper vs zero known applied dry kg in physical adapter. Selected B31J fitting rule runs only in FEA mesh path; B2 follows B1. Network bypasses common dispatch; Auto must not silently select FEA. Do not assume archived settings or grade values are authenticated. Highest risk: altering legacy numerical results without identifying assumptions. Next: shared material and mass policy, explicit compatibility and source traces, actual native tests. No nonlinear work, no merge without approval. Existing unrelated pending workreport on Main will be restored when this report is renamed.
## 1. Mission and Engineering Intent
Unify section, material, elastic, thermal and mass basis before numerical assembly; retain independent solver mathematics and known physical loads. Preserve source component identity, explicit overrides, missing data warnings and old records. Do not fabricate grade values, replace kernel, introduce qualification gates or duplicate a material database. B1 common physical property boundary; B2 automatic shared fitting rule; C common method/execution; D UI; E sourced data; F integrated verification. Owner roadmap: https://docs.google.com/document/d/1802IgNm8MbNf6uQR9Ah2Q29txeMP4iJtfb4yxD3gfdI/edit
## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| R02-A historical/call path audit | Critical | DONE | 1 | Drive audit, 12 topology probes |
| R02-B1 material/section/mass | Critical | VALIDATED | 3 | exact a471042 all 4 workflows and actual logs |
| R02-B2 fitting rule | Critical | IMPLEMENTED | 4 | shared source fitting resolution and stress-only recovery; CI pending |
| R02-C/D/E/F | High | NOT_STARTED | 1 | agreed R02 roadmap |
## 3. Engineering Item Register
| ID | Type | Severity | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | Critical | ACCEPTED | Separate mass policy gives different applied gravity | yes |
| ISS-002 | defect | Critical | ACCEPTED | Material/temperature/override/pressure resolution divergence | yes |
| ISS-003 | defect | Critical | ACCEPTED | Automatic fitting factors bypass physical compiler | yes B2 |
| ISS-004 | defect | High | ACCEPTED | Classifier omits physical method | yes C |
| RISK-001 | risk | High | INVESTIGATING | Legacy FEA assumptions and test expectations | yes |
| RISK-002 | risk | High | ACCEPTED | PR11 has 72 divergent files; PR29 separate data | no |
| QST-001 | question | High | DEFERRED | Authorized grade and edition source data availability | E |
| DEC-001 | decision | Critical | ACCEPTED | Reuse shared helpers; no new solver, no nonlinear | yes |
## 4. Stage history
Stage 1: baseline 6e9de9e3e7330028288466fd85c1d2057c077a03; initial findings recorded before production modifications. Original Main pending report retained in base history and restored in Stage 2.

Stage 2: PR #31 assigned; moved UED report to agents/PR31_workreport.md and restored unrelated pending report from Main byte-for-byte.

Stage 3: shared resolvedMemberProperties consumed by both FEA stiffness3d and physical canonicalProject; centralized scalar pressure normalization and missing-density known-load rule in sectionProps. Numeric zero known dry contribution differentiated from unknown actual dry mass; source trace exported in both. Existing configurable CS/70F/nu=.3 screening conventions retained with visible warnings; grade source expansion later. Existing explicit numerical density benchmark now supplies its assumed density explicitly; expected value unchanged. Nine test families registered including actual two-kernel gravity checks. This is member-level common resolution, not yet an immutable whole-project snapshot: geometry/partition, thermal missing-data case policy, fitting factor resolution, rigid-body mass and archived semantics remain to reconcile. No nonlinear or merge. Native CI pending.

Stage 3 follow-up: a3d9233 native logs https://github.com/reallakshman19/PipeComponentData/actions/runs/48312286579/job/148332320616 : all 9 added B1 cases passed, foundation 106/109, engineering 373/380. Ten prior benchmark failures traced to implicit steel density: explicit 7850 supplied in affected known-steel analytical/Reports fixtures only, no expected values, assertions or tolerances changed. New shared source-member normalization and owned mass application remove duplicate catalog/partition and legacy arc interpretation logic. Physical case with missing thermal strain now matches FEA mechanical-only whole-case policy, preserving pressure strain; new mixed-member benchmark. Successor native CI pending. Existing actual 25 isolated production assertions passed. Report does not assert full source grade or fitting parity; B2 remains. No nonlinear development.

Stage 3 validation follow-up: exact 92e3859 native 381/381 engineering, 10/10 new B1; 108/109 foundation. Remaining failing Agent26 line 86 multi-bay rack benchmark passed source geometry but omitted density on six lines (previously assumed 7850). Supply explicit benchmark density for its multi-bay and Section Designer runs; retain expectations. Final rerun pending. Prior Reports browser failure was BM01 (corrected with explicit test input), not the non-FEA workstation. Source https://github.com/reallakshman19/PipeComponentData/actions/runs/48312880355/job/148334443265 .

Stage 4: exact B1 a471042 all four workflows, 109/109 foundation, 381/381 engineering, Windows N09 and NON_FEA_WORKSTATION PASS. B2 extracts existing automatic B31J-2017 unflanged 90-degree and explicit classical screening into common resolvedFittingProperties; case pressure, actual geometry and attached rigid/flange context checked, explicit factors preserved and unavailable rule inputs not fabricated. Non-FEA directional stress recovery uses independent bending SIF only; numerical intensified extrema and source inspector/export wired, legacy FEA screening outputs retained, trace identifies nominal fallback. Eight B2 native test families and actual worker/browser test registered. No local junction flexibility, code allowable or new data authority claimed; no nonlinear work. Legacy guided cantilever approximate path retained separately, no new formula. Final CI pending.

Stage 4 follow-up: 36bca063 first fitting candidate extended to preserve missing directional SIF independently of supplied flexibility, with resolvedFittingStressMPa separate from legacy FEA nominal/factor screen. Simplified GC3D no longer stamps absent scalar SIF/flexibility as explicitly supplied unity in the live adapter. Ninth B2 test tests compliance-only input. Legacy guided-cantilever remains explicitly legacy. No inferred grade allowable, no new standard formula; exact candidate CI pending.
