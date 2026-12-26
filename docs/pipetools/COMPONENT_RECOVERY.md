# Component recovery and three-model verification

Historical results before fluid, insulation and bend corrections. See [the updated review](FLUID_AND_COMPONENT_REVIEW.md) for current results.

All twelve runs completed with converged contact. Six checks failed and six remained partial. A partial result means the analysis does not establish full acceptance. Spatial frame reports coverage separately from the stress ratios, including ratios above one.

| Model | Auto | ISO cases | Spatial frame | Branch | Auto peak MPa | Branch peak MPa |
|---|---|---|---|---|---:|---:|
| WT01 | Partial | Partial | Partial | Partial | S1 79.32 | S11 131.70 |
| SKETCH | Failed | Failed | Partial | Failed | S74 202.15 | S74 201.87 |
| SYS-177A | Failed | Failed | Partial | Failed | S56 257.05 | S56 256.74 |

## What to review first

- WT01 has no recorded exceedance. Branch utilization is 0.9969. Fluid mass is unresolved for 39 members. Known operating mass is 4253.44 kg. Check fluid inventory before relying on this margin.
- SKETCH exceeds the operating limit on S74 at 202.15 MPa against 137.895 MPa. Restoring imported elbow geometry and flexibility changed the load distribution. All ten SHOE restraints remain active. Four anchors, three zero-gap lift-off rests and three guides with 3 mm clearance each way were reviewed on a frictionless basis. Five line-tag differences need confirmation. PS-4 remains at the theoretical corner, linked to the 152 mm radius arc midpoint by a massless rigid arm S100. The arm carries the constraint and has no physical body check. S78 and S99 form the split bend.
- SYS-177A now flags two reference sections. Auto gives 257.05 MPa against 211 on S56 and 250.98 MPa against 219 on S8. Review sustained, operating and hydrotest cases. Confirm actual body geometry or obtain load coefficients before drawing conclusions about component integrity. Fluid mass is unresolved on 37 rigid members.

The copies retain review assumptions including catalog substitutions and closed-end extension. Verify them against the project specification. Branch peaks use the screening legs and their own member IDs. Frame equivalent stresses are reported separately.

## Edit and rerun

1. In the UXML repair popup review the suggested host, attachment, position, restraint type, gaps and friction. Expand Edit for exceptions. Recheck line conflicts and preview before applying. Suggested clearances are assumptions where source data is absent.
2. In Engineering Table open Members and use **Suggest component inputs**. Review the proposed fields before solving. Arc suggestions require compatible source control points and allow translation. A chord alone is insufficient.
3. Add, edit or remove member fields in the table. Supply the dimensions, basis, factors and source described below. Recompile and rerun after changes. Open **Component checks** to inspect recovery and return to the input fields. Removing necessary inputs can leave a check unavailable.
4. Use the saved review projects for replay. The accompanying results files summarize each mode and case, with detailed component checks for the selected frame or first operating case. The browser test exercises edits, undo, save, reload, run and export. The cumulative phase 13 gate passed 181 tests.

## Scope and calculation basis

**Reducers** — WT01 S21 reached 34.53 MPa. SYS-177A S2, S41, S55, S84, S113 and S124 reached 188.79, 189.05, 135.07, 209.45, 158.04 and 158.06 MPa respectively. SKETCH has none. The local cylinder screen samples changing end diameters and effective walls, combines pressure with axial force, bending and torsion, and checks both wall surfaces and bending signs. Check internal and external pressures and the axial pressure basis to avoid counting thrust twice.

For the separate thin concentric cone membrane check, confirm concentricity, axial cone length and wall thickness normal to the shell in reducerSection. The check requires closed internal pressure, zero external pressure and a thin wall. Meridional stress is half the hoop stress under this idealization ([NASA §5.2.4.1.1](https://ntrs.nasa.gov/api/citations/19750002275/downloads/19750002275.pdf#page=91)). No verified cone walls were supplied. Eccentric effects and transition bending remain outside the screen.

**Elbows** — 4 WT01, 24 SKETCH and 26 SYS-177A pieces. Of these, 46 use the standard unflanged 90° method. Review diameter, wall, radius, sweep, flexibility option, pressure correction, pressure and modulus ([welding elbow equations](https://docs.bentley.com/LiveContent/web/AutoPIPE-v2026/Help/en/Topics/Codes/b31j_Welding_Elbow.html)). The opt-in CIRCULAR_BEND_SCREEN covers S78 and S99 on SKETCH and S311, S317, S319, S321, S324 and S326 on SYS-177A. It extends the calculation to 45–90° and uses a flanged-end analogy h^(rigid ends / 6) for attached rigid ends unless sourced corrections are entered ([B31.1 Appendix D](https://cnkpipefitting.com/wp-content/uploads/2025/11/ASME-B31.1.pdf#page=281)). These eight are approximate screens.

**Rigid components** — 12 WT01, 21 SKETCH and 38 SYS-177A root sections. In rigidSection confirm OD, effective wall after tolerance and corrosion, normal and torsion factors, allowable and source. Suggestions use the pipe section and unit factors. The check projects the transmitted wrench onto the member axis and combines normal, bending, torsion and pressure stresses. Transverse shear and detailed body geometry are outside this reference calculation ([section analysis](https://engineeringlibrary.org/reference/shaft-analysis-air-force-stress-manual)).

For a body assessment add rigidHotspots under rigidSection. Enter a name, source, positive allowable and all 48 signed coefficients per location, including explicit zeros. Each global stress component xx, yy, zz, xy, yz, zx in MPa has inputs for three global forces in N, three moments in N mm and internal and external pressure in MPa. The solver sums signed contributions before calculating von Mises stress. No vendor matrices were supplied for these projects. The coefficient path was verified with synthetic data only.
