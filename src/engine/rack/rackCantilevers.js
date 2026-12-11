import { readFinite } from '../../validation/preSolveChecks.js';
import { SUPPORT_PRESETS, supportPreset } from '../frame/supportPresets.js';
import { rackLoopBayAt, rackLoopBayBounds } from './loopBayEnvelope.js';
import { rackPipeBearing, rackShoeWidthMm } from './pipeBearing.js';
import { cantileverSide, outboardLine } from './rackColumnWidth.js';
import { tierElevationMm } from './tierElevation.js';

export const RACK_CANTILEVER_RESTRAINTS = SUPPORT_PRESETS.filter(preset => supportPreset(preset).z);
const tolerance = 1e-5;
const same = (a, b) => Math.abs(a - b) <= tolerance;
const issue = (message, fields = {}) => ({ severity: 'ERROR', code: 'RACK_CANTILEVER_INPUT', message, ...fields });

export function rackCantileverGeometry(settings, layout, endMm) {
  const rows = settings.cantilevers;
  const diagnostics = [], brackets = [];
  const loopBay = rackLoopBayBounds(settings, layout);
  if (rows != null && !Array.isArray(rows)) diagnostics.push(issue('Cantilever supports require a list of stations.'));
  for (const row of Array.isArray(rows) ? rows : []) {
    const id = typeof row?.id === 'string' ? row.id.trim() : '';
    const side = row?.side, tier = readFinite(row?.tier), stationMm = readFinite(row?.stationMm);
    const reachMm = readFinite(row?.reachMm), restraint = row?.restraint;
    const inheritsTop = row?.beamTopMm == null || String(row.beamTopMm).trim() === '';
    const beamTopMm = inheritsTop ? tierElevationMm(settings, tier) : readFinite(row.beamTopMm);
    const context = { supportId: id, tier, side };
    const inputError = !id ? 'Enter a unique support ID.'
      : stationMm === null || stationMm < 0 || stationMm > endMm + tolerance ? `Station X must be within 0–${endMm.toFixed(1)} mm.`
      : !Number.isInteger(tier) || tier < 1 || tier > layout.summary.tierCount ? 'Choose a rack tier.'
      : !cantileverSide(side) ? 'Choose the negative or positive Y side.'
      : !(reachMm > 0) ? 'Enter a positive reach from the column centerline.'
      : beamTopMm === null || beamTopMm < 0 ? 'Enter a non-negative steel elevation or inherit the tier elevation.'
      : !RACK_CANTILEVER_RESTRAINTS.includes(restraint) ? 'Choose a restraint that provides vertical bearing.' : null;
    if (inputError) { diagnostics.push(issue(`${id || 'Cantilever support'}: ${inputError}`, context)); continue; }
    if (loopBay?.status === 'INVALID') {
      diagnostics.push(issue(`${id}: resolve the loop bay dimensions to locate the supporting column.`, context));
      continue;
    }
    const bay = rackLoopBayAt(loopBay, stationMm);
    const columnWidthMm = bay?.widthMm ?? layout.width_mm;
    const sign = side === 'Y+' ? 1 : -1;
    const rootYmm = sign * columnWidthMm / 2, tipYmm = rootYmm + sign * reachMm;
    brackets.push({ id, groupId: `CB-${id}`, stationMm, tier, side, reachMm, beamTopMm,
      elevationSource: inheritsTop ? 'Tier steel elevation' : 'Declared support elevation', restraint,
      columnWidthMm, columnSource: bay ? 'Loop bay columns' : layout.columnWidthSource, rootYmm, tipYmm, lineIds: [] });
  }
  const unique = brackets.filter(row => {
    if (!brackets.some(other => other !== row && (row.id === other.id ||
      row.tier === other.tier && row.side === other.side && same(row.stationMm, other.stationMm)))) return true;
    diagnostics.push(issue(`${row.id}: support IDs and station/tier/side combinations must be unique.`,
      { supportId: row.id, tier: row.tier, side: row.side }));
    return false;
  });
  const overallSteelWidthMm = Math.max(loopBay?.widthMm ?? 0, layout.width_mm, ...unique.map(bracket => {
    const other = unique.filter(row => same(row.stationMm, bracket.stationMm) && row.side !== bracket.side);
    return bracket.columnWidthMm + bracket.reachMm + Math.max(0, ...other.map(row => row.reachMm));
  }));
  return { brackets: unique, diagnostics, overallSteelWidthMm, capacity: 'UNASSESSED' };
}

export function bracketsForLine(supports, line) {
  if (!outboardLine(line)) return [];
  const selection = Array.isArray(line.cantileverIds) ? new Set(line.cantileverIds) : null;
  return supports.brackets.filter(row => row.tier === Number(line.tier ?? 1) && row.side === line.rackSupportZone && (!selection || selection.has(row.id)));
}

function bearingAt(model, row, position, imported) {
  const nodes = new Map(model.nodes.map(node => [node.id, node]));
  const hits = model.nodes.filter(node => same(row.stationMm, node.x) && (imported || same(position.x_mm, node.y)));
  if (!hits.length) return { error: 'No pipe support node on the straight run at this X station.' };
  const valid = [];
  let reason = 'A bearing needs a node on a straight longitudinal pipe tangent.';
  for (const node of hits) {
    const members = model.segments.filter(member => member.startNodeId === node.id || member.endNodeId === node.id);
    if (!members.length || members.some(member => {
      const other = nodes.get(member.startNodeId === node.id ? member.endNodeId : member.startNodeId);
      return !other || member.type !== 'PIPE' || member.meta?.arc || same(node.x, other.x) || !same(node.y, other.y);
    })) continue;
    const member = members[0];
    const od = readFinite(member.diameter), insulation = readFinite(member.meta?.insulationMm);
    if (!(od > 0) || insulation == null || insulation < 0 || members.some(pipe => !same(pipe.diameter, od) || readFinite(pipe.meta?.insulationMm) !== insulation)) {
      reason = 'Resolve the pipe OD and insulation at the support. Enter 0 mm for bare pipe.';
      continue;
    }
    const halfShoe = insulation > 0 ? rackShoeWidthMm(od) / 2 : 0;
    const offsetYmm = node.y - row.rootYmm, distance = row.side === 'Y+' ? offsetYmm : -offsetYmm;
    if (distance <= tolerance || distance - halfShoe < -tolerance || distance + halfShoe > row.reachMm + tolerance) {
      reason = `Bearing at Y ${node.y.toFixed(1)} mm is outside the cantilever reach (${row.rootYmm.toFixed(1)} to ${row.tipYmm.toFixed(1)} mm).`;
      continue;
    }
    const bearing = rackPipeBearing(row.beamTopMm, od, insulation);
    if (imported && !same(node.z, bearing.centerMm)) {
      reason = `The imported node is at Z ${node.z.toFixed(1)} mm. The declared steel and pipe bearing require Z ${bearing.centerMm.toFixed(1)} mm.`;
      continue;
    }
    valid.push({ node, row, bearing, offsetYmm });
  }
  return valid.length === 1 ? valid[0] : { error: valid.length ? 'Multiple eligible pipe nodes at this station. Use an unambiguous route or select different supports.' : reason };
}

function elevationOffset(x, supports) {
  const top = supports.findIndex(support => support.node.x >= x);
  const first = supports[top === -1 ? supports.length - 1 : Math.max(0, top - 1)];
  const last = supports[top === -1 ? supports.length - 1 : top];
  const a = first.bearing.centerMm - first.node.z, b = last.bearing.centerMm - last.node.z;
  return first === last ? a : a + (b - a) * (x - first.node.x) / (last.node.x - first.node.x);
}

export function attachRackCantilevers(supports, lines, geometries, layout, actualLineIds) {
  const blockedLineIds = [], connections = [];
  const inputDiagnostics = [...supports.diagnostics];
  for (const line of lines.filter(outboardLine)) {
    const model = geometries[line.id], position = layout.layout.find(row => row.id === line.id);
    const imported = actualLineIds.includes(line.id), candidates = bracketsForLine(supports, { ...line, tier: position?.tier ?? line.tier });
    const errors = [];
    const report = (message, supportId) => errors.push(issue(`${line.id}${supportId ? ` / ${supportId}` : ''}: ${message}`, { lineId: line.id, supportId }));
    if (!model || (!position && !imported)) report('Resolve the source pipe route and its transverse Y position.');
    const selection = line.cantileverIds;
    const tier = Number(position?.tier ?? line.tier ?? 1);
    if (inputDiagnostics.some(row => (!row.side || row.side === line.rackSupportZone) && (row.tier == null || row.tier === tier) &&
      (!Array.isArray(selection) || selection.includes(row.supportId)))) report('Correct the cantilever definition on this tier and side.');
    if (Array.isArray(selection) && selection.some(id => !candidates.some(row => row.id === id))) report('A selected cantilever ID is unavailable on this tier and side.');
    if (!candidates.length) report('Declare cantilever supports on the selected tier and side.');
    const located = (model ? candidates : []).map(row => {
      const hit = bearingAt(model, row, position, imported);
      if (hit.error) report(hit.error, row.id);
      return hit;
    });
    if (errors.length) {
      supports.diagnostics.push(...errors);
      blockedLineIds.push(line.id);
      continue;
    }
    const byNode = new Map(located.map(hit => [hit.node.id, hit]));
    const sorted = [...located].sort((a, b) => a.node.x - b.node.x);
    model.nodes = model.nodes.map(node => {
      const hit = byNode.get(node.id);
      if (!hit && imported) {
        // Retain actual non-rack terminal restraints; never transfer them to an assumed bracket.
        const { rackGroup, rackBeamTopMm, rackReferenceYmm, rackCantileverId, ...meta } = node.meta ?? {};
        return { ...node, meta };
      }
      const next = imported ? node : { ...node, z: node.z + elevationOffset(node.x, sorted) };
      if (!hit) return next;
      const { row, bearing, offsetYmm } = hit;
      row.lineIds.push(line.id);
      connections.push({ lineId: line.id, supportId: row.id, nodeId: node.id, stationMm: row.stationMm, pipeYmm: node.y,
        centerMm: bearing.centerMm, beamTopMm: row.beamTopMm, outsideRadiusMm: bearing.outsideRadiusMm, shoeHeightMm: bearing.shoeHeightMm, offsetYmm });
      return { ...next, restraint: row.restraint, meta: { ...next.meta, rackGroup: row.groupId, rackBeamTopMm: row.beamTopMm,
        rackReferenceYmm: row.rootYmm, rackCantileverId: row.id, sketcherType: row.restraint.toLowerCase(),
        contacts: undefined, spring: undefined, springs: undefined, supportSprings: undefined,
        sketcherSupport: { restraint: supportPreset(row.restraint), supportTag: row.id } } };
    });
  }
  return { ...supports, blockedLineIds, connections };
}
