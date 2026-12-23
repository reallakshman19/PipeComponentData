# PR 72 | 3D Iso Draw | Fit elbow at a missing corner

[Draft](https://github.com/reallakshman19/PipeComponentData/pull/72) · codex/iso-row-fit-elbow · base 0c828650 · 23 December 2026

## Status
Implemented and locally validated. No merge, deployment or solver changes. Source files remain private.

## Decision
Open the existing elbow plan directly from Fittings on the selected corner. A preview shows radius, takeout and straight lengths before the user changes geometry. This preserves line choice, Edit mode and Undo. Silently fitting every detected turn would also change intentional miters.

## Evidence
Local Chromium through 3D Iso Draw and UXML Import, with Edit enabled. The reported N71 was not a missing corner in the available import. No claim about takeout there.

| Check | Result |
|---|---|
| N24 at 90°, 228.6 mm radius | One proposed elbow, arc count 15 to 16 |
| N73 at 90°, 76.2 mm radius | One proposed elbow, arc count 27 to 28 despite other preflight issues |
| N38 insufficient straight lengths | Reason shown, no arc added |
| Incompatible line numbers | Preview requests an explicit choice without mutation |
| Undo both valid changes | Original counts restored |
| Branch row | No corner button |
| Review controls | Skip retained, accessible action includes node ID |

Run `node --test gates/ui-iso3d-row-elbow.gate.test.js` for four passing tests. With `node --test gates/*iso*.test.js`, 202 of 208 passed compared with 198 of 204 on the base. Same six failed tests, covering pre-existing file lengths (four), WT01_C2 round trip and support mark rendering. No thresholds or unrelated base files changed.
