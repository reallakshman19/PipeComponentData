# 3D Iso Draw: material data and result display

## Data source and scope

The authorized replacement source is `C2MAT2.OUT.txt` from the supplied archive (SHA-256 of extracted source: `933ea2d95cd03e6a7f6ad4e3854e2a787e5d542953b37aa0373868683089f77e`). The archive SHA-256 is `dd4a9457eabe5c38d7e8925d6d968b8432466cb6cebb400c1c81e6d403425ded`. The earlier export is not used. The original archive is not committed.

The generated data contain 1,592 records (including one identical duplicate) and 40,615 temperature rows across 23 numeric source codes. Each record preserves its numeric code, material number, literal designation, and ordinal, as well as density, cold modulus, Poisson ratio, minimum-temperature curve label, Eff/Cf/z value, and temperature-dependent properties. Data code 3 is the default B31.3 selection; other source codes are retained as numeric identifiers because the supplied export does not identify their standards or editions. Verify code applicability, edition, product form and condition before engineering use. This data is provisional, not certified code table data.

Regenerate from the authorized extracted text:

```sh
python3 scripts/import-iso-material-library.py C2MAT2.OUT.txt pipetools/data/iso-materials/v1
```

Source temperature is °C (converted to °F at the ISO solver interface). Stress/modulus/strength fields in kPa are divided by 1000 for MPa. Density in kg/cm³ is multiplied by 1,000,000 for kg/m³. Thermal coefficient remains per °C. Missing cells remain null, with no extrapolation across missing data or beyond covered temperatures. Differential strain assumes the source coefficients represent mean/secant coefficients referenced to 21°C: the source export does not specify this basis, so it must be verified or an explicit sourced thermal curve supplied. No UTS/Sy/allowable is invented when absent.

## Lookup and latency

- The model's declared material number (including UXML MATERIAL-NUMBER, MATERIAL-NO and MAT-NO) or exact normalized material name resolves within its declared code, or the selected default code. ASME B31.3 and B31.3 resolve to numeric code 3. Unsupported code, conflicting number/name, missing record and distinct duplicate matches are reported rather than guessed.
- Imported project exact-material registries take precedence; explicit sourced Sc/Sh overrides take precedence over the library. OPE1 and OPE2 each resolve Sh at the applicable operating temperature, with Sc evaluated at the installation temperature. A mapped or declared material with missing data has an unassessed allowable rather than a fabricated allowable. Generic screening remains available for legacy generic labels.
- Code-sharded JSON is requested only when needed for a model or material picker. The versioned URL is cached for the tab, failed loads can be retried, and only assigned records and their IDs enter the solver worker configuration. No full database is attached to a project, eagerly loaded on startup, or copied into a solve request.

In Edit mode, choose a C2MAT record under **Process → Pressure design → Material** or
from the **Material** cell in **Model and inputs**. The choices show the designation,
source code and material number. An exact UXML match is selected automatically.
Edits, fill down and UXML export carry the selected identity, including the explicit
source code. Clearing a material removes the prior designation and number.

## Display and controls

Settings: Support loads (actions on support/steel) is ON by default; Support reactions (load on pipe) is independently selectable. Support loads reverse the sign of all six support-on-pipe force/moment components, including range endpoint values. The underlying results and canonical exports remain support-on-pipe; this is a display-only convention change. Units: N and N·m in the tables, N and N·mm in canonical solver results.

The SIF/flexibility report uses the current theme's panel/text/border palette.

Home / End / Page Up / Page Down navigate first / last / previous / next model node when focus is in the 3D Iso Draw workbench in View and Edit. Delete opens the existing guarded delete workflow; in View it asks to switch to Edit before deletion, so read-only mode is preserved. Escape retires active operations and drafts, stops a running solve/animation, and leaves model data unchanged. Navigation/delete keys do not override normal text entry.

## Qualification

The new cumulative phase-13 gate covers source record counts and schema, exact/ambiguous/missing identities, UXML attributes, corrected B31.3 source properties, OPE1/OPE2 solver cases, out-of-range handling, support signs and keyboard ordering/cancellation. The data source and conversion assumptions must undergo project-specific engineering review before production use.
