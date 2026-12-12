# EB01 — Fundamental mechanics and governing strip
## 0. PR Mission Control
Mission: compact governing results; independently benchmark shared PipeTools spatial frame engine. Owner screenshot and 30-case roadmap, 12 Dec 2026. Branch feat/professional-solver-benchmarks-eb01; base 882cb43133e3a61b8bd7f4746dff55250ae96b51; PR #47 OPEN DRAFT; Stage 3 reference validated; production checkpoint e757791. Next: execute actual frame and Reports paths, then capture input/calculation/results screenshots. No merge.
## 1. Mission and engineering intent
Preserve six governing metrics, statuses and focus actions. Reuse existing PipeTools PS-B01–08 library; new SB IDs are shared-engine cases, not replacement or evidence of Simplified Analysis adapter validation. Analytical expected values independent of engine. No production solver changes unless discrepancies are established. No artificial gates.
## 2. Mission status
UI-01 strip IMPLEMENTED; EB01 SB-01–06 reference VALIDATED (121/121 quantities, 42/42 mutations); production solver and browser evidence NOT_RUN; PDF reports pending.
## 3. Engineering item register
IMP-001 reduce strip height; DEC-001 shared frame kernel first, reuse existing Reports; RISK-001 force sign / restraint mismatch; RISK-002 no local GitHub DNS; RISK-003 independent reference versus shared-engine agreement. No merge.

Stage 2: desktop strip two-line layout; six independent source cases SB-01–06 added to existing static Reports suite and runnable kernel test. SB06 uses equivalent concentrated nodal valve mass, not rigid valve geometry. Actual execution, PDF and browser evidence pending. No merge.

Stage 3 independent reference execution: 121/121 quantities, 42/42 critical/general mutations. Direct execution of production dependency graph exceeded connector tool-call cap; no actual production pass claimed. Local git DNS unavailable. Browser pending. Evidence and independent matrix checker saved. 

PR: https://github.com/reallakshman19/PipeComponentData/pull/47
Next batches: EB01 finish six actual kernel/Reports runs and six professional side-by-side reports; EB02 5 thermal cases; EB03 9 support and component cases; EB04 7 code and modal cases; EB05 3 integrated cases and contextual library. No merge.

Stage 4: actual Windows Chromium run 48994937732 job 150697778045 confirms 18 physical models, 540/540 signed reactions and 902/902 assertions. Overall CI failed due stale exact-count assertions (12->18, 288->540, 16->22), stale archived evidence label, and toolbar expected count 18->19. Reconciled exact new counts while retaining all old case IDs and assertions; station output made shrinkable. Added existing workflow execution of EB01 direct kernel and independent reference tests, actual Reports JSON export, six case-specific printable PDFs with actual browser evidence. Individual output and PDF artifacts pending next run; report input screenshot is declared Reports input, not graphical model-editor screenshot. No merge.
