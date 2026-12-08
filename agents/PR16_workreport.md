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
