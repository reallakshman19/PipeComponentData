# DB-R01 — deployment export reconciliation

## 0. PR Mission Control
Mission: restore Pages deployment after PR29. Source: failed job 148343352101. Branch: fix/db-export-scope-reconciliation. Base: ab32baf011cda3fba94f80a7882dfbea7e781350. PR: #32 (draft). Stage 3 implemented; validation pending. No operational blockers; local git DNS unavailable. Next: inspect exact-head CI and Pages build.

## Handover in 60 seconds
Three assertions fail because the legacy manifest gained a valid ball valve pack. Legacy index references 31 normalized packs; manifest contains 34 artifacts; runtime index covers 45 packs with distinct scope. Do not blindly combine scopes or delete valid data. Preserve all current data; verify exact candidate CI. No merge authorized explicitly.

## 1. Mission and engineering intent
Restore deterministic export inventory and keep 302 source-backed ball records. Preserve distinct legacy and runtime coverage. No new runtime gates, no mocks, no changes to source dimensions or solver equations.

## 2. Mission status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Diagnose 3 failures | P0 | DONE | 1 | exact Pages job logs |
| Reconcile legacy export scope | P0 | IMPLEMENTED | 3 | shared scope derivation, sync command, exact set comparison |
| Existing CI and Pages build | P0 | NOT_STARTED | 1 | exact candidate required |

## 3. Engineering item register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | P0 | ACCEPTED | stale duplicated expected list | yes |
| DEC-001 | decision | P0 | ACCEPTED | derive legacy export expectations from index; preserve explicit non-catalog artifacts | yes |
| RISK-001 | risk | P1 | INVESTIGATING | legacy/runtime scopes differ intentionally; full registry migration separate | yes |

## 4. Stage plan
Stage 1 diagnosis recorded. Stage 2 create PR and rename report. Stage 3 code and independent checks. Stage 4 exact-head workflow and Pages evidence.

## Stage 2/3 — implementation
PR32 created and report renamed. Legacy index and manifest independently compared: 31 source packs, 34 artifacts, no path/family mismatch, 302 indexed BALL rows and zero old BALL sources. Runtime has 45 packs, 15 runtime-only and one legacy-only. Preserve both scopes. Added reusable src/db/legacyExportScope.js, explicit sync script and existing regression improvements (3 critical falsifiers, deterministic general control). No source data, build workflow, or solver modifications. Local DNS unavailable; actual Node/Chromium and Pages verification require GitHub CI. Existing tests remain enabled. Exact-head evidence pending. Full downstream registry migration is separate from this repair.
