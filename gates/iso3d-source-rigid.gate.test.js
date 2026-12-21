import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fromIsoUxmlXml, parseIsoUxmlGraph, serializeIsoUxmlGraph, toIsoPipingAdapterUxmlXml,
} from '../src/iso3d/isoUxmlCodec.js';
import { compileIsoToGeometry, evaluateIsoReadiness, runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { startIsoSolveJob } from '../pipetools/js/iso3d/isoSolveJob.js';

const expectedMassKg = 130 / 9.80665;
function externalGraph(overrides = {}) {
  const rigid = {
    id: 'body', type: 'UNKNOWN', normalizedType: 'UNKNOWN', anchorIds: ['in', 'out'],
    segmentIds: ['axis'], bore: 100,
    rawAttributes: { SOURCE: 'cii-to-uxml', 'CII-ELEMENT-TYPE': 'RIGID', 'CII-RIGID-TYPE': 0,
      'CII-RIGID-WEIGHT-N': 130, WEIGHT: 13.256311, LENGTH: 86, 'FLUID-DENSITY-KG-M3': 0, ...overrides },
    derived: { engineeringGeometry: { odMm: 114.3, wallThicknessMm: 6.0198 } },
  };
  const pipe = { id: 'pipe', type: 'PIPE', normalizedType: 'PIPE', segmentIds: ['run'],
    rawAttributes: { 'FLUID-DENSITY-KG-M3': 0, MATERIAL: 'Carbon Steel' },
    bore: 100, anchorIds: ['root', 'in'], derived: rigid.derived };
  return {
    schemaVersion: 'uxml-topology-v1', profile: 'UXML-TOPOLOGY-FULL', adapter: {}, header: {},
    units: { coordinates: 'MM', length: 'MM', weight: 'KG', temperature: 'C', pressure: 'kPa' },
    sources: [], mappings: [], pipelines: [], ports: [], supports: [],
    topologyHints: [], rayEvidence: [], lossContract: [], diagnostics: [],
    components: [pipe, rigid],
    anchors: [
      { id: 'root', componentId: 'pipe', point: { x: 0, y: 0, z: 0 }, restraint: 'ANCHOR' },
      { id: 'in', componentId: 'body', point: { x: 1000, y: 0, z: 0 } },
      { id: 'out', componentId: 'body', point: { x: 1086, y: 0, z: 0 } },
    ],
    segments: [
      { id: 'run', type: 'PIPE_AXIS', componentId: 'pipe', startAnchorId: 'root', endAnchorId: 'in' },
      { id: 'axis', type: 'RIGID_AXIS', componentId: 'body', startAnchorId: 'in', endAnchorId: 'out' },
    ],
  };
}
const body = segments => segments.find(seg => seg.meta.sourceComponentId === 'body');
const importGraph = graph => fromIsoUxmlXml(serializeIsoUxmlGraph(graph));
function legacyProject() {
  const doc = importGraph(externalGraph());
  const previous = s => {
    if (s.meta.sourceComponentId !== 'body') return s;
    const { rigid, massKg, massBasis, massSource, massSourceRow, ...nativeMeta } = s.meta;
    return { ...s, type: 'PIPE', meta: nativeMeta };
  };
  doc.segments = doc.segments.map(previous);
  doc.sourceMap.segments = doc.sourceMap.segments.map(previous);
  return doc;
}

test('verified external CII rigid keeps its actual load, rigidity and raw source on round-trip', () => {
  const original = externalGraph();
  const doc = importGraph(original);
  const rigid = body(doc.segments);
  assert.equal(rigid.type, 'RIGID');
  assert.equal(rigid.meta.rigid, true);
  assert.equal(rigid.meta.massKg, expectedMassKg);
  const result = runIsoSolver(doc,'spatial-frame-3d');
  assert.equal(result.ok, true);
  assert.equal(result.raw.results.rigidResults[rigid.id].mass.steelKg, expectedMassKg);
  const exported = toIsoPipingAdapterUxmlXml(doc);
  const source = parseIsoUxmlGraph(exported).components.find(c => c.id === 'body');
  assert.deepEqual(source.rawAttributes, original.components[1].rawAttributes);
  assert.equal(body(fromIsoUxmlXml(exported).segments).meta.massKg, expectedMassKg);
  const zero = importGraph(externalGraph({ 'CII-RIGID-WEIGHT-N': 0, WEIGHT: 0 }));
  assert.equal(body(zero.segments).meta.massKg, 0);
});

test('unrelated unknown pieces and conflicting rigid provenance are never assigned a rigid mass', () => {
  const unrelated = externalGraph({ 'CII-ELEMENT-TYPE': 'PIPE' });
  const conflict = externalGraph({ WEIGHT: 130 });
  const wrongAxis = externalGraph();
  wrongAxis.segments[1].type = 'PIPE_AXIS';
  const wrongUnits = externalGraph();
  wrongUnits.units.weight = 'LB';
  const wrongLength = externalGraph({ LENGTH: 60 });
  const wrongType = externalGraph({ 'CII-RIGID-TYPE': 2 });
  for (const graph of [unrelated,conflict,wrongAxis,wrongUnits,wrongLength,wrongType]) {
    const doc = importGraph(graph);
    const segment = body(doc.segments);
    assert.equal(segment.type, 'PIPE');
    assert.equal(segment.meta.rigid, undefined);
    assert.equal(segment.meta.massKg, undefined);
    if (graph !== unrelated) {
      assert.ok(segment.meta.sourceRigidReview);
      assert.ok(evaluateIsoReadiness(doc).warnings.some(message => message.includes('CII rigid')));
    }
  }
});

test('native legacy recovery compiles the old rigid without editing the saved sketch', () => {
  const doc = legacyProject();
  const before = structuredClone(doc);
  const rigid = body(compileIsoToGeometry(doc).geometry.segments);
  assert.equal(rigid.type, 'RIGID');
  assert.equal(rigid.meta.massKg, expectedMassKg);
  assert.deepEqual(doc,before);
  const changed = doc.nodes.find(node => node.id === body(doc.segments).endNodeId);
  changed.x += 1;
  const inspected = evaluateIsoReadiness(doc);
  assert.equal(body(inspected.geometry.segments).type, 'PIPE');
  assert.ok(inspected.warnings.some(message => message.includes('source geometry and model edits')));
});

test('worker receives and fingerprints the effective rigid without sending the source graph', t => {
  const original = globalThis.Worker;
  t.after(() => { if (original) globalThis.Worker = original; else delete globalThis.Worker; });
  let worker;
  globalThis.Worker = class {
    constructor() { worker = this; }
    addEventListener(event, listener) { if (event === 'message') this.onMessage = listener; }
    postMessage(request) { this.request = request; }
    terminate() {}
  };
  const doc = legacyProject();
  const state = { iso3d: { doc, solverMode: 'AUTO', solverConfig: {} } };
  startIsoSolveJob(state, () => {});
  const verified = worker.request;
  assert.equal(verified.doc.sourceMap, undefined);
  assert.equal(body(verified.doc.segments).meta.massKg, expectedMassKg);
  assert.equal(body(doc.segments).type, 'PIPE');
  const altered = structuredClone(doc.sourceMap);
  altered.graph.components[1].rawAttributes.WEIGHT = 130;
  state.iso3d.doc = { ...doc, sourceMap: altered };
  worker.onMessage({data:{...verified, ok:true, out:{ok:true}, projected:{ok:true}}});
  assert.equal(state.iso3d.job.status, 'STALE');
  startIsoSolveJob(state, () => {});
  assert.notEqual(worker.request.inputFingerprint, verified.inputFingerprint);
  assert.equal(body(worker.request.doc.segments).meta.massKg, undefined);
});
