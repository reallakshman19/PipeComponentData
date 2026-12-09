# Pipe Span validation record integration
## 0. PR Mission Control
| Item | State |
|---|---|
| Mission | Publish revision-bound engineering evidence through existing Validation download |
| Source | Owner request 2026-12-09; merged PR25 and release receipt 7544292011 |
| PR | #27, draft open |
| Branch | fix/pipe-span-validation-record-r2 |
| Base commit | 55682ba33ef89d12697b98a2e7884cd4c7f6aa45 |
| Previous production HEAD | 660b1a54edc1338cfe0b0224d5ec5f5bbd0ebe73 |
| Status | IN_PROGRESS |
| Stage | 2 — assigned PR27 and archive/UI integration |
| Engineering | IMPLEMENTED; no solver changes |
| Validation | Prior 378/378 tests, 56 analytical comparisons, 75 tab interactions, 480 worker cases |
| Current limitation | Public browser replay not established; licensed EI/QMS source unresolved |
| Exact next action | Verify native workflow, actual downloaded hash, HTML link and Pages artifact |
### Handover in 60 seconds
PR25 merged. Existing toolbar advertises obsolete 135-test archive from 1b9d5773. Keep legacy archive intact under historical name. Build a new public evidence pack from actual exact-head native/browser records and pinned source fixtures, with source run/artifact IDs, revision, checksum, engineering limits, five falsifiers and source authority limitations. Keep compact toolbar and direct ZIP download. No invented test results, no changes to solver, no qualification/gating additions. Owner requested wiring; do not merge a new PR without explicit authorization.
## 1. Mission and engineering intent
Engineering evidence must identify exactly which calculation implementation and cases were exercised, and be accessible offline from the application. A passing historical test must not imply current project certification or independently reviewed compliance.
## 2. Mission status
| Work | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Reconcile released source | High | VALIDATED | 1 | 570ae2c candidate and 73e2144 merge same tree |
| Refresh archive/manifest | High | IMPLEMENTED | 2 | 12 entries; actual native logs, 56+56 comparisons and 378 tests |
| Wire toolbar/Pages | High | IMPLEMENTED | 2 | Existing ZIP link, HTML record in Export menu, contract required assets |
| Native download replay | High | IN_PROGRESS | 2 | Existing Windows browser download test now reads active manifest |
## 3. Engineering item register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | High | ACCEPTED | Validation toolbar hardcodes old revision and old ZIP | yes |
| ISS-002 | defect | High | ACCEPTED | Tests assert obsolete SHA rather than revision-bound active record | yes |
| DEC-003 | decision | High | ACCEPTED | Local durable compact evidence pack; preserve historical archive; full native receipt link | yes |
| RISK-004 | risk | Medium | ACCEPTED | Public browser replay and licensed source limits explicitly stated | yes |

### Concurrent Main reconciliation
PR8 merged during evidence preparation. Latest base 55682ba3 includes shared catalogue/material, sparse solver and Pipe Span weight changes; PR25 evidence is historical revision-bound (570ae2c and original release 73e2144), not a claim that the new integrated Main was tested by the old run. Existing archive data prepared from exact PR25 native logs. Replay current integrated branch; do not overwrite PR8. Earlier branch ref returned unavailable commit; supersede it without deleting or overwriting any remote history.

## Stage 2 — implementation
Active compact evidence archive blob 278f097553a674b1ba3a5ef1082242e29ae8513f, 137368 bytes, SHA256 c6824999ba43295c82d072dcc76a911e7390419b3020f9dae4e7c83a1b43ddb4. Actual native job 148118384830: 378/378, five hand samples with 56 comparisons, all actual TAP names. Actual browser job 148118385134: 56 browser comparisons, 75 tab interactions, 480 worker/direct cases, five widths and four export formats. JSON includes 10 native and 13 browser structured proof categories. Full original native archive SHA and retention-limited link retained; compact archive is not falsely represented as screenshot archive. Historical ZIP and manifest copied by immutable Git blob SHA. Record HTML generated from actual data. Toolbar downloads active ZIP and Export menu adds read-only HTML. Existing tests compare manifest, actual ZIP, numeric values, native count and legacy bytes; browser test downloads and checks actual bytes and opens HTML via HTTP. Existing Pages artifact contract explicitly includes all five files. No new workflow or gate; no solver edits. Evidence remains bound to PR25, not subsequent PR8 changes. No fresh public-site validation claim. SELF_REVIEW. Next native CI and release decision.

### PR assignment
PR #27 assigned; rename pending report to agents/PR27_workreport.md. Production tree 4431080733cfe1b397c2ac76ef37e122d9f0e8ae, prior production head 660b1a54edc1338cfe0b0224d5ec5f5bbd0ebe73. This report-only revision retains all production assets. Validate exact-head CI. No merge.
