import { readFinite } from '../../validation/preSolveChecks.js';
import { MM_PER_FT } from '../units.js';
import { rackEnvelopeRadiusMm } from './spacing.js';

const TOLERANCE_MM = 1e-5;
const BAY_FIELDS = ['startFt', 'endFt', 'widthMm', 'topElevationMm'];

export function rackLoopBayAt(bay, x) {
  return Number.isFinite(bay?.startMm) && x >= bay.startMm - TOLERANCE_MM && x <= bay.endMm + TOLERANCE_MM ? bay : null;
}

function pipeLoopGroups(layout, lines, geometries, actualLineIds) {
  const positions = new Map(layout.layout.map(line => [line.id, line]));
  const missing = [], groups = [];
  for (const { id } of lines) {
    const model = geometries[id], pos = positions.get(id);
    if (!model || !pos || actualLineIds.includes(id)) { missing.push(id); continue; }
    const segments = model.segments.filter(segment => segment.meta?.rackLoopLeg === true);
    if (segments.length) groups.push({ id, model, segments, radius: rackEnvelopeRadiusMm(pos) });
  }
  return { groups, missing };
}

function endpointPieces({ model, segments }) {
  const point = id => { const n = model.nodes.find(node => node.id === id); return [n?.x, n?.y, n?.z]; };
  return segments.map(s => ({ a: point(s.startNodeId), b: point(s.endNodeId), radius: 0 }));
}

function bayMargins(bounds, clearanceMm, groups, piecesFor, unavailable) {
  const lines = [];
  for (const group of groups) {
    let left = Infinity, right = -Infinity, y = 0, top = -Infinity;
    const pieces = piecesFor(group);
    if (!pieces?.length) { unavailable.push(group.id); continue; }
    for (const piece of pieces) {
      const radius = Math.max(piece.radius, group.radius + (piece.geometryErrorMm ?? 0));
      left = Math.min(left, Math.min(piece.a[0], piece.b[0]) - radius);
      right = Math.max(right, Math.max(piece.a[0], piece.b[0]) + radius);
      y = Math.max(y, Math.abs(piece.a[1]) + radius, Math.abs(piece.b[1]) + radius);
      top = Math.max(top, piece.a[2] + radius, piece.b[2] + radius);
    }
    if (![left, right, y, top].every(Number.isFinite)) { unavailable.push(group.id); continue; }
    const margin = { startMm: left - bounds.startMm - clearanceMm, endMm: bounds.endMm - right - clearanceMm,
      sideMm: bounds.widthMm / 2 - y - clearanceMm, topMm: bounds.topElevationMm - top - clearanceMm };
    lines.push({ id: group.id, requiredWidthMm: 2 * (y + clearanceMm), requiredTopMm: top + clearanceMm, margin });
  }
  const outside = lines.filter(row => Object.values(row.margin).some(v => v < -TOLERANCE_MM)).map(row => row.id);
  return { status: outside.length ? 'OUTSIDE' : unavailable.length || !lines.length ? 'UNAVAILABLE' : 'FITS', lines, outside, unavailable };
}

export function rackLoopBayBounds(settings, layout) {
  const source = settings.loopBay;
  if (!source || BAY_FIELDS.every(key => source[key] == null || source[key] === '')) return null;
  const [from, to, widthMm, topElevationMm] = BAY_FIELDS.map(key => readFinite(source[key]));
  if (from == null || to == null || widthMm == null || topElevationMm == null || from < 0 || to <= from || widthMm < layout.width_mm) {
    return { status: 'INVALID', warnings: ['Loop bay needs two ordered support stations, a width at least as wide as the straight rack, and a finite top elevation.'] };
  }
  return { startMm: from * MM_PER_FT, endMm: to * MM_PER_FT, widthMm, topElevationMm };
}

export function buildRackLoopBay(settings, layout, lines, geometries, actualLineIds = []) {
  const bounds = rackLoopBayBounds(settings, layout);
  if (!bounds || bounds.status === 'INVALID') return bounds;
  const clearanceMm = Math.max(0, readFinite(settings.gussetGap_mm) ?? 100);
  const { groups, missing } = pipeLoopGroups(layout, lines, geometries, actualLineIds);
  const cold = bayMargins(bounds, clearanceMm, groups, endpointPieces, missing);
  const unbracketed = groups.filter(({ model }) => [bounds.startMm, bounds.endMm].some(x =>
    !model.nodes.some(n => n.meta?.rackGroup && Math.abs(n.x - x) <= TOLERANCE_MM)));
  const warnings = [];
  if (unbracketed.length) warnings.push('Loop bay must be bracketed by modeled supports on '+unbracketed.map(g => g.id).join(', ')+'.');
  if (cold.outside.length) warnings.push('Cold loop envelope exceeds the reserved bay clearance on '+cold.outside.join(', ')+'.');
  if (cold.unavailable.length) warnings.push('Loop bay fit is unavailable for '+cold.unavailable.join(', ')+'.');
  return { ...bounds, clearanceMm, status: unbracketed.length ? 'INVALID' : cold.status, cold, warnings };
}

export function rackLoopBayOperating(bay, layout, lines, geometries, actualLineIds, models) {
  if (!bay?.cold) return bay;
  const { groups, missing } = pipeLoopGroups(layout, lines, geometries, actualLineIds);
  const getPieces = ({ id, segments }) => {
    const model = models[id]?.operating;
    if (!model) return null;
    const ids = new Set(segments.map(s => s.id));
    if (model.coverage.issues.some(issue => ids.has(issue.segmentId))) return null;
    const pieces = model.pieces.filter(piece => ids.has(piece.id));
    return new Set(pieces.map(p => p.id)).size === ids.size ? pieces : null;
  };
  const operating = bayMargins(bay, bay.clearanceMm, groups, getPieces, missing);
  const warnings = operating.outside.length ? ['Sampled operating loop envelope exceeds the reserved bay clearance on '+operating.outside.join(', ')+'.']
    : operating.unavailable.length ? ['Operating loop bay clearance is unavailable for '+operating.unavailable.join(', ')+'.'] : [];
  return { ...bay, operating, warnings: [...bay.warnings, ...warnings] };
}
