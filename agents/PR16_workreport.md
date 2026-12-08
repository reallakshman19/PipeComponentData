# Pipe Span single-row drawing toolbar
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Recover drawing height with one compact toolbar row |
| Source task | User screenshot: make drawing controls single row |
| PR | #16 |
| Branch | fix/pipe-span-single-row-drawing |
| Base commit | 59c6e57baf415574d351fb21525ddd22d5e92d8f |
| Current HEAD | 16bda7e6a4d88323bab637fe9c812462004c9b3c (implementation; report-only commit follows) |
| PR status | Draft open |
| Current stage | 2 |
| Last completed stage | 1 — source inspection |
| Engineering status | Single row implemented |
| Validation status | PR14 baseline 141 native, 25 browser, 56 numerical comparisons |
| Current blocker | None |
| Exact next action | Reconcile native and Windows Chromium measurements at 1920/1500/1280/420 |
### Handover in 60 seconds
Main includes the compact two-row header. Drawing toolbar still has multiple rows. Preserve existing handlers/IDs, engineering SVG and inspector output; use compact controls and localized horizontal scrolling when width is insufficient. No solver changes.
## 1. Mission and Engineering Intent
Maximize usable drawing area, keep station/support edits and numerical readout accessible. Preserve errors, keyboard navigation, SVG export and mobile touch behavior. No numerical or other module changes.
## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Single-row drawing toolbar | P0 | IMPLEMENTED | 2 | 16bda7e6a4d88323bab637fe9c812462004c9b3c |
| Browser layout and numerical regression | P0 | IN_PROGRESS | 2 | Existing runner extended |
## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | Defect | P0 | ACCEPTED | Drawing controls occupy multiple rows | Yes |
| RISK-001 | Risk | P0 | INVESTIGATING | Narrow pane hides controls or creates page overflow | Yes |
| RISK-002 | Risk | P0 | INVESTIGATING | Station/support edits or export regress | Yes |
| DEC-001 | Decision | P0 | ACCEPTED | Compact horizontal strip with local scrolling; no control removal | Yes |
Stage 1 inspected drawingTools.js, continuousView.js, workstationLayout.js, CSS and browser tests on Main.

Stage 2: created PR #16 and renamed report. All existing handlers and control IDs retained. The toolbar contains eighteen interactive controls/readout in one non-wrapping strip, with accessible titles and localized horizontal overflow. Existing five hand-calculation comparisons and project/export tests retained; no solver or validation ZIP changes. No merge authorized for this new PR.

## Stage 3 — user-approved PS-R01–R03
Expand the still-open PR16 from toolbar compaction to drawing-driven engineering editing. Inspect actual current SVG, variable section, support layout, UI and project APIs. Findings: sizing uses a disconnected reference sketch; reducer equal-end initialization is not taper geometry; support move directly commits with no graphical preview; dimensions are plain SVG text. Implement one mounted actual drawing across both modes, semantic targets, focus ownership, reversible support edits, tapered elevation from actual section endpoints and exact DB endpoint resolution. Do not change beam mechanics in this batch. PS-R04–R06 fluid/thermal case basis follows; preserve explicit manual modulus and distinguish gravity bending from axial thermal restraint. Existing toolbar baseline 33px desktop / 41px mobile, 141 native, 56 numerical comparisons. PR16 remains draft. New issues ISS-002 disconnected sizing, ISS-003 move ambiguity, ISS-004 missing entity focus; RISK-003 stale selection after support reordering, RISK-004 saved endpoint source ownership. Closure requires actual interaction and numerical evidence.

Stage 3 implementation: semantic focus routing, one mounted actual project SVG in sizing/analysis, independent reference sketch, geometric taper/bore/insulation outlines, optional mesh, exact two-end DB reducer snapshots, support preview and support-layout undo/redo. Actual tests pending. Limitations: per-bay editing in explicit mode moves right support rather than rescaling all pipe geometry; geometry edits may require updating intervals. Eccentric mechanics not included. Native numerical comparison tests retained.

Stage 4: implemented custom operating fluid density and name, visible service density controls, AUTO material modulus by case temperature, retained explicit manual override, independent hydrotest/empty temperatures and optional manual E and allowable values, traceable case basis in comparisons and reports. Missing case temperature in AUTO uses the visible manual E and advisory; explicit MATERIAL_TABLE requires an actual temperature. No extrapolation, no invented allowable table and no artificial thermal bending stress. Restrained axial thermal expansion remains separate engineering work. Ten native analytical/negative-control cases added. Fixed support-target event dispatch and actual right-overhang editor. Integrated browser and native validation pending.

Stage 5: separate linear-elastic axial thermal compatibility over explicitly axially-fixed supports, using selected case temperature, source expansion curve or user alpha and effective area. No implicit axial fixity from vertical support type; one or zero axial fixity gives free expansion. Outputs include axial reactions, free expansion, axial stress, combined axial+bending normal stress and optional separate combined limit. No beam-column geometric stiffness, pressure thrust, friction, buckling, code SIF or piping flexibility-network claim. Gravity remains available if thermal inputs are missing. Nine independent analytical tests, actual reducer/move/case/thermal browser test added. Stage 4 exact head 59aff238 passed native 156/156 and existing Chromium. Final integrated tests pending.

Stage 6: final interaction correction — mouse focus plus touch-accessible cancel, selected support chainage field, bidirectional selection highlight, full-geometry axial coverage check. Previous stage exact head ff371501 native 165/165 and Chromium integrated drawing/case proof passed: reducer endpoints in both modes, move/undo/redo, three density-temperature case hand calculations, axial −429.715748 MPa / combined 440.909246 MPa / zero axial force residual. New tests extend actual mouse selection and invalid geometry falsification. Final head CI pending.
