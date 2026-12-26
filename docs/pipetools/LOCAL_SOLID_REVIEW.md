# Local solid assessment and independent comparison

Historical pressure-only comparison. See [the combined-load review](COMBINED_LOAD_REVIEW.md) for the new S41 exceedance and other current results.

## Review disposition

All twelve browser runs converged. Seven returned FAILED and five returned PARTIAL. A partial frame can still exceed a limit. No result establishes acceptance of the installed system.

| Project | Auto | ISO cases | Spatial frame | Branch | Governing findings |
|---|---|---|---|---|---|
| WT01 | Partial | Partial | Partial | Failed | S11 branch 139.73 MPa, ratio 1.058 |
| SKETCH | Failed | Failed | Partial | Failed | S74 OPE1 201.33 MPa, ratio 1.460. All 10 SHOE restraints active |
| SYS-177A | Failed | Failed | Partial | Failed | S56 257.43 MPa, ratio 1.220 and S8 251.25 MPa, ratio 1.147 at reference sections |

**Prioritize SYS-177A S41 for geometry confirmation.** Its OPE1 local peak reaches 218.50 MPa against 219 MPa. The margin of 0.23% is smaller than the 0.82% change between meshes. It remains partial. S84 also needs review because the earlier local cylinder governs near its 211 MPa limit. The maximum mesh change across the 312 exported checks was 3.39%.

| Reducer | OPE1 cylinder MPa | OPE1 local solid MPa | Retained MPa |
|---|---:|---:|---:|
| WT01 S21 | 39.08 | 41.76 | 41.76 |
| SYS S2 | 188.79 | 176.59 | 188.79 |
| SYS S41 | 189.05 | 218.50 | 218.50 |
| SYS S55 | 135.07 | 151.77 | 151.77 |
| SYS S84 | 209.45 | 183.40 | 209.45 |
| SYS S113 | 158.04 | 148.26 | 158.04 |
| SYS S124 | 158.06 | 148.31 | 158.06 |

## What the comparison establishes

All 78 suggested rotational profiles met the trial criterion of at most 5% relative difference in peak equivalent stress under **1 MPa internal pressure only**, closed ends, zero external pressure and no mechanical loads. The largest difference was 3.50%. These are numerical checks of the supplied profiles. **95% accuracy for actual installed components and combined loading has not been demonstrated.**

| Profile group | Count | Independent reference | Largest relative difference |
|---|---:|---|---:|
| Reducers | 7 | Separate scikit-fem quadratic triangular solution | 3.19% on SYS-177A S84 |
| Rigid reference bodies | 71 | Exact closed-end Lamé solution at the bore | 3.50% on WT01 S31 |

The first mesh for S84 missed the refined reference by 5.38%. Doubling the axial and radial resolution reduced that difference to 3.19%. The independent triangular solution was also refined from 16 to 32 subdivisions per span and from 8 to 16 through the wall. The largest change between its two meshes was 1.18%. See pressure-reference.csv. The comparison is against the same idealized geometry, with no calibration to the three project stress results.

The error metric is 100 × |computed peak / reference peak − 1|. For the uniform annulus with inner radius a and outer radius b the closed-end pressure-only reference at the bore is √3 b²/(b²−a²) MPa for a 1 MPa load. See the [Lamé cylinder benchmark](https://link.springer.com/article/10.1007/s00466-026-02751-4). The automated suite also exercises through-wall stress with internal and external pressure, hydrostatic loading on a taper, axial load, reversed geometry, weight transfer and invalid inputs.

## What was modeled

The local solver uses four-node axisymmetric quadrilaterals with two-by-two Gauss integration. It solves for axial and radial displacement with hoop strain, radial shear, distributed pressure on the sloping walls and balancing end tractions. A single axial datum removes rigid drift. For homogeneous linear elasticity with prescribed tractions the stiffness scale cancels in stress recovery. Poisson ratio remains editable. The model uses the achieved load state. It does not change global frame stiffness or apply the pressure thrust a second time to the global frame.

- **Reducers** use seven editable axial stations. The initial smoothstep samples are joined with straight segments. They approximate a concentric transition using effective radial wall after entered tolerance and corrosion. They do not establish the actual contour. The default fine mesh has 16 axial divisions per span and 12 wall layers. The local result competes with the existing cylinder check and any available membrane check.
- **Rigid members** use the transmitted root wrench, transport moments to section stations and remove the component point weight once past the center of gravity. Suggested profiles are reference annuli with 16 axial divisions and six wall layers. Actual OD and wall can vary by station. The existing reference envelope and supplied body hotspots remain active. The massless PS-4 constraint arm carries its load and has no physical body.
- **Combined loads** use the axial force at the inlet in the solid solve. Changes in axial force, bending, torsion and transverse shear are superposed as section estimates. Separate maxima can overstate coincident stress. Local non-axisymmetric concentrations can also be missed. The higher of the coarse and fine mesh peaks is retained. Mesh change uses the larger peak as denominator. A small change alone does not establish physical accuracy.

The files do not supply complete three-dimensional component geometry, measured wall profiles, local material and weld data, verified bolt preload, gasket contact, internal passages, branch intersections or manufacturer stress influence matrices. No body coverage flag was certified. For a real-component accuracy claim, validate actual geometry and loads against applicable manufacturer data, instrumented results or an independently converged detailed model. Confirm the pressure basis, contents and support assumptions in the [input review](FLUID_AND_COMPONENT_REVIEW.md), especially the estimated 51.42 tonnes of contents on SYS-177A S45–S47.

## Reproduction

Open each project ending in -review.json from the archive. Use **Engineering Table → Members → Suggest component inputs** to review and edit the estimates. See [Engineering Table](ENGINEERING_TABLE.md). Use **Component checks** after rerunning. The working copies contain proposed values, with no change to the original files.

1. Run `node scripts/verify-iso-engineering.mjs <model-directory>` with ISO_REVIEW_DIR set to a separate output folder. The browser checks cover the popup, cancel and staging, invalid wall geometry, save and reopen, all four modes, mass balance, convergence and failure retention.
2. Run `node scripts/verify-iso-solids.mjs <output-folder>` to prepare the pressure-only benchmark from the saved projects, then `python scripts/verify-iso-solids.py <output-folder>`. The independent comparison uses scikit-fem 11.0.0, NumPy and SciPy. The archive also includes reference.py for standalone replay against benchmark-input.json.
3. Run `npm run gate:phase13`. All 193 tests passed. The archive includes 312 component rows for the first operating case or standalone frame across the 12 runs. Additional cases and failure lists are in the result summaries.
