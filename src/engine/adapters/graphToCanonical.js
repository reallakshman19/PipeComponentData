import { compileAdapterGraph } from './adapterGraphCompiler.js';
import { expandFittingGeometry } from './fittingGeometry.js';
export function graphToCanonicalGeometry(source = {}, defaults = {}) {
  const finish=g=>defaults.deferFittingExpansion?g:expandFittingGeometry(g,defaults);
  if (source?.unit === 'mm' && Array.isArray(source.nodes) && Array.isArray(source.segments)) {
    return finish(source);
  }

  if (source?.nodes && !Array.isArray(source.nodes) && Array.isArray(source.segments)) {
    const unitScale = source.unit === 'in' ? 25.4 : source.unit === 'ft' ? 304.8 : source.unit==='m'?1000:source.unit==='mm'?1:NaN;
    const nodes = Object.entries(source.nodes).map(([id, n]) => ({
      id,
      x: Number(n.pos?.[0] ?? n.x ?? NaN) * unitScale,
      y: Number(n.pos?.[1] ?? n.y ?? NaN) * unitScale,
      z: Number(n.pos?.[2] ?? n.z ?? NaN) * unitScale,
      restraint: String(n.restraint || n.type || 'FREE').toUpperCase(),
      meta: n.meta || {},
    }));
    const segments = source.segments.map((s) => ({
      id: s.id,
      startNodeId: s.startNodeId ?? s.startNode,
      endNodeId: s.endNodeId ?? s.endNode,
      type: s.type || s.compType || 'PIPE',
      material: s.material || defaults.material,
      diameter: s.diameter ?? (s.od_in ? s.od_in * 25.4 : defaults.odMm),
      thickness: s.thickness ?? (s.wt_in ? s.wt_in * 25.4 : defaults.wallMm),
      meta: {
        ...(s.meta || {}),
        od_mm: s.meta?.od_mm ?? (s.od_in ? s.od_in * 25.4 : defaults.odMm),
        wall_mm: s.meta?.wall_mm ?? (s.wt_in ? s.wt_in * 25.4 : defaults.wallMm),
      },
    }));
    return finish({unit:'mm',nodes,segments});
  }

  if (Array.isArray(source?.components) && Array.isArray(source?.segments)) return finish(compileAdapterGraph(source,defaults));

  return { unit: 'mm', nodes: [], segments: [] };
}
