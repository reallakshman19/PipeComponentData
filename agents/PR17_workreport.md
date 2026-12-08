# Pipe Span — persistent geometry during incomplete calculations
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Preserve editable declared geometry independently of numerical solution |
| Source task | User screenshot: CUSTOM density blank hides SVG; PS-R07–R08 |
| PR number | #17 |
| Branch | fix/pipe-span-persistent-geometry |
| Base commit | d71ae50becf6a83f0ff45f1c6c063732af60ffb9 |
| Current HEAD | a4a98f6e588d5d1e5182bf576ca757778d4f46fd (implementation; report update follows) |
| PR status | Draft open |
| Current stage | 2 — implementation published |
| Last completed stage | 1 — source inspection |
| Engineering status | Independent declared geometry, undefined load labels, persistent SVG/export implemented |
| Validation status | PR16 baseline 166 native, 25 browser checks, 56 numeric comparisons |
| Current blocker | None |
| Exact next action | Reconcile native and actual Chromium recovery checks |
### Handover in 60 seconds
PR16 merged. buildPhysicalPlot returns null on undefined solve, while buildVariableSections rejects missing base engineering, even with valid nominal geometry. Preserve nominal section/endpoint source and chainages independently; do not fabricate E, density, force, reaction or curve. Keep controls/export and warning. Invalid total chainage cannot be drawn to scale; show explicit geometry status. Highest risk: accidentally publishing display-only data as engineering results. Test incomplete density, temperature, restraints, wall and source; prove exact recovery.
## 1. Mission and Engineering Intent
Keep editing and SVG export available without a numerical solution. Reuse exact catalogue resolution and section ownership; no fake defaults, no stale results, no new restrictions. Non-goals: modify solver equations, infer missing geometry, change thermal mechanics or unrelated modules.
## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| PS-R07 geometry ownership | P0 | IMPLEMENTED | 2 | 7f5f0742, a4a98f6e |
| PS-R08 numerical and browser recovery | P0 | IN_PROGRESS | 2 | Eight native tests and five browser scenarios added |
## 3. Engineering Item Register
| ID | Type | Severity/Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | Defect | P0 | ACCEPTED | Missing density hides complete SVG | Yes |
| ISS-002 | Defect | P0 | ACCEPTED | Geometry and load calculation coupled in variable section builder | Yes |
| RISK-001 | Risk | P0 | INVESTIGATING | Unknown loads/reactions incorrectly rendered as zero or stale | Yes |
| RISK-002 | Risk | P0 | INVESTIGATING | Invalid or ambiguous geometry represented as valid | Yes |
| DEC-001 | Decision | P0 | ACCEPTED | Separate drawing data from solver section/load data; omit numerical curves if unsolved | Yes |
Stage 1: inspected continuousModel, variableSections, calculate, engineeringBasis, physical SVG, geometry SVG, drawing interaction, export/report and regression contracts at exact Main.

Stage 2: opened PR17 and renamed report. Shared section input and exact catalogue resolver; separate display-only geometry and loads, never supplied to solver. Invalid wall retains valid OD, invalid source/overlap marks unknown geometry, invalid total length produces unscaled warning SVG rather than invented geometry. Known point loads persist; unknown point locations marked, replacement gross mass distinguished from unknown net gravity. Geometry-only support operations, export and reports retained. Five recovery scenarios (density, temperature, wall, support sequence, length), eight native tests. Original numerical assertions retained; old browser assertions requiring SVG absence changed to require absence of numerical curves and explicit geometry state. No merge authorized.
