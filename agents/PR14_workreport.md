# Pipe Span compact header
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Compress normal desktop header to two rows |
| Source task | Screenshot: optimize toolbar, metadata, mode tabs and KPIs |
| PR | #14 |
| Branch | fix/pipe-span-two-row-header |
| Base commit | 6b9c1637eeaf82d54c311d334e3d50bddf77a3bb |
| Current HEAD | ac5589029139658a3e58a0b67304c5467aeb3c80 (implementation; report-only commit follows) |
| PR status | Draft open |
| Current stage | 2 |
| Last completed stage | 1 — source inspection |
| Engineering status | Two desktop rows implemented |
| Validation status | Previous PR13: 141 native, 25 browser, 56 numerical checks |
| Current blocker | None |
| Exact next action | Reconcile three workflows; measure 1920/1500/1280 px headers |

### Handover in 60 seconds
Main contains PR13. Current four bands consume drawing space. Keep existing control IDs, metadata, status/warnings and proof download. Only layout changes. Desktop two rows; smaller screens adapt without hiding functionality. Do not alter solver or archive. Browser must measure actual row heights and width, then rerun five samples.

## 1. Mission and Engineering Intent
Recover vertical working area without sacrificing project ownership or engineering indicators. Keep controls accessible and diagnostic warnings actionable. Avoid CSS clipping or duplicating controls. Non-goals: mechanics changes and unrelated modules.

## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Compact header | P0 | IMPLEMENTED | 2 | ac5589029139658a3e58a0b67304c5467aeb3c80 |
| Responsive and regression tests | P0 | IN_PROGRESS | 2 | Extended existing Windows runner |

## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | Defect | P0 | ACCEPTED | Four bands consume vertical space | Yes |
| RISK-001 | Risk | P0 | INVESTIGATING | Controls or warning clipped at narrow widths | Yes |
| DEC-001 | Decision | P0 | ACCEPTED | Two real layout rows on desktop, responsive wrapping below desktop; no hidden data | Yes |
| RISK-002 | Risk | P0 | INVESTIGATING | Metadata or case edits lost on rerender | Yes |

Stage 1: inspected production workstationLayout.js, workbenchView.js, scoped CSS and actual browser runner at exact Main. Preserve existing event ownership and proof archive.

Stage 2: Created draft PR #14; renamed this report. Normal desktop header is now two real rows. Warning strip stays inside work area when a selected limit is exceeded. Narrow viewports wrap controls to avoid clipping. Test measures row boundaries, five aligned KPIs and containment of each visible action; no solver or proof archive changes.
