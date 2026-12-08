# IR-G1–G3 R04 — pressure, stress combinations and equipment load validation

Date: 2026-12-08. PR #9. Baseline 5b5f90ab5a8799f94e8af0aa65bb8e24412efdad (all four CI workflows passed). Directly executed calculation source 4d2f2ac34aac93793c6001b8ae9e2dcfcd50ccd2; subsequent native CI verified extended cases. R04 introduces explicit indexed stress comparisons, not an assertion of B31.3/B31J certification.

## Level 1 — UI / workflow
- Optional source-scoped pressure/stress project editor with engineering pressure axial basis, installation temperature, allowable source/edition, hot/cold allowable, range and occasional factors, weld factors, corrosion and mill allowance, and stress-section basis.
- Multiple independently solved load states, editable IDs, reference cases, additional nodal load terms and per-member stress indices. Inputs are not automatically executed on editing; calculate explicitly, and changed inputs mark old results stale.
- Pressure membrane and combined structural stress outputs, indexed stress ratios, required nominal thickness, equipment nozzle loads with selectable structural node or physical member end, reference point, orthogonal axes and vendor limits.
- Existing model source preserved; current state only, not persistent project storage. UI markup and calculation transfer tested; actual Windows Chromium D:\ execution not performed.

## Level 2 — DB / engineering property ownership
- Reuses shared material and component properties, source member identities and generated fitting subdivision ownership. Separate sustained, displacement and occasional indices, plus stated source. Missing fitting indices and allowables remain unspecified.
- Allowable tables and B31J factors are NOT independently certified or auto-generated. Straight cylinder unity indices only; fitting source must be specified. Code edition text records basis, does not select a full implemented code edition.
- Public methodology reference (Bentley 2026 documentation for B31.3-2024): official ASME B31J scope: https://www.asme.org/codes-standards/find-codes-standards/b31j-stress-intensification-factors-flexibility-factors-determination-metallic-piping-components
- Sustained: https://docs.bentley.com/LiveContent/web/AutoPIPE-v2026.0.1/Help/en/Topics/Codes/ASME_B31-3_2024_Stresses_Due_to_Sustained_Loads.html
- Displacement: https://docs.bentley.com/LiveContent/web/AutoPIPE-v2026/Help/en/Topics/Codes/ASME_B31-3_2024_Thermal_Expansion_Stress_Range.html
- Occasional: https://docs.bentley.com/LiveContent/web/AutoPIPE-v2026/Help/en/Topics/Codes/ASME_B31-3_2024_Stresses_Due_to_Occasional_Loads.html
- Full licensed text not independently reconciled; implemented straight internal-pressure thickness and explicit indexed axial/bending/torsion expressions are comparison calculations. No automatic stress-range-factor/cycle or elevated-temperature allowables.

## Level 3 — independent analytical results
100 mm OD, 5 mm wall, 1000 mm length, E=200000 MPa, nu=.3; a=45 mm,b=50 mm,Ametal=1492.2565104551518 mm². Internal pressure 10 MPa, external 0. Lamé A=pi*a²/(b²-a²), B=pi*a²*b²/(b²-a²). Here pi denotes internal pressure, not the mathematical constant.
| Case | Independent reference | Executed |
|---|---|---|
| Radial stress inner / outer | -10 / 0 MPa | -10.000000000000007 / -7.1054e-15 MPa |
| Hoop inner / outer | 95.26315789473685 / 85.26315789473685 MPa | exact within floating point |
| Closed-end axial membrane | 42.63157894736842 MPa | 42.63157894736842 MPa |
| Closed-end pressure force | 10*pi_math*45² = 63617.25123519331 N | 63617.25123519331 N |
| Free pressure extension | (1-2nu)*A*L/E | .08526315789473683 mm, zero reaction |
| Fully restrained pressure extension | (1-2nu)*A*Ametal | 25446.900494077323 N |
| Restrained longitudinal stress | 2nu*A | 25.57894736842105 MPa |
| Free / fixed combined VM | three normal stresses | 91.1605688194146 / 92.74180045290548 MPa |
| Pressure design: P10,D100,S120,E=W1,Y.4 | 1000/248=4.032258064516129 mm | exact |
| CA1 mm, mill12.5% | (4.0322580645+1)/.875=5.751152073732719 mm | exact; 5 mm wall exceeds |
| Restrained hot/sustained signed displacement | E*.001=200 MPa | 200.00000000000003 MPa |
| Basic range allowable, Sc140,Sh120,f1 | 205 MPa | 205 MPa |
| +1000/-1000 N bending reversal, 1000 mm cantilever | 2*1000*1000/Z=59.237664192389076 MPa | native test passed (both individual nominal maxima equal) |
| Sustained plus occasional increment | separate indexed maxima sum (conservative) | native test passed |
| Tee with explicit indices, missing index negative case | factor-specific axial/bending; missing factors partial | native test passed |
| Nozzle load from cantilever reaction, Fz=-1000 N, source X=1000 mm, nozzle shifted +Y100 mm | Fr=-1000 N, Ml=+100000 Nmm, Mc=+1000000 Nmm; max vendor ratio .5 | native test corrected expected Mc sign using independent r×F, then passed |
| Partial nonlinear state | no full-load nozzle result | native test passed |
The direct V8 harness executed production-source modules; native test source retained in tests/ir-engineering-corrections.test.mjs. Additional permanent tests include interior pressure/bending maximum, physical member-end wrench for straight and discretized elbow, and additive/replacement nodal loads.

## Scope and remaining work
Pressure extension uses a closed-end cylinder approximation and the selected elastic modulus, with explicit axial basis to avoid automatic membrane-force double-counting. Real pressure thrust, expansion joint/area-change forces and nozzle membrane traction require separate physical boundary definitions; no pressure thrust fabricated. Member pressure stress is circular-section structural comparison, not branch/shell stress or collapse. Occasional assessment conservatively sums member-wise maxima, not exact coincident-station code evaluation. Displacement states are independent; contact/friction cycle history, hot-to-cold modulus reference correction, sustained load redistribution in the operating support configuration, local tee branch stress and complete B31J applicability remain outstanding. No certified material allowable tables. Existing shell/flange screening retained; not full WRC or vendor compliance. Project persistence, full network editor, worker offload, industrial performance and Windows Chromium testing outstanding. No merge.
