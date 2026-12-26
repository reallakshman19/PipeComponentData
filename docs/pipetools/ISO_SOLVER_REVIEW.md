# 3D Iso Draw solver review

Historical baseline before component recovery. See [the updated component checks and results](COMPONENT_RECOVERY.md) for the current runs.

## Outcome

All twelve worker jobs returned DONE and converged contact equilibrium. Nine reported PARTIAL and three reported FAILED. The latter are SKETCH operating or screening failures. No run establishes full code compliance. The three original project inputs and source UXML are unchanged.

| Review project | Auto | ISO cases | Spatial frame | Branch screen | Peak operating stress | Operating ratio |
| --- | --- | --- | --- | --- | ---: | ---: |
| WT01_C2_2X | Partial | Partial | Partial | Partial | S11 · 102.014 MPa | 0.772 |
| SKETCH_12IN_300 | Failed | Failed | Partial | Failed | S74 · 253.279 MPa | 1.837 |
| SYS-177A | Partial | Partial | Partial | Partial | S269 · 190.697 MPa | 0.904 |

The ratios above use the Auto operating projection. Branch screening uses a separate leg stress basis. Spatial-frame status reports frame completeness and does not itself classify an above-limit operating ratio as a failed case.

## Why the original twelve results were partial

The three projects lacked a selected pressure axial basis. The compiler defaulted to MEMBRANE_ONLY, leaving nonzero-pressure extension out of the frame. The frame marks this incomplete. The case suite also marks local stress on rigid force-transfer components as unassessed. Ranges inherit incomplete endpoint frames. Branch screening inherits frame coverage and has no stress ratio for rigid legs. The earlier common-allowable rule additionally discarded all branch ratios when members had different limits. The prior SKETCH run omitted ten unresolved SHOE records, so it could not establish the response with those boundaries.

The review copies select CLOSED_END_EXTENSION as a test assumption. WT01 and SYS additionally use LOCAL_CYLINDER_SCREEN for tapered members. Confirm thrust ownership and the closed-end condition before design use. The taper screen integrates extension but supplies no conical-shell axial membrane solution. The solver retains a partial status. The application defaults for unrelated projects have not been changed.

## WT01_C2_2X

- The imported weight field was distinct from the solver mass field. The review copy carries the original dry component weights into the mass inputs with imported provenance. Two reducing tees use exact repository rows for NPS 12×10 and 10×6 Schedule 40, 67 kg and 41 kg respectively. Each owner total is distributed once across its three arms.
- S21 still lacks reducer shell stress recovery. Twelve rigid components transfer loads without local body stress. Each primary case has 13 partial records. The operating mass ledger flags fluid data on all 39 members. Confirm fluid density, insulation density, rigid internal volumes and component masses. Some elbow and outlet mechanics use nominal straight sections.
- The two member limits of 132.108 and 137.895 MPa now remain distinct in screening. No calculated operating record exceeded its supplied limit.

## SKETCH_12IN_300

The raw source fields TYPE, KIND and supportType identify four anchors, three rests and three guides. SHOE is the subtype. The repair checks for a unique geometric host and exposes source-line differences. The reviewed project has 104 nodes and 102 members. All ten decisions retain their source records and map to distinct nodes. There are zero exclusions. IDs below refer to the saved project. A fresh UXML import has different node numbering.

| Source | Host or construction | Final node | Boundary |
| --- | --- | --- | --- |
| PS-1 | Existing on L-101 | N1 | Anchor |
| PS-2 | Existing on L-103 | N46 | Anchor |
| PS-3 | Existing on L-102 | N34 | Anchor |
| PS-4 | S78 on L-107, R152 mm, rigid offset to N107 | N108 | Anchor |
| PS-5 | Split S88 | N109 | Rest |
| PS-6 | Split S52 on L-105 | N110 | Rest |
| PS-7 | Existing on L-102 | N101 | Rest |
| PS-8 | Split S23 | N111 | Guide |
| PS-9 | Split S25 | N112 | Guide |
| PS-10 | Split S46 on L-104 | N113 | Guide |

The source tags all ten L-102. PS-1, 2, 4, 6 and 10 need line confirmation. Proposed new guides use ±3 mm X clearance. New rests have zero gap and lift off in +Z. New contacts are frictionless. The midpoint attachment is a modelling assumption. It uses two 45° arcs and one massless kinematic arm. Its two arms S78 and S99 lack applicable automatic 90° unflanged bend factors. Supply verified factors or a supported joint model. The source exchange interlock remains in place.

Two NPS 12 Schedule 80 straight tees use 115 kg per physical owner. Original component weights and identical project pipe rates fill missing dry inputs. The ledger still flags 21 rigid fluid masses. There are 22 rigid transfer records, including the offset.

**Operating failure**. S74 begins at existing anchor N77 on L-107. Adding PS-4 restrains the other end of this heated leg. S74, S75, S77 and six mesh elements on S78 exceed their supplied limits. The nine records represent four physical members. S74 reaches 253.279 MPa against 137.895 MPa. The corresponding branch screen also fails. Sustained and hydrotest cases remain partial.

A separate ISO cases sensitivity check retained all ten supports. The popup inlet attachment gave 251.577 MPa at S74, midpoint 253.279 MPa and outlet 226.440 MPa. All converged and exceeded the limit. Tangent alternatives use the existing elbow representation. Confirm N77, PS-4 and the elbow detail before assessing changes to flexibility or restraint design. No supports were released to obtain a passing result.

## SYS-177A

- The 38 rigid components have entered dry masses, including explicitly reported zero values. The operating ledger still flags 37 rigid fluid masses. Confirm the CII mass basis before adding fluid to avoid double counting.
- Taper recovery remains incomplete on S2, S41, S55, S84, S113 and S124. Each primary case has 44 incomplete records including rigid transfers. Automatic elbow factors are unavailable on S311, S317, S319, S321, S324 and S326. Verify actual sweep and adjacent rigid connections and supply applicable sourced factors.
- The mixed screening limits are applied by member. The review retains the input's documented S32205 to S31803 material substitution and explicit CII allowables. Confirm the material basis separately. Auto and independent cases give slightly different operating stresses due to contact history.

## Reproduction and scope

Use the [Engineering Table guide](ENGINEERING_TABLE.md) for replay. The verification script builds review copies from the source projects and local fitting database. It checks an edit and undo, adds and removes loads, round-trips a temporary hydrostatic override and then reloads the unperturbed review project before solving. Each exported run checks contact convergence and dry rigid mass coverage. For SKETCH it verifies ten unique mappings, anchored DOFs and active contact definitions. The saved summaries include per-case failure and partial record IDs, coverage and input fingerprints. Confirm engineering assumptions independently before accepting any result.
