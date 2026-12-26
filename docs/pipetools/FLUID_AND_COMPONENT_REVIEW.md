# Fluid loads, bends and rigid components

Historical baseline for input assumptions. See [the local solid assessment](LOCAL_SOLID_REVIEW.md) for the latest results.

## Disposition

All twelve browser runs reached equilibrium on the review inputs. Seven returned FAILED and five returned PARTIAL. No run established full acceptance. The spatial solver reports frame coverage separately from limit checks. Its SKETCH and SYS-177A results both exceed a limit. The panel and Engineering Table expose those exceedances.

| Review project | Auto | ISO cases | Spatial | Branch | Auto peak MPa | Branch peak MPa |
|---|---|---|---|---|---:|---:|
| WT01 | Partial | Partial | Partial | Failed | S1 79.77 | S11 139.73 |
| SKETCH | Failed | Failed | Partial | Failed | S74 201.33 | S74 201.06 |
| SYS-177A | Failed | Failed | Partial | Failed | S56 257.43 | S56 257.04 |

### WT01

The S11 branch ratio increased from 0.9969 to 1.0399 with fluid alone, then 1.0577 including estimated insulation. Check the branch design and process state before accepting the loads. S21 has a local reducer pressure result but lacks detailed shell assessment.

All 39 members lacked fluid density. The source names water at 1.5 MPa. Assuming gauge pressure plus 0.101325 MPa atmosphere gives the following [IAPWS IF97](https://iapws.org/technical-guidance/release/IF97-Rev) suggestions. The pressure derivative calculation was compared independently with Python iapws 1.5.4. The application uses regions 1 and 2 from 0.01 to 350 °C with a near-saturation exclusion. It does not extrapolate a two-phase mixture.

| Line | °C | Density kg/m³ | State to confirm |
|---|---:|---:|---|
| WT01-A | 250 | 7.0542 | Superheated steam |
| WT01-B1 | 180 | 887.4058 | Liquid |
| WT01-B2 | 120 | 943.8060 | Liquid |

Confirm whether these are actual operating conditions or design limits. Applied operating mass is 5158.18 kg, including 640.64 kg of fluid and 264.10 kg of insulation. The source specifies 50 mm mineral wool. The trial uses 100 kg/m³, the minimum in the [ProRox PS 960 data sheet](https://rti.rockwool.com/syssiteassets/tools--documentation/products-industrial/product-data-sheets/english/rw-ti-pds-prorox-ps-960-en-UM.pdf#page=1). The installed product, cladding and component envelopes need confirmation.

### SKETCH

S74 reaches 201.33 MPa against 137.895 MPa in OPE1, ratio 1.4600. All ten SHOE restraints remain active, including PS-4 at its original corner linked to the bend midpoint. The review retains frictionless contacts, 3 mm guide clearance each way and zero-gap rests. Check the five line-tag conflicts. S100 is a zero-volume constraint arm.

The source density of 1000 kg/m³ is retained. Applied operating mass is 18762.07 kg including 8237.76 kg of fluid. The source lacks insulation details and material on S79, S80 and S82. Their dry weight uses the solver's steel estimate. Verify these before relying on reactions.

### SYS-177A

S56 reaches 257.43 MPa against 211 MPa and S8 reaches 251.25 MPa against 219 MPa in OPE1. Both reference sections exceed their limits in sustained, operating and hydrotest checks. These results do not establish actual body failure. Retain the source material mapping and allowable substitutions only after engineering review.

Applied operating mass is 168771.48 kg including 53202.93 kg of fluid. **Verify S45, S46 and S47 first.** The 4115.816 mm outside diameter and full nominal bores with 700 kg/m³ contents contribute 51422.27 kg together. Confirm fill level, internal equipment displacement and whether the imported weights already include contents. S2, S41, S55, S84, S113 and S124 retain incomplete shell pressure coverage.

## Assessment scope

- Each physical rigid span receives one proposed volume from nominal bore area times modeled span. The density of each case is applied independently. These are screening estimates for branches, valves and large bodies. Replace them with actual volumes. The known dry and fluid ledgers reconcile with solver mass. Zero missing fluid rows means a value was applied, not that the value has been independently certified.
- All 54 bend pieces returned calculated factors. The eight former circular screens now use the welding-bend method with standard flexibility and applicable pressure correction. The two halves of SKETCH S78/S99 share the physical bend. A support arm does not form a flange. SYS-177A S317, S321 and S324 each have one rigid end. The in-plane and out-of-plane factors use the Figure 1-5 correction h^(ends/6). See [B31J-2017 implementation notes and Figure 1-5](https://wayplant.com/wp-content/uploads/2022/06/CAEPIPE_Code_Compliance_Manual.pdf#page=177) and [Bentley welding elbow equations](https://docs.bentley.com/LiveContent/web/AutoPIPE-v2026.0.2/Help/en/Topics/Codes/b31j_Welding_Elbow.html). Confirm matching dimensions, welded construction and governing edition.
- The 71 rigid member checks combine pressure, axial stress, bending, torsion and transverse shear. The annular neutral-axis shear estimate uses [VQ/(Ib)](https://www.cee.msstate.edu/wp-content/uploads/fe-handbook-10-0-1.pdf#page=140). The screen combines separate maxima conservatively. The reference dimensions require confirmation. It cannot assess the casting, joint or seal by itself.
- No sourced component hotspot matrices accompanied the projects. The optional body check sums signed global contributions for six stress components from three forces in N, three moments in N mm and internal and external pressures in MPa. Supply all 48 coefficients per location, a name, source and positive allowable. Coverage requires documented verification of the locations and full load basis. Synthetic tests check both successful and failed assessments. No placeholder coefficients were entered into the three projects.
- The seven reducers retain local cylinder recovery. Transition bending, eccentricity and detailed shell effects remain open. The closed-end extension setting and original catalog substitutions are retained review assumptions.

## Reproduction

See [Engineering Table](ENGINEERING_TABLE.md) for controls and replay instructions. The automated Edge checks exercise save/reopen, staging and undo, hydrotest overrides, component results, active supports and contact convergence. They reject missing fluid, mass imbalance and missing bend factors. The phase 13 suite passed 187 tests.

The review archive includes editable project copies, per-mode summaries, run-comparison.csv, member-review.csv and the WT01 fluid-only sensitivity result. The CSV tables are review exports. Edit inputs in the application. The original files were unchanged.
