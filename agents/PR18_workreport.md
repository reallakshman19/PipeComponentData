# Pipe Span FIT and frequency
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | EI T2.2 screening, two independent bending planes, excitation separation and target-LOF flow estimates |
| Source | CRF-4-1 FIT.xlsm blob d7d4c1a773fe1b2e9791f258b2b7a07e95bdc41e; approved FIT-01–08 |
| PR | #18 |
| Branch | feat/pipe-span-fit-frequency |
| Base commit | 24341339dc90fd64ffead6f581d73abe2adb17d2 (PR17 stack) |
| Current HEAD | 2b6a882712d97f5259c96603af04cf5da1b473f1 (validated engineering candidate; report-only update follows) |
| PR status | Draft open, base PR17 branch |
| Current stage | 7 — FIT-09/10 archive and measured performance |
| Last completed stage | 6 — FIT-08 validated |
| Engineering status | FIT-01–08 production implementation validated |
| Validation status | 206/206 native, actual Windows Chromium PASS, 56/56 original numerical comparisons |
| Current blocker | None |
| Exact next action | Run modal scalability measurements, publish permanent benchmark archive and verify exact heads |
### Handover in 60 seconds
PR18 implements corrected CRF FIT, first three vertical and three optional independently restrained lateral bending modes, explicit two-plane advanced basis, excitation separation and standard target-LOF flow estimate. Parent PR17 remains open, three workflows passed. Main d71ae50b unchanged. Candidate 2b6a8827 native 206/206 and Windows browser passed. No merge authorized. No inferred lateral fixity, no invented LOF or margin, no 3D fundamental, forced response or actual safe-flow claim. Remaining: final report-head CI, integrated release sequencing, permanent downloadable evidence update and large-model performance. Highest risk: using a two-plane screen as complete piping dynamics or allowable process envelope. Next action: reconcile final head and review parent/child before authorized merge.
## 1. Mission and Engineering Intent
Traceable operating FIT and case-specific vertical frequencies. No forced-response, buckling, certified code or 3D mode claims. All new engineering inputs explicit/configurable.
## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| FIT equations | P0 | VALIDATED | 4 | Three CRF examples; actual bore and class corrected |
| Modal solve | P0 | VALIDATED | 4 | Six analytical frequencies and variable-section convergence |
| UI and proof | P0 | VALIDATED | 6 | Native 206/206; actual Windows Chromium; existing 56/56 |
| FIT-07 exact parent/child reconciliation | P0 | VALIDATED | 5 | PR17 3/3 workflows, PR18 prior 2/2 jobs; no merge |
| FIT-08 lateral modal response | P0 | VALIDATED | 6 | Four independent lateral hand proofs, guide span and case isolation |
| FIT-08 excitation separation | P0 | VALIDATED | 6 | Actual 4.4 Hz comparison and coverage warnings |
| FIT-08 standard target-LOF flow | P0 | VALIDATED | 6 | Liquid, gas, mixture, governing section and actual browser target |
| Final report-only CI | P1 | IN_PROGRESS | 6 | New report-only push |
| Permanent validation archive and performance | P1 | DEFERRED | 6 | Prior archive retained, latest artifact published |
## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | Defect | P0 | VALIDATED | CRF liquid example wrong class; advanced at 4 Hz | Yes |
| ISS-002 | Defect | P0 | REJECTED | Zero-valued JS placeholder rejected for reuse | Yes |
| RISK-001 | Risk | P0 | VALIDATED | Modal mass and contact ownership | Yes |
| RISK-002 | Risk | P0 | ACCEPTED | Vertical mode mistaken for 3D fundamental | Yes |
| DEC-001 | Decision | P0 | ACCEPTED | Separate pure static/modal/FIT calculations sharing model | Yes |
| DEC-002 | Decision | P0 | ACCEPTED | Stack on PR17, preserve independent geometry | Yes |
| QST-001 | Question | P1 | DEFERRED | Full licensed EI reconciliation | No |
| ISS-003 | Defect | P0 | VALIDATED | Workbook gas ID 124.3838 differs from actual 124.4088; use actual OD−2t | Yes |
| DEBT-001 | Debt | P1 | DEFERRED | 3D mode, axial preload and fluid-coupled dynamics | No |
| IMP-001 | Improvement | P2 | DEFERRED | New permanent proof download archive and large-model performance measurements | No |
| RISK-003 | Risk | P0 | VALIDATED | Missing lateral support must not borrow vertical fixity; free mechanism no fictitious mode | Yes |
| RISK-004 | Risk | P0 | VALIDATED | Partial sampled flow coverage cannot become complete limit | Yes |
| DEC-003 | Decision | P0 | VALIDATED | Invert standard FIT only; advanced applicability depends on standard LOF | Yes |
| DEC-004 | Decision | P0 | VALIDATED | Excitation margin is explicit, relative to natural frequency; compare extracted modes only | Yes |

Stage 2: PR18 opened as stack on PR17, no merge. Corrected workbook standard classification, advanced range inclusive 1–3 Hz; vertical calculated mode must be explicitly selected for advanced screening. Mass derives from net distributed gravity and component point masses, not arbitrary forces. Reuses beam stiffness in SI consistent mass problem, scaled banded Cholesky, inverse iteration with mass orthogonalization and residual. Source workbook trace, local sampled taper results, project and reports, case frequencies, five mode tabs, sixth KPI. Extended existing CI branch trigger and tests. Known limitations: active-contact vertical plane only; nominal wall FIT; no licensed-standard certification or 3D fundamental; direct velocity is local declared velocity; taper extrema sampled; no pressure/thermal geometric stiffness. No numerical assertions removed. Independent analytical references and actual browser checks pending.

Stage 3: first exact candidate 5bd23979 native 188/189. All six logged analytic frequency benchmarks, corrected liquid and multiphase FIT, integration and negative controls passed. Gas reference mismatch traced to workbook C12=124.3838 mm vs E10−2E11=124.4088 mm. Correct independent oracle uses actual OD−2t; retains exact cached Fv and records original LOF. ISS-003 workbook independently tabulated bore conflicts with nominal dimensions: corrected via actual pipe bore, not by relaxing numerical tolerance. Browser status pending. 

## Stage 4 — integrated validation evidence
Exact candidate 6719b10cb0670ed23bb4f7ce9a92cb8e8b0e5ae6: workflow 48094791725, native job 147577851915 PASS (189/189), Windows Chromium job 147577851437 PASS (D:\\pipe-span-ir\\chromium-profile). Three FIT source examples: corrected gas 0.06107062041080437, corrected liquid 1.0573436266475242, multiphase 0.0789614406303195. Six analytical mode benchmarks passed (simple, cantilever, fixed-fixed, continuous, central mass, spring) with max relative error <0.000004. Variable section convergence and Rayleigh bound passed. Browser reference 12.221024823990412 Hz, actual 12.22102731449728 Hz; 3 modes; doubling velocity increases LOF 0.7641203782840236 to 3.0564815131360943; missing gas viscosity, case isolation and report checked. Original 25 interaction checks, 5 projects and 56 numeric comparisons passed; geometry persistence 5 scenarios retained. Critical falsifiers: missing gas/phase properties, invalid OD/advanced eligibility, missing dynamic mass/restraints. General: span/E scaling, original gravity unchanged, case isolation. Source trace to CRF workbook blob and exact case data. Evidence: https://github.com/reallakshman19/PipeComponentData/actions/runs/48094791725/artifacts/16183182179. Existing validation ZIP not replaced. Full licensed EI edition/errata reconciliation remains outside this verified scope. No merge authorized; stacked on PR17. Report-only revision follows.

Stage 5: FIT-07 exact reconciliation: PR17 24341339, workflows 48089985349/48089985200/48089985288 success; PR18 80c10172 run 48095271627 native 189/189 and Windows proof success; Main d71ae50b unchanged. FIT-08 adds explicit lateral translation FREE/RIGID/SPRING and rotation conditions at existing support identities, reuse common EI/mass assembly; no assumption of vertical-to-lateral restraint. Lower of two uncoupled bending planes only when both resolved; explicit basis for advanced FIT. Excitation frequencies and margin entered by user, nearest among extracted modes, no response claims. Inversion of standard LOF only at fixed process properties; governing sampled flow estimate, partial coverage flagged. UI/report/case integration. No merge. Tests follow.

Stage 5 continued: 17 new native cases and actual Chromium exercise added (two-plane analytic supports, spring SI units, guide-span classification, explicit advanced eligibility, missing/mechanism controls, excitation proximity and coverage, liquid/gas/multiphase inverse flow, local section limits, partial coverage, static invariance, project/report/case isolation). Existing CI tests retained. Validation pending.

## Stage 6 — FIT-08 integrated proof
Exact candidate 2b6a882712d97f5259c96603af04cf5da1b473f1; PipeTools CI 48098165993, native job 147589875639 (206/206), Windows Chromium job 147589876240 PASS. 17 new native cases. Lateral pinned hand/actual 12.221024823990412/12.22102731449728 Hz, cantilever 4.353701337120149/4.353701449711521 Hz, fixed-fixed 27.70369163173365/27.70372064022561 Hz, springs 0.034172683032903634/0.03417257499421781 Hz. Vertical mode unchanged. 4.4 Hz excitation lateral separation hand/actual 1.063432222258886/1.0634296086505133 %. Liquid standard target .3 hand/actual velocity 3.7343295636516003 m/s, mass flow 342097.60614600056/342097.6061460005 kg/h; re-entry gives LOF .3. Actual browser verified missing lateral restraint, spring input, case isolation, JSON export and three modes per plane. 25 prior interaction checks, five geometry recovery scenarios, five hand projects/56 numeric comparisons retained. Compact header 97 px at 1920/1500/1280, toolbar 33 px. Critical falsifiers passed: missing/zero lateral spring, free lateral mechanism, ineligible advanced basis, invalid excitations, missing LOF target/phase, partial flow coverage. General falsifiers passed: static result and mode invariance, lateral support identity on Move, project roundtrip/case isolation. Evidence https://github.com/reallakshman19/PipeComponentData/actions/runs/48098165993/artifacts/16185205590. Both plane model remains uncoupled straight-pipe; no axial/torsional/prestress response, actual safe process limit, forced response or certified standard claim. No default target. Prior permanent validation archive unchanged. PR17 and PR18 remain unmerged. Report-only update follows.

Stage 7: Main advanced to b62660275379df8610cbaad8f9bcd01942535b44 (65 paths). Compare against original base found zero overlap with 38 stack paths. Preserve exact Main blobs on both draft branches via two-parent commits; PR17 now 1e84e223b5a44a9c3f3eb0a0cb4b21cb1cf4f3e8. No merge into Main. Prior PR18 exact head b8ccdecc passed run 48098616187, 206 native and Windows. FIT-09/10 will retain historical proof, add actual validated numerical evidence and measure 100/500/1000 modal elements. No arbitrary performance threshold or new release gate.

ISS-004 (P0): actual Linux scale run 48100829475, 100 elements 20.392 ms median and 3 modes, 500 elements 318.738 ms and 1000 elements 606.025 ms both UNDEFINED. Direct assembled residual suffers fine-mesh cancellation; original failure preserved. Correct convergence via inverse-operator mass norm and independent element deformation energy, continue publishing direct residual; no arbitrary tolerance increase on direct residual. Verify independent exact frequency, mass and inverse/energy agreement at each resolution. Linear section ownership scan, reduced temporary allocations. Six new falsification cases. Retest pending.

ISS-004 continuation: candidate cb914076 native 206/212, all three fine-mesh benchmarks recovered but six older tests regressed from incomplete deflated mode convergence. Root cause: lower eigenvector approximation amplified by inverse eigenvalue separation. Tight projected residual 1e-12 in mass-deflated subspace, while retaining full inverse residual acceptance 1e-7 and energy consistency 1e-5; direct residual is still reported. Direct execution of fetched production module with this correction recovered all 3 modes for cantilever, point mass, springs, variable section and 100/500/1000 sections. Complete native/Windows retest pending. No test removed or numerical oracle weakened.

Stage 7 correction: 68f64dc native 212/212; actual Linux performance 100=12.136 ms, 500=59.103 ms, both 3 modes; actual 200 mm pipe at 1000 still UNDEFINED (197.271 ms), despite abstract EI=5.6e6 and m=72 refinement test passing. Added two residual-correction passes using stable element-local internal forces and same band factor; direct execution actual 1000 gives 12.221024823991248, 48.88409929601448, 109.98922341651632 Hz and element-energy/inverse consistency ~1e-15. Retain direct residual and previous acceptance tolerances. Added exact physical fixture as seventh new test, not just abstract stiffness. Final CI and archive pending.
