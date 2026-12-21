# 3D Iso Draw reference benchmark

Run the analytical benchmark first. It checks straight-annulus axial, flexural, torsional, weight and thermal responses against closed-form solutions.

```sh
node scripts/iso-draw-analytical-benchmark.mjs
```

Use a saved 3D Iso Draw project JSON and a current Simplified Analysis 3D Calc Full report snapshot containing `mode`, `resultsStale`, and `activeReportContext`. Import the equivalent exchange into 3D Calc and record its source revision, case settings, and material and restraint assumptions. Store production fixtures and reports locally.

```sh
node scripts/iso3d-reference-benchmark.mjs project.json full-report.json --reference-revision REVISION --stages --output comparison.json
```

The command runs the isolated piping load cases with the saved project settings. `--config solver-settings.json` applies an explicit settings overlay for a controlled comparison. `--stages` records separate gravity-only, sustained, and operating responses. In Check → Contact settings, set the friction condition, structural wall basis, pressure extension, and bend pressure-correction defaults. Explicit piece and operating-case pressure inputs take precedence. Selecting nominal structural wall applies to the frame's stiffness, pressure extension and stress recovery. Code wall checks continue to apply the specified corrosion allowance and mill tolerance.

The report shows both geometry and support sets, applied frame properties, contact states, physical station coverage, signed reactions, displacement, and equilibrium. Use source identity and coordinates together to investigate mismatches. A sharp corner and the adjacent circular arc can have different reporting stations. Preserve the unpaired rows in the report.

The GH response gate uses a 0.01 mm physical matching tolerance and 10% normalized RMS error per output and case. It also compares paired governing peaks and signed components at the reference peaks and anchors. Absolute tolerances are 0.05 mm, 5 N and 1 N·m. Each case must converge with the same supports, and the candidate must satisfy force and moment equilibrium. `--strict` returns a failing exit code when the response gate fails, the basis is incomparable, or SUS and OPE1 comparison is incomplete. Global qualification remains incomplete until stresses and load-case ranges have like-for-like reference records.
