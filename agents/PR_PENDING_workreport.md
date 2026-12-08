# Pipe Span single-row drawing toolbar
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Recover drawing height with one compact toolbar row |
| Source task | User screenshot: make drawing controls single row |
| PR | Pending |
| Branch | fix/pipe-span-single-row-drawing |
| Base commit | 59c6e57baf415574d351fb21525ddd22d5e92d8f |
| Current HEAD | Stage 1 |
| PR status | Not opened |
| Current stage | 1 |
| Last completed stage | Source inspection |
| Engineering status | Layout intent recorded |
| Validation status | PR14 baseline 141 native, 25 browser, 56 numerical comparisons |
| Current blocker | None |
| Exact next action | Combine drawing title, controls, diagrams, readout and export in one non-wrapping strip |
### Handover in 60 seconds
Main includes the compact two-row header. Drawing toolbar still has multiple rows. Preserve existing handlers/IDs, engineering SVG and inspector output; use compact controls and localized horizontal scrolling when width is insufficient. No solver changes.
## 1. Mission and Engineering Intent
Maximize usable drawing area, keep station/support edits and numerical readout accessible. Preserve errors, keyboard navigation, SVG export and mobile touch behavior. No numerical or other module changes.
## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Single-row drawing toolbar | P0 | ACCEPTED | 1 | Screenshot |
| Browser layout and numerical regression | P0 | NOT_STARTED | 1 | Existing Windows runner |
## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | Defect | P0 | ACCEPTED | Drawing controls occupy multiple rows | Yes |
| RISK-001 | Risk | P0 | INVESTIGATING | Narrow pane hides controls or creates page overflow | Yes |
| RISK-002 | Risk | P0 | INVESTIGATING | Station/support edits or export regress | Yes |
| DEC-001 | Decision | P0 | ACCEPTED | Compact horizontal strip with local scrolling; no control removal | Yes |
Stage 1 inspected drawingTools.js, continuousView.js, workstationLayout.js, CSS and browser tests on Main.
