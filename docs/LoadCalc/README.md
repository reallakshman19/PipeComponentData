# LOADCALC ball valve weights

`ball-valve-weights.csv` holds the flanged ball-valve weights of the LOADCALC component-weight master
(reallakshman19/LOADCALC `src/master-data/wtValveweights.json` at `e420801`), copied unchanged.

The Pipedata ball tables (`VLV3*.csv`) give one weight per size and do not say for which bore. These rows
add the specific cases as separate valve types:

| LOADCALC type | Valve type here |
|---|---|
| `VLV3-1` Full Bore | `BALL_FULL_BORE` |
| `VLV3` Reduced Bore | `BALL_REDUCED_BORE` |
| `VLV3-2` Short Pattern | `BALL_SHORT_PATTERN` |

- The `BALL` rows are unchanged. Look up the specific type when the bore is known.
- Twelve weights are lighter than the next smaller size in the source. They are kept as listed, with a
  `SOURCE_WEIGHT_STEP` warning on the row.
- Butt-weld weights are left out: LOADCALC does not list them for full bore, and its reduced-bore column
  repeats the Pipedata column (equal in all 104 shared sizes).
- These are typical weights, not manufacturer certificates.

Rebuild after changing the CSV:

```
node scripts/sync-loadcalc-ball-valves.mjs --write
node pipetools/data/sync-db-index.mjs --write
node scripts/audit-pipespec-sources.mjs --write
```
