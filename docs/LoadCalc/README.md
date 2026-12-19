# LOADCALC valve weights

`valve-weights.csv` holds 555 flanged valve weights of the LOADCALC component-weight master
(reallakshman19/LOADCALC `src/master-data/wtValveweights.json` at `e420801`) that the Pipedata tables do not have.

| LOADCALC type | Valve type here | Weights | Why it is added |
|---|---|---|---|
| Flanged Ball Valve -Full Bore | `BALL_FULL_BORE` | 117 | `VLV3*.csv` gives one weight per size, without the bore |
| Flanged Ball Valve-Reduced Bore | `BALL_REDUCED_BORE` | 123 | same |
| Flanged Ball Valve -Short Pattern | `BALL_SHORT_PATTERN` | 39 | same |
| Flanged Globe Valve | `GLOBE` | 32 | only the sizes without a Pipedata weight |
| Triple Offset Flanged Butterfly valve | `BUTTERFLY_TRIPLE_OFFSET` | 50 | no Pipedata table |
| Instrument-ESDV/UZV | `ESDV` | 117 | no Pipedata table |
| Instrument-XCV | `XCV` | 77 | no Pipedata table |

- **No Pipedata row is changed.** Look up the specific ball type when the bore is known.
- **NPS 1 1/4 and 1 1/2 are corrected here.** LOADCALC's `NS` column has the two swapped: all 102 rows that also
  give a fraction and a DN disagree with it. The CSV uses the fraction and DN, and the same correction for the
  ESDV, XCV and triple-offset rows, which give only `NS`.
- **One weight is rejected.** Globe NPS 22 class 150 is listed as 228 kg flanged but 1,600 kg with butt-weld ends.
  The row is kept with its weight unavailable and a `SOURCE_WEIGHT_REJECTED` warning.
- **The `BW KG` column is only used for that check.** Butt-weld weights are not added to the catalogue.
- **Some weights step down** to less than the next smaller size. They are kept as listed, with a
  `SOURCE_WEIGHT_STEP` warning on the row.
- **ESDV, XCV and triple offset have no drawing:** there is no source drawing for them, and they do not borrow one.
- These are typical weights, not manufacturer certificates.

Rebuild after changing the CSV:

```
node scripts/sync-loadcalc-valves.mjs --write
node pipetools/data/sync-db-index.mjs --write
node scripts/audit-pipespec-sources.mjs --write
```
