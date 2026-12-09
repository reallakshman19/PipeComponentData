# PipeSpec DB — DB-A work report

## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Restore source-backed discoverability for every PipeSpec tab/type |
| Source task | Owner: Fitting > Buttweld missing; audit all types |
| PR | Pending |
| Branch | fix/pipespec-catalog-filter-reconciliation |
| Base | 5cb45b05d069c20254480c3d189f69eaf96468df |
| Current HEAD | Stage 1 commit (see git history) |
| PR status | Preparing |
| Stage | 1 — technical findings and implementation intent |
| Last completed | Source inventory audit |
| Engineering | 9 families, 10,741 canonical records reconciled |
| Validation | Static findings; runtime falsifiers planned |
| Current blocker | None; original source expansion separate |
| Exact next action | Implement shared source classification and compatible facets |

### Handover in 60 seconds
3,898 BW fitting rows lack end metadata; 2,050 reducing tees have combined NPS; 489 pipes lack subtype; six UNKNOWN reducers are not in index selector; 35 RF lug valves lose facing. Distinguish forged rating from wall schedule without changing source values or IDs. Existing source coverage is incomplete. Do not claim all raw sources promoted or browser verified. Highest risk: search and table diverge. Next: shared projection across both, real-data tests, Chromium workflow.

## 1. Mission and engineering intent
Make dimensions and weights retrievable under the correct physical component identity. Preserve raw values, provenance and row IDs. No fabricated values, mocks, new gates or solver edits. Explicit non-goals: full raw source expansion (DB-B), merge, numerical requalification of source tables.

## 2. Mission status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Inventory | P0 | DONE | 1 | 9/9 counts match |
| Classification and paired size | P0 | ACCEPTED | 1 | 3,898 BW; 2,050 tees; 489 pipe |
| Dynamic facets and facing | P0 | ACCEPTED | 1 | 6 unknown reducers; 35 lug |
| Ratings and search parity | P1 | ACCEPTED | 1 | mixed schedule/rating |
| Real data and browser | P0 | NOT_STARTED | 1 | existing workflow |
| Source promotion | P1 | DEFERRED | 1 | DB-B, 914 raw CSVs |

## 3. Engineering item register
| ID | Type | Priority | Status | Summary | Current PR |
|---|---|---|---|---|---|
| ISS-001 | defect | P0 | ACCEPTED | BW metadata missing | yes |
| ISS-002 | defect | P0 | ACCEPTED | combined NPS mismatch | yes |
| ISS-003 | defect | P0 | ACCEPTED | PIPE subtype missing | yes |
| ISS-004 | defect | P1 | ACCEPTED | UNKNOWN reducer inaccessible via type | yes, expose without guessing |
| ISS-005 | defect | P1 | ACCEPTED | LUG RF filter cleared | yes |
| ISS-006 | defect | P1 | ACCEPTED | rating and schedule conflated | yes |
| ISS-007 | gap | P1 | DEFERRED | missing raw source component variants | DB-B |
| ISS-008 | defect | P1 | ACCEPTED | non-contextual facets | yes |
| ISS-009 | debt | P2 | DEFERRED | older coverage ledger inconsistent | DB-B |
| RISK-001 | risk | P0 | INVESTIGATING | runtime/search divergence, real browser coverage | yes |
| DEC-001 | decision | P0 | ACCEPTED | project classification at shared read boundary; leave immutable source packs and compact index format intact | yes |

## 4. Implementation stages
Stage 1 findings and intent; Stage 2 rename report after PR creation; Stage 3 production classification, filter/UI/search; Stage 4 real data and browser verification. Test actual catalog IDs, missing/contradictory metadata, paired sizes, RF lug, unknown type and all tab selectors. Proceed with warnings; no gates.
