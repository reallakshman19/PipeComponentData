# IR-G4 / IR-F2R / IR-H1 — R05 validation record

Date: 2026-12-08. PR #9. Baseline 06c7f97ac4b626286dcdd3358228870cae32ad15, all four GitHub workflows passed. R05 implements load-history checkpoints, inclined single-contact support basis, operating tangent redistribution, portable engineering project and explicit comparison-modulus reanalysis. It does not complete general multiple stops, arbitrary rigid-body MPCs or full code fatigue evaluation.

## Level 1 — UI and project workflow
- Editable engineering project is a source mode in 3D Stress & Network. Capture current source, add/edit/remove nodes and members, select endpoints and type, coordinates in mm, OD/wall, material, support type. Existing engineering overrides and stress/nozzle editors remain usable.
- Versioned file owns geometry, source identity, settings, support/fitting overrides, load states, history, stress comparisons and equipment definitions. Browser autosave stores portable inputs only; results are recalculated. Open/export portable engineering JSON using a file picker, no JSON editing required for normal workflow.
- Revision counter changes on actual input changes. Source geometry copied, not mutated; project-specific override scope separate from previous source. Deleting a node preserves dangling references for repair. Incomplete project can be saved or exported with diagnostic warnings. Invalid file structure/reserved keys rejected; invalid engineering data remains editable.
- Storage quota failure retains in-memory project and shows export advice. Project round-trip and simulated storage failure validated in native Node; actual browser file-picker, reload, focus and Windows D:\ Chromium not executed.
- Load history editor has explicit mechanical and thermal factors, stage IDs and increments. HISTORY cases refer to checkpoints. Optional sustained operating reference and comparison E/source supplied in editable combination tables. Programmatic input wiring, not full browser interaction, verified.

## Level 2 — DB/property ownership
- Canonical mm geometry and source component properties retained by copy; explicit property override precedence unchanged. No new licensed table values or catalog masses invented.
- Project captures source identifier, stored raw geometry/metadata, edits and source-scoped allowable/fitting indices. It is not yet a full cross-module Pipe Span / Section Designer / Bundle database owner.
- Reference modulus comparison accepts an explicitly supplied uniform modulus and source. Original physical case results retained, comparison case frames re-solved separately; explicit body stiffness retained, shear derived from specified Poisson ratio. This is not automatic B31.3 reference modulus normalization or per-material reference curve reconciliation.

## Level 3 — technical validation
Production modules at 3e7d6ec9254f87fcc077569161815c0cad784f89 executed directly via dependency-bound V8 harness. 69/69 native combined engineering tests passed at c15f3cdf16947fb00710a8c583e493b118414d7d (58 dedicated IR tests plus 11 existing). Reference-modulus regression added at 502bbb7e. Final workflow reconciliation recorded in PR.

### Cyclic friction
OD100/t5, L1000, E200000 MPa, A=1492.2565104551518 mm², axial K=298451.30209103035 N/mm. Normal preload 1000N, mu=.3, thermal strain=.001 times stage factor. Analytical sliding residual displacement d=300/K=.0010051891142646022 mm.
| Stage | Mechanical factor | Thermal factor | Independent ux mm | Actual ux mm | Fx friction N |
|---|---:|---:|---:|---:|---:|
| Preload | 1 | 0 | 0 | 0 | 0 |
| Hot | 1 | 1 | 1-d | .9989948108857354 | -300 |
| Cool | 1 | 0 | d | .0010051891142646022 | 300 |
| Reverse | 1 | -1 | -1+d | -.9989948108857354 | 300 |
| Return | 1 | 0 | -d | -.0010051891142646022 | -300 |
Cumulative discrete friction-work estimate 1198.4922163285958 N mm, not exact continuous integral. Final stored elastic energy .15077836713969028 N mm. Signed displacement-range stress between cooled and returned states =600/A=.4020756457058409 MPa; native test passed.

### Inclined normal contact
Same pipe, normal vector [0,1,1], applied force [0,-1000/sqrt(2),-1000/sqrt(2)] N. Actual normal 999.9999999999998 N, global reaction [0,707.1067811865473,707.1067811865473] N, zero displacement. Dense and sparse match; force balance residual 1.14e-13 N and moment balance 1.14e-10 N mm. Upward load releases bearing. Transform translational basis only, preserve global physical section recovery and reactions. Free global translations and isotropic translational springs required at inclined contact node; incompatible coupled constraints reported.

### Operating tangent
Vertical pipe, axial load -100000N, strain .001, gap .1 mm. Cold sustained contact is BEARING; hot operating contact is OPEN. Frozen operating tangent sustained comparison preserves OPEN and produces -100000/K=-.3350630380882007 mm, zero bearing reaction. Native test passed. Closed contact frozen tangent removes gap/preload offset, retains normal stiffness and zero stick tangent movement; sliding tangent released. Residual friction omitted; incremental reactions may be tensile. This is explicitly PARTIAL as a code sustained comparison and is not used as a physical nozzle load.

### Reference modulus
Independent comparison inputs: fully restrained bar strain .001, physical E=200000 MPa, comparison E=180000 MPa. Physical range expected 200 MPa, common-modulus range 180 MPa. Reference case results separate from original, not used for nozzle load. Added dedicated regression. Explicit reference source mandatory. This is a comparison reanalysis, not complete edition-specific correction.

## Remaining
Only one normal contact per node; multiple stops, mixed inclined constraints, anisotropic translational springs at inclined contacts and general MPC remain. Explicit history uses fixed geometry and constant stiffness/pressure and load patterns scaled by mechanical/thermal factors; no arbitrary time-varying temperature-dependent stiffness, independent mechanical load vectors within a single history or persistent restart state. HISTORY cases replay prefix from installation; checkpoint results computed, not cached as restart factors. Friction work approximate. Full B31.3/B31J allowables/factors, flange/gasket mechanics, local shell stress, complete cross-module project storage/history/report and calculation worker remain. No Windows browser validation, no merge.
