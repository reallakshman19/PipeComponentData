# Pipe Span validation record integration
## 0. PR Mission Control
| Item | State |
|---|---|
| Mission | Publish revision-bound engineering evidence through existing Validation download |
| Source | Owner request 2026-12-09; merged PR25 and release receipt 7544292011 |
| PR | PENDING |
| Branch | fix/pipe-span-validation-record-r2 |
| Base commit | 55682ba33ef89d12697b98a2e7884cd4c7f6aa45 |
| Current HEAD | Stage 1 planning |
| Status | IN_PROGRESS |
| Stage | 1 — initial findings before implementation |
| Engineering | No solver changes |
| Validation | Prior 378/378 tests, 56 analytical comparisons, 75 tab interactions, 480 worker cases |
| Current limitation | Public browser replay not established; licensed EI/QMS source unresolved |
| Exact next action | Derive record from exact native job logs, publish durable local archive and metadata, wire existing download, verify real download and package |
### Handover in 60 seconds
PR25 merged. Existing toolbar advertises obsolete 135-test archive from 1b9d5773. Keep legacy archive intact under historical name. Build a new public evidence pack from actual exact-head native/browser records and pinned source fixtures, with source run/artifact IDs, revision, checksum, engineering limits, five falsifiers and source authority limitations. Keep compact toolbar and direct ZIP download. No invented test results, no changes to solver, no qualification/gating additions. Owner requested wiring; do not merge a new PR without explicit authorization.
## 1. Mission and engineering intent
Engineering evidence must identify exactly which calculation implementation and cases were exercised, and be accessible offline from the application. A passing historical test must not imply current project certification or independently reviewed compliance.
## 2. Mission status
| Work | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Reconcile released source | High | VALIDATED | 1 | 570ae2c candidate and 73e2144 merge same tree |
| Refresh archive/manifest | High | IN_PROGRESS | 1 | Existing proof archive stale |
| Wire toolbar/Pages | High | NOT_STARTED | 1 | Existing href and fixed old hash |
| Native download replay | High | NOT_STARTED | 1 | Existing Windows browser suite |
## 3. Engineering item register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | High | ACCEPTED | Validation toolbar hardcodes old revision and old ZIP | yes |
| ISS-002 | defect | High | ACCEPTED | Tests assert obsolete SHA rather than revision-bound active record | yes |
| DEC-003 | decision | High | ACCEPTED | Local durable compact evidence pack; preserve historical archive; full native receipt link | yes |
| RISK-004 | risk | Medium | ACCEPTED | Public browser replay and licensed source limits explicitly stated | yes |

### Concurrent Main reconciliation
PR8 merged during evidence preparation. Latest base 55682ba3 includes shared catalogue/material, sparse solver and Pipe Span weight changes; PR25 evidence is historical revision-bound (570ae2c and original release 73e2144), not a claim that the new integrated Main was tested by the old run. Existing archive data prepared from exact PR25 native logs. Replay current integrated branch; do not overwrite PR8. Earlier branch ref returned unavailable commit; supersede it without deleting or overwriting any remote history.
