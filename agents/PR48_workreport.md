# PR48 — PipeSpec inherited regression correction

## 0. PR Mission Control
Mission: restore mounted source provenance/profile selection and authoritative mobile panes without touching mechanics.
Source: R63 RCA https://docs.google.com/document/d/1yKiOq3cxvmAmYtzdHOM020e0C9wSMeZzREZrKTESq1c/edit
PR: 48; branch fix/pipespec-mounted-provenance-mobile-r63; integrated main bbcca96a235f87c25bf49fce78a872f4e33d2b7c; HEAD: R73 shared allocation (see PR); stage 3; combined R72 candidate VALIDATED; standalone parent rerun pending. Next: exact parent PipeTools and Chromium workflow. Handover: shared fixes allocated, explicit Retry remains child; prior one-pipe observation not reproduced.

## 1. Mission and Engineering Intent
Retain 13,512 catalog rows and 76 source tables; preserve original CAD and unavailable geometry truth. No solver, source data or unrelated app changes. No merge without owner approval.

## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| DB-R04A provenance | P0 | IMPLEMENTED | 2 | Base/current CI identical |
| DB-R04B profile selection | P0 | IMPLEMENTED | 2 | detached metadata selector |
| DB-R04C mobile | P0 | IMPLEMENTED | 2 | 14 inherited failures |
| DB-R05 actual falsifiers | P0 | VALIDATED | 3 | combined R72 999/999 + 36/36 + 48/48; parent rerun pending |

## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-63-01 | ISS | P0 | IMPLEMENTED | obsolete source spelling checks | yes |
| ISS-63-02 | ISS | P0 | IMPLEMENTED | retired reader assertion | yes |
| ISS-63-03 | ISS | P0 | IMPLEMENTED | detached metadata and profile picker | yes |
| ISS-63-04 | ISS | P0 | IMPLEMENTED | contradictory mobile pane visibility | yes |
| ISS-63-05 | ISS | P0 | IMPLEMENTED | narrow popup off-screen | yes |
| DEC-63-01 | DEC | P0 | ACCEPTED | isolate from PR47 | yes |

## Stage 2 — implementation
R04A–C consolidated; original geometry tests retained, mounted provenance now authoritative, native alternate selector moved to reachable menu, single mobile pane CSS, full-width in-flow mobile menu. New actual profile selection and 320px hit checks. Fresh CI pending. No solver or database changes; no merge.

## Stage 3 — R65 actual validation
Run 49198348693 job 151349660604, candidate 5a9ad6beaefad224bebaaa06f16bae3faf3c9d07: 221/221 catalog tests; 999/999 matrix (955 original profile predicates, 44 source sheets, 3000 fact labels); native matrix 1134/1134 unchanged geometry; 36/36 owner viewport/family; 4/4 real touch; 8/8 specialty profile selections. New profile test failed on ordinary Flan3 legacy SVG with no data-original-dxf, not a missing drawing. Strengthen source geometry signature and ledger counts for specialty, ordinary source link + actual legacy geometry roundtrip, plan hole count, PCD, hole diameter, source cell, no blind bore; fresh rerun pending. Separate PipeTools CI failures: inherited-test/toolbar scope needs reconciliation; no PR48 solver changes. Existing archive 16711876854. No merge.

## R67 — independent review implementation
Source: https://docs.google.com/document/d/1VYu6FPFBddntTERhiJLdv4dnAVlO1k-ngPu4JQ9qbFo/edit
ISS-001 latest selection now owns asynchronous publication. ISS-002 retain mounted profile on failure and show retry warning. RISK-004 move provenance publication after geometry/identity/diagnostics. Invalidate when leaving module or row. Owner requested no landing splash: remove visible generated root landing, immediate relative replacement preserving query/hash, no-JS fallback. Current main Reports dispatch preserved. No source data, solver or CAD changes. Scope: production code + targeted tests; no PR merge. Combined CI and additional production UI/raw-source tests pending.

### R67-B–E targeted production evidence
Added actual packaged startup and profile review for 320/375/390/430/768/1440 px, eight alternative profiles, real failed-source retry, overlapping requests, row/module cancellation, actual SVG export, Read and Fit. Added independent raw CSV and normalized-render calculations for all 252 witnesses; no synthetic source assets. Read/Locate exact values displayed at normal UI size, without changing geometry. Invalid parse cache cleared for retry, SVG export carries mounted profile and description. New tests queued in existing workflow, not a new gate. Previous R67 implementation SHA 4ace3d96fafc5302c8284bb2a70c0a6f80e2e88f. Validation remains pending until fresh run. No PR merge.

## R69 checkpoint — 2026-12-14
Parent run 49257228077: 221/222 catalogue checks; 1134 native and 999 component browser cases passed, 36 owner UI and 4 touch passed. Three failures: incomplete flange test catalogue, ambiguous family selector, readout changes drawing size (16 to 15 px). Child changes: indexed all flange packs, scoped card selectors, floating feedback outside layout flow. New runtime evidence pending. Parent PipeTools CI and child browser run still in progress at inspection. CF1 raw 252 witnesses pending; CF2 stable selection failed on parent; CF3 profile test failed before exercise; CF4 initial/alternative retry pending; CF5 export/supersession pending. GF1 original CAD/catalog/solver unchanged; GF2 existing regression partially passed. Next: run exact candidate, inspect flange counts, compare typography, verify retry/export/supersession, reconcile reports. No merge.

## R71 — completed R69 receipts and correction batch (2026-12-14)
Exact R69 child a5b1f16a9adf67a28c22e973c142daa5674f4bd3 / run 49260747907 job 151553809142: 222/222 catalogue checks; 252 independent raw witnesses, 1028 normalized geometry comparisons, 0 unmapped, 510 blind and 8 SO bore comparisons. Native matrix 1134/1134 (zero collisions/clipping/hidden bodies), 999/999 component browser, 36/36 owner UI, 4/4 touch. Desktop stable typography assertion was passed (execution progressed to mobile Fit). Actual failure: header-anchored floating readout intercepted Fit pointer (line 376); production feedback moved into canvas, absolute outside layout, pointer transparent except Retry. Two profile/retry failures caused by subtype test querying .card-btn instead of actual .subtype-chip; corrected, all independent scenarios now collect failures without hiding later cases, request waits bounded, menus closed before Read/Fit or Retry, hit target checked. Existing archive link test now validates exact independently resolved local asset URL rather than obsolete literal relative href. Parent PipeTools workflow 49257228015 failed; foundation 1348/1348, Pipe Span 381/382, Section Designer mixed3Tier shows 1 instead of 3 drag IDs, other advisory browser timeouts. Section Designer is inherited from integrated main; root cause not yet established, do not alter solver or reduce test assertion. No raw data, CAD or solver changes. New child runtime evidence pending. Parent HEAD intentionally unchanged; R71 report on child is not a claim that parent passes. Next: confirm mobile Fit and keyboard recovery, 48 profile/view combinations, supersession/export, inherited Section Designer model/preset root cause, reconcile stack and CI. No merge.

## R72 — browser syntax correction and rack owner trace (2026-12-14)
R71 child 01bc8b285d9cd435df59539b4f532527aa413435 / run 49266954249 job 151575059120: 222/222 catalogue; 252 raw witnesses, 1028 flange comparisons, zero unmapped; DXF QA passed. Browser module failed to parse at line 160 (missing outer array closing bracket, introduced in R71). Corrected, and parsed changed test bodies in V8 before commit (imports/exports and import.meta syntax adapted for the function parser; full module runtime still requires CI). Profile family and subtype scoped to dashboard, wait for real source catalogue row IDs before selection, require 48 completed profiles. Section Designer inherited 1 vs 3 drag nodes: added source-bound real UI trace for original and supported presets, comparing persisted owner, actual owner cards, layout-derived minimap IDs/tiers and mounted drag IDs; exact NPS/tier/identity assertions retained in existing section benchmark. Trace is advisory in existing packaged PipeSpec browser execution so it cannot hide or stop unrelated PipeSpec scenarios. No mocks, new workflows or production solver/CAD/data changes. Parent unchanged, both unmerged. Fresh CI and actual receipts pending. Next: inspect exact R72 logs, distinguish owner vs layout vs render discrepancies, fix proven production defects in one batch, verify five critical/two general falsifiers, reconcile parent/child reports and stack.

## R73 — verified combined candidate and stack allocation (2026-12-14)
Exact tested child 42173c0a084b7f45225ff6acae54944c50fdfa44, run 49271880195/job 151591946457 SUCCESS; DXF QA 49271880206 SUCCESS. Artifact 16744206766, SHA256 48da33a2200392aa84062524dfa4c78f04835583a4b4fc2c093450fd2d4ca0ab. Download verified. Receipts: 222/222 source tests, 252 raw witnesses, 1028 normalized geometry comparisons, 0 unmapped, 510 blind, 8 SO; 1134/1134 native matrix (zero collisions, clipping, hidden body), 999/999 components, 36/36 owner UI, 4/4 touch, 48/48 specialty profiles (8 per each of 6 widths), 6 Read/Fit cases, root no-splash entry, retained profile on actual fetch failure, latest intent and pending export, row/module supersession, initial Retry at 320 and alternative keyboard Retry/export at 320/1440; zero scenario failures. Both rack preset traces passed all three owner IDs, NPS/tier, owner cards, layout and SVG, 2400 mm, SCREENING_ONLY. Prior one-pipe observation not reproduced; no speculative solver fix. Remaining inherited PipeTools full foundation and Section Designer interaction suite needs parent rerun; 4px minimum glyph in previous matrix remains advisory. Shared validated overlay, source witness test, profile matrix, dynamic benchmark URL assertion and rack diagnostics allocated to PR48; explicit Retry production and recovery tests remain PR49. Child code/test contents unchanged from tested candidate; report-only changes plus parent relationship. New independent parent and child workflows needed for new commit identities. No PR/main merge. Next inspect parent source/Chromium and PipeTools CI, check inherited link and numerical drag/spacing results, confirm child same code, review 40 unmapped catalog items and readability as advisory only, report exact approval readiness.
