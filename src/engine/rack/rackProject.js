import { MM_PER_FT, UNIT_CONTRACTS } from '../units.js';
import { projectRackLineToCanonical } from '../adapters/rackToCanonical.js';
import { solveSpatialFrameKernel } from '../frame/solveSpatialFrame.js';
import { solvePipeRackKernel } from './loopOrder.js';
import { solveRackLayoutKernel } from './rackLayout.js';

function segDist3D(a1, a2, b1, b2) {
  let q = 0;
  for (let i = 0; i < 3; i += 1) {
    const lo = Math.max(Math.min(a1[i], a2[i]), Math.min(b1[i], b2[i]));
    const hi = Math.min(Math.max(a1[i], a2[i]), Math.max(b1[i], b2[i]));
    q += Math.max(0, lo - hi) ** 2;
  }
  return Math.sqrt(q);
}

export function solveRackProjectKernel(project = {}, assets = {}) {
  const lines = project.lines || [];
  const g = project.globalSettings || {};
  const ss = project.structuralSettings || {};
  const bays = Array.isArray(g.bays) && g.bays.length
    ? g.bays
    : [{ id: 'B1', spanFt: g.anchorDistanceFt ?? 200, centerFraction: 0.5 }];

  if (!lines.length || bays.some((b) => !(Number(b.spanFt) > 0))) {
    return { methodId: 'RACK_MULTI_BAY_SPATIAL_PROJECT', status: 'UNDEFINED', warnings: ['Rack needs >=1 line and positive bay spans.'], results: { bayResults: [], frameResults: {}, supportGroups: {}, clearancePairs: [] } };
  }

  const maxSpan = Math.max(...bays.map((b) => Number(b.spanFt)));
  const layout = solveRackLayoutKernel(lines, { ...g, anchorDistanceFt: maxSpan }, ss, assets);
  const warnings = [...(layout.diagnostics || []).map((d) => d.message)];
  const clearance = Number(ss.rackSpacingMargin ?? 75);
  const bayResults = [];
  const geometries = {};

  let startMm = 0;
  for (const bay of bays) {
    const baySpanFt = Number(bay.spanFt);
    const loopRes = solvePipeRackKernel(lines, { ...g, anchorDistanceFt: baySpanFt }, g.methodology ?? 'GUIDED_CANTILEVER', {}, assets);
    const bayLines = [];
    for (const item of loopRes.lines) {
      const pos = layout.layout.find((p) => p.id === item.id && !p.isFutureSlot);
      if (!pos) continue;
      const wMm = item.dimensions.W_ft * MM_PER_FT;
      const hMm = item.dimensions.H_ft * MM_PER_FT;
      const geom = projectRackLineToCanonical(item, {
        bay: { ...bay, spanFt: baySpanFt, startMm },
        x_mm: pos.x_mm, y_mm: pos.y_mm, widthMm: wMm, heightMm: hMm,
        globalSettings: g, assets,
      });
      if (!geom) continue;
      bayLines.push({ id: item.id, bayId: bay.id, tier: pos.tier, widthMm: wMm, heightMm: hMm, baselineMm: pos.x_mm, elevationMm: pos.y_mm, requiredLengthFt: item.dimensions.L_req_ft });
      const target = geometries[item.id] ??= { unit: 'mm', nodes: [], segments: [] };
      const existingEnd = target.nodes.at(-1);
      if (!existingEnd) {
        target.nodes.push(...geom.nodes);
        target.segments.push(...geom.segments);
      } else {
        target.nodes.push(...geom.nodes.slice(1));
        target.segments.push({ ...geom.segments[0], startNodeId: existingEnd.id }, ...geom.segments.slice(1));
      }
    }
    bayResults.push({ id: bay.id, spanFt: baySpanFt, startMm, endMm: startMm + baySpanFt * MM_PER_FT, lines: bayLines, sortedLineIds: loopRes.sortedLineIds });
    startMm += baySpanFt * MM_PER_FT;
  }

  const frameResults = {};
  const supportGroups = {};
  for (const [id, model] of Object.entries(geometries)) {
    const res = solveSpatialFrameKernel(model, { accelerationMmS2: g.accelerationMmS2 ?? [0, 0, -9806.65], ...(g.frameSettings || {}) });
    frameResults[id] = res;
    warnings.push(...(res.warnings ?? []).map(message => `${id}: ${message}`));
    for (const n of model.nodes) {
      const grp = n.meta?.rackGroup;
      if (!grp) continue;
      const r = res.results.nodeResults[n.id]?.reaction;
      if (!r) continue;
      const f = supportGroups[grp] ??= { id: grp, stationMm: n.x, elevationMm: n.z, forceN: [0, 0, 0], momentNmm: [0, 0, 0], contributors: [] };
      const y = n.y;
      const transferred = [r[3] + y * r[2], r[4], r[5] - y * r[0]];
      for (let i = 0; i < 3; i += 1) {
        f.forceN[i] += r[i];
        f.momentNmm[i] += transferred[i];
      }
      f.contributors.push({ lineId: id, nodeId: n.id, x_mm: n.x, y_mm: n.y, z_mm: n.z, reaction: r });
    }
  }

  const clearancePairs = [];
  const ids = Object.keys(geometries);
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const a = geometries[ids[i]];
      const b = geometries[ids[j]];
      const an = new Map(a.nodes.map((n) => [n.id, [n.x, n.y, n.z]]));
      const bn = new Map(b.nodes.map((n) => [n.id, [n.x, n.y, n.z]]));
      let minClear = Infinity;
      let critical = null;
      for (const sx of a.segments) {
        for (const sy of b.segments) {
          const d = segDist3D(an.get(sx.startNodeId), an.get(sx.endNodeId), bn.get(sy.startNodeId), bn.get(sy.endNodeId))
            - (sx.meta.od_mm + sy.meta.od_mm) / 2 - (sx.meta.insulationMm || 0) - (sy.meta.insulationMm || 0);
          if (d < minClear) { minClear = d; critical = [sx.id, sy.id]; }
        }
      }
      clearancePairs.push({ a: ids[i], b: ids[j], minimumClearanceMm: minClear, criticalSegments: critical, requestedClearanceMm: clearance });
      if (minClear < clearance) warnings.push(`${ids[i]}/${ids[j]}: 3D static clearance ${minClear.toFixed(0)}mm < ${clearance}mm.`);
    }
  }

  const totalMassKg = Object.values(frameResults).reduce((s, r) => s + (r.results?.totalMassKg ?? 0), 0);
  const totalSupportForceN = Object.values(supportGroups).reduce((acc, grp) => acc.map((v, i) => v + grp.forceN[i]), [0, 0, 0]);
  const maxResidual = Math.max(0, ...Object.values(frameResults).map((r) => r.residualMetrics?.freeResidualMax ?? 0));
  const status = Object.keys(frameResults).length === lines.length && layout.status !== 'NOT_QUALIFIED' ? 'CALCULATED'
    : Object.keys(frameResults).length ? 'PARTIAL' : 'UNDEFINED';

  return {
    methodId: 'RACK_MULTI_BAY_SPATIAL_PROJECT',
    engineeringLevel: 'LINEAR_ELASTIC_FRAME',
    unitSystem: UNIT_CONTRACTS.METRIC_FRAME,
    status,
    warnings: [...new Set(warnings)],
    residualMetrics: { freeResidualMax: maxResidual },
    formulaIds: ['PIPERACK_LOOP_ORDER', 'EULER_BERNOULLI_3D_12X12', 'RACK_BENT_LOAD_TRANSFER'],
    results: { layout, bayResults, geometries, frameResults, supportGroups, clearancePairs, totalMassKg, totalSupportForceN },
  };
}
