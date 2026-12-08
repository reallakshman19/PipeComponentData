# Pipe Span FIT and frequency
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | EI T2.2 screening and vertical natural frequencies |
| Source | CRF-4-1 FIT.xlsm blob d7d4c1a773fe1b2e9791f258b2b7a07e95bdc41e; approved FIT-01–06 |
| PR | #18 |
| Branch | feat/pipe-span-fit-frequency |
| Base commit | 24341339dc90fd64ffead6f581d73abe2adb17d2 (PR17 stack) |
| Current HEAD | a4456d02; test and report commit follows |
| PR status | Draft open, base PR17 branch |
| Current stage | 2 — integrated implementation |
| Last completed stage | Workbook and beam source inspection |
| Engineering status | FIT, frequency and integrated UI/reports implemented |
| Validation status | 15 native tests and actual browser proof added; results pending |
| Current blocker | None |
| Exact next action | Reconcile exact candidate native and Windows Chromium logs |
### Handover in 60 seconds
CRF worksheet actual formulas extracted. Existing JS zero placeholder rejected. Workbook liquid example wrong Fv branch and invalid advanced 4 Hz. Use exact class equations and known applicable frequency. Modal solver uses same EI, section weight, component replacement, active contact; no arbitrary point force to mass. Vertical modes not 3D fundamental. Preserve PR17 geometry and save/export.
## 1. Mission and Engineering Intent
Traceable operating FIT and case-specific vertical frequencies. No forced-response, buckling, certified code or 3D mode claims. All new engineering inputs explicit/configurable.
## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| FIT equations | P0 | ACCEPTED | 1 | XLSM cell formulas |
| Modal solve | P0 | ACCEPTED | 1 | physicalBeam.js |
| UI and proof | P0 | NOT_STARTED | 1 | Existing CI |
## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | Defect | P0 | ACCEPTED | CRF liquid example wrong class; advanced at 4 Hz | Yes |
| ISS-002 | Defect | P0 | REJECTED | Zero-valued JS placeholder rejected for reuse | Yes |
| RISK-001 | Risk | P0 | INVESTIGATING | Modal mass and contact ownership | Yes |
| RISK-002 | Risk | P0 | INVESTIGATING | Vertical mode mistaken for 3D fundamental | Yes |
| DEC-001 | Decision | P0 | ACCEPTED | Separate pure static/modal/FIT calculations sharing model | Yes |
| DEC-002 | Decision | P0 | ACCEPTED | Stack on PR17, preserve independent geometry | Yes |
| QST-001 | Question | P1 | DEFERRED | Full licensed EI reconciliation | No |

Stage 2: PR18 opened as stack on PR17, no merge. Corrected workbook standard classification, advanced range inclusive 1–3 Hz; vertical calculated mode must be explicitly selected for advanced screening. Mass derives from net distributed gravity and component point masses, not arbitrary forces. Reuses beam stiffness in SI consistent mass problem, scaled banded Cholesky, inverse iteration with mass orthogonalization and residual. Source workbook trace, local sampled taper results, project and reports, case frequencies, five mode tabs, sixth KPI. Extended existing CI branch trigger and tests. Known limitations: active-contact vertical plane only; nominal wall FIT; no licensed-standard certification or 3D fundamental; direct velocity is local declared velocity; taper extrema sampled; no pressure/thermal geometric stiffness. No numerical assertions removed. Independent analytical references and actual browser checks pending.

Stage 3: first exact candidate 5bd23979 native 188/189. All six logged analytic frequency benchmarks, corrected liquid and multiphase FIT, integration and negative controls passed. Gas reference mismatch traced to workbook C12=124.3838 mm vs E10−2E11=124.4088 mm. Correct independent oracle uses actual OD−2t; retains exact cached Fv and records original LOF. ISS-003 workbook independently tabulated bore conflicts with nominal dimensions: corrected via actual pipe bore, not by relaxing numerical tolerance. Browser status pending. 
