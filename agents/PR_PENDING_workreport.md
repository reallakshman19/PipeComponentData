# Pipe Span compact header
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Compress normal desktop header to two rows |
| Source task | Screenshot: optimize toolbar, metadata, mode tabs and KPIs |
| PR | Pending |
| Branch | fix/pipe-span-two-row-header |
| Base commit | 6b9c1637eeaf82d54c311d334e3d50bddf77a3bb |
| Current HEAD | Stage 1 |
| PR status | Not opened |
| Current stage | 1 |
| Last completed stage | Source inspection |
| Engineering status | Layout change planned |
| Validation status | Previous PR13: 141 native, 25 browser, 56 numerical checks |
| Current blocker | None |
| Exact next action | Combine toolbar/metadata and modes/metrics; verify geometry in actual Chromium |

### Handover in 60 seconds
Main contains PR13. Current four bands consume drawing space. Keep existing control IDs, metadata, status/warnings and proof download. Only layout changes. Desktop two rows; smaller screens adapt without hiding functionality. Do not alter solver or archive. Browser must measure actual row heights and width, then rerun five samples.

## 1. Mission and Engineering Intent
Recover vertical working area without sacrificing project ownership or engineering indicators. Keep controls accessible and diagnostic warnings actionable. Avoid CSS clipping or duplicating controls. Non-goals: mechanics changes and unrelated modules.

## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Compact header | P0 | ACCEPTED | 1 | User screenshot |
| Responsive and regression tests | P0 | NOT_STARTED | 1 | Existing Windows runner |

## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | Defect | P0 | ACCEPTED | Four bands consume vertical space | Yes |
| RISK-001 | Risk | P0 | INVESTIGATING | Controls or warning clipped at narrow widths | Yes |
| DEC-001 | Decision | P0 | ACCEPTED | Two real layout rows on desktop, responsive wrapping below desktop; no hidden data | Yes |
| RISK-002 | Risk | P0 | INVESTIGATING | Metadata or case edits lost on rerender | Yes |

Stage 1: inspected production workstationLayout.js, workbenchView.js, scoped CSS and actual browser runner at exact Main. Preserve existing event ownership and proof archive.
