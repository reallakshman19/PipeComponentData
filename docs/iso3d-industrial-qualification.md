# 3D ISO Draw friction qualification

**PR4 baseline (before PR5).** The analytical and multistage references pass. The single-anchor 48-segment challenge fails in both start modes. Keep operating results withheld for that history. Neither general plant qualification nor a consistent warm-start speedup is established.

## PR5 follow-up

The multi-contact projection uses a tighter internal stopping target when more than two bearings participate. A small projection residual can mask a sliding imbalance after the solver normalizes a very small slip vector. Final contact checks, physical references and total iteration limits are unchanged. The solver retains only the last active set’s homogeneous response columns for one structural solve. It recomputes load-dependent offsets on every trial. A multi-contact warm trial gets at most five iterations and yields to cold recovery after a failed projection with unchanged bearing states.

| Single anchor | PR4 last step | PR5 last step | PR4 linear solves | PR5 linear solves |
|---|---|---|---:|---:|
| 48 warm | SUS 97.5% | OPE | 584 | 172 |
| 48 cold | SUS 97.5% | OPE | 409 | 138 |
| 96 warm | OPE | OPE | 1,088 | 416 |
| 96 cold | OPE | OPE | 680 | 360 |

Both sizes reached operating load without rejected increments. Warm and cold final translations agreed within 1.2e-9 mm. The 96-segment warm run still required more solves than cold. The adaptive paths had different step counts. The added N48 test checks both starts and the separate cache test rejects reuse across different active sets with the same bearing count.

The PR5 full sweep passed 5,472 reference comparisons. Single warm samples at 144, 384 and 1,008 segments took 4.269, 16.866 and 98.975 seconds respectively. The largest run peaked at 647 MiB and used 2,072 linear solves, unchanged from PR4. Its iteration count increased from 17 to 23. Shared-host timings do not establish a speedup.

## Reproduce

Run from the repository root with Node 24.

```sh
node scripts/iso-draw-analytical-benchmark.mjs
node scripts/iso3d-qualification.mjs
node scripts/iso3d-qualification.mjs --full
node scripts/iso3d-qualification.mjs --challenge
```

The default gate exercises independent reference histories and one warm/cold pair. Negative controls reject a truncated path, missing equilibrium, excessive residual and partial status. Full mode repeats the pair, raises friction and measures larger racks. Challenge mode runs separately and returns nonzero while either single-anchor configuration fails. To inspect the failed trials and their governing supports, run `node scripts/iso3d-rack.mjs 48 .3 warm single`. The worker includes final translations for comparison. On incomplete paths these are diagnostic only.

## Scope and criteria

Measured on merge 2cbcd754, Linux x64, AMD EPYC 9V74, Node 24.24.0. Each rack ran in a fresh process with a 360 s safety timeout. Wall time covers the synchronous ISO compiler and contact-history solve, excluding process startup, fixture construction and serialization. RSS is peak process memory through the solve. Shared host with overlapping jobs, so treat times as indicative. No browser rendering, modal cases, other tabs or site model were benchmarked.

The synthetic pipe has 1 m X increments, alternating 0.8 m lateral offsets every 24 segments, 219.1 mm OD and 8.18 mm wall. Inputs use carbon-steel family screening, 7850 kg/m³ steel, 1000 kg/m³ fluid, no insulation, 1.5 MPa with closed-end extension, gravity and 70 to 450 °F. Vertical zero-gap rests have 1000 N/mm tangential stiffness. Default adaptive SUS and operating steps remain enabled. Each 48-segment bay has fixed ends and seven rests at six-segment intervals. Anchors isolate bays, so this tests assembly and contact scaling with a known repeated solution. Single-anchor challenges replace every downstream anchor with a rest to exercise long-range coupling.

Require CALCULATED through OPE, converged frames, expected support count, finite translations and positive dissipated work. Across accepted increments require peak contact residual/tolerance ≤ 1. Across frames limit each global imbalance component to 0.001 N and 10 N·mm. Compare final translations to the corresponding single bay within 1e-6 mm and scaled dissipation within 1e-7 relative. These are benchmark checks, not design acceptance criteria.

## PR4 baseline results

- All 36 straight-pipe analytical runs passed all 106 comparisons.
- All 12 EB20 histories passed with and without warm initialization on the same prescribed stages, totaling 5,472 checks. These include near-zero reactions, lift-off, reversal and strong coupling. The rack comparison tests repeatability at scale and does not provide another independent physical oracle.
- The targeted local run passed 44 ISO gate tests and 42 EB20 tests using local copies directed to the isolated kernel, including warm repeats. These overlap the reference checks above.

### Fixed bays

| Segments | Rests | μ | Start | Runs | Median s | Range s | Peak MiB | Linear solves |
|---:|---:|---:|---|---:|---:|---:|---:|---:|
| 48 | 7 | 0.30 | Warm | 6 | 1.472 | 1.368–2.578 | 177 | 112 |
| 48 | 7 | 0.30 | Cold | 6 | 1.733 | 1.319–2.618 | 169 | 112 |
| 48 | 7 | 0.85 | Warm | 2 | 2.599 | 1.333–3.866 | 170 | 112 |
| 48 | 7 | 0.85 | Cold | 2 | 2.734 | 1.519–3.949 | 165 | 112 |
| 144 | 21 | 0.30 | Warm | 3 | 5.306 | 4.045–6.979 | 267 | 308 |
| 384 | 56 | 0.30 | Warm | 3 | 23.870 | 23.458–39.045 | 391 | 798 |
| 1,008 | 147 | 0.30 | Warm | 3 | 146.189 | 136.690–201.664 | 668 | 2,072 |

Samples combine two full runs and one additional scale sweep at 144, 384 and 1,008 segments. Every bay run reached OPE in seven accepted steps without rejection. The 48-segment pairs needed 17 iterations at μ = 0.30 and 19 at μ = 0.85 in either mode. The largest warm/cold translation difference was below 1.82e-9 mm.

At 1,008 segments (6,054 physical DOF) the sparse solver needed 17 iterations and 2,072 linear solves. The largest imbalance components were 1.19e-7 N and 0.051 N·mm or less. The maximum accepted contact ratio was 0.00534 or less. Maximum translation difference from the single bay was below 1.46e-9 mm and relative work error below 4.62e-13. The work count grows despite stable iterations. Profile repeated linear solves and contact assembly before changing iteration limits.

### Single anchor, μ = 0.30

Times are from one full challenge run. Both passes through this matrix reproduced the same outcomes and solve counts.

| Segments | Start | Accepted / rejected | Iterations | Linear solves | Seconds | Last accepted |
|---:|---|---:|---:|---:|---:|---|
| 48 | Warm | 5 / 5 | 112 | 584 | 3.168 | SUS 97.5% |
| 48 | Cold | 5 / 5 | 92 | 409 | 3.449 | SUS 97.5% |
| 96 | Warm | 11 / 0 | 206 | 1,088 | 8.844 | OPE |
| 96 | Cold | 10 / 0 | 125 | 680 | 6.907 | OPE |

At 48 segments both runs exhausted the minimum increment. The last warm trial at SUS 97.6562% reported a 3.9046 N sliding imbalance at N48 with zero gap residual. PR5 addresses this case with the original acceptance tolerances. At 96 segments warm initialization used 60% more linear solves. The two adaptive histories followed different increments, with final translations within 1.21e-9 mm and relative work difference 1.04e-7. A fixed-step replay would separate path effects from initialization cost.
