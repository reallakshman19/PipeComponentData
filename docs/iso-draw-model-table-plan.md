# 3D Iso Draw model and inputs table

## Layout

Add **Table** to the canvas toolbar. On desktop it opens a resizable pane beside the live canvas, with a full-width option for dense review. The pane owns its grid scroll and the workbench stays within the viewport. On phones, **Canvas** and **Table** switch between full-width views, retaining selection, table filters and position. A row edit opens one compact form above the software keyboard with Apply and Cancel visible.

```text
┌─ 3D Iso Draw ────────────────────┬─ Model and inputs ────────────────┐
│ Edit   Select   Extend   Support │ Pieces  Nodes  Restraints        │
│                                  │ Geometry  Process  Wall & loads  │
│                 ● N15            │ Find ID…      Line ▾   Type ▾    │
│                ╱                 │ Piece │ From │ To │ Type │ L mm │
│    ●─────── S10                  │ S10   │ N14  │ N15│ Pipe │ 1200 │
│                                  │ OD   Wall   Material   Sch / CL  │
│ Edit length · S10                │           1 selected · Show on 3D│
└──────────────────────────────────┴───────────────────────────────────┘
```

Keep the piece or node ID and column headings pinned. Show counts for the filtered view. For pieces, show the editable sketch segment ID and, when present, source piece ID as a secondary label. A single physical tee may project to multiple editor segments. Display that relationship explicitly so source fields shared by its branches are edited together only after preview.

## Table columns and edit behavior

| View | Display and edits |
|---|---|
| Pieces / Geometry | Piece, line, From, To and type. Editable straight length with the same fixed end and movement preview as the HUD. Valve and flange installed length and mass use the existing hardware editor. Elbow length is derived, with radius edited through its geometry command. Tee, reducer and olet size changes use the fitting or catalogue action. |
| Pieces / Section | OD, nominal wall, schedule, material, rating, outlet and branch sizes where applicable. Show section and material source. Only catalogue-managed changes go through the catalogue assignment command. |
| Pieces / Process | Operating and installation temperature, internal and external pressure, fluid density, service, and pressure axial basis. Operating Case 1 uses existing inputs. Additional imported temperature and pressure cases stay visible as source data until the app has a typed case editor and verified export support. |
| Pieces / Wall & loads | Corrosion allowance, mill tolerance, allowable stress, quality factor, weld factor, coefficient Y, insulation thickness and density, material density and component mass. Show effective wall as a computed value. |
| Nodes | Node ID, source name, X/Y/Z in the selected drawing basis, connected pieces and restraint summary. Coordinate edits use the same move preview and geometry guards as the canvas. IDs and connectivity are labels. Use route commands for rewiring. |
| Restraints | Node, kind, certain host, frame, direction, one-way/two-way, gap by supported side, stiffness, friction and source status. **Edit restraint** opens the shared restraint HUD or inspector. Imported unresolved rows retain their IDs and issue messages. |

## Implementation order

1. **Project the existing model into rows.** Use stable node and segment IDs as keys. Drive the table, HUD and canvas from the same selection. Canvas clicks select the matching row and scroll it into view. Row clicks highlight the canvas piece and update its inspector. Use **Show on 3D** to centre the camera explicitly. Use the active view axis transform for node coordinates and restraint labels.
2. **Wire one row transaction at a time.** Validate edits through the existing process, resize, move, section, hardware and support commands. Keep draft text local until the user applies it. Preview geometry edits. A successful Apply creates one undo entry and invalidates the isolated solve once. Escape cancels. Tab moves between cells. A stale row draft must never override an accepted canvas edit, Undo, or a replacement import.
3. **Complete engineering inputs before bulk edit.** Show units in headers or field labels. Reuse temperature and pressure conversions at the UI boundary. Keep blank as unset and preserve numeric zero. Validate effective wall from the final row's nominal wall, corrosion and mill tolerance together. Disable Apply for invalid, read-only or unresolved fields and explain what needs correction. Never cascade implicitly.
4. **Qualify import and export per field.** Trace each editable field through the shared model and the real UXML export path. Use a typed value where the exchange supports it and keep unmodelled inputs in source records. Verify that a single-cell change reaches the intended physical component. Add support for editing additional operating cases only after both the reader and writer can represent them and their units.
5. **Add explicit multi-row edits.** Show selected piece IDs, old/new values and a target count. Apply only where all selected rows are compatible. Make the entire operation one undo entry. Keep bulk topology changes out of the initial table release.

## Integration points

- Mount the pane from `renderIso3dMain`. Dispatch row selection through `selectIsoCanvasTarget` with the same node or segment ID the canvas provides. Scroll only the grid to the updated selection.
- Start geometry edits through the existing gesture draft and `isoGestureGeometryPlan`. Commit a successful plan through `commitIsoRouteCommand`. Open the existing fitting and restraint editors for fields that need their full preview.
- Reuse `applySegmentProcessProperties` for the first process editor. Use `tOperate`, `tInstall`, `internalMPa`, `externalMPa`, `axialBasis`, `fluidDensityKgM3`, `insulationMm`, `insulationDensityKgM3`, `corrosionMm`, `millTolerance`, `allowableMPa`, `qualityFactor`, `weldStrengthFactor`, and `coefficientY`. Validate a prospective row using its merged values before submitting the touched fields with cascade disabled.
- Verify edited source records through `collectSourcePropertyEdits` and the same `buildIsoExchange` entry point used by File and Check. Use drawing-axis helpers for presentation and preserve canonical stored coordinates at the exchange boundary.

## Acceptance

- Use WT01 and a Pipe Rack import. Select the same pipe in each direction between table and canvas. Repeat after sorting, filtering, resize, Undo and reimport.
- Edit one WT01 pipe temperature, pressure and corrosion allowance. Confirm the Process pane and canvas overlay, stale solve status, exactly one Undo, and a reopened UXML with the intended values and unchanged neighbouring records.
- Test zero and unset independently. Reject negative corrosion, wall at least half the OD, inadequate remaining wall, a loop-closing node move, unsupported fitting length edits and a draft whose target changed.
- Verify click and keyboard navigation on desktop. At 390×844, test taps, editing with the software keyboard, cancel and apply, and selection after switching back to Canvas.
- Validate UXML axes and restraint schema from WT01 and newly drawn models with both drawing vertical settings. Verify that source axes and plant north provenance never rotate already-stored coordinates.
