# PipeTools UI mission

## 0. PR Mission Control
Mission: owner screenshot 1 single-row governing strip; screenshot 2 source-backed SVG specs overlay.
Source task: https://docs.google.com/document/d/1Lqnl2aFCf6vwlRzOJ9kTWsTm2zjp8kCUhUm77gB8HeI/edit
Base: b37f9b8777f80b1776f12fdd1dfd04e35cc6f62b
Branch: feat/svg-spec-overlay-governing-strip
PR: #42 OPEN DRAFT; Stage 4; engineering status: IMPLEMENTED, live browser pending. Next: packaged app replay and reconcile against main.
Handover in 60 seconds: reuse existing source facts; preserve physical model, no merge; verify overlay bounds and browser interactions.

## 1. Mission and engineering intent
Remove redundant controls, recover canvas area, retain factual geometry ownership, no invented dimension endpoints. No solver or DB changes.
## 2. Mission status
UI-01–05 IMPLEMENTED; owner desktop correction IMPLEMENTED; exact browser verification pending.
## 3. Engineering item register
ISS-001 governing strip vertical waste; ISS-002 redundant filtered specification panels; RISK-001 source geometry overlap; DEC-001 margin SVG fact block with no artificial leaders. No merge.

## Stage 2–3 — PR #42 owner UI update
PR: https://github.com/reallakshman19/PipeComponentData/pull/42 — OPEN DRAFT, unmerged. Production head 9f33c0a0b098c82c5e9ae01c578f58534251fd72. Owner added screenshot: VALVE DB Values must be crisp two lines, no search/filter items. Replaced duplicate panel with exact selected row identity, active primary dimension and weight, availability count, SVG Specs pointer. Copy selected weight retained; no solver/database change. Desktop and mobile CSS prevents extra rows; long identity elides on narrow displays, full title and SVG data retained. Seven direct checks on exact committed renderer with explicit module binding passed: two lines, RF ownership, RTJ switching, BW ownership, empty source, no filters, null/escaped text. Reconstructed screenshot fixture, not live browser replay. Three CI workflows green; PipeSpec workspace and PipeTools pending at production head. Existing browser assertions still refer to retired filter panels and need migration without weakening data checks. Status: IMPLEMENTED, not browser VALIDATED. Next: actual screenshots, overlay and export checks, reconcile legacy UI tests. No merge.

## Stage 4 — Owner desktop correction (12 Dec 2026)
ISS-003 Inspector consumed desktop space; ISS-004 released main omitted PR42 (unmerged); DEC-002 independent 375px source-backed listing, original SVG viewBox retained. Yesterday's 5a17faba original Specs & Callouts tags reused. Optional Inspector desktop toggle/close; mobile Details retained. Shared no-search listing and two-line DB summary. Pending drawing uses selected row facts, stale selection cleared. Source warnings and unavailable fields retained. Candidate implemented; actual browser and legacy suite reconciliation pending. No solver/database change or merge.

Stage 4: exact e80befc direct checks 9/9 (five critical, two general, two structural); not live browser. Revised previous browser assertions for independent Callouts, Inspector access, no-search listing and native fact paths. Restored alternate CSV conflict and raw provenance. Actual packaged app CI/browser replay pending; local GitHub DNS unavailable. No merge.
