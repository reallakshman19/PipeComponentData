import { readFinite } from '../../validation/preSolveChecks.js';
import { buildClearanceBasis } from './clearanceBasis.js';

const tolerance = 1e-5;
const xyz = node => [node?.x, node?.y, node?.z];
const valid = point => point.every(Number.isFinite);
const range = (a, b) => [Math.min(a, b), Math.max(a, b)];
const numeric = value => readFinite(typeof value === 'string' ? value.trim() : value);

function longitudinalMembers(geometry) {
  const nodes = new Map((geometry?.nodes ?? []).map(n => [n.id, n]));
  return (geometry?.segments ?? []).flatMap(member => {
    const start = xyz(nodes.get(member.startNodeId)), end = xyz(nodes.get(member.endNodeId));
    if (member.meta?.arc || ['ELBOW','ARC','BEND'].includes(member.type) || !valid(start) || !valid(end) || Math.abs(end[0] - start[0]) <= tolerance
      || Math.hypot(end[1] - start[1], end[2] - start[2]) > tolerance) return [];
    return [{ member, start, end, x: range(start[0], end[0]) }];
  });
}

function locate(members, x, memberId) {
  const tracks = [];
  for (const part of members) {
    if (part.x[1] <= x[0] + tolerance || part.x[0] >= x[1] - tolerance) continue;
    const [,y,z] = part.start;
    let track = tracks.find(t => Math.hypot(t.y - y, t.z - z) <= tolerance);
    if (!track) tracks.push(track = { y, z, spans: [] });
    track.spans.push(part);
  }
  const candidates = tracks.filter(({ spans }) => {
    if (memberId && !spans.some(span => span.member.id === memberId)) return false;
    let end = x[0];
    for (const part of spans.sort((a,b) => a.x[0] - b.x[0])) {
      if (part.x[0] > end + tolerance) return false;
      end = Math.max(end, part.x[1]);
    }
    return end >= x[1] - tolerance;
  });
  if (candidates.length !== 1) return { issue: candidates.length ? 'Several straight runs cross this station. Enter the host member ID.' : 'The footprint must fit on a continuous straight run along rack X.' };
  const { y, z, spans } = candidates[0];
  const clipped = spans.map(part => {
    const fraction = s => (s - part.start[0]) / (part.end[0] - part.start[0]);
    return { memberId: part.member.id, fractions: range(fraction(Math.max(x[0],part.x[0])), fraction(Math.min(x[1],part.x[1]))),
      centerFraction: fraction((x[0] + x[1]) / 2) };
  });
  return { y, z, spans: clipped };
}

function declaredFootprint(row, line, placed, members) {
  const station = numeric(row.stationMm), length = numeric(row.lengthMm), toleranceMm = numeric(row.toleranceMm ?? 0);
  if (station === null || !(length > 0) || toleranceMm === null || toleranceMm < 0) return { issue: 'Enter a station, positive axial length and non-negative tolerance.' };
  const x = [station - length / 2, station + length / 2];
  const host = locate(members, x, row.memberId?.trim?.());
  if (host.issue) return host;
  const id = row.id, side = { id, lineId: line.id, kind: row.kind, stationMm: station, lengthMm: length, toleranceMm, source: 'Declared station', spans: host.spans, tier: placed?.tier ?? line.tier };
  if (row.kind === 'flange') {
    const declared = numeric(row.odMm), outside = declared ?? placed?.flangeOdMmResolved;
    if (!(outside > 0) || (declared === null && row.odMm != null && String(row.odMm).trim()) ||
      (declared === null && placed?.flangeDataSource === 'ESTIMATE_B16_5_RATIO')) return { issue: 'Enter a flange OD or select a catalog flange with a resolved OD.' };
    return { ...side, center: [station, host.y, host.z], x, radius: outside / 2, diameterMm: outside, dimensionSource: declared === null ? placed?.flangeSourceId ?? placed?.flangeDataSource : 'Declared OD', attachment: 'Pipe' };
  }
  const width = numeric(row.widthMm), height = numeric(row.heightMm), dy = numeric(row.offsetYmm ?? 0), dz = numeric(row.offsetZmm ?? 0);
  if (!(width > 0 && height > 0) || dy === null || dz === null) return { issue: 'Enter positive guide width and height and finite offsets.' };
  return { ...side, center: [station, host.y + dy, host.z + dz], x, halfY: width / 2, halfZ: height / 2, widthMm: width, heightMm: height,
    offsetYmm: dy, offsetZmm: dz, dimensionSource: 'Declared dimensions', attachment: 'Rack' };
}

function nativeFlanges(line, geometry, members, tier, assets) {
  const flanges = (geometry?.segments ?? []).filter(m => m.type === 'FLANGE');
  if (!flanges.length) return [];
  const basis = buildClearanceBasis(flanges, { componentRows: assets.componentRows ?? [] });
  return flanges.map(member => {
    const part = members.find(p => p.member.id === member.id), dimension = basis[member.id];
    if (!part || !(dimension?.envelopeOdMm > 0)) return { id: member.id, kind: 'flange', issue: 'The source flange needs a resolved OD and a straight longitudinal footprint.' };
    const station = (part.x[0] + part.x[1]) / 2, radius = dimension.envelopeOdMm / 2 + dimension.insulationMm;
    return { id: member.id, lineId: line.id, kind: 'flange', attachment: 'Pipe', tier, stationMm: station, lengthMm: part.x[1] - part.x[0], toleranceMm: 0,
      x: part.x, center: [station, part.start[1], part.start[2]], radius, diameterMm: dimension.envelopeOdMm, source: 'Route flange', dimensionSource: dimension.source.body,
      spans: [{ memberId: member.id, fractions: [0,1], centerFraction: 0.5 }], insulationMm: dimension.insulationMm };
  });
}

export function buildStationHardware(lines, geometries, layout, assets = {}) {
  const positions = new Map(layout.map(line => [line.id, line]));
  return lines.map(line => {
    const geometry = geometries[line.id], placed = positions.get(line.id), tier = placed?.tier ?? line.tier;
    const input = line.clearanceHardware;
    const rows = Array.isArray(input?.items) ? input.items : [];
    const issues = [], footprints = [];
    const members = longitudinalMembers(geometry);
    const ids = new Set();
    if (input?.items != null && !Array.isArray(input.items)) issues.push({ id: null, kind: null, message: 'Hardware footprints require a list.' });
    for (const shape of nativeFlanges(line, geometry, members, tier, assets)) {
      ids.add(shape.id);
      if (shape.issue) issues.push({ id: shape.id, kind: 'flange', message: shape.issue });
      else footprints.push(shape);
    }
    for (const row of rows) {
      const kind = ['flange','guide'].includes(row?.kind) ? row.kind : null;
      const id = typeof row?.id === 'string' ? row.id.trim() : '';
      if (!id || !kind || ids.has(id)) {
        issues.push({ id: id || null, kind, message: 'Each footprint needs a unique ID and a flange or guide type.' });
        continue;
      }
      ids.add(id);
      const shape = declaredFootprint({ ...row, id }, line, placed, members);
      if (shape.issue) issues.push({ id, kind, message: shape.issue });
      else footprints.push(shape);
    }
    const coverage = Object.fromEntries(['flange','guide'].map(kind => {
      const present = footprints.some(item => item.kind === kind);
      const absent = kind === 'flange' ? line.hasFlange === false : input?.guides === 'none';
      if (present && absent) issues.push({ id: null, kind, message: 'The declared absence conflicts with a hardware footprint.' });
      return [kind, issues.some(issue => !issue.kind || issue.kind === kind) ? 'INCOMPLETE' : present ? 'DECLARED' : absent ? 'NONE' : 'UNSPECIFIED'];
    }));
    return { lineId: line.id, tier, footprints, issues, coverage };
  });
}

export const hasStationHardware = lines => lines.some(line => line.footprints.length || line.issues.length);
