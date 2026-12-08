# Pipe Span FIT and frequency
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | EI T2.2 screening and vertical natural frequencies |
| Source | CRF-4-1 FIT.xlsm blob d7d4c1a773fe1b2e9791f258b2b7a07e95bdc41e; approved FIT-01–06 |
| PR | Pending |
| Branch | feat/pipe-span-fit-frequency |
| Base commit | 24341339dc90fd64ffead6f581d73abe2adb17d2 (PR17 stack) |
| Current HEAD | Stage 1 report |
| PR status | Not opened |
| Current stage | 1 |
| Last completed stage | Workbook and beam source inspection |
| Engineering status | Design recorded |
| Validation status | New tests pending |
| Current blocker | None |
| Exact next action | Implement pure FIT and modal modules |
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
