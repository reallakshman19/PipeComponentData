# R02 — In-place piping optimization

## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Optimize existing Loop, Bundle and Simplified 3D; hide advanced UI reversibly |
| Source | Owner R02 authorization, https://docs.google.com/document/d/1EnVA7QdowmsoZ3elE_Q98BHKDyrE4BM7GcLlDutDM9I/edit |
| PR | PENDING |
| Branch | fix/basic-analysis-optimization-r02 |
| Base | d9afbffbe83ecd17174ba237b2e2cc33682c344b |
| Current HEAD | Stage 1 report commit (self-reference avoided) |
| PR status | Preparing draft |
| Current stage | Stage 1 recorded |
| Last completed stage | Source assessment |
| Engineering status | INVESTIGATING |
| Validation status | NOT_STARTED |
| Current blocker | None; runtime not yet tested |
| Exact next action | Implement visibility in existing settings, navigation, restore and dispatch |

### Handover in 60 seconds
Existing workspaces/engines must remain; no rewrite or deletion. Source shows direct advanced navigation and shared review execution, implicit reference method in Loop. Work on OPT-01/02 only; later engineering enhancements not started. Do not assume solver accuracy or CI success. Highest risk: hidden restored project silently executing an advanced method. Next: inspect and patch existing UI and static paths.

## 1. Mission and Engineering Intent
Keep routine linear-static piping work accessible and accurate while deferring general 3D/dynamic/nonlinear expansion. No new workspace, engine, architecture revamp, mocks, or qualification gates. Preserve explicit archived methods, data and existing advanced tests. Use warnings and allow save/export. Configurable defaults. Modules <600 lines, target 300.

## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| OPT-01 reversible visibility | P1 | ACCEPTED | 1 | R02 |
| OPT-02 common method selection | P1 | ACCEPTED | 1 | R02 |
| OPT-03/04 loop/bundle | P1 | DEFERRED | 1 | Next batch |
| OPT-05 simplified 3D | P1 | DEFERRED | 1 | Later batch |
| OPT-06/07 verification/performance | P2 | NOT_STARTED | 1 | Existing regression suite |

## 3. Engineering Item Register
| ID | Type | Severity | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | high | INVESTIGATING | Advanced routes reachable from restored state and linked views | Yes |
| ISS-002 | defect | high | INVESTIGATING | Loop implicit reference dispatch differs from selected static method | Yes |
| RISK-001 | risk | high | ACCEPTED | Saved advanced inputs or method intent must not change | Yes |
| IMP-001 | improvement | high | DEFERRED | Existing simplified and loop SIF limitations | No |
| DEC-001 | decision | high | ACCEPTED | In-place optimization; no registry rewrite | Yes |
| DEBT-001 | debt | medium | ACCEPTED | Existing session omits derived history; preserve behavior | Yes |

## 4. Validation plan
C1 hidden routes/jobs; C2 matched static methods; C3 persistence and restore; G1 existing UI and save; G2 worker/foreground and advanced regression. No tests executed at Stage 1.
