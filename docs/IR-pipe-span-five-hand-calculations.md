# Pipe Span: five independent hand-calculation samples (PS-05H)

Baseline production candidate: `c2169bd3116ae601052945485043def55da43df8`. Validation only; no production solver changes in this batch. The benchmark oracle uses equilibrium, annular section equations and direct moment-curvature integration, not the production FE solver or its polynomial recovery. All dimensions/loads are declared benchmark inputs; not a design approval. HC01 uses the exact NPS 12 Sch 40 record from data/normalized/pipes.json, cross-checked with docs/Pipedata/Database/Piwt/B36-10 2004.csv line 221 (323.8 × 10.31 mm).

Common assumptions: g=9.81 m/s², steel 7850 kg/m³, water 1000 kg/m³, E=210000 N/mm²; insulation density 150 kg/m³ where active. Gravity plane only. Downward force positive; upward displacement positive. Nominal bore/weight; effective structural wall t_eff=t(1−mill/100)−CA. I=π(D⁴−d_eff⁴)/64; Z=2I/D; q=w/1000 N/mm. Stress= M/Z. No pressure, code SIF, shell bearing verification or thermal loads.

| Sample | Input | Independent calculation |
|---|---|---|
| HC01 | 6 m, NPS 12 Sch 40, insulation 50 mm, CA 1 mm, mill tolerance 12.5% | R=qL/2; M=qL²/8; v_mid=−5qL⁴/(384EI) |
| HC02 | 4+4 m continuous, 200×10 mm, water-filled bare | Three-moment equation 4a M_B=−q a³/2; M_B=−qa²/8; R_A=R_C=3qa/8; R_B=5qa/4 |
| HC03 | 6 m, 200×10 mm, center valve 200 kg additional | P=1962 N; R=(qL+P)/2; M_mid=qL²/8+PL/4; v_mid=−5qL⁴/(384EI)−PL³/(48EI) |
| HC04 | 4 m bay, 2 m right overhang, 200×10 mm | R_A=q(a²−b²)/(2a); R_B=q(a+b)²/(2a); M_B=−qb²/2; v_tip=−qb⁴/(8EI) for a=2b |
| HC05 | 6 m, step from 200×10 to 100×5 at 3 m | R_B=(q₁h²/2+3q₂h²/2)/(2h); R_A=(q₁+q₂)h−R_B; virtual work v_mid=−(R_A h³/6−q₁h⁴/16)/EI₁−(R_B h³/6−q₂h⁴/16)/EI₂ |

For each interval, with local coordinate x: V=V0−qx; M=M0+V0x−qx²/2; θ=θ0+(M0x+V0x²/2−qx³/6)/EI; v=v0+θ0x+(M0x²/2+V0x³/6−qx⁴/24)/EI. Initial slope is fixed by zero deflection at the next support. Moment extrema occur at V=0 or interval boundaries; deflection extrema at θ=0 or boundaries. Section stress uses its own Z, including both sides of a step. Native checks compare signed extrema, reactions, local section properties, inspection station and global equilibrium. Chromium opens each saved project in the actual application and compares actual SVG numeric attributes and report output to the same hand reference, exporting five screenshots, SVGs, project files, result JSON and HTML reports. Tolerances: 0.001 N·mm, 0.000001 N, 0.0000001 mm, 0.000001 MPa, plus 1e−9 relative. Five falsifiers: conflicting source, consumed wall, missing mass, omitted valve, wrong section. Source workbook/standard reconciliation remains pending.

Run: node --test tests/ir-pipe-span-hand-proof.test.mjs; existing Windows Chromium runner executes five additional sample projects. Results are recorded separately from this planned benchmark description. No merge.

Also verify the uniform base-pipe simply-supported spacing results independently: L_stress=sqrt(8 S Z/q), L_deflection=(384 EI δ_allow/(5q))^(1/4), divided by 1000 for metres (rounded display tolerance 0.0005 m). The browser report governing spacing includes the retained empirical bearing term; this is an implementation check, not independent validation of that empirical expression. HC05 must retain the warning for limit exceedance and still export the actual report and drawing. Closed-form station deflections cross-checked against the piecewise integration oracle.
