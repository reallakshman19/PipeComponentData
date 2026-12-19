# 3D Iso Draw load cases and allowables

## 1. Wire the isolated case solver

Add **Piping load cases** in the Check drawer. Preserve existing single-frame workflows. Create the case definitions in the ISO compiler, reuse the isolated `piping-load-cases` worker, and keep ISO cases out of the main workspace state. Build the inputs from a single immutable sketch revision.

| Case | Inputs and behavior |
| --- | --- |
| **SUS** | Pipe, fittings, insulation, contents and permanent mechanical loads with sustained pressure. Solve with thermal strain and operating imposed movements disabled. Show the source of each mechanical load. If OPE2 has a different pressure, contents or other mechanical load, create a matching **SUS2** reference for its expansion range. |
| **OPE1** | Use the current Process values as the first operating profile: installation and operating temperature, pressures, fluid density, insulation and applicable imposed displacements and loads. |
| **OPE2** | Enable explicitly. Copy OPE1 as an editable starting point only when requested. Save the separate profile, including explicit zero inputs. Display unset inputs and the profile each member inherits. |
| **EXP** | Compare OPE1 against SUS and, when enabled, OPE2 against its corresponding sustained reference. Display both ranges with endpoint IDs. Use signed member-force differences and recover range stress from them. Use signed displacement and reaction differences in matching global DOFs. Surface mesh, support/contact or mechanical-basis mismatches in the range status. |
| **HYD** | Require entered test pressure and test conditions, including fluid/fill, temperature and any temporary restraint overrides. Use those loads in a separate `HYDROTEST` solve. Accept an explicit test allowable and basis for utilization. Pending test inputs leave the case unavailable and do not block the operating cases. |

Treat EXP as a range with A/B inputs in the case menu. Report alternate OPE1-to-OPE2 ranges only when enabled and named by the user. The kernel already checks member and joint ownership across endpoints. Add the same check for the node DOFs used in range reports. For changes in support contact, show both endpoint statuses and preserve the sign convention and the two independently equilibrated solutions. [Isolated case kernel](../src/iso3d/solvers/engine/frame/loadCases.js) · [Case input and load policy](../src/iso3d/solvers/engine/frame/caseExecution.js)

## 2. Replace the single allowable field for these cases

Replace the current allowable slot in **Process → P & T** with **Sc · Cold allowable (MPa)** and **Sh · Hot allowable (MPa)**, and include both in **Model and inputs → Wall & loads**. Show the separate pressure-design allowable and its reference under **Pressure design**.

- Resolve Sc per member at its declared cold/installation temperature and matching specification, grade, product form, condition, thickness range and code edition. Show the resolved value, temperature and source. An unresolved match can be supplied explicitly with a reference.
- Take Sh from the user for each operating profile. Where a valid Sc exists and Sh is blank, display **Sh assumed equal to Sc. Enter hot allowable.** Keep the stored Sh blank so the warning survives export, reload and cascade. Warn on each affected case and mark the utilization provisional. Missing Sc leaves affected utilization unassessed.
- Use the requested `1.25 × (Sc + Sh)` for the ISO **EXP screening basis**. For example, Sc = 100 MPa and Sh = 80 MPa gives 225 MPa. Apply it only to the applicable range and member. Keep the separately sourced pressure-design allowable and hydrotest allowable explicit. Do not recast legacy **Allowable (MPa)** as a pair when opening existing sketches.
- Keep the formula name, numerical inputs and provenance in the Results JSON and CSV. Any code-edition compliance assessment needs its own validated equation and inputs. The current app has other allowable equations, including the legacy ISO `1.5 × allowable`; keep those equations in their existing workflows. [Current ISO compiler](../src/iso3d/isoSolverCompiler.js) · [ASME B31.3 scope](https://www.asme.org/codes-standards/find-codes-standards/b31-3-process-piping)

### Material mapping

Inventory the old SPL2 material keys and the exact material IDs already available in the engineering registry. The traced 2D bundle path uses SPL2 modulus and expansion with a separate line/project allowable, including a 20,000 psi legacy default. That default supplies no grade-specific Sc value. Reuse any repository allowable record that carries the exact grade and source evidence. Implement the mapping using the registry's existing `basicAllowable` resolver and preserve source, locator, edition, temperature and applicable wall band in the result.

Start with exact carbon-steel and stainless identities used in existing WT01 and catalogue fixtures. Extend to other grades one source at a time. Use the registry's interpolation within available source points and its missing-data policy for gaps or range exceedance. Generic material families and ambiguous grade matches remain unresolved. An explicit user value and reference can fill an unresolved record. [2D bundle material wiring](../pipetools/js/bundle/bundleProperties.js) · [2D allowable input](../pipetools/js/bundle/bundleMath.js) · [Registry data contract](engineering-material-data-v1.md)

## 3. Show and export case-wise results

Put the case selector above Check results. Selecting a case updates the canvas colors, deformed view, peak buttons, support reactions, displacement and segment-stress tables together, using the existing result projection as the entry point. Do not fall back to OPE1 data for unavailable cases.

- **Displacements** show signed X/Y/Z translation in mm and magnitude at each node, with rotations where available. EXP columns are signed range components.
- **Reactions** show signed support-on-pipe forces in N and moments in N·m. EXP rows show signed endpoint differences and can expand to the endpoint reactions.
- **Stresses** show physical piece, stress basis, stress in MPa, allowable in MPa, utilization, governing station and data status. Compare like stress measures when offering an envelope. Show the specific range or case that governs each result.
- Export with case ID, endpoints for ranges, units, values and source evidence. Keep the previous single-case export readable. Stage each profile edit as one Undoable operation. Persist case inputs separately from derived results. Preserve supported inputs on UXML round-trip where the exchange schema represents them and report any fields the schema cannot express.

## 4. Acceptance gates

1. Solve a hand-checkable supported line and a loop with a gap. Compare signed gravity reactions, hot/cold displacement and range stress with independent expected values. Zero thermal change under the same mechanical loads gives zero expansion-range response within tolerance. Reversed range endpoints reverse signed displacements and reactions.
2. Change only OPE2 temperature and verify OPE1, SUS and HYD stay identical. Vary OPE2 pressure or contents and verify EXP uses the matching sustained reference. Force a mismatched endpoint mesh and verify EXP becomes unavailable with a reason.
3. Enter 100 MPa Sc and 80 MPa Sh and verify an EXP screening limit of 225 MPa. Clear Sh and verify the 250 MPa provisional limit with the missing-Sh warning. Remove or invalidate the Sc source and verify the stress remains visible where calculated, with utilization unassessed. Verify exact grade, mismatched product form, ambiguous catalogue names and out-of-range temperatures.
4. Run HYD with entered test pressure, test density and temporary support values. Change the operating density and verify hydrotest loads stay on the test basis. Exercise missing pressure, missing test density and missing test allowable independently.
5. On desktop and at 390×844, switch every case, locate both peaks, review signed reactions and export case-wise data. Edit an input and verify every affected result becomes stale. Undo, save/reopen and compare the restored input profiles. Run the cumulative phase gate and ISO browser journeys on the same candidate.
