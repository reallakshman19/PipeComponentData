/** Unit tests for 3D Isometric Draw Tool: routing, real catalog propagation, and 13 isolated solvers. */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createCameraBasis, fitCameraToPoints, projectIsoPoint, screenDeltaToWorldAxis } from '../src/iso3d/isoCamera.js';
import { createEmptyIsoDoc, extricateRouteFromNode, insertInlineComponent, redoIsoDoc, splitSegmentAtFraction, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { propagateSegmentProperties } from '../src/iso3d/isoPropertyPropagation.js';
import { assignCatalogRowToSegment, extractSpecBindingFromRow } from '../src/iso3d/isoCatalogBinding.js';
import { applyNodeSupport, applySegmentProcessProperties } from '../src/iso3d/isoProcessAndSupportModel.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { projectIsoSolveResult } from '../src/iso3d/isoResultProjection.js';
import { computeAutoDispScale, sampleHermiteSegmentPoints } from '../src/iso3d/isoDeflectedShape.js';
import { computeNtsLegMm, computeNtsNodePositions } from '../src/iso3d/isoNtsLayout.js';
import { normalizeRows } from '../pipetools/js/loaders/rowNormalizer.js';

const loadNorm = (file) => {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  return normalizeRows(Array.isArray(raw) ? raw : (raw.rows ?? raw.records ?? []));
};

test('isoCamera basis stays orthonormal across orbit angles & maps drag axes cleanly', () => {
  const cam = { yawDeg: -45, pitchDeg: 35.264, zoom: 0.1, panX: 0, panY: 0, target: [0, 0, 0] };
  const b = createCameraBasis(cam);
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  assert.ok(Math.abs(dot(b.right, b.up)) < 1e-9);
  assert.ok(Math.abs(dot(b.right, b.forward)) < 1e-9);
  const upZ = screenDeltaToWorldAxis(0, -80, cam, { stepMm: 100 });
  assert.equal(upZ.axis, '+Z');
  assert.ok(upZ.lengthMm >= 500);
  const p = projectIsoPoint([1000, 0, 0], cam, { width: 640, height: 520 });
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  const fitted = fitCameraToPoints([[0, 0, 0], [3000, 2000, 1500]], cam, { width: 390, height: 520 });
  assert.ok(fitted.zoom > 0.01);
});

test('camera fit keeps route endpoints inside the short canvas above an open HUD', () => {
  const points = [[0, 0, 0], [0, 0, 1800]];
  const view = { width: 375, height: 68 };
  const camera = fitCameraToPoints(points, { yawDeg:-45, pitchDeg:35.264 }, view);
  for (const point of points) {
    const { y } = projectIsoPoint(point, camera, view);
    assert.ok(y >= 8 && y <= view.height - 8, `endpoint at ${y}px in a ${view.height}px canvas`);
  }
});

test('automatic downstream property propagation cascades OD, wall thickness, and process props, stopping at Reducer/manualLock', () => {
  let doc = createEmptyIsoDoc();
  doc = extricateRouteFromNode(doc, { axis: '+X', lengthMm: 3000, type: 'PIPE' }); // S1
  doc = extricateRouteFromNode(doc, { axis: '+Z', lengthMm: 2000, type: 'ELBOW' }); // S2
  doc = extricateRouteFromNode(doc, { axis: '+Y', lengthMm: 2500, type: 'PIPE' }); // S3

  const pipes = loadNorm('data/normalized/pipes.json');
  const p8 = pipes.find((r) => r.nps === '8' && r.schedule === '40');
  assert.ok(p8, 'Expected real 8" Sch 40 pipe row');

  const assigned = assignCatalogRowToSegment(doc, 'S1', p8, { cascade: true, pipeRows: pipes });
  assert.equal(assigned.ok, true);
  assert.deepEqual(assigned.sectionUpdatedIds, ['S1', 'S2', 'S3']);
  for (const s of assigned.doc.segments) {
    assert.equal(s.diameter, p8.odMm);
    assert.equal(s.thickness, p8.wallMm);
    assert.equal(s.meta.pipe.wall_mm, p8.wallMm);
  }

  // Long-press Process Props cascades downstream across everything.
  const proc = applySegmentProcessProperties(assigned.doc, 'S1', {
    tOperate: 350, tInstall: 70, internalMPa: 1.5, axialBasis: 'MEMBRANE_ONLY', fluidDensityKgM3: 1000, allowableMPa: 137.9,
  }, { cascade: true });
  assert.equal(proc.ok, true);
  assert.deepEqual(proc.processUpdatedIds, ['S1', 'S2', 'S3']);
  assert.equal(proc.doc.segments[2].meta.tOperate, 350);
  assert.equal(proc.doc.segments[2].meta.internalMPa, 1.5);

  // Add a Reducer S4 (8->4") + downstream S5 (4") + manual-locked S6: S1 edit updates S2,S3,S4 inlet, stops before S5!
  let redDoc = extricateRouteFromNode(proc.doc, { axis: '+X', lengthMm: 400, type: 'REDUCER' }); // S4
  redDoc.segments[3].meta.outletOdMm = 114.3;
  redDoc.segments[3].meta.outletWallMm = 6.02;
  redDoc = extricateRouteFromNode(redDoc, { axis: '+X', lengthMm: 1500, type: 'PIPE' }); // S5
  const p10 = pipes.find((r) => r.nps === '10' && r.schedule === '40');
  const prop2 = assignCatalogRowToSegment(redDoc, 'S1', p10, { cascade: true, pipeRows: pipes });
  assert.equal(prop2.ok, true);
  assert.ok(prop2.stoppedReducerIds.includes('S4'));
  assert.equal(prop2.doc.segments[2].thickness, p10.wallMm);
  assert.equal(prop2.doc.segments[3].diameter, p10.odMm);
  assert.equal(prop2.doc.segments[4].diameter, 114.3); // outlet downstream kept untouched
  assert.equal(prop2.doc.segments[4].thickness, 6.02);

  // Manual Lock skips section + process updates on locked segment.
  prop2.doc.segments[1].meta.manualLock = true;
  const lockedProp = propagateSegmentProperties(prop2.doc, 'S1', { processPatch: { tOperate: 420 }, cascade: true });
  assert.ok(lockedProp.skippedLockedIds.includes('S2'));
  assert.equal(lockedProp.doc.segments[1].meta.tOperate, 350);
});

test('splitSegmentAtFraction, insertInlineComponent, undo/redo & real VALVE/REDUCER binding work cleanly', () => {
  let doc = createEmptyIsoDoc();
  doc = extricateRouteFromNode(doc, { axis: '+X', lengthMm: 3000, type: 'PIPE' });
  const pipes = loadNorm('data/normalized/pipes.json');
  const p10 = pipes.find((r) => r.nps === '10' && r.schedule === '40');
  doc = assignCatalogRowToSegment(doc, 'S1', p10, { pipeRows: pipes }).doc;
  const split = splitSegmentAtFraction(doc, 'S1', 0.5);
  assert.equal(split.doc.segments.length, 2);
  assert.equal(split.doc.selectedSegmentId, 'S1');
  assert.equal(split.doc.segments[1].thickness, p10.wallMm);

  const spliced = insertInlineComponent(doc, 'S1', { type: 'VALVE', lengthMm: 300 });
  assert.equal(spliced.doc.segments.length, 3);
  const valves = loadNorm('data/normalized/valves.json');
  const gate10 = valves.find((r) => r.nps === '10' && r.classRating === '150');
  assert.ok(gate10);
  const vb = assignCatalogRowToSegment(spliced.doc, spliced.componentSegmentId, gate10, { pipeRows: pipes });
  assert.equal(vb.ok, true);
  assert.equal(vb.patch.wallMm, p10.wallMm);

  const undone = undoIsoDoc(vb.doc);
  assert.equal(undone.segments.length, 3);
  assert.notEqual(undone.segments[1].meta.catalogRowId, gate10.id);
  const redone = redoIsoDoc(undone);
  assert.equal(redone.segments[1].meta.catalogRowId, gate10.id);

  const reducers = loadNorm('data/normalized/reducers.json');
  const redMeta = extractSpecBindingFromRow(reducers[0], { pipeRows: pipes });
  assert.equal(redMeta.ok, true);
  assert.ok(redMeta.patch.outletOdMm < redMeta.patch.odMm);
});

test('double-tap tangent-aware supports and multi-solver parity execute cleanly inside isolated solver suite', () => {
  let doc = createEmptyIsoDoc();
  doc = extricateRouteFromNode(doc, { axis: '+X', lengthMm: 3000, type: 'PIPE' });
  doc = extricateRouteFromNode(doc, { axis: '+Z', lengthMm: 2000, type: 'PIPE' });
  doc = extricateRouteFromNode(doc, { axis: '+Y', lengthMm: 2500, type: 'PIPE' });
  const pipe = { id: 'P8', componentType: 'PIPE', odMm: 219.08, wallMm: 8.18, schedule: '40', materialFamily: 'Carbon Steel', weightKgPerM: 42.55 };
  doc = assignCatalogRowToSegment(doc, 'S1', pipe, { cascade: true }).doc;
  doc = applySegmentProcessProperties(doc, 'S1', {
    tOperate: 350, tInstall: 70, internalMPa: 1.5, axialBasis: 'MEMBRANE_ONLY', fluidDensityKgM3: 1000, allowableMPa: 137.9,
  }, { cascade: true }).doc;
  doc = applyNodeSupport(doc, 'N1', { preset: 'ANCHOR' }).doc;
  doc = applyNodeSupport(doc, 'N4', { preset: 'GUIDE' }).doc;
  assert.equal(doc.nodes.find((n) => n.id === 'N4').restraint, 'GUIDE_Y');

  const frameOut = projectIsoSolveResult(runIsoSolver(doc, 'spatial-frame-3d'));
  const lcOut = projectIsoSolveResult(runIsoSolver(doc, 'piping-load-cases'));
  const flexOut = projectIsoSolveResult(runIsoSolver(doc, 'physical-flexibility-cases'));
  const gc3dOut = projectIsoSolveResult(runIsoSolver(doc, 'gc3d-cantilever'));
  const modalOut = projectIsoSolveResult(runIsoSolver(doc, 'modal-frame-3d'));
  const pressOut = projectIsoSolveResult(runIsoSolver(doc, 'straight-pipe-pressure-design', {
    pressureMPa: 1.5, qualityFactor: 1, weldStrengthFactor: 1, coefficientY: 0.4, corrosionMm: 0, millTolerancePct: 0, allowableMPa: 137.9, source: 'ASME B31.3 Table A-1',
  }));

  assert.equal(frameOut.ok, true);
  assert.ok(Math.abs(frameOut.maxDispMm - lcOut.maxDispMm) < 1e-4);
  assert.ok(Math.abs(lcOut.maxDispMm - flexOut.maxDispMm) < 1e-4);
  assert.ok(Math.abs(lcOut.maxRatio - flexOut.maxRatio) < 1e-6);
  assert.equal(gc3dOut.ok, true);
  assert.ok(gc3dOut.maxRatio > 0 && gc3dOut.maxRatio < 1);
  assert.equal(modalOut.ok, true);
  assert.ok(modalOut.modalFrequenciesHz.length > 0 && modalOut.modalFrequenciesHz[0] > 0);
  assert.equal(pressOut.pressureDesign.status, 'PASSED');

  // Unilateral Friction Shoe support compiles contacts[] cleanly into contact-history!
  let shoeDoc = applyNodeSupport(doc, 'N3', { preset: 'FRICTION_SHOE', gapMm: 0, frictionCoefficient: 0.3, normalStiffnessNPerMm: 50000 }).doc;
  const chOut = projectIsoSolveResult(runIsoSolver(shoeDoc, 'contact-history'));
  assert.equal(chOut.ok, true);
  assert.equal(chOut.solverId, 'contact-history');
  assert.ok(chOut.maxDispNodeId && Array.isArray(chOut.nodeRotations[chOut.maxDispNodeId]));

  // 6-DOF Cubic Hermite cantilever beam curve vs rigid translation + adaptive auto-scale bounds
  const L = 1000, delta = 10, slope = 0.015; // dy/dx = slope => rz = +slope
  const pts = sampleHermiteSegmentPoints([0, 0, 0], [L, 0, 0], [0, 0, 0], [0, delta, 0], [0, 0, 0], [0, 0, slope], 1, 2);
  assert.equal(pts.length, 3);
  // Standard Hermite at xi=0.5: 0.5*delta - 0.125*L*slope = 5 - 1.875 = 3.125 mm (bowed, not straight chord 5.0!)
  assert.ok(Math.abs(pts[1][1] - 3.125) < 1e-9);
  const flat = sampleHermiteSegmentPoints([0, 0, 0], [L, 0, 0], [5, 2, 0], [5, 2, 0], [0, 0, 0], [0, 0, 0], 2, 4);
  assert.ok(Math.abs(flat[2][1] - 4) < 1e-9);
  assert.equal(computeAutoDispScale(10000, 0.08, { width: 390, height: 360 }), 0.15);
  assert.equal(computeAutoDispScale(0.001, 0.08, { width: 390, height: 360 }), 80);

  // NTS layout expands short valve leg while preserving branch + cyclic loop endpoints & inheriting Ej/W/Y past valve
  let ntsDoc = extricateRouteFromNode(createEmptyIsoDoc(), { axis: '+X', lengthMm: 2500, type: 'PIPE' });
  ntsDoc = applySegmentProcessProperties(ntsDoc, 'S1', { qualityFactor: 0.95, weldStrengthFactor: 0.9, coefficientY: 0.4, allowableMPa: 137.9, internalMPa: 1.5, tOperate: 350 }, { cascade: true }).doc;
  ntsDoc.segments[0].meta.catalogRowId = 'PIPE|8|40';
  ntsDoc = extricateRouteFromNode(ntsDoc, { axis: '+X', lengthMm: 400, type: 'VALVE' });
  ntsDoc = extricateRouteFromNode(ntsDoc, { axis: '+X', lengthMm: 2100, type: 'PIPE' });
  assert.equal(ntsDoc.segments[2].meta.qualityFactor, 0.95);
  assert.equal(ntsDoc.segments[2].meta.catalogRowId, 'PIPE|8|40');
  const visNodes = computeNtsNodePositions(ntsDoc);
  const valveNtsLen = visNodes[2].x - visNodes[1].x;
  assert.ok(valveNtsLen >= 1100 && valveNtsLen < visNodes[1].x - visNodes[0].x);
  assert.ok(computeNtsLegMm(400) >= 1100);

  // Symmetric bounding-box Fit preserves bottom ANCHOR clearance even when upper legs have many split nodes
  const skewPts = [[0, 0, 0], [3000, 0, 0], [3000, 0, 2000], [3000, 500, 2000], [3000, 1000, 2000], [3000, 1500, 2000], [3000, 2500, 2000]];
  const symFit = fitCameraToPoints(skewPts, { yawDeg: -45, pitchDeg: 35.264, zoom: 0.1, panX: 0, panY: 0, target: [0, 0, 0] }, { width: 720, height: 390 });
  const pOrigin = projectIsoPoint([0, 0, 0], symFit, { width: 720, height: 390 });
  assert.ok(pOrigin.y + 42 <= 390, `Bottom ANCHOR glyph must stay inside canvas bottom, got y=${pOrigin.y}`);
});
