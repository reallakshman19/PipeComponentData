# Non-FEA network reconstruction — Stage 1
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Independent physical-component flexibility solver |
| Source | Owner 2026-12-09; Drive R01 |
| PR | 30 |
| Branch | feat/non-fea-network-reconstruction |
| Base | 5cb45b05d069c20254480c3d189f69eaf96468df |
| Current HEAD | Stage 2 rename |
| PR status | Draft open |
| Current / last completed stage | Stage 2 / Stage 1 |
| Engineering | INVESTIGATING |
| Validation | NOT_STARTED |
| Current limitation | Local Git network unavailable; connector route |
| Exact next action | Implement equilibrium, force flexibility and analytic benchmarks |
### Handover in 60 seconds
Current FEA is shared by rack and screening, not the owner-requested method. Build independent physical-component complementary-energy kernel. Preserve existing FEA and Pipe Span. Do not assume arbitrary network accuracy until verified. Highest risk: mechanisms and signed equilibrium. Existing agents/PR_PENDING_workreport.md belongs to Pipe Span; keep intact.
## 1. Mission and engineering intent
One static non-FEA engine for Network, Section Designer, Simplified Analysis and linked rack. Force-based compatibility with physical members, explicit section properties and restraints, signed forces and displacement recovery. No hidden assumptions, mocks, extra gates, or advanced dynamics.
## 2. Mission status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| N01 contract | Critical | IN_PROGRESS | 1 | R01 |
| N02 core | Critical | NOT_STARTED | 1 | planned |
| N03–06 integration/UI | High | NOT_STARTED | 1 | planned |
## 3. Engineering item register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | Critical | ACCEPTED | FEA default and screening dependency | yes |
| ISS-002 | defect | High | ACCEPTED | duplicated editors | later |
| RISK-001 | risk | Critical | INVESTIGATING | singular compatibility/mechanism | yes |
| RISK-002 | risk | High | INVESTIGATING | force scaling, signed recovery | yes |
| DEC-001 | decision | High | ACCEPTED | preserve legacy FEA separately | yes |
| QST-001 | question | High | INVESTIGATING | fitting/pressure/contact integration | yes |
Source: ui.js 64–74 FEA default; gc3d.js 148 and rackProject.js 94–95 invoke frame; solveSpatialFrame.js 189 meshes. Build explicit input contract, equilibrium/nullspace, complementary energy, analytical falsifiers, then adapter/UI migration. Ordinary tests, advisory diagnostics; no new gates.

Stage 2: PR #30 created and scoped pending report moved here; unrelated inherited report preserved.
