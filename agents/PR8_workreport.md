# PR 8 — Piping solver work report
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Correct shared piping static mechanics |
| Source | Owner PS-01–06 instruction |
| PR | 8, existing draft |
| Branch | fix/engineering-foundation-batch-a |
| Base | d8b1e1a55c3105e5cce4d67b020c247b55fc4c0e |
| Reviewed HEAD | 6789672c416f1e473fdd9c1b0285c5856ed2464d |
| Current HEAD | Report initialization commit (see git history) |
| Stage | 1 recorded; 2 existing PR metadata reconciled |
| Engineering | Investigating |
| Validation | Latest numerical CI not yet observed |
| Blocker | None for source investigation |
| Next action | Correct moment alias ownership in case overrides and test |
### Handover in 60 seconds
Existing shared frame solver retained. Source inspection found case override alias precedence risk. No production change yet. Remaining geometry, properties, load and recovery audit. Do not assume numerical parity. Highest risk: incorrect signed loads. Next: reproduce and fix alias merging.
## 1. Mission and Engineering Intent
Preserve physical load ownership across Rack, Network and Simplified Analysis. Reuse linear static solver; preserve advanced existing capabilities. No Pipe Span or structural steel work, no merge, no invented engineering properties.
## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| PS-01–02 geometry/properties | P0 | INVESTIGATING | 1 | frame source inventory |
| PS-03 loads | P0 | INVESTIGATING | 1 | loadCases.js and solveSpatialFrame.js |
| PS-04–06 solver/recovery | P0 | INVESTIGATING | 1 | memberRecovery.js and staticResults.js |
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
