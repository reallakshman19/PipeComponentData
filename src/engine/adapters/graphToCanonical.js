export function graphToCanonicalGeometry(source = {}, defaults = {}) {
  if (source?.unit === 'mm' && Array.isArray(source.nodes) && Array.isArray(source.segments)) {
    return source;
  }

  if (source?.nodes && !Array.isArray(source.nodes) && Array.isArray(source.segments)) {
    const unitScale = source.unit === 'in' ? 25.4 : source.unit === 'ft' ? 304.8 : 1;
    const nodes = Object.entries(source.nodes).map(([id, n]) => ({
      id,
      x: Number(n.pos?.[0] ?? n.x ?? 0) * unitScale,
      y: Number(n.pos?.[1] ?? n.y ?? 0) * unitScale,
      z: Number(n.pos?.[2] ?? n.z ?? 0) * unitScale,
      restraint: String(n.type || n.restraint || 'FREE').toUpperCase(),
      meta: n.meta || {},
    }));
    const segments = source.segments.map((s) => ({
      id: s.id,
      startNodeId: s.startNodeId ?? s.startNode,
      endNodeId: s.endNodeId ?? s.endNode,
      type: s.type || s.compType || 'PIPE',
      material: s.material || defaults.material || 'Carbon Steel',
      diameter: s.diameter ?? (s.od_in ? s.od_in * 25.4 : defaults.odMm),
      thickness: s.thickness ?? (s.wt_in ? s.wt_in * 25.4 : defaults.wallMm),
      meta: {
        ...(s.meta || {}),
        od_mm: s.meta?.od_mm ?? (s.od_in ? s.od_in * 25.4 : defaults.odMm),
        wall_mm: s.meta?.wall_mm ?? (s.wt_in ? s.wt_in * 25.4 : defaults.wallMm),
      },
    }));
    return { unit: 'mm', nodes, segments };
  }

  if (Array.isArray(source?.components) && Array.isArray(source?.segments)) {
    const compMap = new Map(source.components.map((c) => [c.id, c]));
    const nodes = [];
    const seen = new Set();
    const segments = [];
    for (const seg of source.segments) {
      if (seg.type === 'SUPPORT_ASSOCIATION') continue;
      const comp = compMap.get(seg.componentId);
      if (!comp) continue;
      const p1 = comp.ports?.[0]?.point || [0, 0, 0];
      const p2 = comp.ports?.[1]?.point || [comp.derived?.dimensions?.lengthMm || 1000, 0, 0];
      const id1 = `${comp.id}:P1`;
      const id2 = `${comp.id}:P2`;
      if (!seen.has(id1)) { seen.add(id1); nodes.push({ id: id1, x: p1[0], y: p1[1], z: p1[2], restraint: nodes.length === 0 ? 'ANCHOR' : 'FREE' }); }
      if (!seen.has(id2)) { seen.add(id2); nodes.push({ id: id2, x: p2[0], y: p2[1], z: p2[2], restraint: 'FREE' }); }
      const d = comp.derived?.dimensions || {};
      segments.push({
        id: seg.id,
        startNodeId: id1,
        endNodeId: id2,
        type: comp.type || 'PIPE',
        material: comp.normalized?.material || defaults.material || 'Carbon Steel',
        diameter: d.odMm ?? defaults.odMm ?? 219.1,
        thickness: d.wallMm ?? defaults.wallMm ?? 8.18,
        meta: { od_mm: d.odMm ?? defaults.odMm ?? 219.1, wall_mm: d.wallMm ?? defaults.wallMm ?? 8.18 },
      });
    }
    return { unit: 'mm', nodes, segments };
  }

  return { unit: 'mm', nodes: [], segments: [] };
}
