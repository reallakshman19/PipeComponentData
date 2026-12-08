# PipeSpec DB corrective programming — PSDB-R01

## 0. PR Mission Control
| Mission | Source task | PR | Branch | Base | Status | Stage | Next action |
|---|---|---|---|---|---|---|---|
| Exact engineering selection | PipeSpec DB audit | 26 | fix/pipespec-r01-engineering-query | 180a66e0189f2a41dcffec7ec379c4bdce7880be | OPEN | 2 | Execute candidate CI and reconcile failures |

Handover in 60 seconds: R01 production implementation committed on PR #26; 55 independent catalog query oracles and 114 direct assertions passed against all 10,741 index rows on cbc6f3e9. Latest production candidate 75ff1b20ec79fb5543137f526fd85c22186aee8e adds source-pack parity test and facet/state corrections. Browser and Node CI not yet executed on candidate. Source data and other calculators untouched. Highest risk: source/index parity and actual UI interaction. Next action: inspect exact-head CI; correct failures on this PR. Do not assume deployment or merge.

## 1. Mission and engineering intent
Prevent incorrect selection of nominal size, class, connection and subtype. Preserve native drawings and normalized data; no invented values, mocks or new qualification infrastructure. Search and dashboard must agree. Retain existing documented shorthand where safe.

## 2. Mission status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| R01 query and filtering | P0 | IMPLEMENTED | 2 | 114 direct assertions passed; full CI pending |
| R02 property resolver | P0 | NOT_STARTED | future | wafer bolting omissions |
| R03 catalog health | P0 | NOT_STARTED | future | mismatched inventory scopes |
| R04–R07 | P1/P0 | NOT_STARTED | future | audit register |

## 3. Engineering item register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | P0 | IMPLEMENTED | DN token interpreted as NPS/class | Yes |
| ISS-002 | defect | P0 | IMPLEMENTED | unknown text matches all rows | Yes |
| ISS-003 | defect | P0 | IMPLEMENTED | flange facing lost | Yes |
| ISS-004 | defect | P0 | IMPLEMENTED | half coupling and spectacle blind misclassified | Yes |
| ISS-005 | defect | P0 | IMPLEMENTED | duplicated search and dashboard predicates | Yes |
| ISS-006 | defect | P1 | IMPLEMENTED | compound reducer selector exposes only large size | Yes |
| ISS-007 | defect | P0 | IMPLEMENTED | index failure silently restricts search | Yes, warning |
| ISS-008 | defect | P0 | DEFERRED | inconsistent property units/coverage | R02 |
| ISS-009 | defect | P0 | DEFERRED | index coverage labelled source health, cache conflicts | R03 |
| ISS-010 | defect | P0 | DEFERRED | handoff geometry not consumed by bundle | R06 |
| IMP-001 | improvement | P1 | DEFERRED | family columns and native dimension semantics | R04/R05 |
| RISK-001 | risk | P1 | INVESTIGATING | stale searches can race manual filters and family loads | Yes |
| DEC-001 | decision | P0 | ACCEPTED | retain actual native SVG and catalog source; consolidate match predicates instead | Yes |

## Stage 1 — recorded before production implementation
Base reconciled. Source inspected: parser, aliases, inference, filters, state, search controller, facet UI, index loader, existing tests and committed pipe/forged-fitting/lineblank packs. Validation: existing search suite plus real catalog benchmarks, source/index parity, UI flows in existing Chromium workflow. No merge implied.

## Stage 2 — PR assigned and workreport renamed
PR: https://github.com/reallakshman19/PipeComponentData/pull/26
Production candidate: 75ff1b20ec79fb5543137f526fd85c22186aee8e
Current stage: candidate CI verification; last completed stage: implementation and PR creation. Engineering status: IMPLEMENTED. Validation: 114 direct assertions at cbc6f3e9 passed, full Node/browser pending. Current blocker: none to development; live release not yet verified. Exact next action: reconcile current PR head and inspect actual CI jobs. Eight source-backed falsifiers include DN role isolation, unknown query, facing state, distinct half coupling, spectacle blind, conflicting class, compound size and facet replacement. Source/index parity over 35 packs is implemented in the existing test suite but not yet executed. No merge authorization.

## Detailed closure evidence
ISS-001/002: parser consumes explicit numeric roles before alias matching; unknown-only results 0; partial queries warn. ISS-003/005: shared predicate and facing applicability; RF state retained. ISS-004: exact subtype aliases; 60 half couplings and 222 line blanks resolved in committed index. ISS-006: pair-preserving row size key and fractional matching. ISS-007: visible selected-family warning; complete global index recovery belongs to R03. RISK-001: manual actions cancel pending debounce and reconcile token; browser races require further verification. Alternatives rejected: isolated regex patches and duplicated predicates; these would leave inconsistent selection semantics.
