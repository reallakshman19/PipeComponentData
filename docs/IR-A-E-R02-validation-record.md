# IR-A–E / R02 — connected engineering implementation and validation
2026-12-08 · PR #9 · prior baseline 241ec34246196e144f030f3220d7879b88c9691c
Latest executed calculation source: 76e741ca9c76840c58c231f1c6295af1929faf44. Some directly executed checks below were performed on intermediate source commits a3696392 and 1e68c397; the relevant mathematical paths were retained, with subsequent property/UI reconciliation. Arc and reducer convergence were rerun on 76e741ca9c76840c58c231f1c6295af1929faf44.

## Level 1 — UI / property transfer
- 2D Bundle Simplified now consumes connected signed routing geometry and actual restraints, rather than empirical route-length stress caps.
- Section Designer uses shared section/material resolution; exact normalized DB section is preferred, selected DB dimensions preserved; legacy exact-identity catalog use is labelled; conflicting/invalid records are reported.
- Network UI adds load case, arc angular increment, reducer subdivision controls, support reactions, nodal displacement and rotation, nominal stress scope warnings.
- Rack allowable stress and minimum frequency exposed as configurable settings.
- Source inspection and direct calculation harness only for UI changes; Windows Chromium D:\ not executed.

## Level 2 — DB / material evidence
Original SPL2 curve transcription moved intact into shared immutable source; no new licensed-standard table values invented. Explicit modulus/expansion table key mapping and range-aware interpolation. Unsupported material or temperature returns unavailable, with explicit override route. Not a material-grade or code-edition certification.

| Case | Expected | Actual |
|---|---|---|
| Carbon Steel vs SPL2 C<=0.3% identity, 300F / 70F | same | E 28.3e6 psi, Eref 29.5e6 psi, expansion 1.82 in/100ft, strain 0.0015166666667 both |
| Unknown material | unavailable | null |
| 2000F carbon steel | unavailable | null |
| Explicit unlisted material override E 20e6 psi, expansion 1.2 in/100ft | strain .001 | .001 |
| Selected normalized DB section 219.1 x 8.5 mm | 8.5 mm wall | 8.5 mm in connected bundle thermal model |

## Level 3 — technical evidence (direct committed JS execution)
Source fetched at pinned GitHub revisions and executed using explicit dependency bindings in a V8 harness. This is not a native Node test run or browser test. Independent references are closed-form equations.

| Case | Independent reference | Actual |
|---|---|---|
| Restrained 100 mm2 x 1000 mm bar, E=200000 MPa, strain=.001 | F=20000 N, stress 200 MPa, U=10000 N mm | 20000.000000000007 N, 200 MPa, 10000.000000000004 N mm |
| Same bar, free right end | 1 mm, 0 stress, 0 energy | 1 mm, 0, 0 |
| Original orthogonal network A1 reaction | 2789.022243/2244.232548/3169.439533 N | 2789.022242891/2244.232547875/3169.439532765 N |
| Bundle 10 m straight, 300F/70F, fixed ends | E*strain=295.9344743 MPa | 295.93447428492584 MPa |
| Same free end | 15.16666667 mm, 0 stress | 15.166666666666666 mm, 0 |
| Signed +10X/+4Y/-3X metres, free end | 10.61666667/6.06666667/0 mm | 10.616666666659611/6.066666666669385/0 mm |
| Reciprocal port connections and resolved support station | 4 nodes, 3 members, support x=1500 mm | 4/3/1500 |
| 90 degree R=100 mm arc length and mass | 157.07963268 mm, 7 kg | 157.07963267949 mm, 7 kg |
| 300 mm reducer OD 200->100, wall 10->5 | exact metal volume 1044579.5573186063 mm3 | 1044579.5573186062 mm3 |

### Arc pure bending reference
Quarter-circle R=1000 mm, OD=100 mm, wall=5 mm, E=200000 MPa, end Mz=1e6 N mm. Root fixed, no gravity. Reference tip rotation = M*R*pi/(2*E*I)=0.004652515266065717 rad. Curved centreline discretized into straight frame elements; this does not validate thin-wall shell ovalization or code SIF.

| Angle increment | Elements | Tip rotation rad | Relative error | Component mass |
|---|---:|---:|---:|---:|
|30 deg|3|0.004599550704113433|-1.138407%|7 kg|
|10 deg|9|0.004646612359185781|-0.126876%|7 kg|
|5 deg|18|0.004651039117802342|-0.031728%|7 kg|
|2.5 deg|36|0.004652146202417429|-0.007933%|7 kg|

### Tapered reducer reference
OD 200->100 mm and wall 10->5 mm, L=300 mm, E=200000 MPa, axial load=100000 N. Area varies as A0*(1-0.5*x/L)^2. Exact axial displacement 2FL/(EA0)=0.05025945571323011 mm. Exact frustum metal mass=8.199949524951059 kg at density 7850 kg/m3.
| Divisions | Calculated displacement mm | Relative error | Mass kg |
|---|---:|---:|---:|
|4|0.04981193913463218|-0.890413%|8.199949524951059|
|8|0.050145617033578574|-0.226502%|8.199949524951059|
|16|0.050230868039794214|-0.056880%|8.199949524951059|

## Limitations / next substantial work
Geometric curved beam approximation is not a shell element; physical elbow ovalization/flexibility factors, B31J SIF, reducing tee local stress, rigid valve/flange eccentricity and bolted-joint compliance remain. Source pipe dimensions and exact matching are consolidated in the main calculator paths but Pipe Span retains its explicit legacy workbook catalog and settings; full source-field reconciliation and project ownership still needed. Linear frame load cases do not constitute piping-code sustained/displacement/occasional combinations. Nonlinear contact/friction, pressure stress recovery, equipment coordinates, complete project save/export and Windows browser testing remain. The FE energy is discrete strain energy including initial thermal strain; not a full continuum stress energy for unresolved cross-sectional phenomena.
