# IR-F3/F4/H2/P — R06 engineering validation

Date 2026-12-08. PR #9. Baseline R05 91b1630938f31719bde299e55b02338582921617: all four workflows passed.

## Level 1 — UI and project workflow
- Rigid-body master/slave connection editor and independent frictionless stop editor, with editable axes, gaps, settlements and stiffness. Existing single inclined/friction contact remains available. Rigid links and stops persist in scoped project overrides. Invalid link references remain editable and warn in project inspection.
- Operating cases may continue from earlier complete nonlinear cases, using their contact checkpoint. The new stage may change elastic modulus, thermal strain and complete mechanical load vector. Explicit discrete continuation, not interpolation of a continuously varying load history.
- Stress project runs in a dedicated module worker, with cancellation by termination, supersession and scoped result publication. Explicit local calculation fallback is available when worker creation fails. Normal preview frame still solves synchronously when its input signature changes; unchanged previews are reused.
- Calculation archives contain immutable input geometry, project settings, original revision/time provenance and full result including checkpoint. Browser IndexedDB stores records by project; history lists summaries and loads a selected run on demand. JSON and stress CSV export (including CSV formula-injection escaping). Storage failure retains result and export remains available.
- Factor cache capacity editable (0–256 entries, 0 disables reuse). No Windows D:\ Chromium/browser file picker or IndexedDB transaction tested in this environment. Native tests cover record serialization, UI markup, worker lifecycle with test double and a separate Node worker-thread bridge to the actual production worker.

## Level 2 — DB/ownership
Canonical project geometry and component provenance retained, no source DB values or material allowables changed. Rigid links and clearance stops use existing source-scoped project ownership. Checkpoints identify topology, ordered node coordinates, link definitions, contact definitions, prescribed DOF ownership, spring values and inclined basis. Stiffness and loads may change during continuation; incompatible support/geometry checkpoints are rejected as numerical inputs, not as project save restrictions. Calculation result records are separate from editable input revisions. Cross-module database/project ownership still incomplete.

## Level 3 — structural validation
Native suite at afb19dca: engineering tests all passed; two architecture checks failed only because app.js reached 302 lines. Extracted action ownership without changing those tests. At e3463bb058a7d91dfc49bf03e38e73620ef2196c, native combined suite **79/79 passed** (68 dedicated IR + 11 preexisting). See https://github.com/reallakshman19/PipeComponentData/actions/runs/48034746373.

### Independent analytical references (OD100/t5, E200000 MPa, L1000 mm)
| Case | Reference | Verification |
|---|---:|---|
| Rigid extension of 200 mm, lateral end load 1000 N | tip displacement 1.6981463735151532 mm | dense/sparse tests passed |
| Root moment for same rigid extension | -1200000 N mm | passed |
| Master link transmitted moment | +200000 N mm | passed |
| Elastic energy | 849.0731867575767 N mm | passed |
| Two 200 mm rigid links | root moment -1400000 N mm | passed |
| Opposing stops with 0.2 mm clearance, +/-1000 N | +/-0.2 mm; active normal 797.4261787057131 N; opposite open | passed |
| Orthogonal 500 N/mm compliant support | 330.4978585795723 N | passed |
| Restart cooled state, modulus 100000 MPa and normal 2000 N, mu=.3 | friction +600 N; residual 0.004020756457058409 mm | passed |
| Geometry mismatch checkpoint | calculation diagnostic; original project retained | passed |
| Real separate worker parity | full JSON normalized result against same local solver | added at 78f56b8a; native run linked below |
| 120-member straight chain, 12000 mm, axial load 1000 N | 0.04020756457058408 mm, root -1000 N | added at 78f56b8a |

### Actual factorization benchmark
Biaxial contact Fx1000, Fy200, Fz-1000 N, mu=.3, sparse solver, 12 steps per phase, same physical problem and outputs. With cache off: 60 solves, 60 factorizations. With cache capacity16: 60 solves, 2 factorizations, 58 hits, zero evictions. Reduction 96.6667% in factorization count, not elapsed time. Cache scoped to one assembled frame, not shared across variable stiffness cases. Sparse and dense RHS/movement change tests also passed.

Additional test run for actual Node worker execution and 120-member frame: https://github.com/reallakshman19/PipeComponentData/actions/runs/48034981407. Latest run reconciliation is recorded in PR description.

## Remaining technical scope
- General coupled arbitrary-normal multi-contact friction, slave ground restraints, nonrigid multi-point equations and nonlinear geometric kinematics remain. Opposing frictionless stops require positive net clearance; a mechanism with initially open contacts may need a different contact initialization.
- Discrete restart carries previous displacement and active-state memory, not an interpolated stiffness/load trajectory, dynamic impact, or path-independent friction. Intermediate stages must be explicitly entered. Archived checkpoint not yet exposed as a new standalone project restart import.
- Only explicit stress project is worker-offloaded; preview/rack/other calculators still run on main thread. Large network browser memory and timing not verified. Factorization reduction is not a measured total speedup.
- Browser persistence/export interaction and Windows D:\ browser tests outstanding. Full cross-module project ownership, professional report/PDF output, code-specific B31.3/B31J material/factor and fatigue reconciliation, local flange/gasket/branch shell analysis remain.
- No merge.
