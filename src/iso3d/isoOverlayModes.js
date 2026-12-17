/** Pure zero-DOM Input & Result Heatmap Overlay modes & floating SVG Legend builder for 3D Iso Draw. */

import { straightPipePressureDesign } from './solvers/engine/props/pressureDesign.js';

export const ISO_COLOR_MODES = Object.freeze([
  ['stress', 'Stress Ratio'],
  ['disp', 'Displacement'],
  ['type', 'Component Type'],
  ['temp', 'Operating Temp'],
  ['pressure', 'Internal Press'],
  ['od', 'OD & Schedule'],
  ['material', 'Material'],
  ['wall', 'Code Wall %'],
]);

const PALETTE = ['#38bdf8', '#10b981', '#f59e0b', '#a855f7', '#f43f5e', '#14b8a6'];
const TYPE_COLORS = {
  PIPE: '#3b82f6', ELBOW: '#6366f1', TEE: '#a855f7', OLET: '#c084fc',
  REDUCER: '#f59e0b', VALVE: '#14b8a6', FLANGE: '#f43f5e', GASKET: '#f97316',
};
const MISSING_COL = '#64748b';

function bucketColor(val, cuts, cols) {
  if (val == null || !Number.isFinite(val)) return MISSING_COL;
  for (let i = 0; i < cuts.length; i++) if (val <= cuts[i]) return cols[i];
  return cols[cols.length - 1];
}

function uniqueSortedOds(doc) {
  return [...new Set((doc?.segments ?? []).map((s) => Math.round((s.diameter || 0) * 10) / 10).filter((v) => v > 0))].sort((a, b) => a - b);
}

function wallUtilForSeg(seg) {
  const m = seg?.meta ?? {};
  const od = m.pipe?.od_mm ?? seg.diameter;
  const wt = m.pipe?.wall_mm ?? seg.thickness;
  if (!(od > 0) || !(wt > 0) || !(m.internalMPa >= 0) || !(m.allowableMPa > 0)) return null;
  const pd = straightPipePressureDesign({
    pressureMPa: m.internalMPa, odMm: od, nominalWallMm: wt, allowableMPa: m.allowableMPa,
    qualityFactor: m.qualityFactor ?? 1, weldStrengthFactor: m.weldStrengthFactor ?? 1,
    coefficientY: m.coefficientY ?? 0.4, corrosionMm: m.corrosionMm ?? 0, millTolerancePct: m.millTolerance ?? 0,
  });
  return pd.utilization ?? (pd.requiredNominalMm != null && wt > 0 ? pd.requiredNominalMm / wt : null);
}

export function resolveSegmentOverlayInfo(seg, doc, solveRes, mode = 'stress', odOrder = null) {
  const hasSpecs = seg.diameter > 0 && seg.thickness > 0;
  const m = seg.meta ?? {};
  if (mode === 'type') {
    const t = String(seg.type ?? 'PIPE').toUpperCase();
    return { color: TYPE_COLORS[t] ?? '#38bdf8', readout: t, assigned: true };
  }
  if (mode === 'temp') {
    const t = m.tOperate;
    const assigned = t !== null && t !== undefined && Number.isFinite(Number(t));
    const col = assigned ? bucketColor(Number(t), [100, 250, 500], ['#0ea5e9', '#10b981', '#f59e0b', '#f43f5e']) : MISSING_COL;
    return { color: col, readout: assigned ? `${Number(t)}°` : 'Unset T', assigned };
  }
  if (mode === 'pressure') {
    const p = m.internalMPa;
    const assigned = p !== null && p !== undefined && Number.isFinite(Number(p));
    const col = assigned ? bucketColor(Number(p), [0.001, 1.5, 5], ['#38bdf8', '#10b981', '#f59e0b', '#f43f5e']) : MISSING_COL;
    return { color: col, readout: assigned ? `${Number(p).toFixed(2)}MPa` : 'Unset P', assigned };
  }
  if (mode === 'od') {
    const ods = odOrder ?? uniqueSortedOds(doc);
    const key = Math.round((seg.diameter || 0) * 10) / 10;
    const idx = ods.indexOf(key);
    const col = hasSpecs && idx >= 0 ? PALETTE[idx % PALETTE.length] : MISSING_COL;
    return { color: col, readout: hasSpecs ? `Ø${Math.round(seg.diameter)}${m.schedule ? ` Sch${m.schedule}` : ''}` : 'Unset OD', assigned: hasSpecs };
  }
  if (mode === 'material') {
    const mat = String(seg.material ?? m.material ?? '').trim();
    const assigned = Boolean(mat && hasSpecs);
    const col = !assigned ? MISSING_COL : /stainless|304|316/i.test(mat) ? '#10b981' : /alloy|chrome|inconel/i.test(mat) ? '#f59e0b' : '#3b82f6';
    return { color: col, readout: mat || 'Unset Mat', assigned };
  }
  if (mode === 'wall') {
    const util = wallUtilForSeg(seg);
    const assigned = util != null;
    const col = assigned ? bucketColor(util, [0.5, 0.85, 1.0], ['#10b981', '#f59e0b', '#fb923c', '#f43f5e']) : MISSING_COL;
    return { color: col, readout: assigned ? `W ${(util * 100).toFixed(0)}%` : 'Missing Wall/P/S', assigned };
  }
  if (mode === 'disp') {
    const disp = solveRes?.nodeDisplacements;
    const u1 = disp?.[seg.startNodeId], u2 = disp?.[seg.endNodeId];
    const maxD = Math.max(0.01, solveRes?.maxDispMm ?? 0);
    if (!u1 || !u2) return { color: hasSpecs ? '#38bdf8' : MISSING_COL, readout: 'Unsolved', assigned: Boolean(hasSpecs) };
    const mag = Math.max(Math.hypot(...u1), Math.hypot(...u2));
    const r = mag / maxD;
    return { color: bucketColor(r, [0.25, 0.55, 0.85], ['#0ea5e9', '#10b981', '#f59e0b', '#f43f5e']), readout: `${mag.toFixed(1)}mm`, assigned: true };
  }
  // Default 'stress'
  const st = solveRes?.elementStresses?.[seg.id];
  if (!hasSpecs) return { color: 'var(--iso-warn, #f59e0b)', readout: 'Missing Spec', assigned: false };
  if (!st || (st.ratio == null && st.stressMPa == null)) return { color: 'var(--iso-pipe, #38bdf8)', readout: 'Unsolved', assigned: true };
  if (!Number.isFinite(st.ratio)) return { color: MISSING_COL, readout: 'No allowable / ratio', assigned: false };
  const r = st.ratio;
  return { color: bucketColor(r, [0.4, 0.75, 1.0], ['#0ea5e9', '#10b981', '#f59e0b', '#f43f5e']), readout: `${(r * 100).toFixed(0)}%`, assigned: true };
}

export function buildIsoOverlayLegend(doc, solveRes, mode = 'stress', scaleTag = '') {
  const segs = doc?.segments ?? [];
  const missing = segs.filter((s) => !resolveSegmentOverlayInfo(s, doc, solveRes, mode).assigned).length;
  const spec = {
    stress: { title: 'Stress Ratio', items: [['#0ea5e9', '40'], ['#10b981', '75'], ['#f59e0b', '100'], ['#f43f5e', '>100%']] },
    disp: { title: 'Disp / δmax', items: [['#0ea5e9', '25%'], ['#10b981', '55%'], ['#f59e0b', '85%'], ['#f43f5e', 'Peak']] },
    type: { title: 'Component', items: [['#3b82f6', 'Pipe'], ['#6366f1', 'Elbow'], ['#a855f7', 'Tee'], ['#14b8a6', 'Valve']] },
    temp: { title: 'Temp (°F)', items: [['#0ea5e9', '≤100'], ['#10b981', '250'], ['#f59e0b', '500'], ['#f43f5e', '>500']] },
    pressure: { title: 'Press (MPa)', items: [['#38bdf8', '0'], ['#10b981', '1.5'], ['#f59e0b', '5.0'], ['#f43f5e', '>5.0']] },
    od: { title: 'Pipe OD/Sch', items: uniqueSortedOds(doc).slice(0, 4).map((od, i) => [PALETTE[i % PALETTE.length], `Ø${Math.round(od)}`]) },
    material: { title: 'Material', items: [['#3b82f6', 'CS'], ['#10b981', 'SS'], ['#f59e0b', 'Alloy'], [MISSING_COL, 'Unset']] },
    wall: { title: 'Code Wall %', items: [['#10b981', '≤50'], ['#f59e0b', '85'], ['#fb923c', '100'], ['#f43f5e', 'Fail']] },
  }[mode] ?? { title: 'Overlay', items: [] };

  const items = spec.items.map(([color, label]) => ({ color, label }));
  if (missing > 0 && !items.some((i) => i.color === MISSING_COL)) items.push({ color: MISSING_COL, label: `${missing} Unset` });
  return { title: spec.title, items: items.slice(0, 4), missing, scaleTag };
}
