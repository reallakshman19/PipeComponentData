# Callout selection without typography mutation
## 0. PR Mission Control
Mission: RF diameter selection must highlight its actual SVG annotation without changing overall font or zoom. Owner screenshot FLAN1 WN NPS 1/2 CL1500 RF 34.9 mm, 12 Dec 2026. Branch fix/callout-selection-stable-typography; base dd0772a9e838c25c93d9c420faa6d1da5ec36e49; PR #46 OPEN DRAFT; Stage 3 IMPLEMENTED; production checkpoint 723595b; next: packaged browser replay of exact owner case. No merge.
## 1. Mission and engineering intent
Preserve geometry, engineering values, font settings, source identity, and legitimate repeated annotation anchors. Selection highlights; locate may pan only when offscreen; Read retains explicit zoom. Scope excludes full unified typography refactor and solver/catalog changes.
## 2. Mission status
ISS-001 callout click invokes global zoom IMPLEMENTED; ISS-002 spread label measured through hidden original IMPLEMENTED; ISS-003 text stroke selection IMPLEMENTED.
## 3. Engineering item register
ISS-001 selection/view conflation; ISS-002 visible label identity; ISS-003 stroke alters glyph appearance; DEC-001 non-zooming locate and color-only highlight; RISK-001 exact anchor selection and repeated labels; RISK-002 old focus zoom stored in session. No merge.

Stage 2: native and spread annotations share source-index identity; row selection color-only; Locate preserves zoom and pans only if offscreen; Read retains zoom and measures visible presentation. Selected spread rebuilt with highlight. No saved-view mutation by Locate. Browser owner case added. Full shared typography refactor remains separate; no merge.

Stage 3: direct execution 7/7 on 3bc854b (3 pan geometry cases, selection/copy path, saved view independence, Read zoom cap, visible spread/highlight style). Source record exact: FLANGE|WN|NPS0+1/2|CL1500|METRIC; Flg1500.csv row 5, RF 34.9 mm, mass 2.3 kg. Exact browser regression and source tests added, not yet run. Full typography unification, duplicate weight and profile selector regression remain separate. No merge.

PR: https://github.com/reallakshman19/PipeComponentData/pull/46
Next consolidated tasks: 1 exact WN selection (10 clicks, compare scale and glyph metrics); 2 FLAN3 and BLNU1 with spread/original (12 native BLNU1 slots); 3 shared typography policy and final visible metric audit; 4 mass ownership and restore drawing profile selector; 5 eight families × six widths with export. Full browser evidence pending; no merge.
