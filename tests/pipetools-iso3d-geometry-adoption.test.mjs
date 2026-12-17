/** Unit tests for adopted Sketcher geometry commands, topology validator, and catalog fitting carvers. */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createEmptyIsoDoc, extricateRouteFromNode, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { assignCatalogRowToSegment } from '../src/iso3d/isoCatalogBinding.js';
import { parseTypedXYZ, resolveWorkingPlanePoint, extricateRouteToPoint } from '../src/iso3d/isoDraftingCoords.js';
import { previewOffsetReroute, commitOffsetReroute, resizeIsoSegment, moveIsoNodeRigid } from '../src/iso3d/isoGeometryActions.js';
import { validateIsoTopology, autoConnectIsoNodes, classifyTeeMainBranch } from '../src/iso3d/isoTopology.js';
import { fitIsoElbowAtNode, fitIsoTeeAtNode, fitIsoTerminalAtNode } from '../src/iso3d/isoFittingFitters.js';
import { applySegmentProcessProperties, applyNodeSupport } from '../src/iso3d/isoProcessAndSupportModel.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { projectIsoSolveResult } from '../src/iso3d/isoResultProjection.js';
import { normalizeRows } from '../pipetools/js/loaders/rowNormalizer.js';

const loadNorm = (file) => {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  return normalizeRows(Array.isArray(raw) ? raw : (raw.rows ?? raw.records ?? []));
};

test('typed XYZ + XY/XZ/YZ working plane snapping extrudes cleanly with section inheritance', () => {
  assert.deepEqual(parseTypedXYZ('3000, 1500; 250'), [3000, 1500, 250]);
  assert.deepEqual(resolveWorkingPlanePoint([3000, 1500, 999], { plane: 'XY', elevationMm: 500 }), [3000, 1500, 500]);
  let doc = extricateRouteToPoint(createEmptyIsoDoc(), [2000, 0, 0]);
  doc = assignCatalogRowToSegment(doc, 'S1', loadNorm('data/normalized/pipes.json').find((r) => r.nps === '8' && r.schedule === '40')).doc;
  const doc2 = extricateRouteToPoint(doc, [2000, 2500, 900], { plane: 'XY', elevationMm: 500 });
  assert.equal(doc2.nodes.at(-1).z, 500);
  assert.equal(doc2.segments[1].thickness, doc.segments[0].thickness);
});

test('5-leg expansion offset reroute, straight resize, and rigid closure node move stay atomic & undoable', () => {
  let doc = extricateRouteFromNode(createEmptyIsoDoc(), { axis: '+X', lengthMm: 4000, type: 'PIPE' }); // S1
  doc = extricateRouteFromNode(doc, { axis: '+Y', lengthMm: 300, type: 'VALVE' }); // S2 rigid
  doc = assignCatalogRowToSegment(doc, 'S1', loadNorm('data/normalized/pipes.json').find((r) => r.nps === '8' && r.schedule === '40'), { cascade: true }).doc;

  const resized = resizeIsoSegment(doc, 'S1', { lengthMm: 5000, fixedEnd: 'start' });
  assert.equal(resized.ok, true);
  const n2 = resized.doc.nodes.find((n) => n.id === 'N2');
  const n3 = resized.doc.nodes.find((n) => n.id === 'N3');
  assert.equal(n2.x, 5000);
  assert.equal(n3.x, 5000);
  assert.equal(n3.y, 300);

  const prev = previewOffsetReroute(resized.doc, { segmentId: 'S1', axis: 'Z', offsetMm: 1000, leadMm: 1000, tailMm: 1000 });
  assert.equal(prev.ok, true);
  assert.equal(prev.lines.length, 5);
  const rerouted = commitOffsetReroute(resized.doc, prev);
  assert.equal(rerouted.ok, true);
  assert.equal(rerouted.doc.segments.length, 6); // 5 pipe legs + 1 valve
  assert.equal(rerouted.cornerNodeIds.length, 4);
  for (const sid of rerouted.createdSegmentIds) {
    const seg = rerouted.doc.segments.find((s) => s.id === sid);
    assert.equal(seg.thickness, doc.segments[0].thickness);
  }
  assert.equal(undoIsoDoc(rerouted.doc).segments.length, 2);

  // Move N2 shifts rigid attached N3 cleanly together
  const moved = moveIsoNodeRigid(resized.doc, 'N2', [5200, 100, 0]);
  assert.equal(moved.ok, true);
  assert.equal(moved.movedCount, 2);
  assert.deepEqual([moved.doc.nodes.find((n) => n.id === 'N3').x, moved.doc.nodes.find((n) => n.id === 'N3').y], [5200, 400]);
});

test('topology validator catches islands, autoConnect heals close gap, and Tee classifier picks header vs branch', () => {
  let doc = extricateRouteFromNode(createEmptyIsoDoc(), { axis: '+X', lengthMm: 2000, type: 'PIPE' });
  doc = { ...doc, nodes: [...doc.nodes, { id: 'N10', x: 2000.4, y: 0, z: 0, meta: {} }, { id: 'N11', x: 2000.4, y: 1500, z: 0, meta: {} }], segments: [...doc.segments, { id: 'S10', startNodeId: 'N10', endNodeId: 'N11', type: 'PIPE', meta: {} }] };
  const bad = validateIsoTopology(doc);
  assert.equal(bad.summary.groupCount, 2);
  assert.ok(bad.issues.some((i) => i.code === 'DISCONNECTED_GROUPS'));

  const healed = autoConnectIsoNodes(doc, 1.0);
  assert.equal(healed.ok, true);
  assert.equal(validateIsoTopology(healed.doc).summary.groupCount, 1);

  // Add branch to N2 -> Tee classification
  const branched = extricateRouteFromNode(healed.doc, { fromNodeId: 'N2', axis: '-X', lengthMm: 1800, type: 'PIPE' });
  const cls = classifyTeeMainBranch(branched, 'N2');
  assert.equal(cls.ok, true);
  assert.equal(cls.branch.id, 'S10');
});

test('physical corner Elbow, Tee, Cap fitters carve size-matched PipeSpec DB C2E tangents cleanly', () => {
  const pipes = loadNorm('data/normalized/pipes.json');
  const fittings = loadNorm('data/normalized/fittings.json');
  const p8 = pipes.find((r) => r.nps === '8' && r.schedule === '40');
  const elbowRow = fittings.find((r) => String(r.nps ?? '') === '8' && String(r.subtype).includes('ELBOW') && r.dimensions?.centerToEndMm?.value > 50);
  const teeRow = fittings.find((r) => String(r.nps ?? '').startsWith('8') && String(r.subtype).includes('TEE') && r.dimensions?.centerToEndMm?.value > 20 && (r.dimensions?.branchCenterToEndMm?.value ?? r.dimensions?.centerToEndMm?.value) > 20);
  const capRow = fittings.find((r) => String(r.nps ?? '') === '8' && String(r.subtype).includes('CAP') && r.dimensions?.overCapMm?.value > 10);
  assert.ok(p8 && elbowRow && teeRow && capRow, 'Expected 8" pipe, elbow, tee, cap rows in normalized catalogs');

  let corner = extricateRouteFromNode(createEmptyIsoDoc(), { axis: '+X', lengthMm: 2000, type: 'PIPE' });
  corner = extricateRouteFromNode(corner, { axis: '+Y', lengthMm: 2000, type: 'PIPE' });
  corner = assignCatalogRowToSegment(corner, 'S1', p8, { cascade: true }).doc;
  const eRes = fitIsoElbowAtNode(corner, 'N2', elbowRow, { pipeRows: pipes });
  assert.equal(eRes.ok, true);
  assert.equal(eRes.doc.segments.find((s) => s.id === eRes.fittedSegmentId).type, 'ELBOW');

  let tDoc = extricateRouteFromNode(createEmptyIsoDoc(), { axis: '+X', lengthMm: 2000, type: 'PIPE' });
  tDoc = extricateRouteFromNode(tDoc, { fromNodeId: 'N2', axis: '+X', lengthMm: 2000, type: 'PIPE' });
  tDoc = extricateRouteFromNode(tDoc, { fromNodeId: 'N2', axis: '+Z', lengthMm: 1500, type: 'PIPE' });
  tDoc = assignCatalogRowToSegment(tDoc, 'S1', p8, { cascade: true }).doc;
  const tRes = fitIsoTeeAtNode(tDoc, 'N2', teeRow, { pipeRows: pipes });
  assert.equal(tRes.ok, true);
  assert.equal(tRes.fittedSegmentIds.length, 3);

  const cRes = fitIsoTerminalAtNode(tDoc, 'N4', capRow, { kind: 'CAP', pipeRows: pipes });
  assert.equal(cRes.ok, true);
});

test('10-segment 3D branched Tee+Reducer+Valve+Anchor+Guide+Rest model solves across all wired solvers', () => {
  const pipes = loadNorm('data/normalized/pipes.json');
  const valves = loadNorm('data/normalized/valves.json');
  const reducers = loadNorm('data/normalized/reducers.json');
  const p8 = pipes.find((r) => r.nps === '8' && r.schedule === '40');
  const p4 = pipes.find((r) => r.nps === '4' && r.schedule === '40');
  const v8 = valves.find((r) => r.nps === '8' && r.classRating === '150');
  const r84 = reducers.find((r) => r.largeNps === '8' && r.smallNps === '4');
  assert.ok(p8 && p4 && v8 && r84);

  let doc = extricateRouteFromNode(createEmptyIsoDoc(), { axis: '+X', lengthMm: 2500, type: 'PIPE' });
  doc = extricateRouteFromNode(doc, { axis: '+X', lengthMm: 400, type: 'VALVE' });
  doc = extricateRouteFromNode(doc, { axis: '+X', lengthMm: 2100, type: 'PIPE' });
  doc = extricateRouteFromNode(doc, { axis: '+X', lengthMm: 2500, type: 'PIPE' });
  doc = extricateRouteFromNode(doc, { axis: '+Z', lengthMm: 2000, type: 'PIPE' });
  doc = extricateRouteFromNode(doc, { axis: '+Y', lengthMm: 2500, type: 'PIPE' });
  doc = extricateRouteFromNode(doc, { fromNodeId: 'N4', axis: '+Y', lengthMm: 1500, type: 'PIPE' });
  doc = extricateRouteFromNode(doc, { fromNodeId: 'N8', axis: '+Y', lengthMm: 400, type: 'REDUCER' });
  doc = extricateRouteFromNode(doc, { fromNodeId: 'N9', axis: '+Y', lengthMm: 2000, type: 'PIPE' });
  doc = extricateRouteFromNode(doc, { fromNodeId: 'N10', axis: '+Z', lengthMm: 1500, type: 'PIPE' });

  doc = assignCatalogRowToSegment(doc, 'S1', p8, { cascade: true, pipeRows: pipes }).doc;
  const vAssign = assignCatalogRowToSegment(doc, 'S2', v8, { cascade: false, pipeRows: pipes });
  assert.equal(vAssign.ok, true);
  doc = vAssign.doc;
  doc = assignCatalogRowToSegment(doc, 'S8', r84, { cascade: true, pipeRows: pipes }).doc;
  doc = assignCatalogRowToSegment(doc, 'S9', p4, { cascade: true, pipeRows: pipes }).doc;
  doc = applySegmentProcessProperties(doc, 'S1', {
    tOperate: 350, tInstall: 70, internalMPa: 1.5, axialBasis: 'MEMBRANE_ONLY', fluidDensityKgM3: 1000, corrosionMm: 1.5, millTolerance: 12.5, allowableMPa: 137.9, qualityFactor: 1, weldStrengthFactor: 1, coefficientY: 0.4,
  }, { cascade: true }).doc;
  doc = applyNodeSupport(doc, 'N1', { preset: 'ANCHOR' }).doc;
  doc = applyNodeSupport(doc, 'N3', { preset: 'VERTICAL' }).doc;
  doc = applyNodeSupport(doc, 'N5', { preset: 'GUIDE' }).doc;
  doc = applyNodeSupport(doc, 'N7', { preset: 'ANCHOR' }).doc;
  doc = applyNodeSupport(doc, 'N11', { preset: 'ANCHOR' }).doc;

  assert.equal(doc.segments.length, 10);
  const assets = { componentRows: [...pipes, ...valves, ...reducers] };
  for (const mode of ['AUTO', 'spatial-frame-3d', 'piping-load-cases', 'gc3d-cantilever', 'branch-screening', 'physical-flexibility-cases', 'contact-history', 'piping-stress-project', 'modal-frame-3d']) {
    const p = projectIsoSolveResult(runIsoSolver(doc, mode, {}, assets));
    assert.equal(p.ok, true, `${mode} should solve cleanly`);
    assert.ok(p.maxDispMm > 1 && p.maxStressMPa > 10, `${mode} missing displacement/stress: ${JSON.stringify(p)}`);
    assert.ok(p.governingSegmentId === 'S6', `${mode} expected S6 governing segment, got ${p.governingSegmentId}`);
    if (mode !== 'modal-frame-3d') {
      assert.ok(p.maxRatio > 0.1 && p.maxRatio < 5, `${mode} missing ratio`);
      assert.ok(p.elementStresses.S6?.ratio > 0.4, `${mode} missing per-segment S6 ratio`);
    } else {
      assert.ok(p.modalFrequenciesHz?.length >= 3, 'modal frequencies missing');
    }
    if (mode === 'AUTO') {
      assert.ok(p.modalFrequenciesHz?.length >= 3, 'AUTO combined check missing modal frequencies');
      assert.equal(p.pressureDesign?.status, 'PASSED', 'AUTO combined check missing PASSED pressure wall check');
      assert.equal(p.pressureDesign?.segmentId, 'S9');
    }
  }
  const wall = projectIsoSolveResult(runIsoSolver(doc, 'straight-pipe-pressure-design', {}, assets));
  assert.equal(wall.status, 'PASSED');
  assert.ok(wall.maxRatio > 0 && wall.pressureDesign?.requiredNominalMm > 1);
});
