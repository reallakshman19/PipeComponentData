# PipeSpec DB corrective programming — PSDB-R01

## 0. PR Mission Control
| Mission | Source task | PR | Branch | Base | Status | Stage | Next action |
|---|---|---|---|---|---|---|---|
| Exact engineering selection | PipeSpec DB audit | Pending | fix/pipespec-r01-engineering-query | 180a66e0189f2a41dcffec7ec379c4bdce7880be | IN_PROGRESS | 1 | Implement shared query model and source-backed regressions |

Handover in 60 seconds: main is deployed; audit reproduced false matches, lost facing and subtype collisions. No source data or solver changes intended. Highest risk: parser/index/catalog divergence. Next action: correct selection end to end.

## 1. Mission and engineering intent
Prevent incorrect selection of nominal size, class, connection and subtype. Preserve native drawings and normalized data; no invented values, mocks or new qualification infrastructure. Search and dashboard must agree. Retain existing documented shorthand where safe.

## 2. Mission status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| R01 query and filtering | P0 | ACCEPTED | 1 | audit DN 15 vs DN15: 0 vs 18 |
| R02 property resolver | P0 | NOT_STARTED | future | wafer bolting omissions |
| R03 catalog health | P0 | NOT_STARTED | future | mismatched inventory scopes |
| R04–R07 | P1/P0 | NOT_STARTED | future | audit register |

## 3. Engineering item register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | P0 | ACCEPTED | DN token interpreted as NPS/class | Yes |
| ISS-002 | defect | P0 | ACCEPTED | unknown text matches all rows | Yes |
| ISS-003 | defect | P0 | ACCEPTED | flange facing lost | Yes |
| ISS-004 | defect | P0 | ACCEPTED | half coupling and spectacle blind misclassified | Yes |
| ISS-005 | defect | P0 | ACCEPTED | duplicated search and dashboard predicates | Yes |
| ISS-006 | defect | P1 | ACCEPTED | compound reducer selector exposes only large size | Yes |
| ISS-007 | defect | P0 | ACCEPTED | index failure silently restricts search | Yes, warning |
| ISS-008 | defect | P0 | DEFERRED | inconsistent property units/coverage | R02 |
| ISS-009 | defect | P0 | DEFERRED | index coverage labelled source health, cache conflicts | R03 |
| ISS-010 | defect | P0 | DEFERRED | handoff geometry not consumed by bundle | R06 |
| IMP-001 | improvement | P1 | DEFERRED | family columns and native dimension semantics | R04/R05 |
| RISK-001 | risk | P1 | INVESTIGATING | stale searches can race manual filters and family loads | Yes |
| DEC-001 | decision | P0 | ACCEPTED | retain actual native SVG and catalog source; consolidate match predicates instead | Yes |

## Stage 1 — recorded before production implementation
Base reconciled. Source inspected: parser, aliases, inference, filters, state, search controller, facet UI, index loader, existing tests and committed pipe/forged-fitting/lineblank packs. Validation: existing search suite plus real catalog benchmarks, source/index parity, UI flows in existing Chromium workflow. No merge implied.
