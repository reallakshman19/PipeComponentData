// Run against the 35 numbered -on.uxml exports from the CII matrix.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fromIsoUxmlXml,parseIsoUxmlGraph,toIsoPipingAdapterUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
import {planIsoSourceElbowRepairs} from '../src/iso3d/isoSourceElbowRepair.js';
import {resolveContactSpecs} from '../src/iso3d/solvers/engine/frame/contactSpecs.js';

let side=0,vectors=0,gaps=0,eligible=0,corners=0;
for(let i=0;i<35;i++){
  const doc=fromIsoUxmlXml(readFileSync(join(process.argv[2],i+'-on.uxml'),'utf8'));
  const graph=doc.sourceMap.graph;
  const warnings=doc.importWarnings??[];
  const specs=resolveContactSpecs(doc.nodes);
  for(const n of doc.nodes){
    const assigned=n.meta.isoSupport;
    if(!assigned?.sideFriction&&!assigned?.sourceVectors)continue;
    const contacts=specs.filter(c=>c.nodeId===n.id);
    assert.equal(contacts.find(c=>c.axis==='z'&&c.sign===1).frictionCoefficient,0.3);
    if(assigned.sideFriction){
      side++;
      const stop=contacts.find(c=>c.axis===assigned.tangentAxis.toLowerCase());
      assert.ok(stop.bilateral && stop.frictionCoefficient===0.3);
      const guide=assigned.clearances.find(row=>row.role==='guide');
      if(guide){
        const lateral=contacts.find(c=>c.axis===guide.axis.toLowerCase());
        if(guide.neg==null)assert.equal(lateral,undefined);
        else assert.ok(lateral.bilateral && lateral.frictionCoefficient===0.3);
      }
    }
    if(assigned.sourceVectors){
      vectors++;
      const record=graph.supports.find(r=>r.id===assigned.sourceSupportId);
      const s=graph.segments.find(s=>s.id===record.hostCandidates[0].segmentId);
      const p=[s.startAnchorId,s.endAnchorId].map(id=>graph.anchors.find(a=>a.id===id).point);
      const delta=['x','y','z'].map(k=>p[1][k]-p[0][k]);
      for(const c of contacts.filter(c=>c.axis==='CUSTOM')){
        const dot=c.normal.reduce((sum,v,k)=>sum+v*delta[k],0)/Math.hypot(...delta);
        assert.ok(c.bilateral&&Math.abs(dot-(c.role==='guide'?0:1))<1e-10);
      }
    }
  }
  gaps+=warnings.filter(w=>w.includes('Unconfirmed side gap')).length;
  if(i===34)assert.ok(warnings.some(w=>w.startsWith('PS-4004:SUPPORT: Unsupported')));
  const pending=warnings.filter(w=>w.includes('Source corner retained'));
  corners+=pending.length;
  if(pending.length){
    const plan=planIsoSourceElbowRepairs(doc,7);
    eligible+=plan.results.filter(r=>!r.error).length;
    if(plan.ok){
      const back=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(plan.doc));
      assert.deepEqual(back.sourceMap.graph.supports,graph.supports);
      const bends=d=>d.segments.filter(s=>s.type==='ELBOW').length;
      assert.equal(bends(back),bends(plan.doc));
    }
  }
  assert.deepEqual(parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(doc)).supports,graph.supports);
}
console.log({side,vectors,gaps,corners,eligible});
assert.deepEqual({side,vectors,gaps,corners,eligible},{side:24,vectors:7,gaps:5,corners:18,eligible:9});
