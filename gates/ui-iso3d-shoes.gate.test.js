import test from 'node:test';
import assert from 'node:assert/strict';
import {shoeProposals,planShoes} from '../src/iso3d/isoShoeReview.js';
import {engineeringIssues,workerIssueInputs} from '../src/iso3d/isoEngineeringIssues.js';
import {createEmptyIsoDoc,undoIsoDoc} from '../src/iso3d/isoRouteModel.js';
import {runIsoSolver} from '../src/iso3d/isoSolverCompiler.js';
import {projectIsoSolveResult} from '../src/iso3d/isoResultProjection.js';
import {engineeringCoverage} from '../pipetools/js/iso3d/isoEngineeringCoverage.js';

function model(kind='ANCHOR'){
 const points=[[0,0,0],[200,0,0],[300,100,0],[300,500,0]];
 const nodes=points.map(([x,y,z],i)=>({id:'N'+(i+1),x,y,z,meta:{}}));
 const segments=['PIPE','ELBOW','PIPE'].map((type,i)=>({id:'S'+(i+1),type,
  startNodeId:nodes[i].id,endNodeId:nodes[i+1].id,diameter:60,thickness:4,material:'Carbon Steel',
  meta:{tInstall:70,tOperate:100,densityKgM3:7850,fluidDensityKgM3:800,internalMPa:1,
   allowableMPa:i===0?150:120,sourceLineRef:'A'}}));
 const graph={supports:[{id:'src',componentId:'c',supportKind:'SHOE',supportAnchorId:'a',restraint:{}}],
  components:[{id:'c',name:'PS-1',pipelineRef:'B',rawAttributes:{TYPE:kind,KIND:kind}}],
  anchors:[{id:'a',point:{x:300,y:kind==='ANCHOR'?0:300,z:0}}]};
 return {...createEmptyIsoDoc(),nodes,segments,nextNodeSeq:5,nextSegSeq:4,
  sourceMap:{graph},exchangeRestraintIssues:['src: no host']};
}
const choose=(doc,values={})=>planShoes(doc,[{issue:doc.exchangeRestraintIssues[0],attachment:'midpoint',gap:3,friction:0,...values}]);
test('SHOE corner uses true tangent intersection and an undoable anchored offset',()=>{
 const d=model(),original=structuredClone(d);
 const {doc,applied}=choose(d);
 assert.deepEqual(d,original);
 assert.deepEqual(engineeringIssues(doc).pending,[]);
 assert.deepEqual(workerIssueInputs(doc).exchangeRestraintIssues,[]);
 assert.match(applied[0].reason,/Source line B, host A/);
 assert.equal(doc.nodes.find(n=>n.id===applied[0].id).restraint,'ANCHOR');
 assert.equal(doc.segments.at(-1).meta.massKg,0);
 assert.equal(doc.segments.filter(s=>s.meta.arc).length,2);
 assert.deepEqual(undoIsoDoc(doc).segments,d.segments);
 assert.deepEqual(engineeringIssues(undoIsoDoc(doc)).pending,d.exchangeRestraintIssues);
 doc.segments.at(-1).endNodeId='N2';
 assert.equal(engineeringIssues(doc).pending.length,1);
});
test('source kind, station and host must agree before a SHOE proposal is offered',()=>{
 const d=model();
 d.sourceMap.graph.components[0].rawAttributes.KIND='GUIDE';
 assert.match(shoeProposals(d)[0].error,/inconsistent/);
 assert.throws(()=>choose(d));
 const off=model('REST');off.sourceMap.graph.anchors[0].point.z=0.01;
 assert.match(shoeProposals(off)[0].error,/No exact/);
 const ambiguous=model('REST');
 ambiguous.segments.push({...ambiguous.segments[2],id:'Other'});
 assert.match(shoeProposals(ambiguous)[0].error,/Multiple/);
});
test('guide gap, rest lift-off and friction reach the actual contact definitions',()=>{
 for(const kind of ['GUIDE','REST']){
  const d=model(kind);
  assert.throws(()=>choose(d,{gap:-1}));
  assert.throws(()=>choose(d,{friction:NaN}));
  const {doc}=choose(d,{gap:2.5,friction:0.15});
  const faces=doc.nodes.at(-1).meta.contacts;
  assert.deepEqual(faces.map(c=>c.sign),kind==='GUIDE'?[1,-1]:[1]);
  assert.ok(faces.every(c=>c.gapMm===2.5&&c.frictionCoefficient===0.15&&c.axis===(kind==='GUIDE'?'x':'z')));
  assert.deepEqual(shoeProposals(doc),[]);
 }
});
test('mixed allowable limits are owned per member in both static and branch screens',()=>{
 const d=model();d.nodes[0].restraint='ANCHOR';
 delete d.exchangeRestraintIssues;
 const f=runIsoSolver(d,'spatial-frame-3d');
 const projection=projectIsoSolveResult(f);
 for(const s of d.segments){
  const m=projection.elementStresses[s.id];
  assert.ok(m.stressMPa>0);
  assert.equal(m.ratio,m.stressMPa/s.meta.allowableMPa);
 }
 const g=runIsoSolver(d,'gc3d-cantilever',{accelerationMmS2:[0,0,-9806.65]});
 assert.equal(g.raw.results.legResults.length,3);
 for(const leg of g.raw.results.legResults){
  const s=d.segments.find(s=>s.id===leg.segmentId);
  assert.ok(Math.abs(leg.allowablePsi*0.006894757293168361-s.meta.allowableMPa)<1e-8);
 }
 assert.ok(g.raw.results.maxRatio>0);
 assert.ok(engineeringCoverage({status:'DONE',raw:f},d).some(row=>row.field==='meta.axialBasis'));
});
