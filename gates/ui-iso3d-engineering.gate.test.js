import {projectIsoSolveResult} from '../src/iso3d/isoResultProjection.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createEmptyIsoDoc,extricateRouteFromNode,pushIsoHistory,undoIsoDoc} from '../src/iso3d/isoRouteModel.js';
import {stageEngineering,checkEngineering} from '../pipetools/js/iso3d/isoEngineeringData.js';
import {isoProjectSnapshot,readIsoProject} from '../pipetools/js/iso3d/isoProjectState.js';
import {evaluateIsoReadiness,runIsoSolver} from '../src/iso3d/isoSolverCompiler.js';
import {engineeringRows} from '../pipetools/js/iso3d/isoEngineeringRows.js';

function sample(){
  let doc=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:2000});
  doc.segments[0]={...doc.segments[0],diameter:120,thickness:8,material:'Carbon Steel',meta:{
    tOperate:100,tInstall:70,internalMPa:1.5,axialBasis:'MEMBRANE_ONLY',densityKgM3:7850,fluidDensityKgM3:800}};
  return stageEngineering({doc,config:{}},'Supports','N1',{preset:'ANCHOR'});
}
test('nested pressure edits cannot be hidden by a stale scalar input',()=>{
  const d=sample(),member=d.doc.segments[0];
  member.meta.pressure={internalMPa:1.5};
  const edit=structuredClone(member);
  edit.meta.pressure.internalMPa=2;
  const next=stageEngineering(d,'Members','S1',edit);
  assert.equal(evaluateIsoReadiness(next.doc).geometry.segments[0].meta.pressure.internalMPa,2);
  assert.equal(next.doc.segments[0].meta.internalMPa,2);
  delete edit.meta.pressure.internalMPa;
  const cleared=stageEngineering(d,'Members','S1',edit);
  assert.equal(cleared.doc.segments[0].meta.internalMPa,undefined);
});
test('source decisions are unique, reversible and sensitive to boundary changes',()=>{
  const d=sample(),a='A:SUPPORT: no host',b='B:SUPPORT: no host';
  d.doc.exchangeRestraintIssues=[a,b];
  d.doc.sourceMap={graph:{supports:[{id:'A:SUPPORT'},{id:'B:SUPPORT'}]}};
  const blocked=doc=>evaluateIsoReadiness(doc).blockers;
  assert.deepEqual(blocked(d.doc),[a,b]);
  assert.throws(()=>stageEngineering(d,'Issues',a,{nodeId:'N2',reason:'free'}));
  assert.throws(()=>stageEngineering(d,'Issues',b,{reason:' '}));
  const linked=stageEngineering(d,'Issues',a,{nodeId:'N1',reason:'Checked coordinates'});
  assert.deepEqual(blocked(linked.doc),[b]);
  assert.throws(()=>stageEngineering(linked,'Issues',b,{nodeId:'N1',reason:'duplicate'}));
  const done=stageEngineering(linked,'Issues',b,{nodeId:'',reason:'Redundant record'});
  const restored=readIsoProject(JSON.parse(JSON.stringify(isoProjectSnapshot(done)))).doc;
  assert.deepEqual(blocked(restored),[]);
  assert.deepEqual(blocked(stageEngineering(done,'Issues',b,{},true).doc),[b]);
  restored.nodes[0].x+=1;
  assert.deepEqual(blocked(restored),[a]);
  assert.deepEqual(blocked(undoIsoDoc({...done.doc,history:pushIsoHistory(d.doc).history})),[a,b]);
});
test('hydrotest pressure reaches the frame independently and deletion restores inheritance',()=>{
  const d=sample(),hyd=stageEngineering(d,'Cases','hydrotest',{internalMPa:3,memberPressuresMPa:{S1:4}});
  const pressures=doc=>Object.entries(runIsoSolver(doc,'ISO_CASES').raw.results.cases)
    .map(([id,c])=>[id,c.frame.results.elementResults.S1.pressure.internalMPa]);
  assert.deepEqual(pressures(hyd.doc),[['SUS',1.5],['OPE1',1.5],['HYD',4]]);
  assert.deepEqual(pressures(stageEngineering(hyd,'Cases','hydrotest',{},true).doc),pressures(d.doc));
  assert.throws(()=>stageEngineering(d,'Cases','hydrotest',{memberPressuresMPa:{bad:3}}));
  assert.equal(evaluateIsoReadiness({...d.doc,caseInputs:{hydrotest:{internalMPa:-1}}}).ready,false);
});
test('transaction rejects dangling endpoints and duplicates, exposes compiled data',()=>{
  const d=sample();
  assert.throws(()=>stageEngineering(d,'Nodes','N1',{},true));
  assert.throws(()=>stageEngineering(d,'Nodes',null,d.doc.nodes[1]));
  const n=stageEngineering(d,'Nodes',null,{id:'N7',x:4000,y:0,z:0,meta:{loads:{z:-400}}});
  const m=stageEngineering(n,'Members',null,{...d.doc.segments[0],id:'S8',startNodeId:'N2',endNodeId:'N7'});
  const rows=engineeringRows({},m,'AUTO').groups;
  assert.equal(rows.Effective.rows.find(r=>r.id==='N7').value.meta.loads.z,-400);
  assert.equal(m.doc.nextSegSeq,9);
  assert.equal(stageEngineering(stageEngineering(m,'Members','S8',{},true),'Nodes','N7',{},true).doc.nodes.length,2);
});
test('inventory traverses active input records and distinguishes removed, zero and overridden values',()=>{
  const d=sample(), s=d.doc.segments[0];
  const write=(draft,meta)=>stageEngineering(draft,'Members','S1',{...s,meta});
  assert.throws(()=>write(d,{...s.meta,qualityFactor:1.1}));
  const zero=write(d,{...s.meta,internalMPa:0});
  const inventory=engineeringRows({},zero,'ISO_CASES').groups.Inputs.rows;
  assert.ok(inventory.some(r=>r.cells.join('/')==='Compiled/S1/meta.pressure.internalMPa/0'));
  const {internalMPa,...rest}=s.meta;
  const cleared=write(zero,rest);
  assert.equal(Object.hasOwn(cleared.doc.segments[0].meta,'internalMPa'),false);
  assert.equal(d.doc.segments[0].meta.internalMPa,1.5);
});
test('blocker rows route section, support and case problems to editable owners',()=>{
  const d=sample();
  const issues=doc=>engineeringRows({}, {...d,doc},'AUTO').groups.Issues.rows;
  const s=d.doc.segments[0];
  assert.ok(issues({...d.doc,segments:[{...s,thickness:null}]}).some(r=>r.jump==='Members'&&r.target==='S1'));
  const bad={...d.doc,caseInputs:{hydrotest:{internalMPa:-1}}};
  assert.ok(issues(bad).some(r=>r.jump==='Cases'&&r.target==='hydrotest'));
  const gaps=structuredClone(d.doc);
  gaps.nodes[0].meta.isoSupport.unconfirmedGaps=[{role:'guide'}];
  assert.ok(issues(gaps).some(r=>r.jump==='Supports'&&r.target==='N1'));
});
test('nodal force, gravity, prescribed zero and deletion reach the compiled model',()=>{
  const d=sample(),n=d.doc.nodes[1];
  const moved=stageEngineering(d,'Nodes','N2',{...n,meta:{loads:{x:50},movement:{y:0}}});
  const config=stageEngineering(moved,'Settings','Solver',{accelerationMmS2:[0,0,0]});
  const result=runIsoSolver(config.doc,'spatial-frame-3d',config.config);
  assert.deepEqual(result.readiness.baseSettings.accelerationMmS2,[0,0,0]);
  assert.equal(result.readiness.geometry.nodes[1].meta.movement.y,0);
  assert.ok(Math.abs(projectIsoSolveResult(result).nodeReactions.N1[0]+50)<1e-5);
  const cleared=stageEngineering(config,'Nodes','N2',n);
  assert.equal(evaluateIsoReadiness(cleared.doc).geometry.nodes[1].meta.loads,undefined);
});

import {workerIssueInputs} from '../src/iso3d/isoEngineeringIssues.js';
import {FRAME_OPTIONS} from '../src/iso3d/isoEngineeringSettings.js';
import {fieldPaths,items,templates} from '../pipetools/js/iso3d/isoEngineeringCatalog.js';
import {scalar} from '../pipetools/js/iso3d/isoEngineeringAdd.js';

test('source decisions reach the stripped worker payload, while stale mappings fail closed',()=>{
  const d=sample(),issue='part:A:SUPPORT: no host';
  d.doc.sourceMap={graph:{supports:[{id:'part:A:SUPPORT'}]}};
  d.doc.exchangeRestraintIssues=[issue];d.doc.importWarnings=[issue];
  const mapped=stageEngineering(d,'Issues',issue,{nodeId:'N1',reason:'Verified anchor station'}).doc;
  const worker=doc=>({...doc,...workerIssueInputs(doc),sourceMap:undefined});
  assert.equal(evaluateIsoReadiness(worker(mapped)).ready,true);
  assert.ok(!evaluateIsoReadiness(mapped).warnings.includes(issue));
  assert.match(worker(mapped).importWarnings[0],/Verified anchor station/);
  assert.deepEqual(mapped.exchangeRestraintIssues,[issue]);
  mapped.nodes=structuredClone(mapped.nodes);mapped.nodes[0].x=1;
  assert.deepEqual(evaluateIsoReadiness(worker(mapped)).blockers,[issue]);
});

test('repair two independent import errors one at a time before applying',()=>{
  const d=sample();
  d.doc.nodes[0].x=null;
  d.doc.nodes[1].y=null;
  const first=stageEngineering(d,'Nodes','N1',{...d.doc.nodes[0],x:0});
  assert.match(first.validationError,/N2/);
  assert.throws(()=>checkEngineering(first.doc,first.config),/N2/);
  const second=stageEngineering(first,'Nodes','N2',{...d.doc.nodes[1],y:0});
  assert.doesNotThrow(()=>checkEngineering(second.doc,second.config));
  assert.equal(evaluateIsoReadiness(second.doc).ready,true);
});

test('frame modifiers survive compilation and partial results retain solver notices',()=>{
  const d=sample();
  const config={thermalEnabled:false,caseMechanicalFactor:0.75,fluidDensityOverrideKgM3:995,trackContactTrials:true};
  const job={status:'DONE',raw:{status:'PARTIAL',raw:{warnings:['Unassessed fitting']}}};
  const {ready,groups}=engineeringRows({job},{...d,config},'AUTO');
  for(const [k,v] of Object.entries(config))assert.equal(ready.baseSettings[k],v);
  assert.ok(groups.Notices.rows.some(r=>r.value.includes('Unassessed fitting')));
  assert.ok(groups.Notices.rows.some(r=>r.value.includes('PARTIAL')));
});

test('typed editor covers every forwarded setting, including optional structured records',()=>{
  for(const key of FRAME_OPTIONS)assert.ok(fieldPaths.Settings.includes(key),key);
  for(const key of ['nodeLoadTerms','constraints','terms','junctions','rigidLinks','pressureSurfaces','contacts','componentPointMasses','fittingIndexRules','points']){
    assert.ok(items[key](),key);
  }
  for(const key of ['componentStiffness','wind','arc','bendFactors','accelerationMmS2'])assert.ok(templates[key]());
  assert.equal(scalar('0','Number'),0);assert.equal(scalar('','Unset'),null);
  assert.equal(scalar('007','Text'),'007');assert.throws(()=>scalar('','Number'));
  assert.throws(()=>scalar('Infinity','Number'));
});

test('frame settings and keyed overrides affect actual solve and can be deleted',()=>{
  const {doc}=sample();
  const load={nodeId:'N2',mode:'ADD',dof:'x',value:77};
  const solve=config=>projectIsoSolveResult(runIsoSolver(doc,'spatial-frame-3d',config));
  const settings={nodeLoadTerms:[load],accelerationMmS2:[0,0,0]};
  assert.ok(Math.abs(solve(settings).nodeReactions.N1[0]+77)<1e-5);
  // The projection omits zero reactions. Check the solved node directly.
  const unloaded=runIsoSolver(doc,'spatial-frame-3d',{...settings,nodeLoadTerms:[]});
  assert.ok(Math.abs(unloaded.raw.results.nodeResults.N1.reaction[0])<1e-5);
  const cfg={constraints:[{id:'C1',terms:[{nodeId:'bad',dof:'x',coefficient:1}]}]};
  assert.equal(engineeringRows({},{doc,config:cfg},'AUTO').groups.Issues.rows[0].jump,'Settings');
  const draft=stageEngineering({doc,config:{}},'Cases','OPE2',{enabled:true,nodeOverrides:{N2:{movement:{x:0.5}}}});
  const cases=runIsoSolver(draft.doc,'ISO_CASES').raw.results.cases;
  assert.equal(cases.OPE2.effectiveSettings.nodeOverrides.N2.movement.x,0.5);
  assert.ok(!cases.SUS.effectiveSettings.nodeOverrides?.N2?.movement);
});

test('every readiness producer returns a repair target without parsing the user-facing message',()=>{
  const d=sample(),s=d.doc.segments[0],n=d.doc.nodes[1];
  const errors=[
    [{...d.doc,segments:[]},{},'Members'],
    [{...d.doc,segments:[{...s,type:'REDUCER',id:'piece:3.2'}]},{},'Members'],
    [{...d.doc,nodes:[d.doc.nodes[0],{...n,x:0}]},{},'Members'],
    [{...d.doc,nodes:[d.doc.nodes[0],{...n,meta:{contacts:[{id:'bad',axis:'z',gapMm:-1}]}}]},{},'Nodes'],
    [d.doc,{contactMaxIterations:0},'Settings'],[d.doc,{structuralWallBasis:'other'},'Settings'],
    [d.doc,{nodeLoadTerms:[{nodeId:'N2',value:1}]},'Settings'],
    [d.doc,{wind:{pressurePa:5}},'Settings'],[d.doc,{rigidLinks:[{masterNodeId:'N1',slaveNodeId:'N1'}]},'Settings'],
    [{...d.doc,caseInputs:{hydrotest:{internalMPa:-1}}},{},'Cases'],
    [{...d.doc,nodes:[{...n,id:'N1',x:0},n]},{},'Supports'],
  ];
  for(const [doc,config,sheet] of errors){
    const ready=evaluateIsoReadiness(doc,'ISO_CASES',config);
    assert.deepEqual(ready.repairs.map(r=>r.message),ready.blockers);
    assert.ok(ready.repairs.some(r=>r.sheet===sheet),sheet+' '+ready.blockers.join(','));
  }
});
