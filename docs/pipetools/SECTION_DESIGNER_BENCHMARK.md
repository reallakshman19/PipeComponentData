# Section Designer benchmark

The benchmark compares **3-tier rack · original benchmark** and **3-tier rack · supported loop bay**. Tier 1 has two planar loops, Tier 2 holds future space, and Tier 3 carries one raised loop. Both projects are run with the current pipe-to-steel bearing rule.

Run `npm run section:benchmark` for the numerical and drawing checks. The Pages gate runs this check automatically. The browser workflow uses an isolated local preview and checks the same preset in Chromium at 1440 px and 390 px.

```sh
npm install --no-save --package-lock=false playwright@1.51.1
npx playwright install chromium
npm run section:benchmark:ui
```

## Revised layout versus original

| Check | Original | Revised |
| --- | ---: | ---: |
| Interior support stations, X | 3.048, 27.432 m | 3.048, 7.620, 12.192, 18.288, 22.860, 27.432 m |
| Longest gap between supports | 24.384 m | 6.096 m |
| Width through the loop crowns | 2.400 m | 6.600 m |
| Widened bay length × width | — | 6.096 × 6.600 m |
| Loop bay top clearance elevation | — | 12.900 m |
| L2 loop depth | 1.8288 m | 2.1336 m |
| Peak nominal stress, L1 / L2 / L3 | 108.09 / 161.16 / 136.64 MPa | 100.85 / 125.42 / 55.85 MPa |
| Lowest node Z movement, L1 / L2 / L3 | −102.53 / −137.84 / −223.41 mm | −15.26 / −14.96 / −22.61 mm |
| Largest downward load on a Tier 1 support | 48.247 kN | 8.706 kN |

The four added stations provide vertical support on straight tangents. All six interior stations carry positive pipe vertical reaction on both occupied tiers in the BASE solve. The widened bay spans X = 12.192–18.288 m. It leaves 916 mm of cold longitudinal margin at each end for the longest loop after a 100 mm edge allowance. The greatest sampled operating width requirement is 6.541 m on L1, including 100 mm at both side edges. The specified 6.600 m width leaves an additional 29.7 mm on the governing side. L3 governs the top clearance with 140.9 mm remaining after its 100 mm allowance. The extra foot of depth on L2 brings the nominal screening stress below the preset’s 20,000 psi value.

The independent virtual-work calculation reproduced the before and after reactions, stress and displacement. Chromium checked both projects through the displayed drawings and Whole rack JSON exports. The operating envelope is sampled under gravity and thermal load. It uses the larger of the insulated pipe radius and specified flange radius as reserve around the loop centerline. Whole rack still reports **PARTIAL** on the schematic pipe model.

## Pipe bearing at supports

The tier elevation is top of steel. Bare L1 and L2 centerlines are at 4,736.50 and 4,709.55 mm on the 4,600 mm beam. Bare L3 is at 10,684.15 mm on the 10,600 mm beam. The browser insulation check enters 25 mm on L1. It verifies a 100 mm vertical shoe, insulation bottom at 4,700 mm, and pipe centerline at 4,861.50 mm before restoring the preset’s bare pipe. Solver geometry uses the same elevations, and mapped rack moments refer to the common top-of-steel datum.

## Spacing audit for the supported rack

L1 and L2 have 900.00 mm between their straight-run centers. Their bare radii total 246.05 mm, and their flanges have 406.4 mm and 342.9 mm OD.

| L1–L2 spacing check | Standard required C/C | Envelope required C/C |
| --- | ---: | ---: |
| Baseline with flange stagger selected | 552.72 mm | 453.12 mm |
| One flange stagger setting cleared | 724.17 mm | 453.12 mm |
| L1 insulation increased from 0 to 25 mm | 577.72 mm | 453.12 mm |
| L1 guide clearance increased from 50 to 200 mm | 602.72 mm | 503.12 mm |

The Standard preset adds the larger flange radius when both lines carry the legacy stagger flag. Envelope takes the larger of the flange radius and the insulated radius for each line. The presets use the greater of base clearance and the mean guide clearance. Standard starts with a 25 mm bracket allowance. The 3.47 mm thermal allowance uses axial growth scaled by the 0.15 factor. The unedited schematic preset leaves flange and guide stations unspecified. Its Whole-rack BASE geometry reports 654.35 mm undeformed and 654.31 mm displaced surface clearance for the pipe bodies.

In Chromium, the Rack layout removes the insulation band and 100 mm shoe when L1 changes from 25 mm to 0 mm. The dashed flange width stays visible. The spacing table separates each allowance, retains the 50 mm guide default for a blank input, and uses an explicit zero when entered. The Envelope drag preview uses the same spacing requirement as the result table.

### Editable rules and station clearance

In Section Designer, open **Spacing rules** to set project, tier, or line-pair values. A line-pair override takes priority over the tier and project. The drawing and drag preview use the same pair calculation as the results table and exports. **Files** exports the layout calculation in JSON or Markdown, with resolved inputs, sources, rule values, intermediate terms, dimensions and revisions. **Whole-rack analysis** adds the solved clearance and movement records.

The Chromium workflow entered 100 mm long flanges at X = 5,000 and 5,120 mm and 600 × 150 mm guides at X = 7,500 and 8,100 mm on the supported rack. The aligned check moved the second components to X = 5,000 and 7,500 mm. The OFFSET case imposes a +100 mm Y translation at both L1 anchors with gravity and thermal action disabled. L1 translates by 100 mm, carrying its flange. The guide boxes stay fixed at their declared locations.

| L1–L2 check | Expected | Actual in Chromium |
| --- | ---: | ---: |
| Standard center spacing with 40 mm bracket | 567.72 mm | 567.72 mm |
| Aligned flange surface gap | 525.75 mm | 525.75 mm |
| Staggered flange surface gap | 526.13 mm | 526.13 mm |
| Aligned guide surface gap | 300.00 mm | 300.00 mm |
| Staggered guide surface gap | 583.10 mm | 583.10 mm |
| Governing undeformed hardware-to-pipe gap | 463.50 mm | 463.50 mm |
| Flange gap in OFFSET | 426.27 mm | 426.27 mm |
| Governing hardware-to-pipe gap in OFFSET | 363.50 mm | 363.50 mm |
| OFFSET margin to the 450 mm requirement | −86.50 mm | −86.50 mm |

The undeformed comparisons use the finite axial intervals with circular flange and rectangular guide cross-sections. The displacement comparison follows the recovered route samples for the modeled load states. A footprint that straddles a direction change or has unresolved dimensions leaves stagger unassessed. The reported gap covers known modeled bodies, with hardware coverage recorded separately.

### Off-center drag reproduction

The six-line rack reproduced the reported 7,598 mm column dimension at L1 Y = −5,700 mm and L2 Y = +1,150 mm. The governing 650 mm flange and 100 mm edge margin require **2 × (5,700 + 325 + 100) = 12,250 mm** between centered columns. Chromium reproduced a grab 100 mm off L1’s center and verified the −5,700 mm drop, the +1,150 mm position of L2, and column centers at −6,125 and +6,125 mm. The live preview and the layout export both report **12,250 mm**.

## 1. Original preset dimensions

| Quantity | Expected | Actual |
| --- | ---: | ---: |
| L1, NPS 10 Sch 40 OD × wall | 273.0 × 9.27 mm | 273.0 × 9.27 mm |
| L2, NPS 8 Sch 40 OD × wall | 219.1 × 8.18 mm | 219.1 × 8.18 mm |
| L3, NPS 6 Sch 40 OD × wall | 168.3 × 7.11 mm | 168.3 × 7.11 mm |
| L1 / L2 / L3 insulation thickness | 0 / 0 / 0 mm | 0 / 0 / 0 mm |
| L1 / L2 actual straight-run center spacing | 900.00 mm | 900.00 mm |
| L1 / L2 required center spacing, standard method | 552.72 mm | 552.72 mm |
| L1 / L2 minimum cold bare-pipe surface clearance | 654.35 mm | 654.35 mm |
| Tier 2 reserve | 2,200 mm | 2,200 mm |
| Rack column center-to-center width | 2,400 mm | 2,400 mm |

The standard spacing requirement adds 246.05 mm for the two pipe radii, 203.20 mm for the larger staggered flange radius, 3.4671 mm for bowing, and 100 mm for clearance and bracket allowance. The reserve plus 100 mm of edge allowance on each side governs the rack width. The routed clearance uses bare pipes because the preset carries flange ODs for the straight-run layout and has no positioned flange bodies in its loop geometry.

The insulation check applies 25 mm at 100 kg/m³ to L1 in a copy of the preset. The expected and measured changes are +25 mm in required center spacing and +82.752 kg of line mass. A negative fixture puts the two Tier 1 centers 50 mm apart and produces a spacing conflict.

## 2. Original route position and support gaps

The first interior support cut is at X = 3.048 m. The three pipe centerlines there are at Y = −450, +450, and 0 mm, inside the column lines at Y = ±1,200 mm. The model has anchors at X = 0 and 30.480 m and interior vertical supports at X = 3.048 and 27.432 m. The 24.384 m gap between interior support planes includes the loops. The developed pipe lengths through that interval are 29.261 m, 28.042 m, and 32.309 m for L1, L2, and L3 respectively.

| Midbay section at X = 15.240 m | Expected Y, Z (mm) | Actual Y, Z (mm) | Centerline beyond nearest column line |
| --- | ---: | ---: | ---: |
| L1 crown | −2,888.4, 4,736.50 | −2,888.4, 4,736.50 | 1,688.4 mm |
| L2 crown | +2,278.8, 4,709.55 | +2,278.8, 4,709.55 | 1,078.8 mm |
| L3 crown | −2,133.6, 12,512.95 | −2,133.6, 12,512.95 | 933.6 mm |

The **Route section** opens at a support station when one is modeled. **Mid first bay** reveals the loop crowns and shows the rack outline dashed between support planes. The column width measures the straight-run rack. The loop routes extend outside it.

## 3. Original whole-rack solver

The independent reference releases the far anchor and two vertical supports on each line, solves their reactions by virtual work, and recovers crown displacement and nominal stress. It uses the specified square-corner centerlines, circular hollow sections, 7,850 kg/m³ steel density, 9.80665 m/s² gravity, and the preset carbon-steel screening basis at 300 °F operating and 70 °F installation. Those temperatures give 195,121.63 MPa modulus and 0.001516667 thermal strain. The check treats Poisson’s ratio as 0.30.

| Quantity | Expected | Actual |
| --- | ---: | ---: |
| L1 / L2 / L3 vertical reaction at X = 3.048 m | +29.037 / +19.211 / +13.943 kN | +29.037 / +19.211 / +13.943 kN |
| L1 / L2 / L3 first crown corner Z displacement | −102.53 / −137.84 / −223.41 mm | −102.53 / −137.84 / −223.41 mm |
| L1 / L2 / L3 peak nominal equivalent stress | 108.09 / 161.16 / 136.64 MPa | 108.09 / 161.16 / 136.64 MPa |
| Total mass | 4,669.710 kg | 4,669.710 kg |
| Net vertical pipe-on-rack force | −45.794 kN | −45.794 kN |

The gate compares all six signed force and moment components at each modeled support. Results are **PARTIAL** under the model’s family material and Poisson assumptions. This run covers the preset’s linear pipe model, including gravity and thermal strain. Rack steel flexibility, elbow stress intensification, and code qualification are outside the fixture’s calculation basis.

## 4. Canvas edits and live solve

| Quantity | Baseline | After dragging L1 to −700 mm | After entering 3.048 m depth for L1 |
| --- | ---: | ---: | ---: |
| L1 transverse position at support | −450 mm | −700 mm | −700 mm |
| L1 crown transverse position | −2,888.4 mm | −3,138.4 mm | −3,748.0 mm |
| L1 / L2 straight-run center spacing | 900 mm | 1,150 mm | 1,150 mm |
| Rack width | 2,400 mm | 2,400 mm | 2,400 mm |
| Tier 1 pipe-on-rack X moment at X = 3.048 m | +4.422 kN·m | +11.681 kN·m | +13.056 kN·m |
| L1 peak nominal equivalent stress | 108.09 MPa | 108.09 MPa | 92.45 MPa |
| L1 first crown corner Z displacement | −102.53 mm | −102.53 mm | −123.76 mm |

Expected and observed values agree at the precision shown. The drop translates L1 without changing its member lengths or individual reactions. It changes the load lever arm about the rack centerline by 250 mm. The Summary edit changes the developed length, stress and displacement. Chromium performs the actual mouse drop and edits the Summary input, then compares fresh Whole rack JSON exports for all three states. It also tests thumbnail selection, the Tier 2 reserve, the Tier 3 elevation, support and midbay cuts, and narrow-screen fit.

## Additional dimensional probe

| Check | Independent expectation |
| --- | --- |
| Pipe OD and wall | NPS 10 Sch 40 is 273 × 9.27 mm. NPS 8 Sch 40 is 219.1 × 8.18 mm. |
| Flange versus insulation | NPS 10 Class 150 blind flange OD is 405 mm. It governs over 25 mm of insulation. The unflanged NPS 8 line has 75 mm of insulation, giving a 184.55 mm outside radius. |
| Required and actual spacing | The two radii plus 75 mm of clearance give 462.05 mm required. Line centers at −450 and +450 mm give 900 mm actual. |
| Rack width | The governing envelope has 450 mm of offset, 202.5 mm of radius, and 100 mm of edge margin. The symmetric rack is 1,505 mm wide. |
| Manual overlap | Moving the right center to −400 mm leaves 50 mm between centers and raises the envelope conflict. |

The fixture selects the exact catalog rows, sets bowing and additional future-space percentage to zero, and uses the physical envelope spacing mode. The 900 mm reserved Tier 2 receives the same edge margins and remains inside the width required by Tier 1.

## Additional named load case probe

A companion fixture keeps two schematic lines and replaces the Tier 3 loop with an imported 2,000 mm straight cantilever. It uses a 168.3 × 7.11 mm hollow section, 200,000 MPa modulus, and a downward tip load with gravity and thermal loading disabled.

| Case | Fixed-end vertical reaction | Fixed-end Y moment | Tip Z displacement |
| --- | ---: | ---: | ---: |
| BASE | +1,000 N | −2,000 N·m | −1.138022 mm |
| PROBE | +500 N | −1,000 N·m | −0.569011 mm |

The reference derives the reaction from equilibrium and displacement from `F L³ / (3 E I)` with the hollow circular section’s second moment of area. It verifies the same named load in Whole rack and linked 2D Screening. It also checks source identity, preserved blank insulation, declared zero fluid density and strain, and explicit failures for a missing line or case.

## Smart Tier Fix

The service convention places process and liquid in Tier 1, gas and utilities in Tier 2, and flare in Tier 3. The dimensionless layout score is `(NPS / 10) × max(0, operating °C) / 240`. It ranks automatic placement within a tier. Loop nesting uses its configured ordering basis, which defaults to `I × |Δ|`.

| Benchmark | Independent expectation and observed result |
| --- | --- |
| 8 in process liquid at 212 °F | Tier 1 and score 0.333333 |
| 1½ in gas at 212 °F | Tier 2 and score 0.062500 |
| Utility at or below 0 °C | Tier 2 and score 0 |
| 4 in flare at 500 °F | Tier 3 and score 0.433333 |
| Supported three-tier rack | L1 and L2 stay on Tier 1 at −450 and +450 mm. L3 stays on Tier 3 at 0 mm. Tier 2 keeps the 2,200 mm reservation and the loop bay still fits. |

The previous one-click action moved all three gas lines to Tier 2, cleared their fixed positions, and reduced the straight rack width from 2,400 to 1,570.58 mm. The preview now shows the proposed assignments and explains retained placements. The action respects fixed positions, manual ordering, imported routes, locked tiers, and future space. Missing score inputs and services outside the rule stay available for manual placement. In Chromium, previewing an eligible flare move leaves the saved tier at 1 until Apply, then the drawing uses Tier 3.
## Outboard pipe on the supported three-tier rack

Tier 1 retains its two planar loops, Tier 2 its 2,200 mm future space, and Tier 3 its spatial loop. The browser benchmark adds a straight NPS 6 Sch 40 line L4 at Y +4,000 mm. With L4 assigned to the main rack, the calculated column spacing grows to 8,368.3 mm. Assigning L4 to the +Y cantilevers leaves the straight rack columns 2,400 mm apart. The loop bay columns remain 6,600 mm apart.

Assign **Support location** in the pipe editor and enter its transverse Y. In **Cantilever supports**, add the X station, tier, side, reach from the column centerline, top of steel, and restraint. Blank steel elevations inherit the tier. Select an amber arm in Plan to see the exact cut. **Whole-rack analysis** exports the column reference and signed pipe-on-rack wrench in the JSON and CSV load schedules.

The independent reference is a uniformly loaded beam fixed at X = 0 with seven additional vertical bearings, including the far pin. The influence coefficients of the released cantilever give the bearing forces. Each reported column moment about X uses the signed vertical force times its Y lever arm. The table compares the independent calculation with the browser's exported result.

| Quantity | Expected | Browser |
|---|---:|---:|
| L4 OD / wall / insulation (mm) | 168.30 / 7.11 / 0 | 168.30 / 7.11 / 0 |
| Straight column C/C (mm) | 2,400 | 2,400 |
| Maximum steel span including cantilevers (mm) | 7,700 | 7,700 |
| L4 centerline Z at the bare bearing (mm) | 10,684.15 | 10,684.15 |
| Number of L4 bearing reactions | 8 | 8 |
| Total L4 pipe-on-rack Fz (kN) | −8.448 | −8.448 |
| C2 at X 3.048 m, Y arm / Fz / Mx | 2.800 m / −1.145 kN / −3.207 kN·m | 2.800 m / −1.145 kN / −3.207 kN·m |
| C4 at X 12.192 m in the loop bay, Y arm / Fz / Mx | 0.700 m / −1.544 kN / −1.081 kN·m | 0.700 m / −1.544 kN / −1.081 kN·m |

Shortening C2 to 2,700 mm leaves the bearing 100 mm beyond the tip. Plan and Section retain the geometry and identify the invalid bearing. The solver reports zero L4 support rows and retains the other lines' results. The engine gate also checks 25 mm insulation with a 100 mm shoe on the −Y side, the corresponding change in moment sign, a named gravity case, and imported route station matching. Steel member and connection capacity are **Unassessed**.
