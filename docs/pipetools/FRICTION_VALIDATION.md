# Spatial thermal cycle validation

## Scope

Use Advanced → Spatial → Thermal cycle. The Engineering Table and solver settings expose thermal substeps per increment. Each substep carries forward the accepted displacement or plastic slip reference. The solver holds the mechanical loads constant, interpolates the thermal load vector, and keeps the solution at the end of each requested increment. A rejected increment cannot advance the history. More substeps cost time and can change the physical slip history. The default is one. A retry in the popup can increase this value without changing friction, gaps or tolerances.

The verification copies start with sustained gravity and pressure, then scale the model's thermal load through 0 → 1 → 0 → −0.1 → 1. The reversal is a scenario, not a plant operating record. The scripts preserve existing SYS-177A coefficients and assume μ = 0.30 for previously frictionless one-way contacts on WT01 and SKETCH. The default one-way stiffness is 10,000 N/mm. All ten reviewed SKETCH shoe mappings remain in place. Confirm these assumptions before design use.

## Reproduction

From the checkout, use Node and a Python environment with NumPy and SciPy. Put the reviewed input files ending in `-review.json` in a separate input directory. Use fresh output directories to avoid confusing old files with a failed rerun.

```powershell
$env:PTS_MAX_ITERATIONS='300'
$env:PTS_SUBSTEPS='4'
node scripts/verify-iso-friction.mjs input results SYS refined
$env:PTS_SUBSTEPS='32'
node scripts/verify-iso-friction.mjs input results SKETCH refined
$env:PTS_SUBSTEPS='8'
node scripts/verify-iso-friction.mjs input results WT01 refined
node scripts/export-friction-input.mjs results results
$env:PTS_MODEL='SYS*'
python scripts/reference-friction.py results 32 64 128
$env:PTS_MODEL='SK*'
python scripts/reference-friction.py results 256 512
$env:PTS_MODEL='WT*'
python scripts/reference-friction.py results 64 128
node scripts/compare-friction.mjs results . SYS-177A 128
node scripts/compare-friction.mjs results . SKETCH 512
node scripts/compare-friction.mjs results . WT01 128
```

The Python script is a separate static frame implementation. It takes element stiffness matrices, local axes, mechanical and thermal loads, boundary inputs and the sustained load schedule from PTS. It assembles a new sparse system, enforces rigid links and seated normals with Lagrange multipliers, changes the active set and solves the friction disks with SciPy. It receives no PTS displacement, contact force or active-set solution. It supports the Cartesian contacts and fixed load basis in these three decks. It checks clearance, friction direction, cone limits and normalized frame residuals before saving a completed reference.

## Reading results

Compare saved PTS increments at identical load factors on the same leg. For each field the percentage is 100 times the Euclidean norm of the differences divided by the norm of the full reference field. The maximum over saved increments is the reported error. The 5% target applies separately to translations, face normals, tangential forces and summed contact forces per node. Local files also show absolute differences, including small and zero reference values. For normal forces the first numeric component is the signed scalar.

A restrained node may have several legitimate ways of sharing a reaction between ideal friction and a transverse constraint. At SYS-177A N190 review the total and each face. A matching total cannot establish the individual face split. SKETCH N109 needs finer increments to capture unloading and resticking.

The comparison checks the assembly and quasi-static contact response. It shares the element formulation and loads, so it cannot independently verify material inputs, stress recovery, fitting stresses, code compliance or real surface properties. PARTIAL and over-limit assessments remain in the PTS results.
