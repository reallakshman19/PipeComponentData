import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fromIsoUxmlXml, parseIsoUxmlGraph, serializeIsoUxmlGraph, toIsoPipingAdapterUxmlXml,
} from '../src/iso3d/isoUxmlCodec.js';
import { compileIsoToGeometry, evaluateIsoReadiness, runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { startIsoSolveJob } from '../pipetools/js/iso3d/isoSolveJob.js';
import { planIsoTableEdit } from '../src/iso3d/isoModelTableEdit.js';
import { isoPieceRating } from '../src/iso3d/isoDesignations.js';
import { undoIsoDoc } from '../src/iso3d/isoRouteModel.js';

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

test('table edits a verified CII rigid as one physical body and preserves its exchange identity', () => {
  const doc=importGraph(externalGraph()), rigid=body(doc.segments);
  const edit=(model,kind,values)=>planIsoTableEdit(model,{ids:[rigid.id],kind,values,fixedEnd:'start'});
  const properties=edit(doc,'rigid',{customRigidName:'Equipment spool',rigidLength:'90',rigidMass:'12.5'});
  assert.ok(properties.ok,properties.error);
  assert.equal(properties.doc.history.past.length,doc.history.past.length+1);
  assert.deepEqual(undoIsoDoc(properties.doc).nodes,doc.nodes);
  assert.deepEqual(undoIsoDoc(properties.doc).segments,doc.segments);
  const material=edit(properties.doc,'material',{material:'A790 S32205'});
  const rating=edit(material.doc,'designation',{rating:'CL 600'});
  assert.ok(rating.ok,rating.error);
  const xml=toIsoPipingAdapterUxmlXml(rating.doc), graph=parseIsoUxmlGraph(xml);
  assert.deepEqual(graph.lossContract,[]);
  assert.deepEqual(graph.components.find(c=>c.id==='pipe'),doc.sourceMap.graph.components.find(c=>c.id==='pipe'));
  assert.equal(graph.anchors.find(a=>a.id==='out').point.x,1090);
  assert.equal(graph.segments.find(s=>s.id==='axis').length,90);
  const raw=graph.components.find(c=>c.id==='body').rawAttributes;
  assert.equal(raw['CII-RIGID-WEIGHT-N'],12.5*9.80665);
  assert.deepEqual([raw.WEIGHT,raw.LENGTH,raw.RATING],[12.5,90,'600']);
  const reopened=fromIsoUxmlXml(xml), next=body(reopened.segments);
  assert.deepEqual([next.type,next.material,next.meta.customRigidName,next.meta.faceToFaceMm,next.meta.massKg,next.meta.massSource,isoPieceRating(next)],
    ['RIGID','A790 S32205','Equipment spool',90,12.5,'manual','600']);
  const cleared=edit(reopened,'designation',{rating:''});
  assert.ok(cleared.ok,cleared.error);
  const reimported=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(cleared.doc));
  assert.equal(isoPieceRating(body(reimported.segments)),'');
});

test('rigid edits reject negative mass and a resize through a fixed end', () => {
  const doc=importGraph(externalGraph()), rigid=body(doc.segments);
  const edit=(values,fixedEnd='start')=>planIsoTableEdit(doc,{ids:[rigid.id],kind:'rigid',values,fixedEnd});
  for (const value of ['-1','','Infinity']) assert.match(edit({rigidMass:value}).error,/nonnegative mass/);
  assert.match(edit({rigidLength:'90'},'end').error,/fixed/);
  assert.equal(edit({rigidMass:'0'}).doc.segments.find(s=>s.id===rigid.id).meta.massKg,0);
  assert.equal(doc.history.past.length,0);
});

test('converting an external CII rigid replaces the mass and rigid kinematics with a straight frame member',()=>{
  const doc=importGraph(externalGraph()), rigid=body(doc.segments);
  const edit=planIsoTableEdit(doc,{ids:[rigid.id],kind:'convertToPipe',values:{}});
  assert.ok(edit.ok,edit.error);
  assert.deepEqual(edit.doc.nodes,doc.nodes);
  const member=body(compileIsoToGeometry(edit.doc).geometry.segments);
  assert.equal(member.type,'PIPE');
  for (const key of ['rigid','massKg','massSourceRow','sourceRigidReview']) assert.equal(member.meta[key],undefined);
  const solved=runIsoSolver(edit.doc,'spatial-frame-3d');
  assert.ok(solved.ok);
  assert.equal(solved.raw.results.rigidResults[rigid.id],undefined);
  assert.ok(solved.raw.results.elementResults[rigid.id]);
  const xml=toIsoPipingAdapterUxmlXml(edit.doc), graph=parseIsoUxmlGraph(xml);
  const converted=graph.components.find(c=>c.id==='body');
  assert.deepEqual([converted.type,converted.rawAttributes['CII-RIGID-TYPE'],converted.rawAttributes['CII-RIGID-WEIGHT-N']],
    ['PIPE',undefined,undefined]);
  assert.equal(converted.rawAttributes['CII-ELEMENT-TYPE'],'PIPE');
  assert.deepEqual(graph.components.find(c=>c.id==='pipe'),doc.sourceMap.graph.components.find(c=>c.id==='pipe'));
  const reopened=body(fromIsoUxmlXml(xml).segments);
  assert.deepEqual([reopened.type,reopened.diameter,reopened.thickness],['PIPE',rigid.diameter,rigid.thickness]);
  assert.deepEqual(undoIsoDoc(edit.doc).segments,doc.segments);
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
