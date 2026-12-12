# Remove duplicate drawing UI
## 0. PR Mission Control
Mission: remove owner-crossed Drawing dimensions and Drawing diagnostics under selected SVG; preserve compact DB summary and Callouts. Source: owner screenshot 12 Dec 2026. Branch fix/remove-duplicate-drawing-reader; base 02ef8c9c7ad33e00d317494da7e4eda4df3d9bf9; PR #45 OPEN DRAFT; Stage 3 IMPLEMENTED; candidate 7f49245; seven structural checks passed; next: packaged browser replay. No merge.
## 1. Mission and engineering intent
One source-backed listing, no redundant reader cards. Preserve physical source geometry, weights, typography, zoom/pan, export, provenance and screen-reader action feedback. No solver/catalog change.
## 2. Mission status
ISS-001 duplicate panels IMPLEMENTED; IMP-001 reclaim canvas area IMPLEMENTED; actual browser evidence pending.
## 3. Engineering item register
ISS-001 duplicate reader and diagnostic UI; DEC-001 remove rather than collapse; RISK-001 loss of source link or focus feedback; RISK-002 empty grid tracks. No changes to component data.

Stage 2: remove runtime reader, diagnostics panel and obsolete setting; retain action live region outside layout, original source link in More, exact Callouts focus, shared typography and SVG weight. Remove per-pointer telemetry and extra grid tracks. Browser checks migrated to absence, focus, menu and reload. No merge or solver/data changes. Browser replay pending.

Stage 3: five critical and two general source checks passed on 7f49245 (reader absent, diagnostics absent, focus retained, typography/weight/export retained, source link reset, grid tracks and nonvisual feedback, Callouts and compact DB summary). Full browser replay not performed: local Chromium available but github.com DNS lookup failed. Draft PR https://github.com/reallakshman19/PipeComponentData/pull/45. No merge.
Next batch: exact owner flange, ball valve, four mobile widths, focus/export/source menu, review screenshot. No solver edits.