# UED-R02 — Common engineering ownership
## 0. PR Mission Control
| Item | State |
|---|---|
| Mission | Same physical inputs and provenance for both linear-static solvers |
| Source | Owner-approved UED-R02, R02-A audit and R02-B1 |
| PR | #31 (draft) |
| Branch | feat/ued-r02-common-engineering |
| Base commit | 6e9de9e3e7330028288466fd85c1d2057c077a03 |
| Current HEAD | 9b14b59ec8c1dd130907b3611553d2a6d996bb22 + report rename |
| PR status | IN_PROGRESS |
| Current stage | 2 — PR assignment |
| Last completed stage | 1 — engineering intent |
| Engineering | Reproduced missing-density mass divergence; material and fitting ownership duplicated |
| Validation | Main baseline 371/371 N09 regression; isolated R02-A probes |
| Current blocker | None for coding; exact-grade source coverage remains separate |
| Exact next action | Implement shared member physical property resolution and prove both actual solver paths |
### Handover in 60 seconds
PR30 merged, PR11 and PR29 remain open and untouched. Main has separate FEA and non-FEA material/section/mass property resolution. Missing density gives 16.07549 kg/m in legacy helper vs zero known applied dry kg in physical adapter. Selected B31J fitting rule runs only in FEA mesh path; B2 follows B1. Network bypasses common dispatch; Auto must not silently select FEA. Do not assume archived settings or grade values are authenticated. Highest risk: altering legacy numerical results without identifying assumptions. Next: shared material and mass policy, explicit compatibility and source traces, actual native tests. No nonlinear work, no merge without approval. Existing unrelated pending workreport on Main will be restored when this report is renamed.
## 1. Mission and Engineering Intent
Unify section, material, elastic, thermal and mass basis before numerical assembly; retain independent solver mathematics and known physical loads. Preserve source component identity, explicit overrides, missing data warnings and old records. Do not fabricate grade values, replace kernel, introduce qualification gates or duplicate a material database. B1 common physical property boundary; B2 automatic shared fitting rule; C common method/execution; D UI; E sourced data; F integrated verification. Owner roadmap: https://docs.google.com/document/d/1802IgNm8MbNf6uQR9Ah2Q29txeMP4iJtfb4yxD3gfdI/edit
## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| R02-A historical/call path audit | Critical | DONE | 1 | Drive audit, 12 topology probes |
| R02-B1 material/section/mass | Critical | IN_PROGRESS | 1 | baseline isolated mass falsifier |
| R02-B2 fitting rule | Critical | NOT_STARTED | 1 | componentMesh vs canonicalProject |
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
