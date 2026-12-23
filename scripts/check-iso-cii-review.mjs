// Use the 35 numbered -on.uxml exports from the CII matrix.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fromIsoUxmlXml,parseIsoUxmlGraph,toIsoPipingAdapterUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
import {planIsoSourceElbowRepairs} from '../src/iso3d/isoSourceElbowRepair.js';

let side=0,diagonal=0,eligible=0,corners=0;
for(let i=0;i<35;i++){
  const doc=fromIsoUxmlXml(readFileSync(join(process.argv[2],i+'-on.uxml'),'utf8'));
  const graph=doc.sourceMap.graph;
  const warnings=doc.importWarnings??[];
  for(const message of warnings){
    if(message.includes('Source corner retained'))corners++;
    if(!message.includes('Global +Z REST applied.'))continue;
    if(message.includes('separate friction'))side++;
    else if(message.includes('Non-Cartesian'))diagonal++;
    const support=graph.supports.find(s=>message.startsWith(s.id+': '));
    const node=doc.nodes.find(n=>n.meta.isoSupport?.supportLabel===support.componentId);
    assert.equal(node.meta.isoSupport.preset,'REST');
    const contact=node.meta.contacts.find(c=>c.axis==='z'&&c.sign===1);
    assert.equal(contact.frictionCoefficient,0.3);
  }
  if(i===34)assert.ok(warnings.some(w=>w.startsWith('PS-4004:SUPPORT: Unsupported')));
  if(warnings.some(w=>w.includes('Source corner retained'))){
    const plan=planIsoSourceElbowRepairs(doc,7);
    eligible+=plan.results.filter(r=>!r.error).length;
  }
  assert.deepEqual(parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(doc)).supports,graph.supports);
}
assert.deepEqual({side,diagonal,corners,eligible},{side:24,diagonal:9,corners:18,eligible:9});
console.log('35 CII imports retained source restraints, partial contacts and review corners checked');
