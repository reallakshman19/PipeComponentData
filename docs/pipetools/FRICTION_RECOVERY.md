# Friction analysis in 3D Iso Draw

Choose **Default · Auto** for the piping load cases. When contact is present the default follows sustained equilibrium into each operating profile separately. HYD remains independent. Changing the basis to Independent, disabling friction or suppressing the initial sustained ramp changes the solution being requested. Check the saved settings when opening an older model.

**Advanced · Spatial** offers three paths.

- **Direct static equilibrium** solves the configured frame. Explicit contact stages from the Engineering Table still apply.
- **Replay Auto load cases** uses the same supported frame case definitions, contact settings, allowable data and companion checks. The exact replay requires unchanged model data, material assignments and solver controls. The popup switches to this path for a failed case suite.
- **Thermal cycle** is a diagnostic on the base operating profile. It seats the pipe under sustained loads, heats to the model thermal strain, cools to zero thermal strain, reverses to a negative factor and reheats to full thermal strain. Weight and pressure remain at the sustained level after seating. The default reverse factor is −0.1. This scales the thermal strain vector and does not establish new material properties at a different temperature. Confirm the actual temperature and load sequence before engineering use. A path with no thermal strain cannot test thermal reversal.

The Engineering Table exposes spatialPath, reverseThermalFactor, contactRecovery and the contact controls under Settings. Individual support faces, gaps, normal and tangential stiffness and coefficients can be reviewed under Nodes. A change to a mapped SHOE support requires review of the affected mapping.

## Convergence and retries

An automatic sustained ramp starts at 10%. Auto tries the full operating increment first, then retries at 10% if needed. A cycle takes at least four increments per thermal leg. The step controller uses fractions of the leg from its actual start, including on unloading. A rejected trial leaves the last accepted displacement and plastic reference intact. A failed full interval is never reported as an achieved endpoint. The default maximum is 64 attempts per leg, eight consecutive cutbacks and a minimum increment of 0.001 of that leg. Entering a fixed thermal count disables thermal cutbacks.

The coupled Coulomb method tests damped least-squares steps using a residual-decreasing line search. **Refine** bounds automatic thermal increments to 12.5% per leg, starts an enabled sustained ramp at 5% and expands the coupled line search. An explicit iteration limit always bounds the warm and cold trials together. Direct static and independent cases have no automatic history subdivision. The extended line search only applies to the coupled formulation.

The recovery dialog shows the failed load step, last accepted state when available, and trial contact reactions, limits and oscillations. **Apply and retry** reruns the model from the beginning with the displayed numerical controls. It preserves force and gap tolerances, stiffnesses, friction and restraints. Review the input if an iteration limit or refined run does not help. Check for unstable supports, conflicting contact directions, incorrect clearances or unrealistic spring stiffness. **Compare without friction** runs in a separate worker. Its output is diagnostic and does not replace the current run or its export.

## Local verification

Run from the repository root with the three reviewed input projects in a separate directory.

```powershell
node scripts/verify-iso-friction.mjs <review-folder> <output-folder>
node scripts/summarize-iso-friction.mjs <output-folder>
node scripts/verify-friction-popup.mjs <output-folder>/WT01-friction.json
node --test gates/ui-iso3d-*.gate.test.js gates/pipetools-iso3d-draw.gate.test.js
```

The browser script uses the local Playwright library and Microsoft Edge. It deliberately sets a one-iteration limit to exercise the failure dialog. The model script also accepts a filename prefix and a comma-separated subset of auto,static,cycle,refined,replay. The refined case uses eight fixed thermal increments per leg. Outputs include support vectors, reaction extrema, energy, contact residual issues and global force and moment checks. The complete flag concerns contact and balance only. Status, case ratios, unavailable cases and assessed coverage remain separate.

The test copies use μ = 0.30 for previously zero one-way faces on SKETCH and WT01, retain SYS-177A coefficients and use 10,000 N/mm as the default one-way tangential stiffness. All copies enable friction during the sustained ramp. The steel-on-steel coefficient is a representative scenario from the [LISEGA support catalog, clamp bases](https://www.lisega.de/wp-content/uploads/2020/01/Katalog-2020-ENG-Stand-2020-01-25-Optimierte-Zeichnungen.pdf#page=151). Actual surfaces, stiffnesses, guide gaps and reversal factors require project-specific confirmation. Reruns measure numerical sensitivity and cannot establish independent FEA accuracy or code compliance.
