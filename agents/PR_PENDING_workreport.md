# Pipe Span IR corrective work — PS-C01
## 0. PR Mission Control
| Item | State |
|---|---|
| Mission | Correct FIT applicability and physical ownership, preserve verified static/modal kernels |
| Source | PR #21 Stage 2 comment 7527184452 |
| PR | Pending |
| Branch | fix/pipe-span-ir-c01 |
| Base / initial HEAD | 26cedaba72f3071fc494c4c5323b592c5b8403fa |
| Stage | 1 — source reconciliation |
| Engineering | INVESTIGATING |
| Validation | NOT_RUN |
| Next | Implement modular corrections and falsifiers |
### Handover in 60 seconds
Owner authorized corrective implementation after Stage 2. Existing merged PR remains historical. Do not assume workbook conformity or new browser results. Highest risk: wrong FIT frequency, local flow, flexible support classification. New PR from current Main; no merge authority.
## 1. Engineering intent
Keep linear physical beam/consistent mass engine. Distinguish assessment regions from mesh, preserve flow/mass basis, expose numerical accuracy and missing envelope coverage, keep editing/reporting available with warnings. No mocks, hidden defaults or release gates. Authenticated EI/QMS source not received.
## 2. Mission status
| Work | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| FIT ownership/flow | High | ACCEPTED | 1 | Stage 2 CF03/04 |
| Modal convergence | High | ACCEPTED | 1 | CF05 |
| Envelope and trace | High | ACCEPTED | 1 | GF02 |
| Stable physical identities/material snapshots | High | ACCEPTED | 1 | IR-S2-01–03 |
| UI and native replay | High | NOT_STARTED | 1 | IR-S2-11 |
## 3. Engineering item register
| ID | Type | Priority | Status | Finding | Current PR |
|---|---|---|---|---|---|
| ISS-001 | Defect | High | ACCEPTED | duplicate support UID | yes |
| ISS-002 | Defect | High | ACCEPTED | material family inference | yes |
| ISS-003 | Defect | High | ACCEPTED | mesh ordinal identity | yes |
| ISS-004 | Defect | High | ACCEPTED | residual != mesh convergence | yes |
| ISS-005 | Defect | High | ACCEPTED | global FIT bay/frequency and elastic support | yes |
| ISS-006 | Defect | High | ACCEPTED | reducer velocity continuity | yes |
| ISS-007 | Defect | High | ACCEPTED | structural vs process density | yes |
| QST-001 | Source | High | INVESTIGATING | authentic EI coefficients/applicability | yes |
| ISS-009 | Defect | High | ACCEPTED | envelope missing case coverage | yes |
| ISS-010 | Defect | High | ACCEPTED | export case attribution | yes |
| IMP-011 | Improvement | Medium | DEFERRED | full viewport/native UI work PS-C02 | later |
Full first-divergence, alternatives and original validation: https://github.com/reallakshman19/PipeComponentData/pull/21#issuecomment-7527184452 . Source before edits: exact Main above. Owner authorization: proceed. Reviewer becomes author for touched scope (SELF_REVIEW).