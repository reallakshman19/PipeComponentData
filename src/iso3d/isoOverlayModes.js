/** Pure zero-DOM Input & Result Heatmap Overlay modes & floating SVG Legend builder for 3D Iso Draw. */

import { straightPipePressureDesign } from './solvers/engine/props/pressureDesign.js';
import { isoSupportPresentation } from './isoSupportPresentation.js';
import { describeIsoPressureInputs } from './isoPressureInputLabels.js';

export const ISO_COLOR_MODES = Object.freeze([
  ['stress', 'Stress Ratio'],
  ['disp', 'Displacement'],
  ['type', 'Component Type'],
  ['length', 'Length'],
  ['support', 'Support Type'],
  ['temp', 'Operating Temp'],
  ['pressure', 'Internal Press'],
  ['od', 'OD & Schedule'],
  ['thickness', 'Wall Thickness (mm)'],
  ['material', 'Material'],
  ['wall', 'Code Wall %'],
]);

const PALETTE = ['#38bdf8', '#10b981', '#f59e0b', '#a855f7', '#f43f5e', '#14b8a6'];
const TYPE_COLORS = {
  PIPE: '#3b82f6', ELBOW: '#6366f1', TEE: '#a855f7', OLET: '#c084fc',
  REDUCER: '#f59e0b', VALVE: '#14b8a6', FLANGE: '#f43f5e', GASKET: '#f97316',
};
const MISSING_COL = '#64748b';
const pressureUnit = (units) => units?.pressureUnit === 'bar' || units?.pressureUnit === 'psi' ? units.pressureUnit : 'MPa';
const tempUnit = (units) => units?.tempUnit === 'C' ? 'C' : 'F';
const tempAs = (value, units) => tempUnit(units) === 'C' ? (value - 32) * 5 / 9 : value;
const pressureAs = (value, units) => value * ({ bar: 10, psi: 145.0377377, MPa: 1 }[pressureUnit(units)]);
const rounded = (value) => Number(value.toFixed(2));
const hasValue = v => (typeof v === 'number' || typeof v === 'string' && v.trim()) && Number.isFinite(Number(v));

export function isoInlineHardwareLabel(seg, lengthMm) {
  if (!['FLANGE', 'VALVE'].includes(seg.type)) return '';
  const length = Number.isFinite(lengthMm) && lengthMm > 0 ? `L ${rounded(lengthMm)} mm` : 'Length unset';
  const sourceMass = seg.meta?.massKg ?? seg.meta?.weightKg;
  const mass = hasValue(sourceMass) ? Number(sourceMass) : null;
  return `${length} · ${Number.isFinite(mass) && mass > 0 ? `${rounded(mass)} kg` : 'Weight unset'}`;
}

function bucketColor(val, cuts, cols) {
  if (val == null || !Number.isFinite(val)) return MISSING_COL;
  for (let i = 0; i < cuts.length; i++) if (val <= cuts[i]) return cols[i];
  return cols[cols.length - 1];
}

const positive = v => Number.isFinite(v) && v > 0;
const odFor = s => s.meta?.pipe?.od_mm ?? s.diameter;
const wallFor = s => s.meta?.pipe?.wall_mm ?? s.thickness;
const scheduleFor = s => s.meta?.schedule ?? s.meta?.pipe?.schedule;
const mm = n => String(Math.round(n * 1000) / 1000);

function uniqueSortedOds(doc) {
  return [...new Set((doc?.segments ?? []).map((s) => Math.round((odFor(s) || 0) * 10) / 10).filter((v) => v > 0))].sort((a, b) => a - b);
}

function wallAssessment(seg) {
  const m = seg?.meta ?? {};
  const od = odFor(seg), wt = wallFor(seg);
  const prefix = positive(wt) ? mm(wt) + 'mm · ' : '';
  const missing = readout => ({ color: MISSING_COL, readout, assigned: false });
  if (!positive(wt)) return missing('Unset Wall');
  if (String(seg.type ?? '').toUpperCase() !== 'PIPE' || m.arc || m.rigid) return missing(prefix+'Straight pipe only');
  if (!positive(od) || 2*wt >= od) return missing(prefix + 'Invalid/Unset OD');
  if (!Number.isFinite(m.internalMPa) || m.internalMPa < 0) return missing(prefix + 'Set internal pressure');
  if (!positive(m.allowableMPa)) return missing(prefix + 'Set allowable stress');
  const pd = straightPipePressureDesign({
    pressureMPa: m.internalMPa, odMm: od, nominalWallMm: wt, allowableMPa: m.allowableMPa,
    qualityFactor: m.qualityFactor, weldStrengthFactor: m.weldStrengthFactor,
    coefficientY: m.coefficientY, corrosionMm: m.corrosionMm, millTolerancePct: m.millTolerance, source:m.source,
  });
  if (!['PASSED','FAILED'].includes(pd.status) || !Number.isFinite(pd.utilization) || pd.warnings?.length) {
    const why = pd.missing?.length ? 'Set '+describeIsoPressureInputs(pd.missing) : 'Review pressure design basis';
    return missing(prefix + why);
  }
  const util=pd.utilization;
  return { color: bucketColor(util,[0.5,0.85,1],['#10b981','#f59e0b','#fb923c','#f43f5e']), readout: prefix + (util*100).toFixed(0)+'%', assigned:true };
}

export function resolveSegmentOverlayInfo(seg, doc, solveRes, mode = 'stress', odOrder = null, units = null) {
  const hasSpecs = seg.diameter > 0 && seg.thickness > 0;
  const m = seg.meta ?? {};
  if (mode === 'type') {
    const t = String(seg.type ?? 'PIPE').toUpperCase();
    return { color: TYPE_COLORS[t] ?? '#38bdf8', readout: t, assigned: true };
  }
  if (mode === 'length') return { color:TYPE_COLORS[seg.type] ?? '#38bdf8', readout:'Length', assigned:true };
  if (mode === 'support') return { color: MISSING_COL, readout: 'Support at nodes', assigned: true };
  if (mode === 'temp') {
    const t = m.tOperate;
    const assigned = Boolean(hasValue(t));
    const col = assigned ? bucketColor(Number(t), [100, 250, 500], ['#0ea5e9', '#10b981', '#f59e0b', '#f43f5e']) : MISSING_COL;
    return { color: col, readout: assigned ? `${rounded(tempAs(Number(t), units))} °${tempUnit(units)}` : 'Unset T', assigned };
  }
  if (mode === 'pressure') {
    const p = m.internalMPa;
    const assigned = Boolean(hasValue(p));
    const col = assigned ? bucketColor(Number(p), [0.001, 1.5, 5], ['#38bdf8', '#10b981', '#f59e0b', '#f43f5e']) : MISSING_COL;
    return { color: col, readout: assigned ? `${rounded(pressureAs(Number(p), units))} ${pressureUnit(units)}` : 'Unset P', assigned };
  }
  if (mode === 'od' || mode === 'thickness') {
    const od = odFor(seg), wt = wallFor(seg), sch = scheduleFor(seg);
    const validWall = positive(wt) && (!positive(od) || 2*wt < od);
    const tag = sch ? ` Sch${sch}` : '';
    if (mode === 'thickness') return { color: validWall ? bucketColor(wt,[6,10,14],['#0ea5e9','#10b981','#f59e0b','#f43f5e']) : MISSING_COL,
      readout: validWall ? `${mm(wt)}mm${sch ? ' ('+tag.trim()+')' : ''}` : positive(wt) ? 'Invalid Wall' : 'Unset Wall', assigned: validWall };
    const ods = odOrder ?? uniqueSortedOds(doc);
    const idx = ods.indexOf(Math.round(od * 10) / 10);
    const assigned = positive(od) && idx >= 0;
    return { color: assigned ? PALETTE[idx % PALETTE.length] : MISSING_COL, readout: assigned ? `Ø${mm(od)}${validWall ? '×'+mm(wt) : ' · Unset Wall'}${tag}` : 'Unset OD', assigned };
  }
  if (mode === 'material') {
    const mat = String(seg.material ?? m.material ?? '').trim();
    const assigned = Boolean(mat && hasSpecs);
    const col = !assigned ? MISSING_COL : /stainless|304|316/i.test(mat) ? '#10b981' : /alloy|chrome|inconel/i.test(mat) ? '#f59e0b' : '#3b82f6';
    return { color: col, readout: mat || 'Unset Mat', assigned };
  }
  if (mode === 'wall') return wallAssessment(seg);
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

export function buildIsoOverlayLegend(doc, solveRes, mode = 'stress', scaleTag = '', units = null) {
  const segs = doc?.segments ?? [];
  if (mode === 'support') {
    const types = new Map((doc?.nodes ?? []).map(node => isoSupportPresentation(node)).filter(n => n.kind !== 'FREE').map(n => [n.kind, { color: n.color, label: n.name }]));
    return { title: 'Support Type', items: types.size ? [...types.values()] : [{ color: MISSING_COL, label: 'No supports' }], missing: 0, scaleTag };
  }
  const odOrder = mode==='od' ? uniqueSortedOds(doc) : null;
  const missing = segs.filter((s) => !resolveSegmentOverlayInfo(s, doc, solveRes, mode, odOrder).assigned).length;
  const spec = {
    stress: { title: 'Stress Ratio', items: [['#0ea5e9', '40'], ['#10b981', '75'], ['#f59e0b', '100'], ['#f43f5e', '>100%']] },
    disp: { title: 'Disp / δmax', items: [['#0ea5e9', '25%'], ['#10b981', '55%'], ['#f59e0b', '85%'], ['#f43f5e', 'Peak']] },
    type: { title: 'Component Type', items: [...new Set(segs.map(s => String(s.type ?? 'PIPE').toUpperCase()))]
      .map(type => [TYPE_COLORS[type] ?? '#38bdf8', type.charAt(0) + type.slice(1).toLowerCase()]) },
    length: { title:'Length',items:[['#38bdf8','Installed']] },
    temp: { title: `Temp (°${tempUnit(units)})`, items: [[ '#0ea5e9',`≤${rounded(tempAs(100, units))}`], ['#10b981', rounded(tempAs(250, units))], ['#f59e0b', rounded(tempAs(500, units))], ['#f43f5e',`>${rounded(tempAs(500, units))}`]] },
    pressure: { title: `Press (${pressureUnit(units)})`, items: [['#38bdf8', '≈0'], ['#10b981', rounded(pressureAs(1.5, units))], ['#f59e0b', rounded(pressureAs(5, units))], ['#f43f5e', `>${rounded(pressureAs(5, units))}`]] },
    od: { title: 'Pipe OD/Sch', items: uniqueSortedOds(doc).map((od, i) => [PALETTE[i % PALETTE.length], `Ø${mm(od)}`]) },
    material: { title: 'Material', items: [['#3b82f6', 'CS'], ['#10b981', 'SS'], ['#f59e0b', 'Alloy'], [MISSING_COL, 'Unset']] },
    thickness: { title: 'Wall Thickness (mm)', items: [['#0ea5e9','≤6'],['#10b981','≤10'],['#f59e0b','≤14'],['#f43f5e','>14']] },
    wall: { title: 'Code Wall %', items: [['#10b981', '≤50'], ['#f59e0b', '85'], ['#fb923c', '100'], ['#f43f5e', 'Fail']] },
  }[mode] ?? { title: 'Overlay', items: [] };

  const items = spec.items.filter(([color])=>color!==MISSING_COL).map(([color,label])=>({color,label}));
  if (mode==='od' && items.length>6) items.splice(6,items.length-6,{color:'#94a3b8',label:`+${items.length-6} OD`});
  if (missing > 0) items.push({ color: MISSING_COL, label: `${missing} Unset` });
  return { title: spec.title, items, missing, scaleTag };
}
