# Friction validation on three reviewed models

The thermal legs are heating, cooling, reversal to −10% and reheating. Each leg has eight saved increments. The sustained ramp precedes heating. Errors compare the full set of nodal translations and contact vectors at matching loads. The tables use the largest relative Euclidean error across saved states. See FRICTION_VALIDATION.md for scope and reproduction.

These are numerical comparisons using shared element data. All PTS stress assessments remain PARTIAL. Ratios above 1 are over their assessed limit.

## SYS-177A

42 saved states · 725 nodes · 74 contact faces · 32 PTS increments per leg

| Reference steps per leg | Translation % | Face normal % | Friction % | Nodal total % | Peak iterations |
|---:|---:|---:|---:|---:|---:|
| 32 | 6.2597e-06 | 0.45656 | 3.6227 | 8.9444e-06 | 86 |
| 64 | 0.46257 | 0.51685 | 3.854 | 0.29151 | 86 |
| 128 | 0.70652 | 0.52719 | 3.6984 | 0.47587 | 86 |

### Endpoints against the finest reference

| State | Motion % | Normal % | Friction % | Total % | Worst friction difference N | Face | PTS ratio | Member |
|---|---:|---:|---:|---:|---:|---|---:|---|
| SUS | 6.231e-06 | 0.04626 | 0.2733 | 8.937e-06 | 84.61 | N190:X:bilateral | 1.2969 | S56 |
| OPE | 0.157 | 0.3465 | 2.17 | 0.06539 | 827.2 | N190:X:bilateral | 1.3057 | S56 |
| COOL | 0.3893 | 0.1044 | 0.9538 | 0.08504 | 240.6 | N190:X:bilateral | 1.2899 | S56 |
| REVERSE | 0.347 | 0.04875 | 0.5021 | 0.06175 | 83.25 | N233:X:1 | 1.2934 | S56 |
| REHEAT | 0.2472 | 0.4994 | 2.849 | 0.07364 | 1099 | N190:X:bilateral | 1.3193 | S56 |

Against 128 increments, 87 face observations with at least 100 N of reference friction exceed 5% local error. 59 observations below 100 N differ by over 5 N. All observations are included in the aggregate and local CSVs.

N190:X:bilateral peak frictionN difference was 1098.872 N at REHEAT.
N190 peak resultantN difference was 22.328 N at REHEAT@4/8.

N190 has intersecting ideal constraints. The contact law does not uniquely identify the force split in sticking directions. Do not size individual faces from the total reaction alone.

## SKETCH

42 saved states · 494 nodes · 18 contact faces · 256 PTS increments per leg

| Reference steps per leg | Translation % | Face normal % | Friction % | Nodal total % | Peak iterations |
|---:|---:|---:|---:|---:|---:|
| 256 | 0.0036721 | 0.0032957 | 0.0081931 | 0.003707 | 10 |
| 512 | 0.017881 | 0.02684 | 0.58978 | 0.078762 | 10 |

### Endpoints against the finest reference

| State | Motion % | Normal % | Friction % | Total % | Worst friction difference N | Face | PTS ratio | Member |
|---|---:|---:|---:|---:|---:|---|---:|---|
| SUS | 0.0003343 | 0.0003454 | 0.0006271 | 0.0003596 | 0.04701 | N105:Z:-1 | 3.0445 | S70 |
| OPE | 0.005571 | 0.02638 | 0.1011 | 0.01269 | 6.153 | N105:Z:-1 | 9.2804 | S55 |
| COOL | 0.01691 | 0.02202 | 0.4553 | 0.07476 | 31.07 | N109:rest | 3.0446 | S70 |
| REVERSE | 0.01788 | 0.01749 | 0.3968 | 0.06015 | 30.82 | N109:rest | 3.0445 | S70 |
| REHEAT | 0.005629 | 0.02684 | 0.09631 | 0.01109 | 5.983 | N105:Z:-1 | 9.2651 | S55 |

Against 512 increments, 0 face observations with at least 100 N of reference friction exceed 5% local error. 0 observations below 100 N differ by over 5 N. All observations are included in the aggregate and local CSVs.

N109 cooled friction differs by 31.065 N (2.332%). All ten reviewed shoe mappings remain in the project.

## WT01

38 saved states · 108 nodes · 6 contact faces · 64 PTS increments per leg

| Reference steps per leg | Translation % | Face normal % | Friction % | Nodal total % | Peak iterations |
|---:|---:|---:|---:|---:|---:|
| 64 | 5.5526e-08 | 5.6004e-08 | 8.2266e-08 | 5.6437e-08 | 19 |
| 128 | 0.75022 | 0.1928 | 1.1552 | 0.32814 | 19 |

### Endpoints against the finest reference

| State | Motion % | Normal % | Friction % | Total % | Worst friction difference N | Face | PTS ratio | Member |
|---|---:|---:|---:|---:|---:|---|---:|---|
| SUS | 3.726e-09 | 1.566e-09 | 5.628e-09 | 1.648e-09 | 7.76e-08 | N39:rest | 0.8207 | S16 |
| OPE | 0.01159 | 0.005215 | 0.06222 | 0.01856 | 5.404 | N37:Y:-1 | 1.3877 | S16 |
| COOL | 0.1442 | 0.008767 | 0.1231 | 0.03636 | 6.493 | N37:Z:-1 | 0.8566 | S16 |
| REVERSE | 0.08361 | 0.006043 | 0.0825 | 0.0244 | 4.277 | N37:Z:-1 | 0.7464 | S16 |
| REHEAT | 0.01341 | 0.006037 | 0.07193 | 0.02146 | 6.255 | N37:Y:-1 | 1.3877 | S16 |

Against 128 increments, 1 face observations with at least 100 N of reference friction exceed 5% local error. 0 observations below 100 N differ by over 5 N. All observations are included in the aggregate and local CSVs.

## Rejected trials and limitations

SYS-177A stopped during cooling in an earlier 300-iteration, eight-increment trial. Raising the cap to 600 completed that path but left a large load-step effect. SKETCH also rejected an earlier 128-increment trial. Failed histories are included under attempts and are excluded from completed comparisons.

An earlier condensed SYS-177A reference missed a support position by 0.0066 mm. Subsequent 128-increment trials exceeded the force residual at N233 and N303. These trials were rejected. The direct constrained reference and improved summation passed the unchanged 1e-6 N and 1e-7 mm contact checks.

No fitting stress, pressure recovery or material allowables have been independently verified here. The cycle files contain scenario assumptions. Confirm actual surface coefficients, gap values and operating loads before design use.
