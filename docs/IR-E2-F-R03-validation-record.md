# IR-E2 / IR-F — R03 nonlinear restraints and fitting mechanics validation
Date: 2026-12-08. PR #9. Previous candidate f631408b52241ee0d6aa365e230c76f2e2cc9e5f (all four CI workflows passed).
Direct calculation sources: 8ef53405 (initial contact), eac1ad1a (condensed friction compliance), 5706a83b (fittings), 09688f36 (integrated editor/solver). Fetched committed production modules and executed in V8 with explicit dependency bindings. No claim of a native browser session. Native Node test cases added to tests/ir-engineering-corrections.test.mjs.

## Level 1 UI
Network source-scoped node/member editing: six DOF restraints, force/moment, spring and prescribed displacement fields; unilateral normal ±X/Y/Z, clearance, settlement, optional normal spring, friction coefficient. Member dimensions, explicit modulus/strain, directional flexibility/SIF, explicit EA/EIy/EIz/GJ, rigid end arms, body mass and CG placement. Load path, tolerance, steps, iterations, relaxation and cuts are configurable. Contact state, signed separation, reaction, friction limit, applied load factors, convergence status and history are returned. Node/member source data remain unchanged; edits in current app state only. Windows D:\ Chromium not executed.

## Level 2 DB
Imported source component, pipe-record ID, dimension provenance, catalog body mass and used body mass remain identifiable in member results. Actual bend geometry establishes local plane and radius. Legacy unflanged/unpressurized bend factors are optional, use existing repository formulas and actual radius; not an ASME B31J data certification. Explicit stiffness/factor overrides remain available. Missing valve/flange section or stiffness data are not represented as certified rigid components. Catalog mass is counted once; explicit body CG shifts only the steel/body mass, not contents or insulation.

## Level 3 technical
100 x 5 mm pipe, L=1000 mm, E=200000 MPa. A=pi*5*95; I=pi/64*(100^4-90^4); kx=EA/L; kz=3EI/L^3=1012.8691064714342 N/mm.
| Case | Independent result | Actual |
|---|---|---|
| Rigid bearing, Fz=-1000 N | Rz=1000 N, u=0 | 1000 N,0 |
| Lift-off, Fz=+1000 N | Rz=0; u=1000/kz | 0; +0.9872944032064845 mm |
| 0.2 mm gap, Fz=-100 N | open clearance 0.10127055967935 mm | 0.10127055967935 mm |
| 0.2 mm gap, Fz=-1000 N | R=1000-0.2*kz | 797.4261787057131 N |
| Contact stiffness 500 N/mm, Fz=-1000 | u=-1000/(kz+500); R=-500u | -0.6609957171591442 mm; 330.4978585795721 N |
| Sticking, Fx=100, Fz=-1000, mu=.3 | Fx reaction=-100 | -100 N |
| Sliding, Fx=1000, Fz=-1000, mu=.3 | Fx reaction=-300; ux=700/kx | -300 N; 0.002345441266617405 mm |
| Reverse normal sign | Rz=-1000 N | -1000 N |
| Mechanical preload then thermal strain .001 | ux=1-300/kx | 0.9989948108857354 mm; friction -300 N |
| Vertical contraction with 0.1 mm gap, upward load 1000 N | u=-0.1; R=.9*kx-1000 | -0.1 mm; 267606.1718819273 N; OPEN then BEARING |
| Vertical expansion with 0.1 mm gap, downward load 100 kN | u=1-100000/kx; R=0 | 0.6649369619117993 mm; BEARING then OPEN |
| Two sliding supports with Fx=1000, Fz=-1000 at each | uB=1400/kx,uC=2100/kx; each friction=-300 | .00469088253323481/.007036323799852215 mm; both -300 N |
| Biaxial Fx=1000,Fy=200,Fz=-1000, mu=.3 | cone norm 300, equilibrium, force antiparallel slip | Fx=-225.64505196732625,Fy=-197.6975228035561; ux=.0025945772144645844,uy=.0022732228495596215 mm |
Biaxial dense/sparse free residual max 1.819e-12 (mixed force/moment DOFs); sliding law residual max 4.095e-12 N. Multi-contact balance zero for the test. Friction-work estimate for constant normal preload was 299.69844326572786 N mm, exactly 300*(1-300/kx) within roundoff.

| Fitting case | Independent reference | Actual |
|---|---|---|
| In-plane flexibility 3 under 1000 N | 3000/kz | 2.961883209619453 mm |
| Out-of-plane flexibility 2 under 1000 N | 2000/kz | 1.97458880641297 mm |
| Nominal bending stress | FL/Z | 29.618832096194538 MPa |
| Directional SIF 4 / 5 | 4*FL/Z / 5*FL/Z | 118.47532838477815 / 148.09416048097282 MPa |
| Valve EA=1e7 N, flexible length 700 mm, F=1000 N | FL/EA=.07 | .06999999999999999 mm |
| 100 / 200 mm rigid arms, transverse F=1000 N | F*(900^3-200^3)/(3EI) | .7118392647118748 mm |
| 100 kg body CG at x=400 mm, local y offset=50 mm, g=10 m/s2 | Rz=1000 N, Mx=50000, My=-400000 N mm | 1000 N,50000,-400000.0000000001 N mm; mass=100 kg |
| Same CG inside 100 mm start rigid arm at x=50 mm | Rz=1000 N,Mx=50000,My=-50000 N mm; zero core displacement | exact |

## Scope limits
Contact is axis-aligned, one normal contact per structural node; arbitrary inclined normals, intersecting stops and general rigid-body MPCs still outstanding. Small-displacement frame, static monotonic proportional or mechanical-then-thermal load paths, no geometric/material nonlinearity, no cyclic loading history persistence or dynamic impact. Friction work is an incremental endpoint estimate, not an exact continuous-path integral. Local compliance factorization is repeated; large industrial network scaling and browser worker offload require measurement. Rigid end arms have zero deformation and no thermal elongation; finite elastic core mandatory. Component body stiffness is explicit, not an automatically certified valve/flange stiffness. Tee shell stress, B31J factors, bolt/gasket compliance, pressure membrane stress, code load combinations, project save/export and actual browser interactions still pending. No merge.
