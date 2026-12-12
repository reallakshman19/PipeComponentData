# Remove duplicate drawing UI
## 0. PR Mission Control
Mission: remove owner-crossed Drawing dimensions and Drawing diagnostics under selected SVG; preserve compact DB summary and Callouts. Source: owner screenshot 12 Dec 2026. Branch fix/remove-duplicate-drawing-reader; base 02ef8c9c7ad33e00d317494da7e4eda4df3d9bf9; PR pending; Stage 1 INVESTIGATING. Next: remove runtime rendering, reader controls and redundant pointer telemetry; retain source link and focus actions. No merge.
## 1. Mission and engineering intent
One source-backed listing, no redundant reader cards. Preserve physical source geometry, weights, typography, zoom/pan, export, provenance and screen-reader action feedback. No solver/catalog change.
## 2. Mission status
ISS-001 duplicate panels INVESTIGATING; IMP-001 reclaim canvas area IN_PROGRESS.
## 3. Engineering item register
ISS-001 duplicate reader and diagnostic UI; DEC-001 remove rather than collapse; RISK-001 loss of source link or focus feedback; RISK-002 empty grid tracks. No changes to component data.

Stage 2: remove runtime reader, diagnostics panel and obsolete setting; retain action live region outside layout, original source link in More, exact Callouts focus, shared typography and SVG weight. Remove per-pointer telemetry and extra grid tracks. Browser checks migrated to absence, focus, menu and reload. No merge or solver/data changes. Browser replay pending.
