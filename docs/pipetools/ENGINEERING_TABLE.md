# Engineering Table in 3D Iso Draw

Open **Engineering Table** in the top toolbar. From **Check**, choose **Resolve in Engineering Table** when readiness blocks a run. Pick the solver mode before reviewing its issues. A branch screen can run with unresolved source supports and must be interpreted separately.

## Change a model

1. Choose **Enter Edit**. Select a record in Members, Nodes, Supports, Cases or Settings. Filter by ID or nested field name. Nodes and Members also have **+ Add row**.
2. Use **Field to add** and **Set field**, **Add group** or **Add item**. Expand a group to edit its values. Use × to remove an optional field, list item or whole group. **Add field to…** also accepts a field name and type for extensions. Choose **Group** for named values and **List** for ordered values. The solver uses only recognized keys, types and units.
3. Choose **Stage row**. Check **Issues**, **Notices** and **Effective**. Stage related edits together. Delete affected members and case references before deleting a node. **Undo staged** and **Redo staged** apply within this workspace.
4. Choose **Apply changes**, then **Check**. Apply changes invalidates prior results. Use **Save project** to preserve model, decisions and solver settings. A bare sketch export cannot restore all solver configuration.

**All inputs** lists stored parameters, compiled geometry, solver settings and loaded library and catalog references. Select an entry and open its owning sheet where available. Reference data and compiled values are read-only. Use the assigned model property or an engineering registry to change the input basis. Previous-run values refer to the last available solver response. After editing, rerun before comparing the retained case settings and element pressures. The inventory does not describe every internal numerical operation.

## Review SHOE records on import

Opening a UXML file with pending SHOE records opens **Review SHOE restraints**. For a saved project, enter Edit and use **Engineering Table → Issues → Review SHOE restraints** or **Bulk fixes → Restraints**.

- Verify the source type and XYZ coordinates. An orange line difference means the geometric host and the import's line assignment differ. Check each proposed boundary. Clear the checkbox to leave a record pending.
- Existing matching boundaries are reused. Straight pipe hosts are split at the source station. New guides propose symmetric 3 mm clearance on each side, normal to the horizontal pipe. Rests propose zero gap with lift-off. Each new contact has a separate friction input.
- For an anchor at a verified theoretical 90° corner, select a midpoint or tangent attachment. The midpoint proposal divides the elbow into two quarter-turn halves and places a massless rigid offset from the source coordinate to the arc midpoint. Tangent choices use the existing end nodes. Confirm the attachment against the actual detail. Check bend factors again after a split.
- Select **Preview mappings**, inspect the count and target IDs, then apply. Editing a setting invalidates the preview. The Engineering Table stages the batch for review before applying. Undo restores the previous geometry and decisions together.
- **Last solve** links failed checks, incomplete pressure recovery, missing mass and unavailable bend factors to the physical members. Values are historical until the next solve.

## Resolve retained supports

On **Issues**, select the imported ID and inspect its coordinates. Verify the host, axes, sign, restraint law and location. Create or change a support on **Supports** first if necessary. Mapping associates an existing connected boundary with the source record. It adds no second force or constraint.

Choose **Map to** the checked node or **Exclude from analysis** and enter the rationale. Only exclude records that have a defensible engineering disposition. Stage and review the remaining count. **Reopen** cancels the decision. Changes to the bound node or source can require a new review. The original source and exchange restrictions remain in place. Save decisions in the project JSON.

The support preset editor rebuilds the node's boundary definition. Inspect **Nodes** for individual contacts, stiffness, loads, movement and prescribed DOFs. Check **Effective** after a preset replacement. Zero and absent values have different meanings.

## Find the input to correct

Select a diagnostic in **Issues**. If several records are affected, pick the ID before opening the sheet. The table rechecks the draft after each staged change. A damaged import may need several repairs before **Apply changes** succeeds.

| Diagnostic or input | Where to edit |
| --- | --- |
| Missing segment, wall, reducer size, endpoint or member specification | Members for connectivity, diameter, thickness, outlet dimensions, material and process conditions. Use Nodes for coordinates. |
| Mechanism, restraint, unresolved spring or clearance | Supports for the preset and confirmed gaps. Nodes for individual DOFs, springs and contact faces. Check connected components individually. |
| Source restraint without a host | Issues for mapping, justified exclusion and reopening. A missing host may need a new node and revised member endpoints first. |
| Nodal force, moment, displacement, mass or inertia | Nodes for base values. Cases for OPE2 overrides. Settings for load terms, links and constraint equations. |
| Wind, pressure surfaces, thrusts, stiffness, acceleration, contact iteration or load history | Settings for shared inputs. Members for local geometry, axes, pressure basis and properties. |
| Invalid material data, allowable or missing thermal values | Cases → registry for project sources and property curves. Members for assignment and case allowables. Settings for shared defaults. |
| Case omitted, contact residual or worker error | Issues for the previous run and reported node IDs. Notices for partial results and companion checks. Inspect the active case and rerun after corrections. |

Mode-specific settings can override defaults. Check effective values after a run, particularly when changing load factors or disabling thermal effects. Saved IDs, imported source identity, library rows and generated solver state are protected. Replace a record and update its references to change identity. Inactive case records appear as archived inputs.

## Set case inputs

- Base member temperature is stored in °F, pressure in MPa and density in kg/m³. Geometry uses mm, force uses N, moments use N·mm and rotations use radians.
- Under **Cases → hydrotest**, set a common internal pressure or choose **Selected member · internalMPa** and a member. The member value takes precedence. Removing the member override restores the profile value. Without either pressure setting, HYD inherits member pressure. Fluid density defaults to 1,000 kg/m³. These settings apply to the piping case suite. The older HYD record remains inactive.
- Under **OPE2**, enable the profile and configure member or node overrides. Review resulting case availability and ranges. OPE3 and dedicated hanger design laws are outside the current solver capability.
- Runtime failures in Issues describe the previous run. Correct the physical model or solver inputs and rerun. A zero blocker count establishes input readiness only. It cannot guarantee convergence or code compliance.

## Reviewing component suggestions

Open **Members → Suggest component inputs**. Review the groups, stage them, then select a member and edit or remove values before applying. Undo reverses a batch. Explicit density, volume and mass values are preserved. A suggested bend method can replace the previous circular screening method when the geometry qualifies. Verify the selected method and pressure correction before applying.

- **Fluid** uses member density in kg/m³. For rigid members, enter actual filled volume in mm³. A case density changes the weight using that volume. Volume takes precedence over a fixed mass with known density. Remove the volume to use a fixed mass for the operating case. A different fluid still needs a volume. Never assign the same fluid weight to both the dry mass and the cavity.
- **Density and volume sources** identify estimates. Suggested values are snapshots. After temperature, pressure, section or length edits, remove the stale suggested value and request suggestions again. When replacing an estimate with measured data, update its source. A blank volume on a valve does not mean a dry valve.
- **Insulation** uses thickness and density. Set insulationOdMm to the bare envelope diameter of a rigid item. Zero thickness means confirmed bare service. Missing thickness stays unknown.
- **Elbows** use B31J2017_WELDING_BEND for qualifying 45–90° welding bends. Check the calculated factors under Component checks. For supplied directional factors, remove the automatic method and enter the factors with their source.
- **Rigid bodies** use rigidSection for the reference connection. To add a body assessment, add rigidHotspots inside rigidSection, then enter signed influence coefficients and local allowables. Only set coverageVerified when coverageSource documents that the supplied locations, conditions and loads cover the required assessment. An exceedance at the reference connection or any hotspot remains a failure.
- **Last solve** links to missing, assumed and suggested inputs. **Component checks** shows rigid fluid weight and stress, elbow factors and reducer recovery. Rerun after applying changes.

### Review popup and local stress inputs

Choose **Members → Suggest component inputs**. New proposals are selected, previously saved estimates reopen unselected. Filter by member, line or field. **Clear shown** and **Select shown** affect only visible members. Expand a member to edit the suggested numbers. Entering a value selects that member. The selected count includes hidden selections. **Cancel** discards the popup edits. **Confirm and stage** adds one undoable batch. Check the staged rows before **Apply changes**. This action does not certify dimensions or verify component coverage.

For an existing review project, open **Members → localSolid** to change the profile source, Poisson ratio, wall layers or axial divisions. A new group can also be created with **Field to add → meta.localSolid**. Under **solidStations**, enter increasing length fractions from 0 through 1 and OD and effective radial wall in mm. Add or remove rows here. When inserting a station, keep the final fraction at 1. These dimensions are independent of the reference pipe section. Review the profile after geometry edits.

**Component checks** lists the local peak and mesh change for each physical component. Select a result to inspect both mesh peaks and stresses. A change above 5% requires further refinement. A smaller change is not a certificate of accuracy. The local response uses the current case wrench and pressure. It does not change frame stiffness or applied mass. Use the separate fluid and mass fields to model those loads.

### Combined loads

**Component checks** now lists two stress peaks for signed end loads. Uniform end shear and Tangential shear flow represent the same net transverse force. Compare both before using a reference body. The governing check retains both, earlier meshes and the section envelope. Differences between these load transfers are especially important at thin gaskets. Near a member limit the solver can refine once more. The independent validation CSV records each comparison and the retained member-case result separately.

## Three-model verification

See [the combined-load assessment](COMBINED_LOAD_REVIEW.md) for the latest runs, assumptions and remaining gaps. The [original root cause report](ISO_SOLVER_REVIEW.md) records the earlier baseline.

Run `node --test gates/ui-iso3d-component-checks.gate.test.js` for the component recovery checks.

Run `node --test gates/ui-iso3d-engineering.gate.test.js gates/ui-iso3d-shoes.gate.test.js` and `npm run gate:phase13`. To replay the browser tests with Edge and Playwright available, run `node scripts/verify-iso-engineering.mjs <model-directory>` from the checkout root. The directory must contain WT01_C2_2X_pipetools.json, SKETCH_12IN_300_pipetools.json, SKETCH_12IN_300.uxml and SYS-177A_pipetools_project.json. Set ISO_REVIEW_DIR to a separate output directory to retain the saved copies and compact result summaries. An optional second argument selects model 0, 1 or 2.
