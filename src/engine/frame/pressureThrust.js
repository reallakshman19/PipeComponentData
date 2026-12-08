const isFiniteNum = (v) => typeof v === 'number' && Number.isFinite(v);

export function resolvePressureThrusts(settings = {}, nodeIndex = new Map(), dims = 3) {
  const specs = Array.isArray(settings.pressureThrusts) ? settings.pressureThrusts : [];
  const loads = new Map();
  const records = [];
  const warnings = [];

  for (const item of specs) {
    if (!item || !nodeIndex.has(item.nodeId)) {
      warnings.push(`Pressure thrust target node '${item?.nodeId ?? '?'}' missing; skipped.`);
      continue;
    }
    const f = item.forceN;
    if (!Array.isArray(f) || f.length < dims || !f.slice(0, dims).every(isFiniteNum)) {
      warnings.push(`Pressure thrust vector on ${item.nodeId} invalid; skipped.`);
      continue;
    }
    const prev = loads.get(item.nodeId) || Array(dims).fill(0);
    const summed = prev.map((v, i) => v + f[i]);
    loads.set(item.nodeId, summed);
    records.push({ nodeId: item.nodeId, forceN: f.slice(0, dims) });
  }
  return { loads, records, warnings };
}
