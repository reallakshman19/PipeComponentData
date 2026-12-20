import assert from 'node:assert/strict';
import test from 'node:test';
import { changeIsoFittingReview, changesOnlyIsoFittingReview, planIsoCornerDecisions } from '../src/iso3d/isoFittingReviewPlan.js';
import { planIsoBulkBranches } from '../src/iso3d/isoBulkBranchFittings.js';
import { planIsoBulkElbows } from '../src/iso3d/isoBulkTopology.js';
import { isoFittingRows } from '../src/iso3d/isoFittingRows.js';
import { compileIsoToGeometry,evaluateIsoReadiness } from '../src/iso3d/isoSolverReadiness.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { classifyTeeMainBranch, validateIsoTopology } from '../src/iso3d/isoTopology.js';
import { fittingContext } from '../src/iso3d/solvers/engine/project/resolvedFittingProperties.js';
import { resolveOwnedMasses } from '../src/iso3d/solvers/engine/frame/componentMassOwnership.js';
import { planIsoWeldOutlet } from '../src/iso3d/isoOutletFitting.js';
import { fromIsoUxmlXml,parseIsoUxmlGraph,serializeIsoUxmlGraph,toIsoPipingAdapterUxmlXml,toIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { redoIsoDoc,undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { equalTee,junctionDoc,pipeRows,reducingTee,reviewedCornerDoc,weldolet } from '../tests/iso-fitting-review-fixture.mjs';
import { BEND_ID,tangentElbowXml } from '../tests/iso-import-repair-fixture.mjs';

test('Skip records the review in one edit and retains the model and Check blockers',()=>{
  const corner=reviewedCornerDoc(), elbow=isoFittingRows(corner).find(row=>row.action==='corner');
  assert.equal(isoFittingRows(changeIsoFittingReview(corner,elbow,true).doc).find(row=>row.id===elbow.id).status,'Kept as drawn');
  const doc=junctionDoc(), branch=isoFittingRows(doc).find(row=>row.type==='BRANCH');
  const skipped=changeIsoFittingReview(doc,branch,true).doc;
  const find=sketch=>isoFittingRows(sketch).find(row=>row.id===branch.id);
  assert.equal(find(skipped).status,'Skipped');
  assert.equal(planIsoBulkBranches(skipped,[{id:branch.id,row:reducingTee}],{pipeRows}).doc,undefined);
  assert.strictEqual(skipped.segments,doc.segments);
  assert.deepEqual(evaluateIsoReadiness(skipped).blockers,evaluateIsoReadiness(doc).blockers);
  assert.ok(evaluateIsoReadiness(skipped).warnings.some(note=>note.includes('Branch fitting review skipped')));
  assert.equal(find(fromIsoUxmlXml(toIsoUxmlXml(skipped))).status,'Skipped');
  assert.equal(find(undoIsoDoc(skipped)).status,'Needs review');
  assert.equal(find(changeIsoFittingReview(skipped,find(skipped),false).doc).status,'Needs review');
  const graph=parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(doc));
  graph.components.push({id:'O1',type:'SOCKOLET',anchorIds:[],segmentIds:[]});
  const source=fromIsoUxmlXml(serializeIsoUxmlGraph(graph));
  const outlet=isoFittingRows(source).find(row=>row.id==='O1');
  assert.equal(outlet.type,'OLET');
  const hold=changeIsoFittingReview(source,outlet,true).doc;
  assert.equal(isoFittingRows(fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(hold))).find(row=>row.id==='O1').status,'Skipped');
});

test('keeping a corner saves a reversible decision while retaining geometry, Check status and source anchors',()=>{
  const native=reviewedCornerDoc(), sourceText=toIsoPipingAdapterUxmlXml(native);
  for (const doc of [native,fromIsoUxmlXml(sourceText)]) {
    const before=evaluateIsoReadiness(doc), row=isoFittingRows(doc).find(r=>r.action==='corner');
    assert.equal(planIsoBulkElbows(doc,{cornerIds:[]}).doc,undefined);
    assert.equal(doc.nodes.find(n=>n.id===row.id).meta.isoCornerDecision,undefined);
    const plan=planIsoCornerDecisions(doc,{nodeIds:[row.id,'N999'],action:'keep',note:'Intentional turn'});
    assert.equal(plan.skipped.length,1);
    assert.equal(plan.doc.history.past.length,1);
    assert.strictEqual(plan.doc.segments,doc.segments);
    assert.deepEqual(plan.doc.nodes.map(({x,y,z})=>[x,y,z]),doc.nodes.map(({x,y,z})=>[x,y,z]));
    assert.deepEqual(evaluateIsoReadiness(plan.doc).blockers,before.blockers);
    assert.deepEqual(compileIsoToGeometry(plan.doc),compileIsoToGeometry(doc));
    assert.equal(changesOnlyIsoFittingReview(doc,plan.doc),true);
    assert.equal(runIsoSolver(doc).status,runIsoSolver(plan.doc).status);
    assert.match(evaluateIsoReadiness(plan.doc).warnings.find(w=>w.includes('kept as drawn')),/unassessed.*Intentional turn/);
    assert.equal(validateIsoTopology(plan.doc).issues.some(r=>r.code==='MISSING_ELBOW'),false);
    assert.equal(isoFittingRows(undoIsoDoc(plan.doc)).find(r=>r.id===row.id).status,'Needs review');
    assert.equal(isoFittingRows(redoIsoDoc(undoIsoDoc(plan.doc))).find(r=>r.id===row.id).status,'Kept as drawn');
    const renamed={...plan.doc,nodes:plan.doc.nodes.map(n=>n.id===row.id?{...n,meta:{...n.meta,nodeName:'Corner A'}}:n).reverse(),
      segments:[...plan.doc.segments].reverse()};
    assert.equal(isoFittingRows(renamed).find(r=>r.id===row.id).status,'Kept as drawn');
    const edited={...renamed,segments:renamed.segments.map((s,i)=>i?{...s,meta:{...s.meta,lineNo:'RENAMED'}}:s)};
    assert.equal(isoFittingRows(edited).find(r=>r.id===row.id).status,'Changed since review');
    assert.equal(changesOnlyIsoFittingReview(doc,edited),false);
    const reopened=fromIsoUxmlXml(toIsoUxmlXml(plan.doc));
    assert.equal(isoFittingRows(reopened).find(r=>r.id===row.id).status,'Kept as drawn');
    const recheck=planIsoCornerDecisions(reopened,{nodeIds:[row.id],action:'reopen'});
    assert.equal(isoFittingRows(recheck.doc).find(r=>r.id===row.id).status,'Needs review');
    const exchange=toIsoPipingAdapterUxmlXml(plan.doc), graph=parseIsoUxmlGraph(exchange);
    if (doc.sourceMap) {
      assert.equal(isoFittingRows(fromIsoUxmlXml(exchange)).find(r=>r.id===row.id).status,'Kept as drawn');
      for (const key of ['anchors','segments','components','supports']) assert.deepEqual(graph[key],parseIsoUxmlGraph(sourceText)[key]);
    } else assert.ok(graph.lossContract.some(r=>r.code==='PIPETOOLS_CORNER_REVIEW_NOT_EXPORTED'));
  }
});

test('a kept source corner must be reopened before repairing the original elbow',()=>{
  const source=fromIsoUxmlXml(tangentElbowXml()), row=isoFittingRows(source).find(r=>r.id===BEND_ID);
  assert.equal(row.reviewable,true);
  const keep=planIsoCornerDecisions(source,{nodeIds:[row.node.id],action:'keep'});
  assert.equal(isoFittingRows(keep.doc).find(r=>r.id===BEND_ID).status,'Kept as drawn');
  const blocked=planIsoBulkElbows(keep.doc,{sourceIds:[BEND_ID],tolerance:.01});
  assert.match(blocked.skipped[0].detail,/Reopen the saved corner decision/);
  const open=planIsoCornerDecisions(keep.doc,{nodeIds:[row.node.id],action:'reopen'});
  assert.equal(planIsoBulkElbows(open.doc,{sourceIds:[BEND_ID],tolerance:.01}).rows[0].id,BEND_ID);
});

test('catalogue elbow preview records the tangent and remaining straight pipe, rejecting mismatch and short legs',()=>{
  const base=reviewedCornerDoc(), doc={...base,segments:base.segments.map(s=>({...s,meta:{...s.meta,lineNo:'RUN-A'}}))};
  const row={id:'ELBOW-8-45',componentType:'FITTING',subtype:'ELBOW_45_LR',nps:'8',schedule:'40',centerToEndMm:127};
  const plan=planIsoBulkElbows(doc,{cornerIds:['N2'],pipeRows,catalog:{N2:row}});
  assert.ok(plan.doc,plan.skipped[0]?.detail);
  assert.match(plan.rows[0].detail,/45°.*ELBOW-8-45.*C2E 127 mm.*873 \/ 1570\.056 mm/);
  const elbow=plan.doc.segments.find(s=>s.type==='ELBOW');
  assert.equal(elbow.meta.catalogRowId,row.id);
  assert.deepEqual(undoIsoDoc(plan.doc).segments,doc.segments);
  const reopened=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(plan.doc));
  assert.equal(reopened.segments.find(s=>s.type==='ELBOW').meta.catalogRowId,row.id);
  const wrong=planIsoBulkElbows(doc,{cornerIds:['N2'],pipeRows,catalog:{N2:{...row,angleDeg:90}}});
  assert.match(wrong.skipped[0].detail,/match the 45° or 90°/);
  const short={...doc,nodes:doc.nodes.map(n=>n.id==='N1'?{...n,x:-126}:n)};
  assert.match(planIsoBulkElbows(short,{cornerIds:['N2'],pipeRows,catalog:{N2:row}}).skipped[0].detail,/exceed/);
});

function assertTeeMass(doc,mass) {
  const {geometry}=compileIsoToGeometry(doc), parts=geometry.segments.filter(s=>s.type==='TEE');
  assert.equal(new Set(parts.map(p=>p.meta.massOwnerId)).size,1);
  assert.equal(parts.filter(s=>s.meta.massOwnerSpec?.massKg===mass).length,1);
  const result=resolveOwnedMasses(parts,new Map(geometry.nodes.map(n=>[n.id,n])));
  const combined=[...result.byMember.values()].reduce((sum,row)=>sum+row.mass.massKg,0);
  assert.ok(Math.abs(combined-mass)<1e-9);
}

test('equal and 8×6 tees use one physical fitting across export, reload, and exact source binding',()=>{
  for (const row of [equalTee,reducingTee]) {
    const doc=junctionDoc({reducing:row===reducingTee});
    doc.nodes[0].restraint='ANCHOR';
    doc.segments[2].meta.internalMPa=1.2;
    const plan=planIsoBulkBranches(doc,[{id:'N2',row}],{pipeRows});
    assert.ok(plan.doc,plan.skipped[0]?.detail);
    assert.match(plan.rows[0].detail,/EP1.*EP2.*BP/);
    assert.equal(plan.doc.history.past.length,1);
    assert.equal(isoFittingRows(plan.doc).filter(r=>r.type==='TEE').length,1);
    assertTeeMass(plan.doc,row.weightKg);
    const xml=toIsoPipingAdapterUxmlXml(plan.doc), graph=parseIsoUxmlGraph(xml);
    const components=graph.components.filter(c=>c.type==='TEE');
    assert.equal(components.length,1);
    assert.equal(components[0].portIds.length,3);
    const opened=fromIsoUxmlXml(xml), part=isoFittingRows(opened).find(r=>r.type==='TEE');
    assert.equal(part.id,components[0].id);
    assert.equal(part.status,'Imported');
    assert.equal(part.branch,row===reducingTee?'168.3 × 7.11':'219.1 × 8.18');
    assert.equal(opened.segments.find(s=>s.meta.teePortRole==='BP').meta.internalMPa,1.2);
    assert.equal(opened.nodes.some(n=>n.restraint==='ANCHOR'),true);
    assertTeeMass(opened,row.weightKg);
    const linked=planIsoBulkBranches(opened,[{id:part.id,row}],{pipeRows});
    assert.ok(linked.doc,linked.skipped[0]?.detail);
    const verified=parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(linked.doc));
    assert.deepEqual(verified.anchors,graph.anchors);
    assert.deepEqual(verified.ports,graph.ports);
    assert.deepEqual(verified.supports,graph.supports);
    assertTeeMass(fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(linked.doc)),row.weightKg);
    const wrong=planIsoBulkBranches(opened,[{id:part.id,row:{...row,weightKg:999}}],{pipeRows});
    assert.match(wrong.skipped[0].detail,/mass differs/);
  }
});

test('branches reject same-direction runs, missing section, wrong direction and unsupported outlet variants',()=>{
  const bad=junctionDoc({sameDirection:true});
  assert.equal(classifyTeeMainBranch(bad,'N2').ok,false);
  assert.equal(fittingContext(bad).branches.get('N2').status,'UNRESOLVED_PORTS');
  const mismatched=planIsoBulkBranches(junctionDoc(),[{id:'N2',row:equalTee}],{pipeRows});
  assert.match(mismatched.skipped[0].detail,/branch must have a known section/);
  const missingBranchSection=planIsoBulkBranches(junctionDoc(),[{id:'N2',row:reducingTee}],{pipeRows:pipeRows.slice(0,1)});
  assert.match(missingBranchSection.skipped[0].detail,/verified branch OD/);
  const straight=junctionDoc({branch:false});
  const wrongDirection=planIsoBulkBranches(straight,[{id:'N2',row:reducingTee,branchAxis:'+X',branchLength:900}],{pipeRows});
  assert.match(wrongDirection.skipped[0].detail,/perpendicular/);
  const newBranch=planIsoBulkBranches(straight,[{id:'N2',row:reducingTee,branchAxis:'+Y',branchLength:900}],{pipeRows});
  assert.match(newBranch.rows[0].detail,/branch pipe 757 mm/);
  const other=planIsoWeldOutlet(junctionDoc(),'N2',{...weldolet,oletType:'SOCKOLET'},{pipeRows,hostSegmentId:'S1'});
  assert.match(other.error,/Only a verified weldolet/);
});

test('weldolet requires explicit host and source dimensions and retains one attachment mass',()=>{
  const doc=junctionDoc(), choice={id:'N2',row:weldolet,hostSegmentId:'S1'};
  assert.match(planIsoBulkBranches(doc,[{...choice,hostSegmentId:'S3'}],{pipeRows}).skipped[0].detail,/explicit host/);
  const missing={...weldolet,headerNps:undefined,endType:undefined};
  assert.match(planIsoWeldOutlet(doc,'N2',missing,{pipeRows,hostSegmentId:'S1'}).error,/verified header/);
  const confirmed={reference:'Fixture WOL-8x6',headerNps:'8',buttWeld:true};
  const plan=planIsoBulkBranches(doc,[{...choice,row:missing,verifiedSource:confirmed}],{pipeRows});
  assert.ok(plan.doc,plan.skipped[0]?.detail);
  assert.strictEqual(plan.doc.segments,doc.segments);
  assert.match(plan.rows[0].detail,/host S1 at 1000 mm.*body 62 mm/s);
  const xml=toIsoPipingAdapterUxmlXml(plan.doc), graph=parseIsoUxmlGraph(xml);
  assert.equal(graph.components.filter(c=>c.type==='OLET').length,1);
  assert.equal(graph.segments.length,3);
  const opened=fromIsoUxmlXml(xml), row=isoFittingRows(opened).find(r=>r.type==='OLET');
  assert.equal(row.status,'Imported');
  const f=row.node.meta.branchFitting;
  assert.equal(f.hostStationMm,1000);
  assert.deepEqual(f.axis,[0,1,0]);
  assert.deepEqual(f.branchSection,[168.3,7.11,'40','']);
  assert.equal(f.massKg,4.25);
  assert.deepEqual(compileIsoToGeometry(opened).geometry.nodes.map(n=>n.meta.massKg).filter(v=>v!=null),[4.25]);
  const linked=planIsoBulkBranches(opened,[{id:row.id,row:weldolet}],{pipeRows});
  assert.ok(linked.doc,linked.skipped[0]?.detail);
  const outlet=graph.components.find(c=>c.type==='OLET');
  assert.equal(outlet.derived.pipeToolsOutletAttachment.branchSegmentId,'S3:SEG');
  outlet.derived.pipeToolsOutletAttachment.hostSegmentId='missing';
  const unresolved=fromIsoUxmlXml(serializeIsoUxmlGraph(graph));
  assert.equal(isoFittingRows(unresolved).find(r=>r.type==='OLET').status,'Needs review');
  assert.equal(compileIsoToGeometry(unresolved).geometry.nodes.some(n=>n.meta.massKg===4.25),false);
});
