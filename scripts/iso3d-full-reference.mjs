import { compareBenchmarkVectors } from './iso3d-benchmark-comparison.mjs';

const axes = ['X', 'Y', 'Z'];
const displacementKeys = ['dx_mm', 'dy_mm', 'dz_mm'];
const caseMap = { SUS: 'SUS', OPE1: 'OPE', OPE2: 'OPE2', HYD: 'HYD' };
const contactStates = { OPEN:'lifted off', SLIP:'sliding', SLIDE:'sliding', NORMAL:'holding', STICK:'holding', BEARING:'holding' };
const pointToleranceMm = 0.01;
const relativeTolerance = 0.1;
const vector = (record, keys) => keys.map(key => record?.[key]);
const strengthPeak = rows => rows.reduce((peak, row) => !peak || Math.hypot(...row.value) > Math.hypot(...peak.value) ? row : peak, null);

function assertReference(snapshot) {
  const report = snapshot?.activeReportContext;
  if (snapshot?.mode !== 'FULL' || snapshot?.resultsStale !== false || !report?.input?.nodes ||
      !Array.isArray(report.input.segments) || !Array.isArray(report.result?.supportLoads?.loadCases?.cases)) {
    throw Error('A current 3D Calc Full report with its input and per-case output is required.');
  }
  return report;
}

function referenceRows(report, current) {
  const point = id => report.input.nodes[id]?.pos;
  const supports = current.rows.map(row => ({
    id: row.nodeId, label: row.supportId, pointMm: point(row.nodeId),
    fixed: row.fixedDofs ?? [], state: row.state, contactAxis: row.contactAxis,
    force: vector(row.F_N, axes), moment: vector(row.M_Nm, axes),
  }));
  const displacements = Object.entries(current.nodeDisplacements).map(([id, row]) => ({
    id, pointMm: point(id), value: vector(row, displacementKeys),
  }));
  return { supports, displacements };
}

function candidateRows(out, results) {
  const nodeById = new Map(out.readiness.geometry.nodes.map(node => [node.id, node]));
  const contacts = new Map();
  for (const contact of results.contact?.records ?? []) {
    const atNode = contacts.get(contact.nodeId) ?? [];
    atNode.push({ id: contact.id, mode: contact.mode, normal: contact.normal, normalReactionN: contact.normalReactionN });
    contacts.set(contact.nodeId, atNode);
  }
  const nodes = Object.entries(results.nodeResults).filter(([id]) => nodeById.has(id));
  const supports = nodes.filter(([id, result]) => result.fixed?.length || result.springs?.some(rate => rate > 0) || contacts.has(id))
    .map(([id, result]) => ({
      id, pointMm: result.pointMm, fixed: result.fixed ?? [], contacts: contacts.get(id) ?? [],
      force: result.reaction?.slice(0, 3), moment: result.reaction?.slice(3, 6).map(v => v / 1000),
    }));
  return { supports, displacements: nodes.map(([id, result]) => ({ id, pointMm: result.pointMm, value: result.displacement?.slice(0, 3) })) };
}

function asVectors(rows, key) {
  return rows.map(({ id, pointMm, [key]: value }) => ({ id, pointMm, value }));
}

function score(a, b, absoluteTolerance, critical = []) {
  const criticalReferenceIds = [...new Set([...critical, strengthPeak(b)?.id].filter(Boolean))];
  return compareBenchmarkVectors(a, b, { absoluteTolerance, pointToleranceMm, relativeTolerance, criticalReferenceIds });
}

function isoWrenchClosed(wrench) {
  const closed = (values, scales, floor) => values?.length === 3 && scales?.length === 3 &&
    values.every((value, i) => Number.isFinite(value) && Number.isFinite(scales[i]) && Math.abs(value) <= Math.max(floor, 0.001 * scales[i]));
  return closed(wrench?.forceResidualN, wrench?.forceScaleN, 0.001) && closed(wrench?.momentResidualNmm, wrench?.momentScaleNmm, 1);
}

function compareCase(out, caseId, report, referenceCase) {
  const frame = out.raw.results?.cases?.[caseId]?.frame?.results;
  if (!referenceCase || !frame) return { caseId, status: 'NOT_COMPARED', referenceAvailable: !!referenceCase, candidateAvailable: !!frame };
  const a = candidateRows(out, frame);
  const b = referenceRows(report, referenceCase);
  const anchors = b.supports.filter(row => row.fixed.length === 6).map(row => row.id);
  const displacements = score(a.displacements, b.displacements, 0.05);
  const forces = score(asVectors(a.supports, 'force'), asVectors(b.supports, 'force'), 5, anchors);
  const moments = score(asVectors(a.supports, 'moment'), asVectors(b.supports, 'moment'), 1, anchors);
  const byA = new Map(a.supports.map(row => [row.id, row]));
  const byB = new Map(b.supports.map(row => [row.id, row]));
  const paired = new Set(forces.pairs.map(row => row.candidateId));
  const extraCandidateSupports = a.supports.filter(row => !paired.has(row.id));
  const supportMismatches = forces.pairs.flatMap(({ candidateId, referenceId }) => {
    const candidate = byA.get(candidateId), expected = byB.get(referenceId);
    const fixedMatch = [...candidate.fixed].sort().join() === [...expected.fixed].sort().join();
    const contactMatch = !expected.state || candidate.contacts.some(row => {
      const axis = axes[row.normal?.findIndex(value => Math.abs(value) >= 1 - 1e-9)];
      return contactStates[row.mode] === expected.state && (!expected.contactAxis || axis === expected.contactAxis.toUpperCase());
    });
    return fixedMatch && contactMatch ? [] : [{ candidate, reference: expected }];
  });
  const equilibrium = isoWrenchClosed(frame.equilibriumWrench);
  const referenceEquilibrium = Number.isFinite(referenceCase.freeResidual_N) && Math.abs(referenceCase.freeResidual_N) <= 5;
  const convergence = frame.contactConverged === true && referenceCase.contactConverged === true;
  const passed = equilibrium && referenceEquilibrium && convergence && !extraCandidateSupports.length && !supportMismatches.length &&
    displacements.passed && forces.passed && moments.passed;
  return { caseId, referenceId: referenceCase.id, status: passed ? 'PASS' : 'FAIL', convergence, equilibrium,
    referenceEquilibrium, referenceFreeResidualN: referenceCase.freeResidual_N, extraCandidateSupports, supportMismatches, displacements, forces, moments };
}

function traceMember(result) {
  const { section, propertyTrace, pressure } = result;
  return { meshId: result.id, pieceId: result.sourceMemberId, effectiveWallMm: section.effectiveWall,
    nominalWallMm: section.nominalWall, wallBasis: section.wallBasis,
    allowanceAdjustedWallMm: section.allowanceAdjustedWallMm, modulusMPa: result.E_MPa, shearMPa: result.G_MPa,
    EIy: result.EIy, EIz: result.EIz, material: propertyTrace?.material, materialBasis: result.materialBasis,
    operatingF: propertyTrace?.operatingF, installationF: propertyTrace?.installationF, thermalStrain: result.thermalStrain,
    pressureMPa: pressure?.internalMPa, pressureAxialBasis: pressure?.axialBasis,
    pressureAxialBasisSource: pressure?.axialBasisSource, pressureStrain: result.pressureStrain,
    bendFactors: result.bendFactors, massKg: result.mass?.totalKg };
}

export function traceIsoCase(out, id, label = id) {
  const result = out.raw.results?.cases?.[id]?.frame?.results;
  if (!result) return { id, label, available: false };
  const rows = candidateRows(out, result);
  return { id, label, available: true, supportRows: rows.supports, displacements: rows.displacements,
    equilibrium: result.equilibriumWrench, massKg: result.totalMassKg };
}

export function compareFullReference(out, snapshot, revision) {
  const report = assertReference(snapshot);
  const loads = report.result.supportLoads, full = loads.loadCases;
  const isoGeometry = out.readiness.geometry;
  const referenceArcs = full.memberProcess?.elbows ?? [];
  const cases = Object.entries(caseMap).map(([id, ref]) => compareCase(out, id, report, full.cases.find(row => row.id === ref)));
  const isoArcs = isoGeometry.segments.filter(s => s.type === 'ELBOW' && s.meta?.arc);
  const causes = [];
  if (!full.memberProcess) causes.push('Full did not report effective imported member process inputs.');
  if (isoArcs.length !== referenceArcs.length) causes.push(`Physical elbows differ (${isoArcs.length} in Iso Draw, ${referenceArcs.length} in Full).`);
  if (cases.some(row => row.extraCandidateSupports?.length)) causes.push('Full and Iso Draw do not report the same support set.');
  const responseStatus = causes.length ? 'INCOMPARABLE' : cases.slice(0, 2).some(row => row.status === 'NOT_COMPARED') ? 'INCOMPLETE'
    : cases.some(row => row.status === 'FAIL') ? 'FAIL' : 'PASS';
  const isoCases = Object.fromEntries(Object.entries(out.raw.results?.cases ?? {}).flatMap(([id, c]) => {
    const frame = c.frame?.results;
    return frame ? [[id, { massKg: frame.totalMassKg, gravityForceN: frame.massProperties?.gravityForceN,
      frictionEnabled: c.effectiveSettings?.contactFriction !== false, equilibrium: frame.equilibriumWrench,
      effectiveMembers: Object.values(frame.elementResults).map(traceMember) }]] : [];
  }));
  return { status: 'INCOMPLETE', responseStatus,
    referenceRevision: revision ?? null, causes, stressStatus: 'NOT_COMPARED',
    tolerances: { relativeTolerance, pointToleranceMm, displacementMm: 0.05, forceN: 5, momentNm: 1 },
    reference: { methodId: full.methodId, screeningStatus: report.result.status, supportSummary: loads.summary,
      process: full.memberProcess, notes: full.notes, segments: report.input.segments.map(row => ({ id:row.id, kind:row.type,
        from:report.input.nodes[row.startNode]?.pos, to:report.input.nodes[row.endNode]?.pos, odMm:row.od_mm,
        nominalWallMm:row.wall_mm, material:row.material, sourceProcess:row.rawProperties?.sourceProcess })) },
    iso: { solver: out.solverId, screeningStatus: out.status, nodes: isoGeometry.nodes.length,
      segments: isoGeometry.segments.map(s => ({ id:s.id, source:s.meta?.sourceComponentId, kind:s.type, from:s.startNodeId,
        to:s.endNodeId, odMm:s.diameter, nominalWallMm:s.thickness, corrosionMm:s.meta?.corrosionMm })), cases: isoCases },
    cases, ranges: [{ id:'EXP', status:'NOT_COMPARED' }] };
}
