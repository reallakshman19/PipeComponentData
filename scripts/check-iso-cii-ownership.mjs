// Run with the 35-case converter export directory from PR545-live-validation.zip/inputs.
// No source data is copied into the repository.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fromIsoUxmlXml, serializeIsoUxmlGraph, toIsoPipingAdapterUxmlXml} from '../src/iso3d/isoUxmlCodec.js';

const read = id => fromIsoUxmlXml(readFileSync(join(process.argv[2], id+'-on.uxml'), 'utf8'));
for (const [id, expected] of [[11,49],[20,57],[29,346]]) {
  const doc = read(id);
  const {graph, anchors} = doc.sourceMap;
  const explicit=graph.anchors.some(a=>a.meta?.ciiStationId);
  assert.equal(doc.importWarnings.some(w=>w.startsWith("CII node IDs at multiple locations")),!explicit);
  const components = new Map(graph.components.map(c=>[c.id,c]));
  const nodes = new Map(doc.nodes.map(n=>[n.id,n]));
  const owners = new Set();
  assert.equal(graph.supports.length, expected);
  for (const support of graph.supports) {
    const target = nodes.get(anchors[support.supportAnchorId]);
    assert.ok(target, support.id);
    const attributes = components.get(support.componentId).rawAttributes;
    assert.equal(target.meta.sourceNodeId, String(attributes['CII-NODE']));
    assert.equal(target.meta.isoSupport?.supportLabel, support.componentId);
    const host = support.hostCandidates.find(h=>h.confidence==='EXPLICIT_ENGINEERING');
    const segment = graph.segments.find(s=>s.id===host.segmentId);
    assert.ok([segment.startAnchorId,segment.endAnchorId].some(a=>anchors[a]===target.id));
    owners.add(target.id);
  }
  assert.equal(owners.size,expected);
  const edges = doc.segments.map(s=>[s.startNodeId,s.endNodeId].sort().join('/'));
  assert.equal(new Set(edges).size,edges.length);
  assert.ok(doc.segments.every(s=>s.startNodeId!==s.endNodeId));
  const restored = fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(doc));
  assert.deepEqual(restored.sourceMap.graph.supports,graph.supports);
  assert.deepEqual(restored.nodes,doc.nodes);
  console.log(id, owners.size, 'source owners confirmed');
  if (id !== 11) continue;
  // Corrupt the declared ID on one real restraint. Never attach to the closest node.
  const bad = structuredClone(graph);
  const row = bad.supports[0];
  bad.components.find(c=>c.id===row.componentId).rawAttributes['CII-NODE']=999999999;
  const conflict = fromIsoUxmlXml(serializeIsoUxmlGraph(bad));
  assert.ok(conflict.importWarnings.some(w=>w.includes(row.id+': CII node conflicts')));
  assert.ok(!conflict.nodes.some(n=>n.meta.isoSupport?.supportLabel===row.componentId));
  assert.deepEqual(fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(conflict)).sourceMap.graph.supports,bad.supports);
}
