# PR48 — PipeSpec inherited regression correction

## 0. PR Mission Control
Mission: restore mounted source provenance/profile selection and authoritative mobile panes without touching mechanics.
Source: R63 RCA https://docs.google.com/document/d/1yKiOq3cxvmAmYtzdHOM020e0C9wSMeZzREZrKTESq1c/edit
PR: 48; branch fix/pipespec-mounted-provenance-mobile-r63; integrated main bbcca96a235f87c25bf49fce78a872f4e33d2b7c; HEAD: R67 candidate (see PR); stage 2; engineering status IMPLEMENTED, validation pending. Next: combined Chromium and foundation review. Handover: latest-intent and recovery implementation, remove landing flash, verify actual profile and source data.

## 1. Mission and Engineering Intent
Retain 13,512 catalog rows and 76 source tables; preserve original CAD and unavailable geometry truth. No solver, source data or unrelated app changes. No merge without owner approval.

## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| DB-R04A provenance | P0 | IMPLEMENTED | 2 | Base/current CI identical |
| DB-R04B profile selection | P0 | IMPLEMENTED | 2 | detached metadata selector |
| DB-R04C mobile | P0 | IMPLEMENTED | 2 | 14 inherited failures |
| DB-R05 actual falsifiers | P0 | NOT_STARTED | 1 | 999 matrix + 36 viewport/family scenarios |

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
