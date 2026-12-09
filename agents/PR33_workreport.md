# SVG-R01 native BW drawing recovery

## 0. PR Mission Control
Mission: restore native fitting drawings shown missing by Owner. Source: screenshot RETURN_180_LR NPS 1/2 SCH10. Branch fix/pipespec-bw-native-drawings; base 36e210ae2e9f8c34a3a8c87e2edfc77e6d41af2e. PR #33 draft; Stage 3 implemented. Next: original DXF conversion and source slot integration. Validation pending.

## Handover in 60 seconds
Main has 1,781 missing fitting mappings. First batch 1,093 BW curves and stub ends. Original CAD ftbw3 (LR return), ftbw4 (SR elbow), ftbw5 (SR return), ftbw11 (stub end) inspected; FTBW3/3A and FTBW2A/11 reference headers confirm physical roles. Source lines and verified dimension scaffolds only, NTS; no fabricated wall/radius. Distinct short/long source length facts. Remaining 688 fitting records and 394 other native mappings separate. DB health misleading family-level flag, inspector overlap and false valve type labels to correct. Real Chromium CI required. No merge instruction.

## 1. Engineering intent
Use original CAD profiles, strict source-field bindings, source-backed dimensions and actual per-family coverage. Preserve raw values and IDs. No generic substitute, no runtime gates, no mocks.

## 2. Mission status
| Work | Priority | Status | Evidence |
|---|---|---|---|
| Source DXF audit | P0 | VALIDATED | original CAD and CSV headers inspected |
| 5 BW subtype routing | P0 | IN_PROGRESS | 1,093 rows |
| UI reporting and wrapping | P1 | IN_PROGRESS | screenshot |
| Native browser tests | P0 | NOT_STARTED | CI pending |

## 3. Engineering item register
ISS-001 missing native routing; ISS-002 unknown fallback route label; ISS-003 misleading family SVG count; ISS-004 inspector and health popup overlap; ISS-005 non-valve valveType display; DEC-001 NTS source drawings with strict source bindings; RISK-001 remaining 1,082 native unmapped records after first batch, not claim full closure.

## Stage 2/3 — source integration
Original DXFs ftbw3, ftbw4, ftbw5, ftbw11; exact source blob references in manifest. Five new native routes for 1,093 rows; 16 source slot bindings, strict semantic fields, NTS. Unsupported fields remain in DB panel. New coverage counter derived from runtime catalog mapping. CSS wrapping and non-valve label corrected. Updated existing tests; actual Node/Chromium CI pending. Remaining 688 fitting + 394 other missing native rows.

Stage 3 follow-up: 1,093 exact routes verified directly in V8 with real source rows, zero mismatches and zero incompatible threaded routes; initial workspace test still contained two explicit no-native-symbol expectations for curves/stub ends. Replaced only those expected-null assertions with exact original source codes, preserving all source field assertions. Added actual selected Return10.csv NPS 1/2 witness and deterministic regeneration regression. Current-head CI pending.

Stage 3 CI correction: exact candidate 6d94b51 Windows job 148388424201 completed 86/89 source tests; three failures all stale expectations (two explicit null mappings and hardcoded 43 symbols). Actual packaged Chromium matrix 288/288, zero collisions/clipping/hidden bodies, no unrepresented symbols, 688 fitting and 394 other native gaps. Correct third assertion to compare exact represented source code set, enforce all five new route counts and per-family coverage generated index. Add independent source geometry scanner for all five profiles; previous direct generation was byte-identical for 5/5 assets and slot documents. Native source dimensions direct witness Return10.csv row 5: 21.43125 OD, 48 flat-to-back, 38 C-E, 76 total, 0.22 kg; stub NPS1/2 SCH5S lengths 51/76 mm. Exact final CI pending. No new runtime gates.

## SVG-R02/R03 — remaining fittings
Prior exact head 626c036: six workflow runs successful, Windows 91/91 and 288/288 real browser cases. Source audit of eight originals: Fswa1/2 alternative swage sheets, Fswa3 nipple options, Ftsc9–13 named threaded components. 688 additional routes; 592 reference-only rows (508 swages + 60 nipples + 24 flush bushings). Do not infer construction, selected length, internal/external thread roles or mating NPS. Four threaded sources support 11 strict bindings; original plan-view circles retained. All fitting records now have a drawing route in candidate, with reference distinction. Actual source matrix and CI pending; 394 non-fitting gaps remain. Current scope remains existing PR33, no merge. Independent review recommended because aggregate additions exceed 2,000 lines, including generated SVGs.

## SVG-R04A/R04B — browser and non-fitting source reconciliation
Exact head 2bd9e70: 5/6 workflow runs, 94/94 source tests, Chromium matrix 324/330, no collisions, clipping or hidden bodies. Six failures all FswaReference small OD provenance: leaf lacks sourceRowNumber but canonical row supplies it. Test now checks actual source path, resolved row and rounded value, requires DB tag for reference-only rows. No production source facts changed. Original SearchFile.csv explicitly identifies Blnu2 paddle blank/spacer, Vlbw3 BW ball, Wbol3 latrolet, Ftbw9/10 concentric/eccentric. Integrated 354 further reference-only rows in five routes from five unique DXFs: 110 blank +110 spacer +106 ball +22 latrolet +6 unknown reducer. Shared sheet and unselected alternatives clearly described; no invented bore, facing, construction, actuator, or diameter. 38 PSV rows lack original matching DXF (Vlfl9 is control valve); 2 project supports have no original DXF and existing schematic fallback is not counted as native. Remaining 40 native gaps explicit. Generated coverage 12,982/13,022 incl 946 reference-only. Added exact route census and non-borrowing controls, actual browser selection checks. No merge. Exact-head CI pending. Independent IR awaits explicit Owner approval.
