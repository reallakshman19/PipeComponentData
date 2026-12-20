import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyIsoDoc, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { isoBulkProcessGroups, planIsoBulkProcess } from '../src/iso3d/isoBulkProcess.js';
import { isoBulkRestGroups, planIsoBulkRestraints } from '../src/iso3d/isoBulkRestraints.js';
import { planIsoBulkSections } from '../src/iso3d/isoBulkSections.js';
import { fromIsoUxmlXml, toIsoPipingAdapterUxmlXml, toIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { evaluateIsoReadiness } from '../src/iso3d/isoSolverReadiness.js';
import { frictionRestXml, REST_IDS } from '../tests/iso-import-repair-fixture.mjs';
import { isoStagedInputs,restoreIsoStagedInputs } from '../pipetools/js/iso3d/isoProjectState.js';

const makePiece=(seq,lineNo,schedule,meta={},diameter=114.3)=>({
  id:'S'+seq,startNodeId:'N'+seq,endNodeId:'N'+(seq+1),type:'PIPE',diameter,thickness:6.02,
  meta:{lineNo,schedule,...meta},
});

function processFixture() {
  const segments=[
    makePiece(1,'A','40',{internalMPa:0}),
    makePiece(2,'A','80'),
    makePiece(3,'B','40'),
    makePiece(4,'','SCH 40'),
    makePiece(5,'','40.0'),
    makePiece(6,'','80'),
    makePiece(7,'',null),
    makePiece(8,'','40',{},219.1),
  ];
  const nodes=Array.from({length:segments.length+1},(_,index)=>({id:'N'+(index+1),x:index*1000,y:0,z:0,meta:{}}));
  return {...createEmptyIsoDoc(),nodes,segments};
}

test('bulk process fills by Line No and only falls back to OD then normalized Schedule for unlabeled pieces',()=>{
  const doc=processFixture(), {groups,ungrouped}=isoBulkProcessGroups(doc);
  assert.deepEqual(groups.map(group=>group.ids),[['S1','S2'],['S3'],['S4','S5'],['S6'],['S8']]);
  assert.deepEqual(ungrouped,['S7']);
  const values={internalMPa:'1.5',tInstall:'21',tOperate:'100',corrosionMm:'1.2',millTolerance:'12.5'};
  const line=planIsoBulkProcess(doc,{key:groups[0].key,values});
  assert.deepEqual(line.rows.map(row=>row.id),['S1','S2']);
  assert.equal(line.doc.segments[0].meta.internalMPa,0);
  assert.equal(line.doc.segments[1].meta.internalMPa,1.5);
  assert.equal(line.doc.segments[1].meta.tOperate,212);
  assert.equal(line.doc.segments[1].meta.tInstall,69.8);
  assert.equal(line.doc.segments[1].meta.corrosionMm,1.2);
  assert.deepEqual(line.doc.segments.slice(2),doc.segments.slice(2));
  assert.equal(line.doc.history.past.length,1);
  assert.deepEqual(undoIsoDoc(line.doc).segments,doc.segments);
  const fallback=planIsoBulkProcess(doc,{key:groups[2].key,values});
  assert.deepEqual(fallback.rows.map(row=>row.id),['S4','S5']);
  assert.deepEqual(fallback.doc.segments.slice(0,3),doc.segments.slice(0,3));
  const invalid=planIsoBulkProcess(doc,{key:groups[2].key,values:{corrosionMm:'10'}});
  assert.equal(invalid.doc,undefined);
  assert.ok(invalid.skipped.some(row=>row.detail.includes('Effective wall')));
});

test('bulk process keeps OPE2 and shared source ownership exact',()=>{
  const base=processFixture();
  const doc={...base,caseInputs:{OPE2:{enabled:true,memberOverrides:{S1:{tOperate:300}}}}};
  const key=isoBulkProcessGroups(doc).groups[0].key;
  const profile=planIsoBulkProcess(doc,{key,caseId:'OPE2',values:{tOperate:'120',internalMPa:'2'}});
  assert.deepEqual(profile.doc.caseInputs.OPE2.memberOverrides,{S1:{tOperate:300,internalMPa:2},S2:{tOperate:248,internalMPa:2}});
  assert.deepEqual(profile.doc.segments,doc.segments);
  const reopen=fromIsoUxmlXml(toIsoUxmlXml(profile.doc));
  assert.deepEqual(reopen.caseInputs,profile.doc.caseInputs);
  const shared={...doc,segments:doc.segments.map((seg,index)=>index===0||index===3
    ? {...seg,meta:{...seg.meta,sourceComponentId:'joint-owner'}} : seg)};
  const fill=planIsoBulkProcess(shared,{key,values:{corrosionMm:'1'}});
  assert.deepEqual(fill.rows.map(r=>r.id),['S2']);
  assert.equal(fill.doc.segments[0],shared.segments[0]);
  assert.match(fill.skipped.find(r=>r.id==='S1').detail,/group boundary/);
});

test('bulk restraints preserve an unresolved signed source gap and commit approved groups as one action',()=>{
  const original=fromIsoUxmlXml(frictionRestXml());
  const {groups}=isoBulkRestGroups(original);
  assert.deepEqual(groups.map(r=>r.ready),[true,false]);
  const selections=Object.fromEntries(groups.map(group=>[group.key,{included:true}]));
  const plan=planIsoBulkRestraints(original,selections);
  assert.deepEqual(plan.rows.map(row=>row.id),REST_IDS.slice(0,2));
  assert.match(plan.skipped[0].detail,/Confirm a nonnegative clearance/);
  assert.equal(plan.doc.history.past.length,1);
  assert.equal(original.exchangeRestraintIssues.length,3);
  assert.equal(evaluateIsoReadiness(plan.doc).blockers.filter(item=>item.includes('explicit mapping')).length,1);
  assert.deepEqual(undoIsoDoc(plan.doc).exchangeRestraintIssues,original.exchangeRestraintIssues);
  const opened=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(plan.doc));
  assert.equal(opened.nodes.filter(n=>n.meta?.isoSupport?.sourceSupportId).length,2);
});

test('bulk sections require an exact nonconflicting catalogue match and verified spring stiffness',()=>{
  const doc=processFixture();
  doc.segments=[{...doc.segments[0],thickness:null}];
  doc.nodes[0].meta.unresolvedSourceSpring={id:'R:SUPPORT',direction:'Z'};
  const section={id:'PIPE-4-40',componentType:'PIPE',nps:'4',schedule:'40',odMm:114.3,wallMm:6.02};
  const good=planIsoBulkSections(doc,{pipe:true,springIds:['N1'],springStiffness:'1000'},{pipeRows:[section]});
  assert.equal(good.doc.segments[0].thickness,6.02);
  assert.equal(good.doc.nodes[0].meta.springs.z,1000);
  assert.equal(good.doc.history.past.length,1);
  const bad=planIsoBulkSections(doc,{pipe:true,springIds:['N1'],springStiffness:''},
    {pipeRows:[section,{...section,id:'conflict',wallMm:8.6}]});
  assert.equal(bad.doc,undefined);
  assert.deepEqual(bad.skipped.map(row=>row.id),['S1','R:SUPPORT']);
});

test('local recovery saves entered bulk values and requires a fresh preview after reload',()=>{
  const doc=processFixture();
  const draft={nodes:doc.nodes,segments:doc.segments,source:doc.sourceMap,tab:'topology',forms:{topology:{ends:'0.1'}},
    processValues:{},dirty:{topology:true},catalog:{test:'discard'},preview:{doc,plan:{doc}}};
  const saved=isoStagedInputs({doc,bulkFixDraft:draft});
  assert.deepEqual(saved.bulkFixDraft.forms.topology,{ends:'0.1'});
  assert.equal(saved.bulkFixDraft.preview,undefined);
  assert.equal(saved.bulkFixDraft.catalog,undefined);
  const reopened=structuredClone(doc), restored=restoreIsoStagedInputs({doc:reopened},{drafts:saved,activeDrawer:'solver'});
  assert.equal(restored.bulkFixDraft.nodes,reopened.nodes);
  assert.equal(restored.bulkFixDraft.preview,undefined);
  assert.equal(restored.activeDrawer,'solver');
  assert.equal(isoStagedInputs({doc,bulkFixDraft:{...draft,dirty:{}}}),null);
});
