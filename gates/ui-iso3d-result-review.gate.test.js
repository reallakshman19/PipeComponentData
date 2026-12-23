import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isoArcPoint } from '../src/iso3d/isoArcGeometry.js';
import { fromIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { applyNodeSupport } from '../src/iso3d/isoSupportModel.js';
import { projectIsoCaseResults } from '../src/iso3d/isoCaseResultProjection.js';
import { isoReviewResult } from '../src/iso3d/isoReviewResult.js';
import { isoReviewNodeLimits, readIsoNodeLimits } from '../src/iso3d/isoReviewNodeLimits.js';
import { isoReviewElbows } from '../src/iso3d/isoReviewElbows.js';
import { isoReviewLiftOff } from '../src/iso3d/isoReviewLiftOff.js';
import { isoReviewSupportGaps } from '../src/iso3d/isoReviewSupportGaps.js';
import { isoReviewPhysicalClashes } from '../src/iso3d/isoReviewClashes.js';
import { layoutIsoReviewLabels } from '../src/iso3d/isoReviewLayout.js';

const node=(id,[x,y,z])=>({id,x,y,z});
const member=(id,a,b,diameter=10,type='PIPE',meta={})=>({id,type,startNodeId:a,endNodeId:b,diameter,meta});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);

test('Node Limits combines independent signed and magnitude rules, skips blanks and rejects fake zeros',()=>{
  const doc={nodes:['N1','N2','N3','N4'].map(id=>node(id,[0,0,0])),segments:[member('S1','N1','N2')]};
  const rules=readIsoNodeLimits({X:{mode:'magnitude',threshold:'5'},Y:{mode:'positive',threshold:'3'},
    Z:{mode:'negative',threshold:'2'}});
  const result={reviewDisplacements:{N1:[-6,4,-3],N2:[-5,3,-2],N3:[1,-5,3],mesh:[8,0,0]},
    reviewStations:{S1:[{id:'mesh',point:[0,0,0],t:.5,mm:100}]}};
  const model=isoReviewNodeLimits(doc,result,rules);
  assert.deepEqual(model.rows.map(row=>row.id),['N1']);
  assert.deepEqual(model.rows[0].matches.map(rule=>rule.axis),['X','Y','Z']);
  assert.equal(model.missing,1);
  assert.deepEqual(isoReviewNodeLimits(doc,result,rules,true).rows.map(row=>row.id),['N1','mesh']);
  assert.deepEqual(readIsoNodeLimits({X:{mode:'positive',threshold:''}}),[]);
  assert.throws(()=>readIsoNodeLimits({Y:{mode:'negative',threshold:'-3'}}),/nonnegative/);
});

test('Elbow planar peak uses the actual rotated plane and flags endpoint-only or unavailable data',()=>{
  const elbow=member('E','A','B',50,'ELBOW',{arc:{centerMm:[0,0,0],normal:[0,1,1],sweepRad:Math.PI/2}});
  const a=[100,0,0], b=isoArcPoint(elbow,a,1);
  const doc={nodes:[node('A',a),node('B',b)],segments:[elbow]};
  const result={reviewDisplacements:{A:[2,0,0],M:[3,-4,4],B:[0,8,8]},
    reviewStations:{E:[{id:'A',t:0,mm:0},{id:'M',t:.5,mm:25*Math.PI},{id:'B',t:1,mm:50*Math.PI}]}};
  const peak=isoReviewElbows(doc,result).rows[0];
  near(peak.mm,25*Math.PI);
  near(peak.planarMm,Math.sqrt(41));
  near(peak.normalPeak.normalMm,8*Math.SQRT2);
  assert.equal(peak.normalPeak.id,'B');
  assert.deepEqual(peak.point,isoArcPoint(elbow,a,.5));
  assert.equal(isoReviewElbows(doc,{...result,reviewStations:{}}).rows[0].basis,'Ends only');
  assert.equal(isoReviewElbows(doc,{reviewDisplacements:{}}).missing,1);
});

test('Lift-off uses only the converged bearing face and distinguishes an already-open support',()=>{
  const support=id=>({...node(id,[0,0,0]),meta:{isoSupport:{preset:'REST_GUIDE',tangentAxis:'X',
    clearances:[{role:'rest',axis:'Z',neg:0,pos:'free'},{role:'guide',axis:'Y',neg:0,pos:0}]}}});
  const doc={nodes:[support('N1'),support('N2')],segments:[]};
  const bearing=(id,mode,clearanceMm)=>({id:id+':rest',nodeId:id,normal:[0,0,1],
    mode,active:mode!=='OPEN',clearanceMm,normalReactionN:mode==='OPEN'?0:11});
  const rows=[bearing('N1','OPEN',3),bearing('N2','OPEN',2),{...bearing('N1','STICK',0),id:'guide',normal:[0,1,0]}];
  const wrap=(caseId,records,converged=true)=>({caseId,reviewContact:{converged,records,gapToleranceMm:1e-7}});
  const review=isoReviewLiftOff(doc,wrap('OPE1',rows),wrap('SUS',[bearing('N1','NORMAL',0),bearing('N2','OPEN',1)]));
  assert.deepEqual(review.rows.map(row=>row.state),['Lifted from SUS','Already open']);
  assert.equal(isoReviewLiftOff(doc,wrap('OPE1',rows,false),null).available,false);
  assert.equal(isoReviewLiftOff(doc,wrap('OPE1',[bearing('N1','OPEN',1e-9)]),null).rows[0].state,'At contact tolerance');
});

test('Support Gaps groups exact faces, preserves both sides and shows the drawing-axis transform',()=>{
  const n={...node('N1',[0,0,0]),meta:{isoSupport:{preset:'GUIDE',tangentAxis:'X',
    clearances:[{role:'guide',axis:'Y',neg:0,pos:3},{role:'guide',axis:'Z',neg:null,pos:'free'}]}}};
  const compiled=[{...n,meta:{assumedZeroSupportGaps:[{role:'guide',axis:'Z',negative:true,positive:false}]}}];
  let data=isoReviewSupportGaps({nodes:[n]},[], 'Y');
  assert.deepEqual(data.counts,{'0 mm':1,'3 mm':1,Unset:1,Free:1});
  assert.equal(data.rows.find(row=>row.key==='3 mm').side,'−Z');
  data=isoReviewSupportGaps({nodes:[n]},compiled,'Y');
  assert.equal(data.rows.find(row=>row.key==='0 mm assumed').side,'−Y');
  assert.equal(n.meta.isoSupport.clearances[1].neg,null);
});

test('3D screening uses finite envelope ends and true displacement, recognizes joins and reports gaps in coverage',()=>{
  const doc={nodes:[node('A',[0,0,0]),node('B',[100,0,0]),node('C',[0,14,0]),node('D',[100,14,0]),
    node('E',[103,0,0]),node('F',[150,0,0]),node('G',[0,40,0]),node('H',[100,40,0])],segments:[
    member('P1','A','B'),member('P2','C','D'),member('P3','E','F'),member('V1','G','H',10,'VALVE'),
  ]};
  const result={caseId:'OPE1',reviewStations:{},reviewDisplacements:Object.fromEntries(doc.nodes.map(n=>[
    n.id,[0,['C','D'].includes(n.id)?-5:0,0]])),
    reviewRotations:Object.fromEntries(doc.nodes.map(n=>[n.id,[0,0,0]]))};
  const report=isoReviewPhysicalClashes(doc,result,0);
  assert.equal(report.scale,1);
  const pair=report.rows.find(row=>row.ids.join()==='P1,P2');
  assert.equal(pair.change,'New');
  near(pair.drawnMm,4);
  near(pair.caseMm,-1);
  assert.ok(!report.rows.some(row=>row.ids.join()==='P1,P3'));
  assert.match(report.deformed.uncovered.find(item=>item.id==='V1').reason,/envelope/);
  assert.deepEqual(isoReviewPhysicalClashes(doc,{...result,dispScaleMode:80}),report);
  assert.equal(isoReviewPhysicalClashes(doc,{...result,from:'SUS'}).deformed,null);
  const joined={...doc,segments:[member('P1','A','B'),member('P3','B','F')]};
  assert.equal(isoReviewPhysicalClashes(joined,null,0).rows.length,0);
  assert.throws(()=>isoReviewPhysicalClashes(doc,null,-1),/nonnegative/);
});

test('Layout reroutes a label after placement and defers a label that cannot fit',()=>{
  const marker={id:'x',x:100,y:80,width:65},view={width:260,height:145};
  const line={a:{x:110,y:55},b:{x:188,y:55},width:8};
  const first=layoutIsoReviewLabels([marker],view,[],[line]);
  assert.equal(first.moved,1);
  assert.equal(first.placed.length,1);
  assert.ok(first.placed[0].box.top>55||first.placed[0].box.right<110);
  const second=layoutIsoReviewLabels([marker],view,[{left:0,top:0,right:260,bottom:145}]);
  assert.equal(second.placed.length,0);
  assert.equal(second.deferred,1);
});

test('WT01 connects the real solver cases, imported guide, elbow stations and true-scale clash coverage',()=>{
  const raw=readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
  const original=fromIsoUxmlXml(raw);
  const configured=applyNodeSupport(original,'N34',{preset:'SPRING',stiffnessNPerMm:1000});
  assert.equal(configured.ok,true);
  const doc=configured.doc, out=runIsoSolver(doc,'ISO_CASES',{assumeUndefinedSupportGaps:true});
  const job={status:'DONE',raw:out,cases:projectIsoCaseResults(out)};
  const hot=isoReviewResult(job,doc,'OPE1'),cold=isoReviewResult(job,doc,'SUS');
  assert.equal(isoReviewResult(job,doc,'OPE2'),null);
  assert.equal(isoReviewResult({...job,status:'STALE'},doc,'OPE1'),null);
  const elbows=isoReviewElbows(doc,hot).rows;
  assert.equal(elbows.length,4);
  assert.ok(elbows.some(e=>e.t>0&&e.t<1&&e.basis==='Solved stations'));
  assert.equal(isoReviewLiftOff(doc,hot,cold).rows.find(r=>r.name==='N31').state,'Lifted from SUS');
  const modeled=isoReviewSupportGaps(doc).rows.filter(r=>r.nodeId==='N33'&&r.role==='guide');
  assert.ok(modeled.every(r=>r.key==='Side unconfirmed' && r.sourceGapMm===3));
  const effective=isoReviewSupportGaps(doc,out.readiness.geometry.nodes).rows.filter(r=>r.nodeId==='N33'&&r.role==='guide');
  assert.ok(effective.every(r=>r.key==='0 mm assumed' && r.sourceGapMm===3));
  const clashes=isoReviewPhysicalClashes(doc,hot,0);
  assert.equal(clashes.caseId,'OPE1');
  assert.ok(clashes.deformed.checked>20 && clashes.deformed.checked<doc.segments.length);
});
