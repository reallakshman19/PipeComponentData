# PR 8 — Piping solver work report
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Correct shared piping static mechanics |
| Source | Owner PS-01–06 instruction |
| PR | 8, existing draft |
| Branch | fix/engineering-foundation-batch-a |
| Base | d8b1e1a55c3105e5cce4d67b020c247b55fc4c0e |
| Reviewed HEAD | 981575621cebf9c1e96fca6e8b1f7b90328a643a |
| Current HEAD | Documentation-only commit containing this report; engineering evidence bound to reviewed HEAD above |
| Stage | OnBoard IR Stage 1 + bounded Stage 2 posted; production correction not authorized |
| Engineering | Four confirmed source-function defects; partial helper support; integrated acceptance unverified |
| Validation | Exact reviewed head: 0 workflow runs, 0 check runs; Node/browser and full three-route verification NOT_RUN |
| Blocker | Full dependency execution exceeded tool call limit; Windows D: Chromium and licensed Owner input not available; read-only engineering role |
| Next action | Owner authorization for consolidated PS-A/PS-B; reconcile 73 Main-only commits before engineering edits |
### Handover in 60 seconds
Existing shared frame solver retained. Stage 1 and Stage 2 native receipts below. Four new confirmed defects: tapered split COG, coincident support spring ownership, duplicate catalog component mass, and coordinate mutation at mismatched connected ports. Main diverged 73 commits behind / 65 ahead at reviewed candidate. No production changes by this reviewer. Exact-head CI and integrated execution unverified. Next: authorized consolidated PS-A then PS-B; preserve Main advances and current advanced functions.
## 1. Mission and Engineering Intent
Preserve physical load ownership across Rack, Network and Simplified Analysis. Reuse linear static solver; preserve advanced existing capabilities. No Pipe Span or structural steel work, no merge, no invented engineering properties.
## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| PS-01–02 geometry/properties | P0 | CONTRADICTED on reviewed split/ownership cases | IR Stage 2 | ISS-007/009/010 |
| PS-03 loads | P0 | CONTRADICTED on parallel spring ownership; bounded alias/pressure helpers supported | IR Stage 2 | ISS-008, Stage 2 comment |
| PS-04–06 solver/recovery | P0 | PARTIAL / NOT_RUN integrated | IR Stage 2 | wrench/polynomial source checks; RISK-002/003 |
## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | Defect | P0 | INVESTIGATING | Case moment alias may lose override to inherited rotational key | Yes |
| RISK-001 | Risk | P0 | INVESTIGATING | Exact-head CI not observed | Yes |
| DEC-001 | Decision | P0 | ACCEPTED | Reuse existing solver; exclude steel and Span | Yes |
### ISS-001
Stage 1; loadCases.js merges raw load keys before solveSpatialFrame.js normalizes mx/rx aliases. A case mx may be shadowed by inherited rx, including explicit zero. Normalize each layer before merging; alternative of changing final alias priority fails reverse ownership. Validate both alias directions, zero, signed moments, and immutable inputs. Closure pending.

## Stage 3 — ISS-001 correction
Five isolated source-function falsifiers passed (zero override, reverse alias, signed Y, inherited Z, same-layer canonical precedence); restraints and immutability checked. Original zero and signed Y override defects reproduced. Shared nodalLoads module used by case resolver and frame solver. Integrated cantilever reaction regression added, not yet executed. Current engineering status: IMPLEMENTED, CI pending. Next: exact-head CI and further predecessor audit.

## Stage 4 — Component mechanics
ISS-002: explicit mass rate discarded during mesh preparation; corrected resolver precedence (explicit total remains first). Five isolated resolver checks passed. ISS-003: lower-case reducer bypasses taper; canonicalized mesh type. ISS-004: infinite stiffness accepted by positivity checks; finite checks added. Two integrated tests added; execution pending. All three findings IMPLEMENTED, not yet fully validated. Alternatives: preserve rate at mesh only (rejected: loses source ownership); case-insensitive checks throughout (rejected: duplicated normalization). Next: CI and arc/tee recovery audit.

## Stage 5 — PS-A distributed mechanics
ISS-005: reducer gravity and wind previously uniform, losing physical first moment. Quadratic mass profile and linear wind profile now propagate through consistent nodal loads, section recovery and signed case ranges. Cubic Hermite interpolation retained; tapered force-based exact displacement interpolation remains future work. ISS-006: canonical type now applied before catalog/pressure geometry; explicit user rate retained on incompatible catalog identity. Five isolated integration/variation checks passed; integrated dense/sparse regression pending. No new solver or application gate.


## OnBoard IR Stage 1/2 — 2026-12-08 (reviewer return)

- Stage 1 frozen at [native comment](https://github.com/reallakshman19/PipeComponentData/pull/8#issuecomment-7519129215), 2026-12-08T13:53:27Z, before opening candidate source/diff/reports/goldens in this pass. Exposure: prior shared context and candidate identifiers; skeptical SELF_REVIEW, not independent witness.
- Stage 2 [native findings and numerical witnesses](https://github.com/reallakshman19/PipeComponentData/pull/8#issuecomment-7519552299), bound to `981575621cebf9c1e96fca6e8b1f7b90328a643a`. Original base `d8b1e1a55c3105e5cce4d67b020c247b55fc4c0e`; current Main at review `6b9c1637eeaf82d54c311d334e3d50bddf77a3bb`. Compare: 65 candidate-only / 73 Main-only commits. Owner reconciliation NOT_RECONCILED. No production write or merge authority; this update is the expressly requested existing workreport only.

| ID | Type | Priority | State | Evidence / required correction |
|---|---|---|---|---|
| ISS-007 | Defect | P0 | OPEN, CONTRADICTED | graphToCanonical.js:86–100: repeated full taper in split children. Total mass 11.919726 kg unchanged, first moment 5882.795868 vs 5805.728674 kg·mm (+1.3274%). Parent-station section/mass/pressure ownership. |
| ISS-008 | Defect | P0 | OPEN, CONTRADICTED | graphToCanonical.js:89–94: independent parallel 100+200 N/mm springs become 200 or 100 on input reversal, expected 300. Owner-level constraints and reactions. |
| ISS-009 | Defect | P0 | OPEN, CONTRADICTED | graphToCanonical.js:98–100 and componentMesh.js:19–25 / componentMass.js:30–51: synthetic exact source 20 kg valve becomes 40 kg after two children. Resolve total once per physical owner. |
| ISS-010 | Defect | P0 | OPEN, CONTRADICTED | graphToCanonical.js:25–38: reciprocal 400 mm mismatched ports reconciled to lexical root, coordinates mutated with warning. Preserve geometry and explicit physical connection/offset basis. |
| RISK-002 | Risk | P0 | OPEN, NOT_RUN | Three actual UI route parity; Network adds local settings/catalog overrides while linked Rack consumes selected case directly. |
| RISK-003 | Risk | P0 | OPEN, PARTIAL | codeStress.js:43–48: 2022 sustained/range straight and eligible bend scope only. Distinguish nominal and code utilization; missing licensed source and allowables. |

**Existing ISS-001–006 reconciliation:** ISS-001 moment aliases and explicit zero passed isolated source check; ISS-002 zero explicit mass rate passed resolver check; ISS-003/004 uppercase and finite stiffness source inspected, runtime NOT_RUN; ISS-005 isolated polynomial F=-200 N / My=2500 Nmm passed and frustum formula correct unsplit; ISS-007 disproves split invariance; ISS-006 partial, ISS-009 disproves complete source mass ownership. Reciprocal connected/unconnected incidence (3 vs 4 nodes), explicit pressure port duplicate omission, and nozzle translation (Fz=-1000 N, My=800000 Nmm) passed isolated source functions. No full kernel run: dependency retrieval exceeded tool call cap. No Node suite, full UI/browser, mesh convergence, or owner-source run. Exact-head Actions and check-run count 0; combined status pending, no statuses. Prior CI not accepted as current evidence.

**Next two substantial actions, after Owner authorization:** PS-A consolidate ISS-007–010 and all affected predecessor mechanics, preserve six component families, test both dense/sparse and ≥3 discretizations with signed force/moment balance, 3 critical + 2 general falsifiers; before code edits reconcile current Main vs PR and preserve advances. PS-B reconcile all three actual application routes, five load categories, six reaction components, stress equation/allowable applicability and four CI workflows; Windows D:\\ Chromium if available. These outrank micro-fixes or a rewrite because all four failures share physical ownership and canonical projection. No merge authorized. Status: Stage 1/2 native return POSTED; production correction awaiting separate Owner authority; reviewer evidence is scoped and not Owner acceptance.
