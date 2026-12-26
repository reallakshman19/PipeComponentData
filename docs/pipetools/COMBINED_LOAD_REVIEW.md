# Combined-load comparison

## Decision

Retain the failure on SYS-177A S41. The AUTO operating result rose from 218.50 MPa with the previous section approximation to 220.52 MPa against 219 MPa after the local bending and torsion calculation. The independent operating peak is 220.90 MPa. The estimated excess is small. Verify the as-built contour, end restraints, material, wall allowances and allowable basis before making a design disposition.

### S41 on SYS-177A, AUTO

| Case | PTS uniform MPa | PTS shear flow MPa | Independent uniform MPa | Independent shear flow MPa | Limit MPa | Retained |
|---|---:|---:|---:|---:|---:|---|
| Sustained | 218.98 | 219.47 | 219.34 | 219.84 | 219 | FAILED |
| Operating | 220.24 | 220.52 | 220.62 | 220.90 | 219 | FAILED |
| Hydrotest | 222.42 | 220.06 | 222.85 | 220.43 | 219 | FAILED |

The uniform sustained traction result straddles the limit between solvers. The alternate shear flow exceeds it in both. The comparison file retains each distribution and its own exceedance flag. The application keeps the higher result across the two distributions, the earlier section check and the meshes. Near-limit refinement uses the reference allowable and retains earlier peaks.

## End-to-end results

| Project | Auto | ISO cases | Spatial | Branch | Review first |
|---|---|---|---|---|---|
| WT01 | FAILED | FAILED | PARTIAL | FAILED | S11 branch 139.73 MPa, ratio 1.058. Check S14 and S16 gasket load transfer. |
| SKETCH | FAILED | FAILED | PARTIAL | FAILED | S74 remains above its operating limit. Check S54 flange and gasket assumptions. |
| SYS-177A | FAILED | FAILED | PARTIAL | FAILED | S8, S41 and S56 exceed operating limits. S2 and S26 also exceed limits in hydrotest. |

All 12 runs converged. The cumulative phase 13 gate passed 196 tests. No model has a full acceptance result.

The 936 matched rows cover 78 profiles × 3 static cases × 2 solver modes × 2 shear distributions. There are 293 distinct load and profile signatures. All matched peak differences were below 5%. The largest difference was 2.1821% at WT01 S31. S41 differed by at most 0.195% across both modes and all cases. The maximum independent mesh change was 3.32%. The largest relative free-plus-datum equilibrium residual was 4.85 × 10⁻⁸. Of 72 individual reference exceedances, every one maps to a failed PTS member case. One individual shear result had a different threshold classification, the sustained S41 result discussed above.

The WT01 and SKETCH operating gasket screens are particularly sensitive. WT01 S16 gives 224.72 MPa with uniform shear and 38.81 MPa with circumferential flow. SKETCH S55 gives 1221.70 and 56.91 MPa respectively. The extreme values occur in an idealized elastic annulus subject to imposed end traction. Do not treat them as predictions of real gasket stress or use the lower result to clear a joint. A contact and preload model or manufacturer assessment is required.

## Scope and independent method

The verification uses the signed forces actually exported by the browser, including thermal and contact effects in the recovered resultants. The reference is a separate local elasticity calculation in Python with scikit-fem 11, SciPy and NumPy. It shares the specified geometry, tractions and loads with PTS. It does not independently predict the piping network reactions, contact sequence or applied inventory.

- PTS uses bilinear four-node quadrilaterals and a banded solver. The reference uses six-node quadratic triangles, independent weak-form assembly, explicit end tractions, distributed loading and sparse LU. Each uses rotational geometry with circumferential harmonics. The axisymmetric part includes pressure, axial load and torque. The two first-harmonic directions capture transverse forces and bending. See the [ANSYS harmonic element overview](https://ansyshelp.ansys.com/public/Views/Secured/corp/v252/en/pdf/ANSYS_Mechanical_APDL_Element_Reference.pdf#page=122).
- Columns in the load exports use mm, N, N mm and MPa. Reducer inputs include both signed end wrenches, polynomial distributed load and actual pressure. Rigid inputs contain the global root wrench, endpoints, weight and mass center. The reference resolves a local basis and calculates the balancing far-end wrench. Centered weight acts once on the middle section. An off-center mass requires an independent load model.
- The two end shear distributions are a uniform Cartesian face traction and circumferential sinusoidal shear flow with the same resultant. These are sensitivity cases. No selection was made based on obtaining a pass. The section envelope, sourced hotspots and local mesh maxima remain available separately.
- The comparison uses fine-mesh von Mises peaks for matching traction distributions. Relative difference is 100 × |PTS − reference| / reference. This differs from the envelope retained in the case results. S41 uses 96 angular samples in the reference and 48 in PTS. Its independent triangular grids have 16 and 32 axial subdivisions per profile span with 8 and 16 radial layers. An analytical annulus check under axial force, bending and twist gave 8.291 MPa in the independent solver against 8.301 MPa at the analytical surface.
- Peak stresses are sampled at integration points. Sharp profile changes can concentrate stress. The agreement criterion is numerical. It cannot establish 95% accuracy for the actual piping, certify a code calculation, or predict failure of a gasket or casting.

## Remaining coverage

- The three spatial checks retain PARTIAL because their coverage is incomplete. The stress ratios and Engineering Table report exceedances. No case or member was dropped to improve the status. Static comparisons cover SUS, OPE1 and HYD. The separate expansion range is not a static pressure state.
- The seven reducers still use a local cylinder approximation for global pressure extension. Local harmonic recovery does not prove the global taper stiffness, end thrust ownership, eccentricity or weld effects. Confirm the measured profiles before using results for acceptance.
- The 71 body profiles are equivalent annuli. Flange bolt preload, gasket seating and contact, valve internals and branch intersections require actual geometry or sourced influence data. A highly load-sensitive reference exceedance is a review finding, not proof of an installed joint failure. The application has no basis to certify those components automatically.
- Confirm actual contents and fill, especially SYS-177A S45–S47. WT01 needs confirmation of water phase and insulation. SKETCH still lacks confirmed insulation and material data on S79, S80 and S82. Its ten SHOE supports remain active. The S100 offset arm has a kinematic role only. See [the input assumptions](FLUID_AND_COMPONENT_REVIEW.md).

## Reproduction

Run `node scripts/verify-iso-engineering.mjs <model-directory>` with ISO_REVIEW_DIR set to a separate output folder, Edge and Playwright installed. Run `python scripts/verify-combined.py <output-folder>` for fresh reference calculations. The archive includes the Python files for standalone replay. The optional second output directory followed by `--reuse` enables reusing reference solves with identical signed loads, geometry, Poisson ratio and reference mesh. The shipped results reuse identical load signatures across reruns. The script reports target misses and reference exceedances that did not reach case failure. Use `npm run gate:phase13` for the cumulative regression suite.

In **Engineering Table → Component checks**, inspect Uniform end shear, Tangential shear flow, the original reference and the governing result. Select the member and edit localSolid in the table. Recompute after any change. The original three source models are unchanged.
