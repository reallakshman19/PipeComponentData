# Pipe Span — persistent geometry during incomplete calculations
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Preserve editable declared geometry independently of numerical solution |
| Source task | User screenshot: CUSTOM density blank hides SVG; PS-R07–R08 |
| PR number | #17 |
| Branch | fix/pipe-span-persistent-geometry |
| Base commit | d71ae50becf6a83f0ff45f1c6c063732af60ffb9 |
| Current HEAD | 1047b323fa705a12c8d25cec3c204937364d135d (validated candidate; report-only update follows) |
| PR status | Draft open |
| Current stage | 3 — engineering validation complete |
| Last completed stage | 2 — implementation and PR publication |
| Engineering status | Geometry persistence and recovery validated |
| Validation status | 174/174 native, 25/25 prior browser checks, 5/5 new recovery scenarios, 56/56 hand comparisons |
| Current blocker | None |
| Exact next action | Reconcile final report-only head CI; review before authorized merge |
### Handover in 60 seconds
PR17 draft implements separate declared geometry and numerical results. Engineering candidate a4a98f6e and report-only candidate 1047b323 passed native and actual Windows Chromium. Five invalid-input scenarios keep SVG, remove numerical curves, and recover the same bending moment exactly. Save/export and support movement remain available. Do not assume missing chainage is drawable to scale or unknown loads are zero. General CI and final report-only workflow reconciliation remain; no merge authorized.
## 1. Mission and Engineering Intent
Keep editing and SVG export available without a numerical solution. Reuse exact catalogue resolution and section ownership; no fake defaults, no stale results, no new restrictions. Non-goals: modify solver equations, infer missing geometry, change thermal mechanics or unrelated modules.
## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| PS-R07 geometry ownership | P0 | VALIDATED | 3 | 7f5f0742, a4a98f6e |
| PS-R08 numerical and browser recovery | P0 | VALIDATED | 3 | Native 174/174; browser recovery 5/5 |
## 3. Engineering Item Register
| ID | Type | Severity/Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | Defect | P0 | VALIDATED | Missing density hides complete SVG | Yes |
| ISS-002 | Defect | P0 | VALIDATED | Geometry and load calculation coupled in variable section builder | Yes |
| RISK-001 | Risk | P0 | VALIDATED | Unknown loads/reactions incorrectly rendered as zero or stale | Yes |
| RISK-002 | Risk | P0 | VALIDATED | Invalid or ambiguous geometry represented as valid | Yes |
| DEC-001 | Decision | P0 | ACCEPTED | Separate drawing data from solver section/load data; omit numerical curves if unsolved | Yes |
Stage 1: inspected continuousModel, variableSections, calculate, engineeringBasis, physical SVG, geometry SVG, drawing interaction, export/report and regression contracts at exact Main.

Stage 2: opened PR17 and renamed report. Shared section input and exact catalogue resolver; separate display-only geometry and loads, never supplied to solver. Invalid wall retains valid OD, invalid source/overlap marks unknown geometry, invalid total length produces unscaled warning SVG rather than invented geometry. Known point loads persist; unknown point locations marked, replacement gross mass distinguished from unknown net gravity. Geometry-only support operations, export and reports retained. Five recovery scenarios (density, temperature, wall, support sequence, length), eight native tests. Original numerical assertions retained; old browser assertions requiring SVG absence changed to require absence of numerical curves and explicit geometry state. No merge authorized.

## Stage 3 — validation evidence
Exact candidate 1047b323fa705a12c8d25cec3c204937364d135d; only report differs from engineering commit a4a98f6e. Native job 147559125963: 174/174. Windows Chromium job 147559126330: PASS, D:\\pipe-span-ir\\chromium-profile, 25/25 existing interactions, 56/56 hand comparisons. PERSISTENT_GEOMETRY_PROOF: five scenarios (blank density, unsupported temperature, invalid wall, invalid supports, invalid length), SVG export, Move/Undo, both modes, zero stale series. Original and recovered maximum moment exactly 3023346.2477013282 N mm. Five critical falsifiers and three general falsifiers passed in native suite. Source Expansion and PipeTools CI passed; general CI was still running. Evidence: https://github.com/reallakshman19/PipeComponentData/actions/runs/48089552384/artifacts/16178964250. Scope decision: invalid total chainage has unscaled warning SVG, rather than invented pipe length. Unknown load is not represented as zero. No new save/export restrictions. No merge performed.
