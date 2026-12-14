# PR_PENDING — PipeSpec inherited regression correction

## 0. PR Mission Control
Mission: restore mounted source provenance/profile selection and authoritative mobile panes without touching mechanics.
Source: R63 RCA https://docs.google.com/document/d/1yKiOq3cxvmAmYtzdHOM020e0C9wSMeZzREZrKTESq1c/edit
PR: pending; branch fix/pipespec-mounted-provenance-mobile-r63; base 882cb43133e3a61b8bd7f4746dff55250ae96b51; HEAD: report initialization; stage 1; engineering status INVESTIGATING. Next: implement R04A–C together. Handover: 959 stale metadata checks; 14 mobile failures; verify mounted alternate profile, native controls and original geometry.

## 1. Mission and Engineering Intent
Retain 13,512 catalog rows and 76 source tables; preserve original CAD and unavailable geometry truth. No solver, source data or unrelated app changes. No merge without owner approval.

## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| DB-R04A provenance | P0 | INVESTIGATING | 1 | Base/current CI identical |
| DB-R04B profile selection | P0 | INVESTIGATING | 1 | detached metadata selector |
| DB-R04C mobile | P0 | INVESTIGATING | 1 | 14 inherited failures |
| DB-R05 actual falsifiers | P0 | NOT_STARTED | 1 | 999 matrix + 36 viewport/family scenarios |

## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-63-01 | ISS | P0 | INVESTIGATING | obsolete source spelling checks | yes |
| ISS-63-02 | ISS | P0 | INVESTIGATING | retired reader assertion | yes |
| ISS-63-03 | ISS | P0 | INVESTIGATING | detached metadata and profile picker | yes |
| ISS-63-04 | ISS | P0 | INVESTIGATING | contradictory mobile pane visibility | yes |
| ISS-63-05 | ISS | P0 | INVESTIGATING | narrow popup off-screen | yes |
| DEC-63-01 | DEC | P0 | ACCEPTED | isolate from PR47 | yes |
