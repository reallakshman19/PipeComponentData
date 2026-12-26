# PTS engineering checkpoint · 26 December 2026

Branch `checkpoint/pts-engineering-friction` starts at `9fa8b6e404bbfc23c85549625b0086af55647a4f`, verified against PTS main. The checkpoint is local. Publication, merge and deployment are pending.

[Master Index, 3D Iso Draw](https://docs.google.com/spreadsheets/d/1bOvI4ePx7P_4yBbsH6y482hrM2IVo8BXAcRxlopXEl0/edit#gid=251218&range=A10:K15) tracks this work separately from the historical PR58 scope.

## Review map

- [Engineering Table](ENGINEERING_TABLE.md) and [solver review](ISO_SOLVER_REVIEW.md) cover the input workspace, suggestions and UXML repairs. Preserve all ten reviewed SKETCH shoe assignments.
- [Fluid and component review](FLUID_AND_COMPONENT_REVIEW.md), [component recovery](COMPONENT_RECOVERY.md), [local solids](LOCAL_SOLID_REVIEW.md) and [combined loads](COMBINED_LOAD_REVIEW.md) document modelling boundaries and results. Retain the Auto S41 exceedance of 220.52 MPa against 219 MPa.
- [Friction controls](FRICTION_RECOVERY.md), [validation procedure](FRICTION_VALIDATION.md) and [results](FRICTION_RESULTS.md) document Auto and Advanced Spatial, thermal substeps, equilibrium checks and local exceptions. All three cycles completed. All assessments remain PARTIAL. At SYS-177A N190 the split between ideal restraints remains nonunique.

## Verification

The cumulative Phase 13 gate passed, including 207 tests in its final stage. The focused ISO suite passed 229 tests. Edge exercised popup recovery, table navigation, replay, isolated comparison and the full cycle. The exported decks and sustained schedules matched the three saved projects. The independent SciPy frame implementation shares element and load inputs. The aggregate 5% criterion does not certify individual supports or fitting stresses.

Local evidence archive `Friction-evidence.zip` contains 43 entries. SHA-256 is `2BB5AC9B75B1AF3DBF86A22D6941271E9791B6278DBA44FDB83E6EE05413FA95`. Keep reviewed projects and raw data outside the source tree.

## Merge sequence

1. Refresh origin/main and review the diff, especially solver defaults, units, input round trips, contact history and new scripts. Keep source projects out of the PR.
2. Review engineering exceptions, including S41, N190 and local errors listed in the results. Preserve failed attempts, PARTIAL coverage and limits. Obtain engineering disposition for design use separately.
3. After publication approval, push only the checkpoint branch and open a draft PR against PTS main. Attach the summary and reproduction steps. Check that CI exercises the thermal cycle.
4. Test the exact candidate with `npm run gate:phase13`, `npm test` and the browser checks. Repeat the three model comparisons if inputs, solver logic or base change. Resolve regressions before approval.
5. Merge only after explicit approval and green required checks. Verify the merged SHA and smoke-test import, editing, Auto and Spatial. If a regression is confirmed, prepare a revert of the merged change through review. Deployment is separate.
