# PipeTools selected SVG identity and mass

## 0. PR Mission Control
Mission: match SVG identification typography to the shared dimension typography; include selected source-backed weight in the SVG.
Source: owner screenshot, BALL NPS 10 / DN 250, CL 1500, FLANGED RF, F2F 991 mm and weight 784 kg (12 Dec 2026).
Branch: fix/svg-identity-typography-weight; base a1a5c1bd9d1e3c072d3ae9413ba8acf0e7201a3b; PR #44 OPEN DRAFT; stage 3 IMPLEMENTED; latest production checkpoint 4623f97; seven direct source/mutation checks passed at 46dddb4; browser replay pending. Next: exact production browser run and owner clarification of removal screenshot.
Handover: inspect native dimension typography, identity header reflow and active mass ownership. Unknown additional screenshot removal remains unidentifiable; do not guess. No merge.

## 1. Mission and engineering intent
Readable identification and weight in the actual SVG, not floating HTML. Preserve source geometry, active facing/end, per-length units, unavailable values and SVG export. No solver/data edits.

## 2. Mission status
ISS-001 typography mismatch IMPLEMENTED; IMP-001 selected mass IMPLEMENTED; QST-001 additional screenshot removal unresolved.

## 3. Engineering item register
ISS-001 independent font formula vs measured dimension typography. IMP-001 exact selected mass on sheet. RISK-001 header clipping and drawing shrink. RISK-002 borrowing alternative mass. DEC-001 reuse native typography and reserve sheet margin rather than overlaying geometry.

Stage 2 production implementation: source-backed weight, explicit unavailable and kg/m handling, native SVG title reflow using shared dimension size/family/weight controls, no change to CAD geometry or DB. Browser assertion added; execution pending. No merge.

Stage 3 direct execution: 7/7 source/mutation checks passed on 46dddb4 using actual BALL RF catalogue row and original production property modules. 784 kg confirmed at VLV31500.csv row 15. Improved measured strip bounds and text wrapping; existing D: browser workflow now runs source tests and actual selected valve typography assertions. Browser replay not yet observed. Additional screenshot unavailable to this agent; no unidentified controls removed.

PR: https://github.com/reallakshman19/PipeComponentData/pull/44
