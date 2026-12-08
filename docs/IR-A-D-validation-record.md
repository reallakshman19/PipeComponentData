# IR-A–D corrective implementation — numerical validation record

Date: 2026-12-08  
Original Main: d8b1e1a55c3105e5cce4d67b020c247b55fc4c0e  
Executed production source: 56b848e583c89b6e2d6abf77fb46e3312d6bc042

Method: the committed JavaScript sources and their dependencies were fetched from GitHub and executed in a V8 JavaScript harness after replacing ES module import/export declarations with explicit dependency bindings. The calculations themselves were not rewritten in the harness. Independent reference expressions and the original review counterexamples were used. This is not a Node test-run or browser-execution claim. The repository tests in tests/ir-engineering-corrections.test.mjs are available for ordinary CI execution.

## Level 1 — UI / transfer calculation path

| Case | Reference | Actual | Result |
|---|---|---|---|
| Convert 100 lb/ft to kg/m | 148.816394357 | 148.816394357 | Pass |
| Transfer NPS 8 OD 219.1 mm, wall 8.5 mm, Sch 40 to span and bundle | 8.5 / 8.5 mm | 8.5 / 8.5 mm | Pass |
| Bundle unit round trip, 99.12345678 m | 99.12345678 m | error -1.4210854715202004e-14 m | Pass |
| Loop governing stress, NPS 8 transferred geometry, 104.4 C / 21.1 C, S/G/H/W 99.06/24.384/7.62/4.572 m, allowable 186.2 MPa | max(abs(A),abs(B)) | A 47.148838233 MPa, B 25.294744278 MPa, governing 47.148838233 MPa, utilization 0.253216102 | Pass |

UI source changes include editable support type, rotational restraint, gap, settlement, spring stiffness, span EI multiplier and concentrated load table, as well as warnings for missing network results and partial DB requests. Browser interactions, mobile layout and D:\ Windows Chromium testing are not executed.

## Level 2 — DB

| Case | Reference | Actual | Result |
|---|---|---|---|
| NPS 12 STD/Sch 40 distinct wall dimensions | 9.53 / 10.31 mm | 9.53 / 10.31 mm | Pass |
| NPS 22 Sch 80S source ID 559 mm, OD 559 mm, wall 12.7 mm | preserve 559; derive 533.6 mm | source 559, derived 533.6, warning present | Pass |

Raw normalized source values remain unchanged. The derived nominal mass screening uses stated density 7850 kg/m3 and stated tolerances, not a claim of standards conformity. Full source reconciliation across all component families and material standards is outstanding.

## Level 3 — technical

| Case | Reference | Actual | Result |
|---|---|---|---|
| NPS 2 Sch 40 water/insulation span; two equal spans pinned ends | 5.418 m governing, 5.723 m deflection limit; fixed stress span 6.636 m | 5.418, 5.723, 6.636 m | Pass |
| Two 10 m spans, 1000 N at x=2 m, constant EI, bilateral | 752, 296, -48 N | 752, 296, -48 N | Pass |
| 1000 N at final support of 10 m beam | 0, 1000 N | 0, 1000 N | Pass |
| 10 m UDL 1 N/mm, EI 2e12 N mm2 | 5000 N each, -65.104166667 mm, 12.5e6 N mm | exact within floating point | Pass |
| Two 10 m spans, EI 2e12 / 1e12, 1000 N at x=2 m | 768,264,-32 N | 768.0000000000005,263.99999999999983,-31.999999999999968 N | Pass |
| 12 m + 2 m + 8 m overhang, EI 1e12, UDL 1 N/mm | 4714.285714,0,17285.714286 N; S2 lifted | 4714.285714285714,0,17285.714285714294 N; uplift 17.7142857143 mm | Pass |
| 10 m beam with springs 1000/2000 N/mm, B settlement -2 mm, 1000 N at midpoint | 500/500 N; displacement -0.5/-2.25 mm | 499.9999999999998/500 N; -0.5/-2.25 mm | Pass |
| 2 m cantilever, EI 2e12, 1000 N tip | 1000 N, 2e6 N mm, -1.333333333 mm | 1000, 2000000.0000000005, -1.3333333333333335 | Pass |
| 10 m beam, 1000 N midpoint, EI 1e12, intermediate gap 100 mm | 500/0/500 N; -20.833333333 mm, open gap | 499.99999999999943/0/499.99999999999955 N, -20.833333333333318 mm | Pass |
| Operating and installation temperature equal | 0 expansion, force and stress | 0 force and governing stress | Pass |
| Hot/reference force ratio | hot/reference modulus ratio | 0.9728921993039302 vs 0.9728921993039301 | Pass |

Summary: 17 distinct direct calculation checks passed (8 beam cases and 9 span/DB/bundle checks). Extra actual state-hydration and unit-round-trip checks also passed. For the six physical beam cases the observed maximum absolute force residual was 7.276e-12 N; maximum absolute moment residual 1.1921e-7 N mm. These are numerical equilibrium residuals, not evidence of general piping code compliance.

## Remaining work

- Full repository CI and native ES module/browser execution; D:\ Windows test environment unavailable in this session.
- Shared canonical project/material ownership, source-backed fitting/nozzle/allowable properties, exact unsupported schedule UI, project persistence and complete reports.
- General network restraint-aware thermal analysis, fitting and code-specific stress calculations, nonlinear 3D contact and full industrial benchmark comparison.
- Beam input units currently remain UI-native and physical beam UI uses a baseline EI with user multipliers; full section editing and source binding remain.
- No merge performed.
