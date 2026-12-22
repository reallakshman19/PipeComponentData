import assert from 'node:assert/strict';
import test from 'node:test';
import { compileIsoToGeometry,runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { projectIsoCaseResults } from '../src/iso3d/isoCaseResultProjection.js';
import { solveContactHistoryKernel } from '../src/iso3d/solvers/engine/frame/contactHistory.js';
import { solveGeneralContactStep } from '../src/iso3d/solvers/engine/frame/generalContact.js';
import { describeContactFailure } from '../src/iso3d/solvers/engine/frame/contactFailure.js';
import { contactTrialActivity } from '../src/iso3d/solvers/engine/frame/contactTrialActivity.js';
import { buildIsoResultJson } from '../pipetools/js/iso3d/isoResultReceipt.js';
import { renderIsoContactAnalysis } from '../pipetools/js/iso3d/isoSolveAssessmentView.js';
import { createInitialIso3dState,restoreIso3dSession,serializeIso3dSession } from '../pipetools/js/iso3d/state.js';
import { startIsoSolveJob } from '../pipetools/js/iso3d/isoSolveJob.js';

const kt = 100000, E = 200000, diameter = 114.3, thickness = 6.02, length = 2000;
const near = (actual,expected,tolerance) =>
  assert.ok(Number.isFinite(actual) && Math.abs(actual-expected) <= tolerance, `${actual} vs ${expected}`);
const contact = {id:'B:Z:-1',nodeId:'B',axis:'z',sign:1,gapMm:0,frictionCoefficient:0.3};
const model = () => ({
  nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR',meta:{}},{id:'B',x:length,y:0,z:0,meta:{contacts:[{...contact}]}}],
  segments:[{id:'S1',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter,thickness,material:'Carbon Steel',
    meta:{tOperate:500,tInstall:70,internalMPa:1.5,modulusMPa:E,fluidDensityKgM3:1000}}],
});

test('isolated finite friction follows the analytical pre-slip, breakaway, reversal and lift-off sequence', () => {
  const {geometry,baseSettings} = compileIsoToGeometry(model(),{contactDefaultTangentialStiffnessNPerMm:kt});
  const spring = E*Math.PI*thickness*(diameter-thickness)/length;
  const cap = 300;
  const steps = [
    {id:'STICK', travel:0.001, force:100, normal:1000},
    {id:'BREAKAWAY', travel:cap/kt, force:cap, normal:1000},
    {id:'SLIDE', travel:0.010, force:cap, normal:1000},
    {id:'UNLOAD', travel:0.006, force:-100, normal:1000},
    {id:'REVERSE', travel:0.001, force:-cap, normal:1000},
    {id:'LIFT', travel:0.020, force:0, normal:-1000},
  ];
  const run = solveContactHistoryKernel({geometry,baseSettings:{...baseSettings,thermalEnabled:false,accelerationMmS2:[0,0,0]},
    steps:steps.map(({id,travel,force,normal}) => ({id,settings:{nodeOverrides:{B:{loads:{x:spring*travel+force,z:-normal}}}}}))});
  assert.equal(run.results.lastConvergedStep,'LIFT');
  for (const [i,expected] of steps.entries()) {
    const {frame} = run.results.steps[i];
    const row = frame.results.contact.records[0];
    assert.ok(frame.results.contactConverged,expected.id);
    near(frame.results.nodeResults.B.displacement[0],expected.travel,1e-9);
    near(row.normalReactionN,Math.max(0,expected.normal),1e-7);
    near(row.frictionGlobalN[0],-expected.force,1e-7);
    near(row.tangentialElasticDisplacementMm[0],expected.force/kt,1e-9);
    if (expected.id === 'SLIDE' || expected.id === 'REVERSE') assert.equal(row.mode,'SLIP');
    if (expected.id === 'LIFT') assert.ok(row.mode==='OPEN' && row.frictionLimitN===0 && row.clearanceMm>0);
  }
});

test('two finite rests update the sliding limit after normal load redistribution', () => {
  const nodes = [{id:'A',x:0,y:0,z:0},{id:'B',x:length,y:0,z:0}];
  const size = 12, forceVector = Array.from({length:size},(_,i)=>i===0||i===6?1:i===2?-1:i===8?1:0);
  const K = forceVector.map((v,i)=>forceVector.map((w,j)=>(i===j?1000:0)+400*v*w));
  const contacts = nodes.map(({id})=>({...contact,id:id+':rest',nodeId:id,tangentialStiffnessNPerMm:kt}));
  for (const normal of [[100,300],[300,100]]) {
    const reactions = normal.flatMap(n=>[-0.3*n,0,n,0,0,0]);
    const travel = normal.flatMap(n=>[0.02+0.3*n/kt,0,0,0,0,0]);
    const rhs = K.map((row,i)=>row.reduce((load,stiffness,j)=>load+stiffness*travel[j],0)-reactions[i]);
    const solved = solveGeneralContactStep({K,rhs,nodes,fixed:new Map(),spring:Array(size).fill(0),settings:{contacts}});
    assert.equal(solved.contact.converged,true);
    for (const [i,row] of solved.contact.records.entries()) {
      assert.equal(row.mode,'SLIP');
      near(row.normalReactionN,normal[i],1e-6);
      near(row.frictionGlobalN[0],-0.3*normal[i],1e-6);
      near(row.slipGlobalMm[0],0.02,1e-7);
    }
  }
});

test('Results JSON reports applied contact settings and source changes for the selected load path', () => {
  const doc = model(), node = doc.nodes[1];
  node.meta.isoSupport = {preset:'REST',sourceSupportId:'REST-A'};
  doc.sourceMap = {graph:{supports:[{id:'REST-A',componentId:'REST',restraint:{kind:'REST',unilateral:true,frictionCoefficient:0.26,gap:null}}]}};
  const config = {contactDefaultTangentialStiffnessNPerMm:kt,contactSustainedFriction:false,contactRampSustained:false,contactThermalSteps:2};
  const before = structuredClone(doc);
  const raw = runIsoSolver(doc,'AUTO',config);
  const cases = projectIsoCaseResults(raw);
  assert.ok(cases.SUS.ok && cases.OPE1.ok && cases.HYD.ok);
  const job = {status:'DONE',raw,cases,result:cases.OPE1};
  const receipt = JSON.parse(buildIsoResultJson(job)).contactAnalysis;
  assert.equal(receipt.cases.SUS.laws[0].law,'NONE');
  assert.equal(receipt.cases.OPE1.laws[0].tangentialStiffnessNPerMm,kt);
  assert.equal(receipt.cases.HYD.laws[0].law,'ELASTIC_COULOMB');
  assert.deepEqual(receipt.paths[0].stages.map(s=>[s.id,s.referenceStep,s.friction,s.thermalFactor]),
    [['SUS',null,false,0],['OPE1@1/2','SUS',true,0.5],['OPE1','OPE1@1/2',true,1]]);
  assert.deepEqual(receipt.sourceMappingChanges,[{nodeId:'B',sourceSupportId:'REST-A',changes:[
    {field:'frictionCoefficient',source:0.26,mapped:0.3},{field:'bearingGapMm',source:null,mapped:0},
  ]}]);
  assert.match(renderIsoContactAnalysis(job), /Contact converged[\s\S]+SUS \(friction off\)[\s\S]+Source restraint changes \(1\)/);
  assert.deepEqual(doc,before);
  const session = serializeIso3dSession({...createInitialIso3dState(),doc,solverConfig:config});
  assert.equal(restoreIso3dSession(session).solverConfig.contactDefaultTangentialStiffnessNPerMm,kt);
  assert.equal(restoreIso3dSession(session).solverConfig.contactSustainedFriction,false);
});

test('invalid overrides block at readiness, and finite defaults respect double-acting and explicit contacts', () => {
  const doc = model();
  const config = {contactDefaultTangentialStiffnessNPerMm:kt,contactSustainedFriction:false};
  const [b] = doc.nodes[1].meta.contacts;
  b.tangentialStiffnessNPerMm = 2000;
  assert.equal(compileIsoToGeometry(doc,config).baseSettings.contacts[0].tangentialStiffnessNPerMm,2000);
  delete b.tangentialStiffnessNPerMm;
  b.bilateral = true;
  assert.equal(compileIsoToGeometry(doc,config).baseSettings.contacts[0].tangentialStiffnessNPerMm,undefined);
  delete b.bilateral;
  const independent = runIsoSolver(doc,'AUTO',{...config,contactBasis:'INDEPENDENT'});
  assert.equal(independent.contactAnalysis.cases.SUS.laws[0].law,'ELASTIC_COULOMB');
  const invalid = runIsoSolver(doc,'AUTO',{contactDefaultTangentialStiffnessNPerMm:-30,contactSustainedFriction:'off'});
  assert.equal(invalid.ok,false);
  assert.match(invalid.warnings.join(' '),/initial sustained step.*Default tangential stiffness/);
});

test('the accepted browser worker receipt includes source mappings without cloning the source graph', t => {
  const prior = globalThis.Worker;
  t.after(()=>{ if (prior) globalThis.Worker = prior; else delete globalThis.Worker; });
  const doc = model();
  doc.nodes[1].meta.isoSupport = {preset:'REST',sourceSupportId:'IMPORTED'};
  doc.sourceMap = {graph:{supports:[{id:'IMPORTED',restraint:{kind:'REST',unilateral:true,frictionCoefficient:0.3,gap:null}}]}};
  const state = {iso3d:{...createInitialIso3dState(),doc}};
  globalThis.Worker = class {
    addEventListener(kind,handler) { if (kind==='message') this.done=handler; }
    terminate() {}
    postMessage(payload) {
      assert.equal(payload.doc.sourceMap,undefined);
      const out=runIsoSolver(payload.doc,payload.solverMode,payload.solverConfig);
      const cases=projectIsoCaseResults(out);
      assert.deepEqual(out.contactAnalysis.sourceMappingChanges,[]);
      this.done({data:{id:payload.id,kind:payload.kind,inputFingerprint:payload.inputFingerprint,
        ok:true,out,cases,projected:cases.OPE1}});
    }
  };
  startIsoSolveJob(state,()=>{});
  const receipt = JSON.parse(buildIsoResultJson(state.iso3d.job)).contactAnalysis;
  assert.deepEqual(receipt.sourceMappingChanges,[{
    nodeId:'B',sourceSupportId:'IMPORTED',changes:[{field:'bearingGapMm',source:null,mapped:0}],
  }]);
});

test('failure diagnostics distinguish bearing changes, slide reversals and a cap violation', () => {
  const activity = contactTrialActivity({trackContactTrials:true},1e-7);
  const base = {id:contact.id,nodeId:'B',clearanceMm:0,normalReactionN:100,frictionLimitN:30};
  const slide = {...base,mode:'SLIP',active:true,slipMm:[0.1,0],slipGlobalMm:[0.1,0,0],frictionN:[-31,0],frictionGlobalN:[-31,0,0]};
  for (const row of [slide,{...slide,mode:'OPEN',active:false},slide,{...slide,slipMm:[-0.1,0]}]) activity.observe([row]);
  const failure = describeContactFailure({results:{contactConverged:false,
    contact:{records:[slide],trialActivity:activity.snapshot(),iterations:80}}},
    {},{loadStep:'OPE1@2/4',previousModes:{[contact.id]:'STICK'}});
  assert.equal(failure.loadStep,'OPE1@2/4');
  assert.equal(failure.nodes[0].value,1);
  assert.equal(failure.nodes[0].tolerance,1e-6);
  assert.equal(failure.nodes[0].trial.previousAcceptedMode,'STICK');
  assert.equal(failure.nodes[0].trial.bearingChanges,2);
  assert.equal(failure.nodes[0].trial.slipReversals,1);
  assert.deepEqual(failure.nodes.slice(1).map(row=>row.message),[
    'Bearing repeatedly opened and closed','Slip direction reversed between trials',
  ]);
});

test('rejected attempts export support residuals and never replace the accepted reference', () => {
  const raw=runIsoSolver(model(),'AUTO',{contactMaxIterations:1,contactRampSustained:false});
  const cases=projectIsoCaseResults(raw),job={raw,cases,result:cases.OPE1};
  const path=JSON.parse(buildIsoResultJson(job)).contactAnalysis.paths[0];
  const failed=path.convergence.filter(row=>!row.accepted);
  assert.ok(failed.length>1);
  for (const row of failed) {
    assert.equal(row.referenceStep,'SUS');
    assert.equal(row.start,'cold');
    assert.equal(row.iterations,1);
    assert.equal(row.governing.nodeId,'B');
    assert.ok(row.governing.ratio>1);
    assert.ok(row.supports[0].forceResidualN>1e-6);
    assert.equal(row.supports[0].bearingChanges,0);
    assert.equal(row.supports[0].slipReversals,0);
  }
  assert.match(renderIsoContactAnalysis(job),/Convergence history[\s\S]*Rejected[\s\S]*Residuals/);
});

test('history warm starts respect support law changes, saved opt-out and invalid settings', () => {
  const config={contactSustainedFriction:false,contactThermalSteps:2};
  const path=runIsoSolver(model(),'AUTO',config).contactAnalysis.paths[0];
  assert.equal(path.convergence.find(r=>r.thermalFactor>0).start,'cold');
  assert.equal(path.convergence.at(-1).start,'warm');
  const iso={...createInitialIso3dState(),solverConfig:{...config,contactWarmStart:false}};
  const restored=restoreIso3dSession(serializeIso3dSession(iso));
  const cold=runIsoSolver(model(),'AUTO',restored.solverConfig).contactAnalysis.paths[0];
  assert.ok(cold.convergence.every(r=>r.start==='cold'));
  assert.equal(runIsoSolver(model(),'AUTO',{contactWarmStart:'yes'}).ok,false);
});
