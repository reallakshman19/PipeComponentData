// Read the numbered direct XML review exports from the paired matrix.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fromIsoUxmlXml,parseIsoUxmlGraph} from '../src/iso3d/isoUxmlCodec.js';
import {buildIsoExchange} from '../pipetools/js/iso3d/isoExchangeDownload.js';

let short=0,points=0,stations=0,assigned=0,derived=0;
for(let i=0;i<35;i++){
  const doc=fromIsoUxmlXml(readFileSync(join(process.argv[2],i+'-on.uxml'),'utf8'));
  const graph=doc.sourceMap.graph;
  const ids=new Set(graph.segments.filter(s=>s.length<=1).map(s=>s.id));
  short+=ids.size;
  for(const c of graph.components){
    if(c.rawAttributes['PSI116-POINT-RECORD']){
      points++;
      assert.equal(c.segmentIds.length,0);
      assert.ok(!doc.segments.some(s=>s.meta.sourceComponentId===c.id));
    }
    if(c.rawAttributes['PSI116-BORE-BASIS']==='DERIVED_REVIEW_ONLY'){
      derived++;
      assert.equal(c.rawAttributes['PSI116-REVIEW-SOURCE-SECTION'].odMm,0);
      assert.equal(c.bore,114.3);
    }
  }
  for(const s of graph.supports.filter(s=>s.hostCandidates.some(h=>ids.has(h.segmentId)))){
    stations++;
    const node=doc.nodes.find(n=>n.id===doc.sourceMap.anchors[s.supportAnchorId]);
    const anchor=graph.anchors.find(a=>a.id===s.supportAnchorId);
    assert.equal(node.meta.psiStationId,anchor.meta.psiStationId);
    assert.deepEqual([node.x,node.y,node.z],[anchor.point.x,anchor.point.y,anchor.point.z]);
    if(node.meta.isoSupport?.supportLabel===s.componentId){
      assigned++;
      assert.equal(node.meta.contacts.find(c=>c.axis==='z').frictionCoefficient,0.3);
    }else assert.ok(doc.importWarnings.some(w=>w.startsWith(s.id+': Multiple support records')));
  }
  const output=buildIsoExchange(doc);
  assert.ok(!output.project);
  assert.deepEqual(parseIsoUxmlGraph(output.xml).supports,graph.supports);
  if(i===11){
    doc.segments.pop();
    const recovery=buildIsoExchange(doc);
    assert.ok(recovery.project&&recovery.warning);
    const snapshot=parseIsoUxmlGraph(recovery.xml).sources[0].sourceText;
    assert.deepEqual(parseIsoUxmlGraph(snapshot).supports,graph.supports);
    assert.equal(fromIsoUxmlXml(recovery.xml).segments.length,doc.segments.length);
  }
}
console.log({short,points,stations,assigned,derived});
assert.deepEqual({short,points,stations,assigned,derived},{short:44,points:46,stations:45,assigned:27,derived:1});
