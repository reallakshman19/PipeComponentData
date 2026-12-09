# Engineering material data v1

The project registry is an optional source-backed input in Network > Properties > Engineering material data. It travels with frameSettings in compatible project snapshots. Do not interpret a source declaration as independent verification. Existing repository tables retain screening status and original cells.

## JSON contract

Root object: schema exactly engineering-material-data/v1; revision nonempty string; sources array; materials array. Sources have id, title, edition, reference, accessBasis (USER_AUTHORIZED, PUBLIC_SOURCE or REPOSITORY_UNRECONCILED). Each material has unique id, specification, specificationEdition, grade, productForm, condition, properties object. Use the exact material id as the material override; no grade aliasing. IDs should encode product form, condition and edition so that different records cannot be conflated.

Each property has unit, sourceId, locator, points (strictly increasing [temperature in °F, numeric or null] pairs, at least two). Optional wallRangeMm is an inclusive [min,max] interval. Expansion requires referenceTemperatureF; basicAllowable requires codeEdition. A null point is unavailable and no interpolation crosses it. Outside range is unavailable; no extrapolation. Property units: elasticModulus/shearModulus/yieldStrength/ultimateStrength/basicAllowable MPa; poisson 1; density kg/m3; expansion strain. Basic allowable, strength records are retained but do not yet automatically drive code compliance. Explicit member/project inputs retain priority. Use a verified authorized/public source and record precise locator; do not publish restricted standard tables or use guessed values. For a complete analytical JSON example see tests/engineering-data.test.mjs; its values are test inputs only, not a real grade dataset.

## Integration and limitations

Common resolvedMemberProperties and sectionProps consume exact E, G, nu, density and differential expansion. Trace is exported. Registry UI currently project-scoped in Network; central PipeSpec data authority editing and actual source grade expansion are subsequent tasks. No automatic derivation of allowables from yield/UTS and no nonlinear changes.
