import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { fromIsoUxmlXml, parseIsoUxmlGraph, serializeIsoUxmlGraph, toIsoPipingAdapterUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { createEmptyIsoDoc, extricateRouteFromNode } from '../src/iso3d/isoRouteModel.js';
import { applyNodeSupport } from '../src/iso3d/isoSupportModel.js';
import { modelPointFromDrawing } from '../src/iso3d/isoDrawingAxes.js';

const xml = fs.readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml', import.meta.url), 'utf8');
const wt01 = () => parseIsoUxmlGraph(xml);
const stored = { id:'PSI116_XYZ_MM', up:'+Z', unit:'mm' };
const stated = (graph, up='+Z') => {
  graph.header.axes = { version:'uxml-axes/1', stored:{...stored},
    source:{ format:'CII 11.0', up, map:up==='+Y' ? 'X,-Z,Y' : 'X,Y,Z', plantNorth:up==='+Y' ? '-Z' : '+Y' } };
  return graph;
};
const read = graph => fromIsoUxmlXml(serializeIsoUxmlGraph(graph));
const bounce = doc => parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(doc));
const extent = graph => ['x','y','z'].map(axis => {
  const values=graph.anchors.map(a=>a.point[axis]);
  return Math.max(...values)-Math.min(...values);
});

test('WT01 gains a canonical header while keeping its literal extents and every restraint row', () => {
  const imported = fromIsoUxmlXml(xml);
  assert.match(imported.importWarnings[0], /^AXES_NOT_STATED/);
  const upgrade = bounce(imported);
  assert.deepEqual(upgrade.header.axes.stored, stored);
  assert.equal(upgrade.header.axes.source.format, 'UXML without axes');
  assert.deepEqual(extent(upgrade), [7000,8000,3000]);
  assert.deepEqual(upgrade.supports, wt01().supports);
  assert.deepEqual(upgrade.anchors, wt01().anchors);

  const yUpSource = stated(wt01(), '+Y');
  yUpSource.header.futureSourceNote = { sourceCase:7 };
  yUpSource.supports[5].restraint.kind = 'LIMITSTOP';
  const importedY = read(yUpSource);
  assert.deepEqual(importedY.nodes.map(({x,y,z})=>[x,y,z]), imported.nodes.map(({x,y,z})=>[x,y,z]));
  const next = bounce(importedY);
  assert.deepEqual(next.header, yUpSource.header);
  assert.deepEqual(next.supports, yUpSource.supports);
  assert.match(importedY.exchangeRestraintIssues[0], /N3:SUPPORT.*Unsupported/);
});

test('a guide holds the horizontal transverse axis and rests keep the vertical axis', () => {
  const graph = stated(wt01());
  const guide = graph.supports.find(s => s.id === 'S-08:SUPPORT');
  const host = guide.hostCandidates[0];
  host.confidence = 'EXACT_SOURCE';
  delete host.segmentId;
  const doc = read(graph);
  const guideNode = doc.nodes.find(n=>n.meta?.isoSupport?.supportLabel===guide.componentId);
  assert.ok(guideNode);
  assert.equal(guideNode.meta.isoSupport.tangentAxis, 'X');
  assert.deepEqual(guideNode.meta.sketcherSupport.restraint, {y:true});
  const restNode = doc.nodes.find(n=>n.meta?.isoSupport?.supportLabel==='S-01');
  assert.ok(restNode.meta.contacts.some(contact=>contact.axis==='z' && contact.sign===1));
});

test('Y-up drawing and Z-up drawing produce identical stored geometry and guide rows', () => {
  const make = (endpoint, up) => {
    let doc=extricateRouteFromNode(createEmptyIsoDoc(), {axis:'+Z',lengthMm:2000,type:'PIPE'});
    const [x,y,z] = modelPointFromDrawing(endpoint, up);
    doc.nodes[1] = { ...doc.nodes[1], x,y,z };
    doc=applyNodeSupport(doc,'N2',{preset:'GUIDE',tangentAxis:'Z'}).doc;
    return bounce(doc);
  };
  const y=make([0,2000,0],'Y'), z=make([0,0,2000],'Z');
  assert.deepEqual(y.anchors,z.anchors);
  assert.deepEqual(y.supports,z.supports);
  assert.deepEqual(y.anchors[1].point,{x:0,y:0,z:2000});
  assert.deepEqual(modelPointFromDrawing([1000,2000,-3000],'Y'),[1000,3000,2000]);
  const node = read(y).nodes.find(n=>n.meta?.isoSupport?.preset==='GUIDE');
  assert.deepEqual(node.meta.sketcherSupport.restraint,{x:true,y:true});
});

test('bad basis rejects import and invalid support rows remain visible with no guessed restraints', () => {
  const mirror=stated(wt01(),'+Y'); mirror.header.axes.source.map='X,Z,Y';
  assert.throws(()=>read(mirror),/AXES_MAP_WRONG/);
  const wrongBasis=stated(wt01()); wrongBasis.header.axes.stored.up='+Y';
  assert.throws(()=>read(wrongBasis),/AXES_STORED_NOT_Z_UP/);
  const wrongUnit=stated(wt01()); wrongUnit.units.coordinates='M';
  assert.throws(()=>read(wrongUnit),/AXES_STORED_NOT_Z_UP/);
  const unknown=wt01(); unknown.sources.push({format:'INPUT_XML'});
  assert.throws(()=>read(unknown),/AXES_MISSING_INPUTXML/);
  const newer=wt01(); newer.schemaVersion='uxml-topology-v2';
  assert.throws(()=>read(newer),/UXML_SCHEMA_UNSUPPORTED/);

  const cases = [
    [g=>{g.supports[1].hostCandidates=[];}, /needs a certain host/],
    [g=>{g.supports[1].hostCandidates.push({...g.supports[1].hostCandidates[0]});}, /SUPPORT_HOST_NOT_UNIQUE/],
    [g=>{g.supports[1].restraint.reference={x:1,y:0,z:0};}, /invalid GUIDE restraint shape/],
    [g=>{g.supports[1].restraint.gap=-1;}, /invalid gap/],
  ];
  for (const [breakGraph, expected] of cases) {
    const broken=stated(wt01()); breakGraph(broken);
    const doc=read(broken);
    assert.match(doc.exchangeRestraintIssues[0],expected);
    assert.ok(!doc.nodes.some(n=>n.meta?.isoSupport?.supportLabel===broken.supports[1].componentId));
    assert.throws(()=>bounce(doc), /UXML_SUPPORT_UNRESOLVED/);
  }
});

test('a pre-header PipeTools hold-down keeps its bilateral meaning on upgrade', () => {
  let doc = extricateRouteFromNode(createEmptyIsoDoc(), {axis:'+X',lengthMm:1000,type:'PIPE'});
  doc = applyNodeSupport(doc,'N2',{preset:'VERTICAL'}).doc;
  const old = bounce(doc);
  delete old.header.axes;
  delete old.components.find(c=>c.id==='SUP_N2').rawAttributes['PIPETOOLS-SUPPORT-PRESET'];
  old.supports[0].restraint.unilateral = true;
  const original = read(old);
  assert.ok(original.nodes.some(n=>n.restraint==='VERTICAL'));
  const upgraded = bounce(original);
  assert.equal(upgraded.supports[0].restraint.unilateral,false);
  const reopened = read(upgraded);
  assert.ok(reopened.nodes.some(n=>n.restraint==='VERTICAL'));
  assert.ok(!reopened.nodes.some(n=>n.meta?.contacts?.length));
});
