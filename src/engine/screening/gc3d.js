import { UNIT_CONTRACTS } from '../units.js';
import { circularSection } from '../props/sectionProps.js';
import { resolveMaterialThermalProps } from '../props/materialProps.js';
import { getSifData } from './sif.js';

export function solveGc3dKernel(payload = {}) {
  const nodes = Array.isArray(payload.nodes)
    ? Object.fromEntries(payload.nodes.map((n) => [n.id, { pos: [n.x, n.y, n.z], type: (n.restraint || 'free').toLowerCase() }]))
    : (payload.nodes || {});
  const segs = payload.segments || [];
  const p = payload.params || {};
  const toIn = payload.unit === 'mm' ? 1 / 25.4 : payload.unit === 'ft' ? 12 : 1;

  const tOp = p.tOperate ?? (p.deltaT_F ? p.deltaT_F + 70 : 300);
  const tInst = p.tInstall ?? 70;
  const mat = resolveMaterialThermalProps(p.material || 'Carbon Steel', tOp, tInst);
  const E_psi = p.E_psi ?? mat?.E_psi;
  const expInPerFt = p.alpha_in_in_F != null ? p.alpha_in_in_F * (tOp - tInst) : (mat?.expansionInPer100ft / 1200);
  if(!(E_psi>0)||!Number.isFinite(expInPerFt))return {status:'MISSING_DATA',warnings:['Material modulus or thermal expansion unavailable; supply an explicit material basis.'],results:{legResults:[],nodeResults:[]}};
  const sc = p.Sc_psi ?? 20000;
  const sh = p.Sh_psi ?? 20000;
  const f = p.f ?? 1;
  const sa = p.Sa_psi ?? f * (1.25 * sc + 0.25 * sh);
  const frictionMult = payload.methodology === '2D_BUNDLE' ? 1 + (p.frictionFactor ?? 0.3) : 1;

  const axisSpans = { X: 0, Y: 0, Z: 0 };
  const segGeom = segs.map((s) => {
    const a = nodes[s.startNode ?? s.startNodeId]?.pos || [0, 0, 0];
    const b = nodes[s.endNode ?? s.endNodeId]?.pos || [0, 0, 0];
    const d = [Math.abs(b[0] - a[0]) * toIn, Math.abs(b[1] - a[1]) * toIn, Math.abs(b[2] - a[2]) * toIn];
    const lengthIn = s.length_in ?? Math.hypot(...d);
    const axis = s.axis || (d[0] >= d[1] && d[0] >= d[2] ? 'X' : d[1] >= d[2] ? 'Y' : 'Z');
    axisSpans[axis] += lengthIn;
    return { seg: s, lengthIn, axis, odIn: s.od_in ?? (s.diameter ? s.diameter / 25.4 : p.od_in ?? 8.625), wtIn: s.wt_in ?? (s.thickness ? s.thickness / 25.4 : p.wt_in ?? 0.322) };
  });

  const deltaPerAxis = {
    X: Math.abs(expInPerFt * axisSpans.X),
    Y: Math.abs(expInPerFt * axisSpans.Y),
    Z: Math.abs(expInPerFt * axisSpans.Z),
  };

  const nodeStress = new Map(Object.keys(nodes).map((id) => [id, []]));
  const legResults = segGeom.map(({ seg, lengthIn, axis, odIn, wtIn }) => {
    const sec = circularSection({ od: odIn, wall: wtIn, corrosion: p.corrosionAllowance_in ?? 0, millTolerance: p.millTolerance_pct ?? 0 });
    if (!sec) throw new Error(`Invalid section on segment ${seg.id}`);
    const perpAxes = ['X', 'Y', 'Z'].filter((ax) => ax !== axis);
    const delta = Math.hypot(...perpAxes.map((ax) => deltaPerAxis[ax]));
    const sif = payload.includeSIF === false
      ? { k: 1, i_i: 1, R_e: 0 }
      : (payload.fittingData?.[seg.id] || getSifData(seg.compType || seg.type, { wallIn: wtIn, meanRadiusIn: sec.meanRadius }));
    const denom = (lengthIn ** 3) + 3 * (sif.k ?? 1) * (sif.R_e ?? 0) * (lengthIn ** 2);
    const forceLbf = denom > 0 ? ((12 * E_psi * sec.inertia * delta) / denom) * frictionMult : 0;
    const momentInLbf = (forceLbf * lengthIn) / 2;
    const sbPsi = momentInLbf / sec.sectionModulus;
    const sePsi = sbPsi * (sif.i_i ?? 1);
    const ratio = sa > 0 ? sePsi / sa : null;
    const aId = seg.startNode ?? seg.startNodeId;
    const bId = seg.endNode ?? seg.endNodeId;
    if (nodeStress.has(aId)) nodeStress.get(aId).push(sePsi);
    if (nodeStress.has(bId)) nodeStress.get(bId).push(sePsi);
    return { segmentId: seg.id, axis, lengthIn, deltaIn: delta, forceLbf, momentInLbf, Sb_psi: sbPsi, SE_psi: sePsi, ratio, sif };
  });

  const nodeResults = [...nodeStress.entries()].map(([id, vals]) => {
    const combinedPsi = Math.hypot(...vals);
    return { nodeId: id, combinedStressPsi: combinedPsi, allowablePsi: sa, ratio: sa > 0 ? combinedPsi / sa : null };
  });
  const criticalNode = nodeResults.reduce((best, cur) => (!best || cur.ratio > best.ratio ? cur : best), null);
  const maxRatio = criticalNode?.ratio ?? null;
  const status = maxRatio === null ? 'UNDEFINED' : maxRatio <= 1 ? 'SCREENING_ONLY' : 'FAILED';

  return {
    methodId: 'GC3D_GUIDED_CANTILEVER',
    engineeringLevel: 'SCREENING',
    unitSystem: UNIT_CONTRACTS.US_SCREENING,
    status,
    warnings: ['Perpendicular guided bending screening only; axial restraint, connected-frame equilibrium, and code stress range are not evaluated.'],
    formulaIds: ['GUIDED_CANTILEVER_F_12EID_OVER_L3', 'B31_3_SIF_FLEXIBILITY', 'NODE_VECTOR_STRESS_COMBINATION'],
    results: { legResults, nodeResults, criticalNode, maxRatio, allowablePsi: sa, overallResult: status },
  };
}
