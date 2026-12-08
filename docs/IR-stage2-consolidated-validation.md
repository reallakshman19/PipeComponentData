# Stage 2 IR — consolidated validation record (initial corrective batch)

## Scope, provenance and independence

Native task PR #9. Main d8b1e1a55c3105e5cce4d67b020c247b55fc4c0e; producer 90af98eaab06ab311d8bdef89abdac9a7f14bf1a. Stage-1 reconstruction posted before candidate code inspection: https://github.com/reallakshman19/PipeComponentData/pull/9#issuecomment-7513699383. Blind independence NOT established: producer summaries were provided in assignment. Review observations below are separated from subsequent self-assessed corrective contributions. Corrective PR #10; code revisions f6c516b6677041b0f7d50f393f4f1d944aa5d386 (pressure), 5f24af927c5cc0e5521e14b56050ed178f9f6ad1 (database). No merge authorization.

Original source: repository README, docs/Pipedata/Database/Piwt/B36-10 2004.csv, docs/Pipedata/Database/Pipe/PIPE40S.csv and PIPE80S.csv; primary normalized data/normalized/pipes.json. Pipe Span Check-FINAL.xlsx and complete licensed edition-specific code texts not obtained. No source values invented.

## Review observations before corrective contributions

* Main reducer mass uses endpoint area averaging; producer subdivides taper and integrates metal/fluid areas by Simpson rule. Preserve producer improvement; integrated validation independently NOT_RUN.
* Main unknown material aliases silently map to carbon steel and temperature bounds clamp; producer rejects unsupported names/ranges. Preserve improvement; independently NOT_RUN.
* Producer pressureStress.js models closed-end pressure strain but omits transverse Poisson strain in OPEN_END and AXIAL_INCLUDED_IN_FRAME. Producer stressProjectUI.js drops case-level external pressure.
* Producer pipeGeometry.js already warns on invalid geometry, but source READY propagates through runtime loader and exact lookup. Staging normalization can derive bore from zero wall.
* Producer code-specific stress assessment remains a screening comparison with explicit user-supplied indices/allowables; complete B31.3/B31J edition ownership not established.

## Independent method

Circular section: d=D-2t; A=pi(D^2-d^2)/4; I=pi(D^4-d^4)/64; J=2I. Mass/length is density times area, with consistent length units. Beam UDL simply supported: R=wL/2, Mmax=wL^2/8, ymax=5wL^4/(384EI). Free thermal expansion L integral(alpha(T)dT); anchored uniform elastic axial force -EA times thermal strain. Frame equilibrium uses signed force and moment vectors; rigid links transfer moment r cross F. Unilateral contact has nonnegative compression and gap, with complementarity; sliding friction norm <= mu*N. These are independent mathematical expectations, not claims of integrated execution.

Lamé C=(Pi*ri^2-Po*ro^2)/(ro^2-ri^2); isotropic axial strain=(sigma_z-2*nu*C)/E. Open end has zero automatic longitudinal pressure membrane stress, but nonzero transverse Poisson strain. Frame-owned thrust is counted once. Closed-end extension adds C/E and transverse term. Membrane-only mode intentionally has no solved pressure deformation. Pressure design, flange bolt/gasket mechanics and fatigue need edition and source-specific inputs; no code certification claimed.

## Executed validation rows

Pressure input D=100 mm, t=5 mm, L=1000 mm, E=200000 MPa, nu=.3, Pi=10 MPa, Po=0 unless otherwise indicated. C=42.63157894736842 MPa. Direct V8 harness evaluated fetched production pressure/property functions using actual dependencies and independently computed expected values. Native integration evidence: Linux GitHub Actions run 48038328125, job 147380761716, exact command node --test gates/pipetools-agent-15-section-designer.gate.test.js gates/pipetools-agent-26-engine-validation.gate.test.js tests/ir-engineering-corrections.test.mjs; f6c516b6677041b0f7d50f393f4f1d944aa5d386; 84/84 passed (tests 82–84 new). All four workflows at this pressure revision succeeded. Direct strain tolerance 1e-12.

| ID | Requirement/source and input | Expected | Main | Producer | Corrected | Absolute/relative error before -> after | Falsifier and observed detection | Execution/status/limitations |
|---|---|---|---|---|---|---|---|---|
| BM-12a | Hooke + Lamé, open end, input above | strain -0.00012789473684210527; free movement -0.12789473684210526 mm | NOT_IMPLEMENTED comparable pressure mechanics | strain 0 | expected strain | 0.00012789473684210527 /100% -> 0/0% | producer omitted transverse strain; failed same direct comparator | V8 both revisions, native integrated test 82 passes; SUPPORTED bounded |
| BM-12b | frame-owned pressure thrust Pi*pi*ri^2 N | transverse strain as above; net free movement +0.08526315789473683 mm | NOT_IMPLEMENTED | transverse strain 0 | expected transverse strain | same as above | omitted strain detected | direct V8 + native test 83; SUPPORTED bounded |
| BM-12c | closed end, same input | strain +0.00008526315789473684 | NOT_IMPLEMENTED | expected | expected | 0 -> 0 | open-end negative case distinguishes models | direct V8; SUPPORTED bounded |
| BM-12d | open end, Pi=0 Po=5 MPa | strain +0.00007894736842105262 | NOT_IMPLEMENTED | 0 | expected | 0.00007894736842105262/100% -> 0 | zero-strain producer result detected | direct V8; SUPPORTED for property function only, full external collapse NOT_RUN |
| UI-01 | global Pi=10 Po=2, case A Po=0, case B Pi=4 Po=5 MPa | A retains explicit zero, B retains both values | NOT_RUN | A null, B only Pi=4 | A {externalMPa:0}, B {internalMPa:4,externalMPa:5} | categorical mismatch -> match | dropping Po detected at case conversion | direct V8 + native test 84; real browser NOT_RUN |
| BM-01a | PIPE40S.csv rows 24/28; PIPE80S.csv row 28 | zero-wall row unavailable engineering bore; PARTIAL | source READY | source READY, warning | PARTIAL, source READY retained; derived bore null | categorical mismatch -> match | actual source rows rejected by engineering classification, not lookup | direct V8 on 5f24af9; native tests pending at recording |
| BM-01b | PIPE80S.csv row 24, NPS22 D559 t12.7, source bore559 | derived 533.6 mm, source discrepancy 25.4 mm | source READY | source READY, warning | engineering PARTIAL, original bore559, derived533.6 | source discrepancy 25.4 mm retained, derived error 0 | source bore=OD inconsistent with positive wall, detected | direct V8 on 5f24af9; conflicting Piwt source zero wall unresolved; no authoritative substitution |
| BM-01c | primary normalized pipe catalog 489 rows | source classification distinct from engineering classification | source 384 READY | source 384 READY | 376 READY,113 PARTIAL in projected view | 8 false READY -> 0 under executed classifier | 8 original READY records fail validity/bore/mass criteria | direct V8 on actual committed catalog, no raw field overwrite; independent complete source reconciliation NOT_RUN |

DB demotions: 1/8 STD, 1/8 XS, 1/4 5S, 3/8 5S, 22 40S, 22 80S, 30 40S, 30 80S. NPS12 STD wall9.53 and Sch40 wall10.31 retained. NPS22/30 Sch40 missing dimensions remain PARTIAL. The generated raw source search index and raw source readiness counters retain historical source labels; runtime row status is corrected. Full pack/index provenance reconciliation remains outstanding. Nominal geometry mass warning is screening with existing density assumption, not authoritative material-specific mass.

## Benchmark coverage (independent scope)

| Benchmark | Status | Limitation |
|---|---|---|
| BM-01 | PARTIAL | primary pipe catalog projection executed; all families and source packs not reconciled |
| BM-02 | NOT_RUN | analytical method reconstructed; existing producer fixtures not counted as independent |
| BM-03 | NOT_RUN | uplift/contact/spring/settlement |
| BM-04 | NOT_RUN | full thermal frame |
| BM-05 | NOT_RUN | L/U systems |
| BM-06 | NOT_RUN | elbow convergence |
| BM-07 | NOT_RUN | taper/rigid/eccentric mass |
| BM-08 | NOT_RUN | branched header |
| BM-09 | NOT_RUN | multi-contact friction |
| BM-10 | NOT_RUN | rigid slave restraints |
| BM-11 | NOT_RUN | continuous cyclic path |
| BM-12 | SUPPORTED (bounded) | pressure cases above; collapse, flange and broader pressure mechanics not validated |
| BM-13 | NOT_RUN | edition-specific stress combinations |
| BM-14 | NOT_RUN | nozzle coordinates |
| BM-15 | NOT_RUN | bolts/flange/gasket/branch |
| BM-16 | NOT_RUN | complete actual project roundtrip |
| BM-17 | NOT_RUN | 500-member network |
| BM-18 | NOT_RUN | 1000-member nonlinear network |

## Performance and environment

Producer reports 60->2 factorizations, 120 members/726 DOF ~71ms, 3134 sparse entries vs 527076 dense entries. Not independently reproduced. No speedup claimed. Windows D: Chromium unavailable in this execution environment; actual UI interaction, round-trip and industrial benchmark performance NOT_RUN. Native Linux CI is not browser validation. Repository checkout via local git network not available; connector provided exact committed sources and native CI.

## Corrective programming (self-assessed)

Pressure solver + load-state editor + 3 native tests in f6c516b. Shared database engineering projection, staging normalization, exact/schedule lookup and UI row normalization + 2 tests in 5f24af9. No runtime gates or disabled save/export added. Raw values preserved. Draft PR #10 based on main to exercise normal CI while retaining producer comparison revision. Remaining priorities: code-specific calculation ownership/source-backed factors, mechanical flange/gasket/branch kernel, all-family source/index reconciliation, arbitrary coupled contacts and rigid slave constraints, cross-module project ownership, worker/scalability, restart/report/export. No merge. This initial record is bounded, not final production acceptance.