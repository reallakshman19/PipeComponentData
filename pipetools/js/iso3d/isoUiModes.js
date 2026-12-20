/** Methods selectable in the 3D Iso Draw workbench. */

export const ISO3D_UI_SOLVER_MODES = Object.freeze([
  { id: 'AUTO', label: 'Auto (Combined Check)' },
  { id: 'ISO_CASES', label: 'Piping load cases · SUS to HYD' },
  { id: 'spatial-frame-3d', label: '6-DOF FEA · static frame' },
  { id: 'gc3d-cantilever', label: 'GC3D / Branch Screen' },
]);

export const isIsoUiSolverMode = mode => ISO3D_UI_SOLVER_MODES.some(entry => entry.id === mode);
export const restoreIsoSolverMode = mode => isIsoUiSolverMode(mode) ? mode : 'AUTO';
