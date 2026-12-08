# Pipe Span — compact drawing toolbar, interactive geometry and thermal case basis
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Drawing-driven geometry/support editing, compact toolbar and temperature/density-aware case calculations |
| Source task | User screenshots: compact toolbar; click focus, move preview, reducer SVG, custom density and operating temperature |
| PR | #16 |
| Branch | fix/pipe-span-single-row-drawing |
| Base commit | 59c6e57baf415574d351fb21525ddd22d5e92d8f |
| Current HEAD | a12305a324d8d67806707f959e7b0847d446ee28 (validated engineering revision; report-only update follows) |
| PR status | Draft open |
| Current stage | 7 — integrated implementation and validation |
| Last completed stage | 6 — interaction correction and hit-area resolution |
| Engineering status | PS-R01–R06 implemented; actual pointer and case validation passed |
| Validation status | Native 166/166; Chromium original 25 checks and 56 comparisons; new drawing/case/axial proof passed. General CI pending |
| Current blocker | None |
| Exact next action | Reconcile report-only head CI and review scope; no merge without user authorization |
### Handover in 60 seconds
Main contains the compact two-row header. Draft PR16 now adds one-row drawing controls, one mounted actual SVG shared across modes, semantic focus and reversible support moves, tapered geometry and endpoint DB snapshots, custom density and independent temperature/modulus/allowable inputs, and separate elastic axial restraint response. Engineering revision a12305a3 passed actual Windows Chromium and native regression. Do not assume full thermal flexibility, beam-column coupling, buckling or code compliance. Highest remaining risk: applying axial estimate beyond its declared linear-elastic scope. General CI and report-only reconciliation remain; next action is verify exact head and review before authorized merge.
## 1. Mission and Engineering Intent
Maximize drawing area while linking edits to actual engineering ownership. Keep support changes reversible and separate view state from project state. Use actual section endpoints and exact source geometry. Apply temperature-dependent elastic modulus and declared fluid density per case; report separate axial thermal compatibility and combined normal stress only when explicitly requested. Preserve manual values, project/export access and existing gravity beam mechanics. No code allowable extrapolation, implicit axial restraint, geometric stiffness coupling, full piping flexibility-network or unrelated module changes.
## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Single-row drawing toolbar | P0 | VALIDATED | 7 | 33 px desktop / 41 px mobile |
| SVG focus and support move/history | P0 | VALIDATED | 7 | Actual mouse hit areas, preview/cancel/undo/redo | 
| Actual reducer geometry and source snapshots | P0 | VALIDATED | 7 | Both modes; explicit and two-end DB native proof |
| Fluid density and case temperature basis | P0 | VALIDATED | 7 | Three analytical cases, actual Chromium exports |
| Axial thermal compatibility | P0 | VALIDATED | 7 | Free/fixed/variable EA checks; actual case residual zero |
| Browser layout and numerical regression | P0 | VALIDATED | 7 | 166 native, 25 interaction checks, 56 original comparisons |
| General workflow reconciliation | P0 | IN_PROGRESS | 7 | CI:in_progress; Source Expansion Wave 1:success; PipeTools CI:success |
## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | Defect | P0 | VALIDATED | Drawing controls occupy multiple rows | Yes |
| RISK-001 | Risk | P0 | VALIDATED | Narrow pane hides controls or creates page overflow | Yes |
| RISK-002 | Risk | P0 | VALIDATED | Station/support edits or export regress | Yes |
| DEC-001 | Decision | P0 | ACCEPTED | Compact horizontal strip with local scrolling; no control removal | Yes |
| ISS-002 | Defect | P0 | VALIDATED | Disconnected sizing/reference SVG replaced by shared actual drawing | Yes |
| ISS-003 | Defect | P0 | VALIDATED | Ambiguous move corrected with graphical preview, apply/cancel and history | Yes |
| ISS-004 | Defect | P0 | VALIDATED | Semantic focus and reliable support hit area | Yes |
| ISS-005 | Defect | P0 | VALIDATED | Custom density and case-temperature basis missing from UI/solve | Yes |
| RISK-003 | Risk | P0 | VALIDATED | Support reorder and geometry ownership; native move/history and browser proof | Yes |
| RISK-004 | Risk | P0 | VALIDATED | Two-end source ownership retained by exact endpoint snapshots | Yes |
| DEC-002 | Decision | P0 | ACCEPTED | Axial elastic compatibility separate from gravity solver, explicit axial fixity | Yes |
| DEBT-001 | Debt | P1 | DEFERRED | Beam-column coupling, buckling, eccentric loads, friction and full flexibility network | No |
| QST-001 | Question | P1 | DEFERRED | Licensed temperature allowable/material standard reconciliation | No |
Stage 1 inspected drawingTools.js, continuousView.js, workstationLayout.js, CSS and browser tests on Main.

Stage 2: created PR #16 and renamed report. All existing handlers and control IDs retained. The toolbar contains eighteen interactive controls/readout in one non-wrapping strip, with accessible titles and localized horizontal overflow. Existing five hand-calculation comparisons and project/export tests retained; no solver or validation ZIP changes. No merge authorized for this new PR.

## Stage 3 — user-approved PS-R01–R03
Expand the still-open PR16 from toolbar compaction to drawing-driven engineering editing. Inspect actual current SVG, variable section, support layout, UI and project APIs. Findings: sizing uses a disconnected reference sketch; reducer equal-end initialization is not taper geometry; support move directly commits with no graphical preview; dimensions are plain SVG text. Implement one mounted actual drawing across both modes, semantic targets, focus ownership, reversible support edits, tapered elevation from actual section endpoints and exact DB endpoint resolution. Do not change beam mechanics in this batch. PS-R04–R06 fluid/thermal case basis follows; preserve explicit manual modulus and distinguish gravity bending from axial thermal restraint. Existing toolbar baseline 33px desktop / 41px mobile, 141 native, 56 numerical comparisons. PR16 remains draft. New issues ISS-002 disconnected sizing, ISS-003 move ambiguity, ISS-004 missing entity focus; RISK-003 stale selection after support reordering, RISK-004 saved endpoint source ownership. Closure requires actual interaction and numerical evidence.

Stage 3 implementation: semantic focus routing, one mounted actual project SVG in sizing/analysis, independent reference sketch, geometric taper/bore/insulation outlines, optional mesh, exact two-end DB reducer snapshots, support preview and support-layout undo/redo. Actual tests pending. Limitations: per-bay editing in explicit mode moves right support rather than rescaling all pipe geometry; geometry edits may require updating intervals. Eccentric mechanics not included. Native numerical comparison tests retained.

Stage 4: implemented custom operating fluid density and name, visible service density controls, AUTO material modulus by case temperature, retained explicit manual override, independent hydrotest/empty temperatures and optional manual E and allowable values, traceable case basis in comparisons and reports. Missing case temperature in AUTO uses the visible manual E and advisory; explicit MATERIAL_TABLE requires an actual temperature. No extrapolation, no invented allowable table and no artificial thermal bending stress. Restrained axial thermal expansion remains separate engineering work. Ten native analytical/negative-control cases added. Fixed support-target event dispatch and actual right-overhang editor. Integrated browser and native validation pending.

Stage 5: separate linear-elastic axial thermal compatibility over explicitly axially-fixed supports, using selected case temperature, source expansion curve or user alpha and effective area. No implicit axial fixity from vertical support type; one or zero axial fixity gives free expansion. Outputs include axial reactions, free expansion, axial stress, combined axial+bending normal stress and optional separate combined limit. No beam-column geometric stiffness, pressure thrust, friction, buckling, code SIF or piping flexibility-network claim. Gravity remains available if thermal inputs are missing. Nine independent analytical tests, actual reducer/move/case/thermal browser test added. Stage 4 exact head 59aff238 passed native 156/156 and existing Chromium. Final integrated tests pending.

Stage 6: final interaction correction — mouse focus plus touch-accessible cancel, selected support chainage field, bidirectional selection highlight, full-geometry axial coverage check. Previous stage exact head ff371501 native 165/165 and Chromium integrated drawing/case proof passed: reducer endpoints in both modes, move/undo/redo, three density-temperature case hand calculations, axial −429.715748 MPa / combined 440.909246 MPa / zero axial force residual. New tests extend actual mouse selection and invalid geometry falsification. Final head CI pending.

## Stage 7 — integrated evidence
Engineering revision `a12305a324d8d67806707f959e7b0847d446ee28`. Native 166/166 job 147541293430. Windows Chromium actual job 147541294043: PASS, D:\\pipe-span-ir\\chromium-profile, 25 original interaction checks; 5/5 original projects and 56/56 numerical comparisons. Actual reducer mouse selection and endpoint updates in both modes; support mouse click, preview, explicit cancel, undo/redo; 3 independent fluid/temperature case calculations; axial elastic stress −429.715748 MPa and combined normal stress 440.909246 MPa with zero axial force residual. Header 97 px; drawing toolbar 33 px desktop, 41 px mobile; all 18 normal controls retained. Earlier pointer test failure on a zero-height SVG support line exposed a small click target; added explicit transparent 24×24 hit area, actual mouse regression then passed. No numerical assertion weakened. Falsifiers passed: wrong geometry ownership; missing/conflicting endpoint source; move history preserves restraint/geometry; missing/negative density; out-of-range source temperature; missing/incomplete thermal geometry; unchanged simply-supported stress under uniform E change; independent case isolation; no project mutation by visual focus. Evidence: https://github.com/reallakshman19/PipeComponentData/actions/runs/48084524145/artifacts/16179166264. Original permanent proof archive checksum unchanged. New evidence is CI artifact, not a replacement certification. General CI at record time: pending. No merge authorized. Report-only commit follows.
