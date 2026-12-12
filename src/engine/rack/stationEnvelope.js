const epsilon = 1e-8;
const intervalGap = (a, b) => Math.max(a[0] - b[1], b[0] - a[1]);
const signedDistance = (a, b) => a > 0 || b > 0 ? Math.hypot(Math.max(0, a), Math.max(0, b)) : Math.max(a, b);
const interpolate = (piece, t) => piece.a.map((a, i) => a + (piece.b[i] - a) * ((t - piece.t0) / (piece.t1 - piece.t0)));

function transverseGap(a, b) {
  const dy = Math.abs(a.center[1] - b.center[1]), dz = Math.abs(a.center[2] - b.center[2]);
  if (a.radius != null && b.radius != null) return Math.hypot(dy, dz) - a.radius - b.radius;
  if (a.radius == null && b.radius == null) return signedDistance(dy - a.halfY - b.halfY, dz - a.halfZ - b.halfZ);
  const circle = a.radius != null ? a : b, box = a.radius != null ? b : a;
  return signedDistance(dy - box.halfY, dz - box.halfZ) - circle.radius;
}

export function stationEnvelopeGap(a, b) {
  const axialGapMm = intervalGap(a.x, b.x), transverseGapMm = transverseGap(a, b);
  return { axialGapMm, transverseGapMm, gapMm: signedDistance(axialGapMm, transverseGapMm) };
}

export function coldStationEnvelope(footprint) {
  const { toleranceMm: tol, x, radius, halfY, halfZ } = footprint;
  return { ...footprint, x: [x[0] - tol, x[1] + tol], ...(radius != null ? { radius: radius + tol } : { halfY: halfY + tol, halfZ: halfZ + tol }),
    displacementMm: [0,0,0] };
}

function sampleFlange(footprint, model) {
  const samples = [];
  let error = 0, tilt = 0, center = null;
  for (const { memberId, fractions: [start, end], centerFraction } of footprint.spans) {
    let last = start;
    for (const piece of (model.byMember.get(memberId) ?? [])) {
      const lo = Math.max(start, piece.t0), hi = Math.min(end, piece.t1);
      if (hi <= lo + epsilon) continue;
      if (lo > last + epsilon) return null;
      last = Math.max(last, hi);
      const a = interpolate(piece, lo), b = interpolate(piece, hi);
      const cross = Math.hypot(b[1] - a[1], b[2] - a[2]);
      const length = Math.hypot(b[0] - a[0], cross);
      if (!(length > 0)) return null;
      tilt = Math.max(tilt, cross / length);
      error = Math.max(error, piece.geometryErrorMm ?? 0);
      samples.push(a,b);
      if (centerFraction >= lo - epsilon && centerFraction <= hi + epsilon) center = interpolate(piece, Math.min(hi, Math.max(lo, centerFraction)));
    }
    if (last < end - epsilon) return null;
  }
  return samples.length && center ? { samples, center, error, tilt } : null;
}

export function displacedStationEnvelope(footprint, model) {
  const shape = coldStationEnvelope(footprint);
  if (shape.attachment === 'Rack') return shape;
  const motion = model && sampleFlange(footprint, model);
  if (!motion) return null;
  const { samples, center, error, tilt } = motion;
  const axial = shape.toleranceMm + error + shape.radius * tilt;
  const radial = Math.max(...samples.map(p => Math.hypot(p[1] - center[1], p[2] - center[2]))) + error;
  return { ...shape, center, radius: shape.radius + radial,
    x: [Math.min(...samples.map(p => p[0])) - axial, Math.max(...samples.map(p => p[0])) + axial],
    displacementMm: center.map((value, i) => value - footprint.center[i]),
    enclosure: { axialAllowanceMm: axial, radialMotionAllowanceMm: radial, sampledPoints: samples.length } };
}

export function stationPipeModel(model) {
  if (!model) return null;
  const byMember = new Map();
  const envelopes = model.pieces.map(part => {
    if (!byMember.has(part.id)) byMember.set(part.id, []);
    byMember.get(part.id).push(part);
    const { a, b, radius } = part, dyz = Math.hypot(a[1] - b[1], a[2] - b[2]);
    const axial = radius * dyz / Math.hypot(a[0] - b[0], dyz) || 0;
    const pad = axial + (part.geometryErrorMm ?? 0);
    return { id: part.id, kind: 'pipe', center: a.map((value, i) => (value + b[i]) / 2),
      x: [Math.min(a[0], b[0]) - pad, Math.max(a[0], b[0]) + pad], radius: radius + dyz / 2 };
  });
  for (const parts of byMember.values()) parts.sort((a,b) => a.t0 - b.t0);
  return { byMember, envelopes, coverage: model.coverage, geometryAccuracy: model.geometryAccuracy };
}
