/** End-to-end UXML round-trip proof (codec parity, public API UXML compat & solver numerical identity). */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { assertUniversalInvariants, fromUxmlXml, toUxmlXml } from '../src/index.js';
import { assignCatalogRowToSegment } from '../src/iso3d/isoCatalogBinding.js';
import { applyNodeSupport, applySegmentProcessProperties } from '../src/iso3d/isoProcessAndSupportModel.js';
import { projectIsoSolveResult } from '../src/iso3d/isoResultProjection.js';
import { createEmptyIsoDoc, extricateRouteFromNode, insertInlineComponent } from '../src/iso3d/isoRouteModel.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { fromIsoUxmlXml, isoDocToUxmlGraph, toIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { normalizeRows } from '../pipetools/js/loaders/rowNormalizer.js';

const loadNorm = (file) => {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  return normalizeRows(Array.isArray(raw) ? raw : (raw.rows ?? raw.records ?? []));
};

function buildComplexBranchedDoc() {
  const pipes = loadNorm('data/normalized/pipes.json');
  const valves = loadNorm('data/normalized/valves.json');
  const p8 = pipes.find((r) => r.nps === '8' && r.schedule === '40');
  const v8 = valves.find((r) => r.nps === '8' && r.classRating === '150');

  let doc = createEmptyIsoDoc();
  doc = extricateRouteFromNode(doc, { axis: '+X', lengthMm: 3000, type: 'PIPE' }); // S1: N1->N2
  doc = extricateRouteFromNode(doc, { axis: '+Z', lengthMm: 2000, type: 'ELBOW' }); // S2: N2->N3
  doc = extricateRouteFromNode(doc, { axis: '+Y', lengthMm: 2400, type: 'PIPE' }); // S3: N3->N4
  doc = extricateRouteFromNode(doc, { fromNodeId: 'N3', axis: '+X', lengthMm: 1800, type: 'TEE' }); // S4 branch: N3->N5
  doc = extricateRouteFromNode(doc, { fromNodeId: 'N5', axis: '+X', lengthMm: 500, type: 'REDUCER' }); // S5: N5->N6
  doc.segments[4].meta.outletOdMm = 114.3;
  doc.segments[4].meta.outletWallMm = 6.02;
  doc = extricateRouteFromNode(doc, { fromNodeId: 'N6', axis: '+Y', lengthMm: 1600, type: 'PIPE' }); // S6: N6->N7
  doc = extricateRouteFromNode(doc, { fromNodeId: 'N7', axis: '+Z', lengthMm: 250, type: 'FLANGE' }); // S7: N7->N8
  doc = assignCatalogRowToSegment(doc, 'S1', p8, { cascade: true, pipeRows: pipes }).doc;
  doc = insertInlineComponent(doc, 'S1', { type: 'VALVE', lengthMm: 450 }).doc; // splits into S1, S8 (VALVE), S9 (PIPE)
  if (v8) doc = assignCatalogRowToSegment(doc, 'S8', v8, { cascade: false, pipeRows: pipes }).doc;
  doc = extricateRouteFromNode(doc, { fromNodeId: 'N4', axis: '+X', lengthMm: 1200, type: 'OLET' }); // S10: N4->N11

  doc = applySegmentProcessProperties(doc, 'S1', {
    tOperate: 350, tInstall: 70, internalMPa: 1.5, externalMPa: 0.101, axialBasis: 'MEMBRANE_ONLY',
    fluidDensityKgM3: 980, insulationMm: 50, insulationDensityKgM3: 120,
    corrosionMm: 1.5, millTolerance: 12.5, allowableMPa: 137.9,
    qualityFactor: 0.95, weldStrengthFactor: 0.9, coefficientY: 0.4,
    source: 'B31.3 <"quoted"> & NPS 1+1/2',
  }, { cascade: true }).doc;
  doc.segments[0].meta.customNote = 'Escaped <&>"\'/ test 1+1/2';

  doc = applyNodeSupport(doc, 'N1', { preset: 'ANCHOR' }).doc;
  doc = applyNodeSupport(doc, 'N4', { preset: 'GUIDE' }).doc;
  doc = applyNodeSupport(doc, 'N5', { preset: 'SPRING', stiffnessNPerMm: 2500 }).doc;
  doc = applyNodeSupport(doc, 'N8', { preset: 'STOP' }).doc;
  return applyNodeSupport(doc, 'N6', { preset: 'FRICTION_SHOE', gapMm: 1.5, frictionCoefficient: 0.3, normalStiffnessNPerMm: 50000 }).doc;
}

test('10-segment branched Iso3D doc round-trips losslessly through public UXML API + maintains canonical parity', () => {
  const original = buildComplexBranchedDoc();
  const xml1 = toIsoUxmlXml(original);
  assert.ok(xml1.includes('schemaVersion="uxml-topology-v1"'));
  assert.ok(xml1.includes('&lt;&amp;&gt;\\&quot;&apos;/'));

  // Cross-compatibility with repository public UXML parser & Universal Invariants validator:
  const publicGraph = fromUxmlXml(xml1);
  assertUniversalInvariants(publicGraph);
  assert.equal(publicGraph.segments.length, original.segments.length);
  assert.equal(publicGraph.supports.length, 5);

  const reSerializedXml = toUxmlXml(publicGraph);
  const restored = fromIsoUxmlXml(reSerializedXml);

  assert.deepEqual(restored.nodes, original.nodes);
  assert.deepEqual(restored.segments, original.segments);
  assert.equal(restored.nextNodeSeq, original.nextNodeSeq);
  assert.equal(restored.nextSegSeq, original.nextSegSeq);
  assert.equal(restored.activeNodeId, original.activeNodeId);
  assert.equal(restored.selectedSegmentId, original.selectedSegmentId);
  assert.equal(restored.segments[0].meta.customNote, 'Escaped <&>"\'/ test 1+1/2');
  assert.equal(restored.nodes.find((n) => n.id === 'N6').meta.contacts[0].frictionCoefficient, 0.3);
  assert.equal(restored.nodes.find((n) => n.id === 'N5').meta.springs.z, 2500);
  assert.equal(toIsoUxmlXml(restored), xml1);

  // Subsequent drawing continues cleanly with non-colliding IDs.
  const continued = extricateRouteFromNode(restored, { fromNodeId: 'N8', axis: '+X', lengthMm: 500, type: 'PIPE' });
  assert.ok(!restored.segments.some((s) => s.id === continued.segments.at(-1).id));
});

test('all wired isolated solvers produce bit-identical results before and after UXML round-trip', () => {
  const original = buildComplexBranchedDoc();
  const restored = fromIsoUxmlXml(toUxmlXml(fromUxmlXml(toIsoUxmlXml(original))));

  const solverIds = [
    'spatial-frame-3d',
    'piping-load-cases',
    'physical-flexibility-cases',
    'modal-frame-3d',
    'straight-pipe-pressure-design',
    'piping-stress-project',
    'contact-history',
  ];

  for (const id of solverIds) {
    const a = projectIsoSolveResult(runIsoSolver(original, id));
    const b = projectIsoSolveResult(runIsoSolver(restored, id));
    assert.equal(a.ok, true, `${id} should solve before round-trip`);
    assert.equal(b.ok, true, `${id} should solve after round-trip`);
    assert.ok(Math.abs(a.maxDispMm - b.maxDispMm) < 1e-10, `${id} maxDispMm mismatch`);
    assert.ok(Math.abs(a.maxStressMPa - b.maxStressMPa) < 1e-10, `${id} maxStressMPa mismatch`);
    assert.equal(a.governingSegmentId, b.governingSegmentId, `${id} governingSegmentId mismatch`);
    if (a.maxRatio != null) assert.ok(Math.abs(a.maxRatio - b.maxRatio) < 1e-10, `${id} maxRatio mismatch`);
    for (const [nid, vecA] of Object.entries(a.reactionsByNode ?? {})) {
      const vecB = b.reactionsByNode?.[nid];
      assert.ok(Array.isArray(vecB), `${id} missing reaction node ${nid}`);
      vecA.forEach((v, k) => assert.ok(Math.abs(v - vecB[k]) < 1e-9, `${id} reaction ${nid}[${k}] mismatch`));
    }
    if (id === 'modal-frame-3d') assert.deepEqual(b.modalFrequenciesHz, a.modalFrequenciesHz);
    if (id === 'straight-pipe-pressure-design') {
      assert.equal(b.pressureDesign?.status, a.pressureDesign?.status);
      assert.ok(Math.abs(b.pressureDesign.requiredNominalMm - a.pressureDesign.requiredNominalMm) < 1e-12);
    }
  }
});

test('imports external generic AdapterGraph UXML (in meters, coincident anchors) & fails closed on invalid UXML', () => {
  const genericGraph = {
    schemaVersion: 'uxml-topology-v1',
    profile: 'UXML-TOPOLOGY-FULL',
    header: { source: 'external-cad-adapter' },
    units: { coordinates: 'M', bore: 'MM', length: 'MM', weight: 'KG', pressure: 'kPa', temperature: 'C', rotation: 'DEGREES' },
    adapter: { kind: 'EXTERNAL' },
    sources: [], mappings: [], pipelines: [], topologyHints: [], rayEvidence: [], lossContract: [], diagnostics: [],
    components: [
      { id: 'EXT1', type: 'PIPE', normalizedType: 'PIPE', normalized: 'PIPE', derived: { dimensions: { odMm: 219.08, wallMm: 8.18 } }, meta: { tOperate: 300, allowableMPa: 137.9 } },
      { id: 'EXT2', type: 'PIPE', normalizedType: 'PIPE', normalized: 'PIPE', derived: { dimensions: { odMm: 219.08, wallMm: 8.18 } }, meta: { tOperate: 300, allowableMPa: 137.9 } },
    ],
    anchors: [
      { id: 'A1', componentId: 'EXT1', role: 'EP1', point: [0, 0, 0] },
      { id: 'A2', componentId: 'EXT1', role: 'EP2', point: [2.5, 0, 0] },
      { id: 'A3', componentId: 'EXT2', role: 'EP1', point: [2.5, 0, 0] },
      { id: 'A4', componentId: 'EXT2', role: 'EP2', point: [2.5, 1.5, 0] },
    ],
    ports: [],
    segments: [
      { id: 'SEG1', componentId: 'EXT1', type: 'PIPE', startAnchorId: 'A1', endAnchorId: 'A2' },
      { id: 'SEG2', componentId: 'EXT2', type: 'PIPE', startAnchorId: 'A3', endAnchorId: 'A4' },
    ],
    supports: [
      { id: 'SUP1', componentId: 'S1', supportAnchorId: 'A1', supportKind: 'ANCHOR', restraint: 'ANCHOR' },
      { id: 'SUP2', componentId: 'S2', supportAnchorId: 'A4', supportKind: 'GUIDE', restraint: 'GUIDE_Y' },
    ],
  };

  const doc = fromIsoUxmlXml(toUxmlXml(genericGraph));
  assert.equal(doc.nodes.length, 3); // coincident A2/A3 reconciled cleanly
  assert.equal(doc.segments.length, 2);
  assert.deepEqual([doc.nodes[1].x, doc.nodes[1].y, doc.nodes[1].z], [2500, 0, 0]);
  assert.equal(doc.nodes[0].restraint, 'ANCHOR');
  assert.equal(doc.nodes[2].restraint, 'GUIDE_Y');
  const solved = projectIsoSolveResult(runIsoSolver(doc, 'piping-load-cases'));
  assert.equal(solved.ok, true);

  // Fail-closed negative fixtures:
  assert.throws(() => fromIsoUxmlXml('not xml'), /Invalid UXML/i);
  assert.throws(() => fromIsoUxmlXml('<UXML />'), /Invalid UXML/i);
  assert.throws(() => fromIsoUxmlXml('<UXML><Segments><Item data="{bad" /></Segments></UXML>'), /Malformed UXML JSON/i);
  assert.throws(() => fromIsoUxmlXml(fs.readFileSync('fixtures/golden/minimal.uxml.xml', 'utf8')), /anchors|Legacy/i);
  assert.throws(() => isoDocToUxmlGraph({ nodes: [{ id: 'N1', x: Number.NaN, y: 0, z: 0 }], segments: [] }), /Invalid coordinate/i);
});
