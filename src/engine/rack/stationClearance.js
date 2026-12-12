import { clearanceModel } from './clearance.js';
import { resolveSpacingRules } from './spacingRules.js';
import { hasStationHardware } from './stationHardware.js';
import { coldStationEnvelope, displacedStationEnvelope, stationEnvelopeGap, stationPipeModel } from './stationEnvelope.js';

const kinds = ['flange','guide'];
const complete = status => status === 'DECLARED' || status === 'NONE';

function assessmentLine(line, model, displaced) {
  const shapes = [], unavailable = [];
  for (const footprint of line.footprints) {
    const shape = displaced ? displacedStationEnvelope(footprint, model) : coldStationEnvelope(footprint);
    if (shape) shapes.push(shape);
    else unavailable.push({ lineId: line.lineId, id: footprint.id, kind: footprint.kind, message: 'Solved movement is unavailable at this station.' });
  }
  return { line, shapes, unavailable, pipes: model?.envelopes ?? [], pipeCoverage: model?.coverage?.state ?? 'UNAVAILABLE' };
}

function witness(shape) {
  return { id: shape.id, kind: shape.kind, stationMm: shape.center[0], centerMm: shape.center, intervalMm: shape.x,
    ...(shape.radius != null ? { radiusMm: shape.radius } : { widthMm: 2 * shape.halfY, heightMm: 2 * shape.halfZ }),
    ...(shape.displacementMm ? { displacementMm: shape.displacementMm } : {}) };
}

function comparePair(a, b, requestedClearanceMm, rulesValid) {
  const checks = new Map();
  const check = (left, right) => {
    const key = JSON.stringify([left.kind, left.id, right.kind, right.id]);
    const metric = stationEnvelopeGap(left, right);
    if (!checks.has(key) || metric.gapMm < checks.get(key).gapMm) checks.set(key, { left: witness(left), right: witness(right), ...metric, marginMm: metric.gapMm - requestedClearanceMm });
  };
  for (const left of a.shapes) {
    for (const right of b.shapes) check(left, right);
    for (const right of b.pipes) check(left, right);
  }
  for (const right of b.shapes) for (const left of a.pipes) check(left, right);
  const comparisons = [...checks.values()];
  const governing = comparisons.reduce((best, candidate) => !best || candidate.gapMm < best.gapMm ? candidate : best, null);
  const issues = [a,b].flatMap(({ line, unavailable, pipeCoverage }) => [
    ...line.issues.map(issue => ({ lineId: line.lineId, ...issue })), ...unavailable,
    ...(pipeCoverage !== 'COMPLETE_FOR_MODEL' ? [{ lineId: line.lineId, kind: 'pipe', message: 'Pipe envelope coverage is incomplete.' }] : []),
  ]);
  if (!rulesValid) issues.push({ lineId: a.line.lineId + ' / ' + b.line.lineId, kind: null, message: 'Review invalid spacing rules in Section Designer.' });
  const stagger = Object.fromEntries(kinds.map(kind => {
    const like = comparisons.filter(p => p.left.kind === kind && p.right.kind === kind);
    const related = comparisons.filter(p => p.left.kind === kind || p.right.kind === kind);
    const assessed = [a,b].every(({ line }) => kinds.every(type => complete(line.coverage[type]))) &&
      issues.length === 0 && related.length > 0;
    const axial = like.length ? Math.min(...like.map(p => p.axialGapMm)) : null;
    const limitMet = related.every(p => p.marginMm >= -1e-8);
    const absent = [a,b].every(({ line }) => line.coverage[kind] === 'NONE');
    const status = absent ? 'NO_MATCHING_HARDWARE' : assessed ? !limitMet ? 'BELOW_LIMIT' : axial === null ? 'NO_MATCHING_HARDWARE' : axial > 1e-8 ? 'STAGGERED' : 'COINCIDENT' : 'UNASSESSED';
    return [kind, { status, minimumAxialGapMm: axial, comparedFootprints: like.length, relatedComparisons: related.length }];
  }));
  return {
    a: a.line.lineId, b: b.line.lineId, requestedClearanceMm, minimumClearanceMm: governing?.gapMm ?? null, marginMm: governing?.marginMm ?? null,
    stagger, governing, comparisons, coverage: [a,b].flatMap(({ line }) => kinds.map(kind => ({ lineId: line.lineId, kind, status: line.coverage[kind] }))), issues,
    movement: [a,b].flatMap(({ line, shapes }) => shapes.map(shape => ({ lineId: line.lineId, ...witness(shape), attachment: shape.attachment, enclosure: shape.enclosure ?? null }))),
  };
}

function stateAssessment(hardware, ruleBook, byLine, identity, displaced) {
  const lines = hardware.map(line => assessmentLine(line, stationPipeModel(byLine[line.lineId]), displaced));
  const pairs = [];
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const a = lines[i], b = lines[j];
    if (!(a.line.footprints.length || b.line.footprints.length || a.line.issues.length || b.line.issues.length)) continue;
    const limit = resolveSpacingRules(ruleBook, { id: a.line.lineId, tier: a.line.tier }, { id: b.line.lineId, tier: b.line.tier }).values.clearanceMm;
    pairs.push(comparePair(a,b,limit,ruleBook.valid));
  }
  return { ...identity, pairs };
}

export function assessStationClearance(hardware, layout, geometries, models, caseSet, samples, includeCold = false) {
  if (!hasStationHardware(hardware)) return { schemaVersion: 'rack-station-clearance-v1', status: 'UNASSESSED', hardware, states: [],
    basis: 'Declare flange and guide footprints to check their clearance.' };
  const states = [];
  const add = (id, label, byLine, displaced) => states.push(stateAssessment(hardware, layout.spacingRules, byLine, { id, label, displaced }, displaced));
  const byState = key => Object.fromEntries(hardware.map(line => [line.lineId, models[line.lineId]?.[key] ?? null]));
  add('static', 'Undeformed', byState('static'), false);
  add('operating', 'BASE displaced', byState('operating'), true);
  if (includeCold) add('cold', 'Cold loaded', byState('cold'), true);
  for (const [id, entry] of Object.entries(caseSet?.cases ?? {})) {
    if (id === 'BASE') continue;
    const byLine = Object.fromEntries(hardware.map(({ lineId }) => {
      const frame = entry.frames?.[lineId];
      return [lineId, frame?.results?.nodeResults && geometries[lineId] ? clearanceModel(geometries[lineId], frame, samples) : null];
    }));
    add('case:' + id, id + ' displaced', byLine, true);
  }
  const active = states.flatMap(state => state.pairs).filter(pair => pair.governing);
  const coverageIncomplete = states.some(state => state.pairs.some(pair => pair.issues.length || pair.coverage.some(c => !complete(c.status))));
  const governing = (states[0]?.pairs ?? []).map(pair => {
    const cases = states.map(state => ({ stateId: state.id, ...state.pairs.find(p => p.a === pair.a && p.b === pair.b) }));
    const best = cases.filter(c => c.marginMm != null).sort((a,b) => a.marginMm - b.marginMm)[0];
    const priority = ['BELOW_LIMIT','UNASSESSED','COINCIDENT','STAGGERED','NO_MATCHING_HARDWARE'];
    const stagger = Object.fromEntries(kinds.map(kind => [kind, priority.find(status => cases.some(c => c.stagger?.[kind].status === status)) ?? 'UNASSESSED']));
    return { a: pair.a, b: pair.b, stateId: best?.stateId ?? null, marginMm: best?.marginMm ?? null, stagger };
  });
  return { schemaVersion: 'rack-station-clearance-v1',
    basis: 'Longitudinal flange cylinders and rack-fixed guide boxes on declared straight runs. Displaced flange and pipe envelopes follow recovered centerline samples. Clearance applies to represented envelopes and solved states.',
    status: coverageIncomplete ? 'PARTIAL' : active.length ? 'ASSESSED' : 'UNASSESSED', hardware, states, governing };
}
