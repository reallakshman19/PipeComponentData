export const BUNDLE_SUBTABS = Object.freeze([
  { id: 'loop', label: 'Loop Calculations', short: 'Loop' },
  { id: 'rack', label: 'Pipe Rack Calculation', short: 'Rack' },
  { id: 'simp', label: 'Simplified Method', short: 'Simplified 3D' },
  { id: 'screening2d', label: 'Analytical 2D Screening', short: '2D Screening' },
  { id: 'project', label: 'Shared Engineering Project', short: 'Project' },
  { id: 'db', label: 'Database', short: 'SPL2 DB' },
  { id: 'config', label: '2D Bundle Config', short: 'Config' },
  { id: 'debug', label: 'Diagnostics', short: 'Diagnostics' },
]);

export const SPL2_BUNDLE = Object.freeze({
  id: 'spl2-2d-bundle-native',
  label: '2D Bundle Calc',
  mode: 'inline-native',
  upstreamRepo: 'reallaksh19/Simplified_Analysis',
});

export function bundleSummary(config = SPL2_BUNDLE) {
  return `${config.label} · Inline Engine (${config.upstreamRepo})`;
}
