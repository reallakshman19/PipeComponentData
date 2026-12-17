/** Lightweight UI solver mode labels (keeps initial bundle free of full 13-solver graph). */

export const ISO3D_UI_SOLVER_MODES = Object.freeze([
  { id: 'AUTO', label: 'Auto (Combined Check)' },
  { id: 'piping-load-cases', label: 'B31.3 Load Cases (Rank #1)' },
  { id: 'spatial-frame-3d', label: '6-DOF FEA (Rank #2)' },
  { id: 'gc3d-cantilever', label: 'GC3D / Branch Screen (Rank #3)' },
  { id: 'physical-flexibility-cases', label: 'Physical Flexibility' },
  { id: 'contact-history', label: 'Contact History' },
  { id: 'modal-frame-3d', label: 'Modal 3D' },
  { id: 'straight-pipe-pressure-design', label: 'Pressure Wall Check' },
  { id: 'piping-stress-project', label: 'Stress Project' },
  { id: 'response-spectrum-3d', label: 'Response Spectrum' },
  { id: 'equipment-loads', label: 'Equipment Loads' },
  { id: 'simplified-2d', label: 'Simplified 2D' },
]);
