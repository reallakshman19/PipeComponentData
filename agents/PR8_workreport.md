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
| Current HEAD | PS-A contributor commit containing this report; exact SHA in Git history |
| Stage | PS-A contributor implementation; integrated execution pending |
| Engineering | Physical ownership and force-based tapered distributed loading implemented; standalone matrix verification executed |
| Validation | Six dense/sparse 1/2/4 subdivision matrix runs plus standalone ownership checks; full Node/browser NOT_RUN |
| Blocker | Full repo checkout unavailable in sandbox; complete branch reconciliation, integrated CI/browser and licensed project sources unverified |
| Next action | Reconcile exact-head CI and distinct Main architecture; complete PS-A convergence and PS-B |
### Handover in 60 seconds
Owner authorized contributor role. Four reviewed physical ownership defects corrected in source; tapered loads now use matching integrated flexibility. Numerical matrix checks passed on 1/2/4 elements in dense/sparse modes; full Node/browser/CI unverified. Current Main has a distinct compiler, member assembly, contact path and worker architecture not yet fully reconciled. Highest risk: actual full application parity and Main integration. Next: exact-head workflow evidence and branch integration, then PS-B.
## 1. Mission and Engineering Intent
Preserve physical load ownership across Rack, Network and Simplified Analysis. Reuse linear static solver; preserve advanced existing capabilities. No Pipe Span or structural steel work, no merge, no invented engineering properties.
## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| PS-01–02 geometry/properties | P0 | IMPLEMENTED | PS-A | ISS-007/009/010 source tests passed; native/CI pending |
| PS-03 loads | P0 | IMPLEMENTED | PS-A | ISS-008, pressure alias and force-based tapered loading; integration pending |
| PS-04–06 solver/recovery | P0 | IN_PROGRESS | PS-A/PS-B | 6 dense/sparse matrix executions passed; 3-route parity and code coverage open |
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


## PS-A contributor cycle — physical ownership (2026-12-08)
Owner authorized continuation after review; CONTRIBUTOR, post-change checks SELF_REVIEW. Prior head 15474cae8fe8318974e297e022b02f7998d13ea6; Main at start 59c6e57baf415574d351fb21525ddd22d5e92d8f, 77 Main-only / 66 candidate-only commits. Main uses adapterGraphCompiler and memberAssembly/contactPath. Adopted configurable connection tolerance principle; retained richer candidate mass/support/pressure/tapered/dynamic logic. Full Main reconciliation, arc derivation, rigid end offsets, worker and path-contact integration remain open.

| ID | Status | Evidence |
|---|---|---|
| ISS-007 | IMPLEMENTED; isolated validated | 1/2/4 taper subdivisions each 11.9197261265 kg and first moment 5805.72867368 kg mm; catalog section before slicing. |
| ISS-008 | IMPLEMENTED; isolated validated | 100+200 N/mm both input orders; individual signed spring reactions; redundant ideal/contact shares null. Conflicting movement yields partial model warning. |
| ISS-009 | IMPLEMENTED; isolated validated | 1/2/4 children retain catalog total 20 kg; explicit zero retained. Rigid parent COG implementation, integrated rigid case NOT_RUN. Uniform developed-length allocation retained; detailed flexible body COG open. |
| ISS-010 | IMPLEMENTED; isolated validated | 400 mm gap preserves endpoints, explicit 0 vs 1 mm tolerance tested; source coordinates and mismatch mapping retained. |
| IMP-001 | IMPLEMENTED; isolated validated | Original pressure alias and child alias share port ownership; 30 mm bore at 2 MPa gives 1413.716694 N. |
| RISK-002/003 | INVESTIGATING | Three-app integration and code stress scope remain open. |

3 critical + 2 general falsifiers executed on edited standalone JS functions (explicit synthetic sections; no unused catalog lookup invoked), including reducer first moment, parallel ownership, catalog duplication, immutability, input order, gap, explicit zero, pressure duplicate. 5 integrated Node test groups added to existing PipeTools CI plus previously unwired distributed mechanics test. Integrated full solver/browser NOT_RUN: sandbox git DNS unavailable. No new application gate. Stage 1/2 comments remain immutable. No merge. Next (1) exact-head CI, integrate Main's different compiler/frame/worker and verify 2 algorithms x 3+ meshes with displacement/stress convergence; (2) PS-B 3 actual routes x 5 case categories x 6 reaction components; code equation/allowable limits.

## PS-A — compatible tapered distributed-load interpolation
ISS-011 confirmed source defect: tapered stiffness used integrated flexibility but distributed loads used constant-section cubic Hermite interpolation; force/moment conservation alone did not prove compatible deformation. Implemented force-based particular axial force and bending moment plus integrated compatibility using the same section flexibility. Thermal-missing fallback reuses exact mechanical nodal load. Corrected catalog-resolved parent-section lineage and exposed configurable connection tolerance in actual Network JSON UI. Existing constant-section load path retained. Independent Simpson virtual-work reference (20,000 intervals) and actual candidate stiffness/recovery/dense/sparse source functions assembled on 1, 2, 4 elements, 6 solves: {"displacement":-0.053333482472200044,"rotation":0.00007690272174815048,"force":119.19726126495343,"moment":-58057.286736808885,"stress":1.7195890278181645}. Observed [{"n":1,"algorithm":"dense","displacement":-0.05333348247219998,"rotation":0.00007690272174815052,"force":119.19726126495274,"moment":-58057.28673680888,"stress":1.7195890278181643},{"n":1,"algorithm":"sparse","displacement":-0.05333348247219998,"rotation":0.00007690272174815053,"force":119.19726126495274,"moment":-58057.28673680887,"stress":1.719589027818164},{"n":2,"algorithm":"dense","displacement":-0.05333348247219986,"rotation":0.00007690272174815034,"force":119.19726126495263,"moment":-58057.286736808746,"stress":1.7195890278181605},{"n":2,"algorithm":"sparse","displacement":-0.0533334824721999,"rotation":0.00007690272174815045,"force":119.19726126495263,"moment":-58057.28673680877,"stress":1.7195890278181611},{"n":4,"algorithm":"dense","displacement":-0.053333482472199094,"rotation":0.00007690272174814908,"force":119.1972612649518,"moment":-58057.28673680815,"stress":1.7195890278181427},{"n":4,"algorithm":"sparse","displacement":-0.053333482472199815,"rotation":0.00007690272174815014,"force":119.19726126495283,"moment":-58057.28673680885,"stress":1.7195890278181634}]. Constant-section limit also passed. This is executed local matrix assembly and actual source functions, not full browser or Node test suite. Added actual full-kernel regression against independent oracle; no new CI gate. New UI behavior NOT_RUN. Remaining: Main integration, flexible-body COG, multiple contact ownership, catalog owner edits and PS-B. No merge.