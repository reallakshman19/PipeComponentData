import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { isoStraightSpan } from '../src/iso3d/isoRouteEdits.js';
import { isoPieceRating } from '../src/iso3d/isoDesignations.js';
import { planIsoTableEdit } from '../src/iso3d/isoModelTableEdit.js';
import { BEND_ID,REST_IDS,frictionRestGraph,tangentElbowXml } from '../tests/iso-import-repair-fixture.mjs';
import { fromIsoUxmlXml,parseIsoUxmlGraph,serializeIsoUxmlGraph,toIsoPipingAdapterUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { describeSourceRestMapping,planSourceRestMapping } from '../src/iso3d/isoSourceRestMapping.js';
import { ISO_ELBOW_REPAIR_ATTRIBUTE,planIsoSourceElbowRepairs } from '../src/iso3d/isoSourceElbowRepair.js';
import { compileIsoToGeometry,evaluateIsoReadiness } from '../src/iso3d/isoSolverReadiness.js';
import { createEmptyIsoDoc,extricateRouteFromNode,undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { autoConnectIsoNodes } from '../src/iso3d/isoTopology.js';
import { applyNodeSupport } from '../src/iso3d/isoSupportModel.js';
import { resolveIsoScreeningSc } from '../src/iso3d/isoCaseAllowables.js';
import { renderProcessSheetHtml } from '../pipetools/js/iso3d/isoSheets.js';

const read = graph => fromIsoUxmlXml(serializeIsoUxmlGraph(graph));
const bearing = { mode:'elastic',stiffness:'1000',friction:'0.3',restNeg:'0' };

test('mapping source Rest and Guide affects only selected support records and round-trips',()=>{
  const original=frictionRestGraph(), doc=read(original);
  const [one,two,combined]=REST_IDS;
  assert.equal(doc.exchangeRestraintIssues.length,3);
  assert.equal(describeSourceRestMapping(doc,combined).sourceGaps.guide,3);
  assert.equal(planSourceRestMapping(doc,one,[combined],bearing).ok,false);
  assert.equal(planSourceRestMapping(doc,combined,[],bearing).ok,false);
  assert.equal(planSourceRestMapping(doc,one,[],{...bearing,stiffness:'0'}).ok,false);
  assert.ok(!doc.nodes.some(node=>node.meta?.isoSupport?.sourceSupportId));
  const bulk=planSourceRestMapping(doc,one,[two],bearing);
  assert.equal(bulk.ok,true,bulk.error);
  assert.deepEqual(bulk.ids,[one,two]);
  assert.equal(bulk.doc.history.past.length,1);
  assert.equal(bulk.doc.exchangeRestraintIssues.length,1);
  assert.deepEqual(undoIsoDoc(bulk.doc).exchangeRestraintIssues,doc.exchangeRestraintIssues);
  const result=planSourceRestMapping(bulk.doc,combined,[],{...bearing,mode:'ideal',guideNeg:'3',guidePos:'1'});
  assert.equal(result.ok,true,result.error);
  const exported=toIsoPipingAdapterUxmlXml(result.doc);
  const updated=parseIsoUxmlGraph(exported);
  assert.deepEqual(updated.anchors,original.anchors);
  assert.deepEqual(updated.segments,original.segments);
  assert.deepEqual(updated.supports.map(s=>[s.id,s.hostCandidates]),original.supports.map(s=>[s.id,s.hostCandidates]));
  assert.equal(updated.supports[0].restraint.stiffness,1000);
  const reopened=fromIsoUxmlXml(exported);
  const resolved=describeSourceRestMapping(reopened,combined);
  assert.equal(resolved.ok,true,resolved.error);
  assert.deepEqual(resolved.clearances.find(row=>row.role==='guide'),{role:'guide',axis:'Y',neg:3,pos:1});
  const restContact=compileIsoToGeometry(reopened).baseSettings.contacts.find(c=>c.nodeId===resolved.node.id && c.axis==='z');
  assert.equal(restContact.frictionCoefficient,0.3);
  assert.equal(restContact.normalStiffnessNPerMm,undefined);
  assert.ok(!evaluateIsoReadiness(reopened).blockers.some(message=>message.includes('explicit mapping')));
});

test('tangent-length source elbow reuses the end node and preserves source geometry on export',()=>{
  const doc=fromIsoUxmlXml(tangentElbowXml());
  assert.match(doc.importWarnings.find(message=>message.startsWith(BEND_ID)),/152\.4 mm/);
  const plan=planIsoSourceElbowRepairs(doc,0.01);
  assert.equal(plan.ok,true,plan.results?.[0]?.error ?? plan.error);
  assert.match(plan.results[0].detail,/Reuse/);
  assert.equal(plan.doc.segments.length,2);
  const arc=plan.doc.segments.find(seg=>seg.type==='ELBOW');
  assert.equal(arc.meta.sourceComponentId,BEND_ID);
  assert.equal(arc.startNodeId,doc.segments[0].startNodeId);
  assert.deepEqual(plan.doc.nodes.find(node=>node.id===doc.nodes.at(-1).id),doc.nodes.at(-1));
  assert.equal(undoIsoDoc(plan.doc).segments.filter(seg=>seg.type==='ELBOW').length,0);
  const exported=toIsoPipingAdapterUxmlXml(plan.doc);
  const graph=parseIsoUxmlGraph(exported);
  assert.deepEqual(graph.anchors,doc.sourceMap.graph.anchors);
  assert.equal(graph.components.find(component=>component.id===BEND_ID).rawAttributes[ISO_ELBOW_REPAIR_ATTRIBUTE],0.01);
  const reopened=fromIsoUxmlXml(exported);
  assert.deepEqual(reopened.segments,plan.doc.segments);
  const tooShort=fromIsoUxmlXml(tangentElbowXml(0.05));
  assert.match(planIsoSourceElbowRepairs(tooShort,0.01).results[0].error,/shortfall exceeds/);
  assert.equal(planIsoSourceElbowRepairs(tooShort,0.1).ok,true);
});

test('connection tolerance is explicit and protected disconnected nodes are kept',()=>{
  const first=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:100});
  const start={id:'N3',x:100.04,y:0,z:0,meta:{}};
  const doc=extricateRouteFromNode({...first,nodes:[...first.nodes,start],nextNodeSeq:4,activeNodeId:start.id},{axis:'+X',lengthMm:100});
  assert.equal(autoConnectIsoNodes(doc).ok,false);
  assert.equal(autoConnectIsoNodes(doc,0.01).ok,false);
  assert.deepEqual(autoConnectIsoNodes(doc,0.05).merged,['N3->N2']);
  const protectedDoc=applyNodeSupport(doc,'N3',{preset:'ANCHOR'}).doc;
  assert.equal(autoConnectIsoNodes(protectedDoc,0.05).ok,false);
});

test('installation and screening defaults remain provisional and retain explicit saved inputs',()=>{
  const doc=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:100});
  const iso={doc,solverMode:'AUTO',editMode:true,solverConfig:{tempUnit:'C'}};
  assert.match(renderProcessSheetHtml(iso),/data-proc="tInstall" value="" placeholder="21"/);
  assert.match(renderProcessSheetHtml({...iso,solverConfig:{tempUnit:'F'}}),/placeholder="69\.8"/);
  assert.match(renderProcessSheetHtml(iso),/placeholder="137" data-proc="caseAllowableSource"/);
  assert.equal(compileIsoToGeometry(doc).geometry.segments[0].meta.tInstall,69.8);
  const sc=resolveIsoScreeningSc(doc.segments[0]);
  assert.equal(sc.value,137);
  assert.equal(sc.basis,'PROJECT_DEFAULT');
  const manual={...doc.segments[0],meta:{tInstall:77,coldAllowableMPa:153,caseAllowableSource:'Materials sheet 12'}};
  assert.equal(compileIsoToGeometry({...doc,segments:[manual]}).geometry.segments[0].meta.tInstall,77);
  assert.equal(resolveIsoScreeningSc(manual).value,153);
  assert.equal(doc.segments[0].meta.tInstall,undefined);
});

const wt = fs.readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
const bySeg = (doc,id)=>doc.segments.find(seg=>seg.id===id);

test('converting a WT01 elbow builds a straight pipe, preserves source supports and undoes in one step',()=>{
  const doc=fromIsoUxmlXml(wt);
  const elbow=doc.segments.find(seg=>seg.type==='ELBOW'), id=elbow.meta.sourceComponentId;
  const result=planIsoTableEdit(doc,{ids:[elbow.id],kind:'convertToPipe',values:{}});
  assert.ok(result.ok,result.error);
  const span=isoStraightSpan(result.doc,elbow.id), pipe=span.seg;
  assert.deepEqual(result.doc.nodes.map(({id,x,y,z})=>[id,x,y,z]),doc.nodes.map(({id,x,y,z})=>[id,x,y,z]));
  assert.equal(pipe.type,'PIPE');
  assert.ok(span.lengthMm<elbow.meta.bendRadiusMm*Math.abs(elbow.meta.arc.sweepRad));
  for (const key of ['arc','bendFactorMethod','bendRadiusMm','catalogFittingBasis','massKg','massKgPerM']) assert.equal(pipe.meta[key],undefined);
  assert.deepEqual([pipe.diameter,pipe.thickness,pipe.material,isoPieceRating(pipe),pipe.meta.internalMPa],
    [elbow.diameter,elbow.thickness,elbow.material,isoPieceRating(elbow),elbow.meta.internalMPa]);
  const xml=toIsoPipingAdapterUxmlXml(result.doc), graph=parseIsoUxmlGraph(xml);
  const component=graph.components.find(c=>c.id===id);
  assert.deepEqual(component.anchorIds.map(a=>graph.anchors.find(row=>row.id===a).role),['EP1','EP2']);
  assert.deepEqual(graph.supports.map(s=>[s.id,s.restraint]),doc.sourceMap.graph.supports.map(s=>[s.id,s.restraint]));
  const reopened=fromIsoUxmlXml(xml);
  const saved=reopened.segments.find(seg=>seg.meta.sourceComponentId===id);
  assert.deepEqual([saved.type,saved.diameter,saved.thickness,saved.material,isoPieceRating(saved)],
    ['PIPE',pipe.diameter,pipe.thickness,pipe.material,isoPieceRating(pipe)]);
  assert.ok(Math.abs(isoStraightSpan(reopened,saved.id).lengthMm-span.lengthMm)<1e-8);
  assert.equal(reopened.segments.length,doc.segments.length);
  assert.deepEqual(graph.lossContract,[]);
  assert.deepEqual(undoIsoDoc(result.doc).segments,doc.segments);
  assert.deepEqual(undoIsoDoc(result.doc).nodes,doc.nodes);
});

test('pipe conversion rejects slots with no compatible standalone fitting or source connections',()=>{
  const doc=fromIsoUxmlXml(wt), elbow=doc.segments.find(seg=>seg.type==='ELBOW');
  const edit=(model,ids)=>planIsoTableEdit(model,{ids,kind:'convertToPipe',values:{}});
  assert.equal(edit(doc,['S1']).ok,false);
  assert.equal(edit(doc,[elbow.id,'S1']).ok,false);
  const linked=structuredClone(doc);
  const cp=linked.sourceMap.graph.anchors.find(a=>a.componentId===elbow.meta.sourceComponentId && a.role==='CP');
  linked.sourceMap.graph.anchors.push({...cp,id:'external-anchor',componentId:'external'});
  assert.match(edit(linked,[elbow.id]).error,/source connections/);
  assert.equal(bySeg(linked,elbow.id).type,'ELBOW');
  assert.equal(linked.history.past.length,0);
});
