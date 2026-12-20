import assert from 'node:assert/strict';
import test from 'node:test';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { projectIsoCaseResults } from '../src/iso3d/isoCaseResultProjection.js';
import { projectIsoSolveResult } from '../src/iso3d/isoResultProjection.js';
import { buildIsoResultCsv, buildIsoResultJson } from '../pipetools/js/iso3d/isoResultReceipt.js';
import { modalCheckHtml, pressurePillHtml } from '../pipetools/js/iso3d/isoPressureCheckView.js';
import { createInitialIso3dState, restoreIso3dSession, serializeIso3dSession } from '../pipetools/js/iso3d/state.js';
import { startIsoSolveJob } from '../pipetools/js/iso3d/isoSolveJob.js';
import { hasIsoModelChanges } from '../pipetools/js/iso3d/isoProjectState.js';
import { renderIsoSolverPanelHtml } from '../pipetools/js/iso3d/isoSolverPanel.js';

const config = { accelerationMmS2: [0, 0, -9806.65] };
const node = (id,x,y=0) => ({ id,x,y,z:0,meta:{} });
const pipe = (id,startNodeId,endNodeId) => ({
  id,startNodeId,endNodeId,type:'PIPE',diameter:219.1,thickness:8.18,material:'Carbon Steel',
  meta:{tOperate:100,tInstall:70,internalMPa:1.5,fluidDensityKgM3:1000,allowFamilyScreening:true},
});
function doc() {
  return {
    nodes:[{ ...node('A',0),restraint:'ANCHOR' },node('B',2000),node('C',4000)],
    segments:[pipe('S1','A','B'),pipe('S2','B','C')],
  };
}
function contact(model,id='B',fields={}) {
  model.nodes.find(n=>n.id===id).meta.contacts=[{id:id+':rest',nodeId:id,axis:'z',sign:1,gapMm:0,frictionCoefficient:0,...fields}];
}
const frame = (solve,id) => solve.raw.results.cases[id].frame.results;
const near = (actual,expected,tol=1e-6) => assert.ok(Math.abs(actual-expected)<tol,`${actual} vs ${expected}`);

test('Auto cold-first contact history feeds case recovery and retains the correct friction path', () => {
  const model=doc();
  contact(model,'B',{frictionCoefficient:0.15,tangentialStiffnessNPerMm:1000});
  model.nodes[2].meta.loads={y:500};
  const before=structuredClone(model);
  const out=runIsoSolver(model,'AUTO',config);
  assert.deepEqual(model,before);
  assert.equal(out.solverId,'piping-load-cases');
  const sus=frame(out,'SUS'),ope=frame(out,'OPE1');
  assert.equal(sus.caseThermalFactor,0);
  assert.equal(sus.elementResults.S1.thermalStrain,0);
  assert.equal(sus.caseMechanicalFactor,1);
  assert.equal(sus.contactConverged,true);
  assert.equal(ope.caseThermalFactor,1);
  assert.ok(ope.elementResults.S1.thermalStrain>0);
  assert.equal(ope.contactConverged,true);
  assert.equal(ope.contactResults.B.mode,'SLIP');
  near(ope.contactResults.B.frictionGlobalN[0],-170.46442238,1e-3);
  near(ope.contactResults.B.frictionGlobalN[1],-108.04726452,1e-3);
  assert.equal(out.raw.contactHistories[0].lastConvergedStep,'OPE1');
  const cases=projectIsoCaseResults(out);
  assert.deepEqual(Object.keys(cases),['SUS','OPE1','OPE2','EXP','HYD']);
  assert.equal(cases.OPE2.ok,false);
  assert.match(cases.OPE1.contactBasis,/contact history/);
  assert.equal(frame(out,'HYD').caseThermalFactor,0);
  assert.equal(frame(out,'HYD').elementResults.S1.thermalStrain,0);
  const manual=runIsoSolver(model,'contact-history',config);
  assert.equal(manual.raw.results.steps[0].frame.results.caseThermalFactor,0);
  assert.equal(projectIsoCaseResults(manual).OPE.ok,true);
});

test('Auto keeps two sourced allowable sets and a configured OPE2, with disabled contacts ignored', () => {
  const model=doc();
  contact(model,'B',{enabled:false});
  model.caseInputs={OPE2:{enabled:true,tOperate:200,internalMPa:0.8},operatingRange:true};
  Object.assign(model.segments[0].meta,{coldAllowableMPa:100,hotAllowableMPa:80,hot2AllowableMPa:85,caseAllowableSource:'Fixture S1',allowableMPa:125});
  Object.assign(model.segments[1].meta,{coldAllowableMPa:110,hotAllowableMPa:90,hot2AllowableMPa:95,caseAllowableSource:'Fixture S2'});
  const auto=runIsoSolver(model,'AUTO',config);
  assert.equal(auto.readiness.checklist.contactsCount,0);
  assert.equal(auto.raw.contactHistories,undefined);
  const cases=projectIsoCaseResults(auto);
  assert.ok(cases.SUS.ok&&cases.OPE2.ok&&cases.EXP.ok&&cases.EXP12.ok&&cases.HYD.ok);
  assert.equal(cases.OPE1.allowables.S1.value,80);
  assert.equal(cases.OPE1.allowables.S2.value,90);
  assert.equal(cases.EXP.allowables.S1.value,225);
  assert.equal(cases.EXP.allowables.S2.value,250);
  assert.equal(frame(auto,'OPE2').elementResults.S2.pressure.internalMPa,0.8);
});

test('Auto preserves failed and missing wall rows through summary, member links and CSV', () => {
  const model=doc();
  for (const s of model.segments) Object.assign(s.meta,{allowableMPa:120,qualityFactor:1,weldStrengthFactor:1,coefficientY:0.4,
    corrosionMm:0,millTolerance:0,source:'Synthetic test'});
  delete model.segments[1].meta.weldStrengthFactor;
  for (const [pressure,status,pass,fail] of [[1.5,'PARTIAL',1,0],[10,'FAILED',0,1]]) {
    model.segments[0].meta.internalMPa=pressure;
    const solve=runIsoSolver(model,'AUTO',config), cases=projectIsoCaseResults(solve);
    const pd=cases.OPE1.pressureDesign;
    assert.equal(pd.status,status);
    assert.deepEqual(pd.coverage,{applicable:2,passed:pass,failed:fail,unassessed:1});
    assert.deepEqual(pd.members[1].missing,['weldStrengthFactor']);
    assert.match(pressurePillHtml(pd),/data-iso-fix-seg="S2"/);
    assert.doesNotMatch(pressurePillHtml(pd),/is-ok/);
    const job={status:'DONE',identity:{mode:'AUTO',inputFingerprint:'gate'},result:cases.OPE1,cases,raw:solve};
    assert.match(buildIsoResultCsv(job),/"MISSING_DATA","straight-pipe-pressure-design","","WALL_CHECK","S2"/);
    assert.match(buildIsoResultCsv(job),/"OPE2","CASE"/);
    assert.match(buildIsoResultCsv(job),/"MODAL_CHECK"/);
    assert.equal(JSON.parse(buildIsoResultJson(job)).raw.companionChecks.pressure.results.members.length,2);
    assert.match(modalCheckHtml(cases.OPE1),/OPE1/);
  }
});

test('Auto blocks unstable support arrangements and marks inferred endpoints as screening', () => {
  const model=doc();
  delete model.nodes[0].restraint;
  model.nodes.push(node('D',2000,2200));
  model.segments.push(pipe('S3','B','D'));
  const screen=runIsoSolver(model,'AUTO',config);
  assert.equal(screen.status,'SCREENING_ONLY');
  assert.equal(screen.solverId,'branch-screening');
  assert.equal(projectIsoSolveResult(screen).maxRatio,null);
  assert.deepEqual([...screen.raw.results.assumedAnchorIds].sort(),['A','C','D']);
  assert.match(screen.warnings.join(' '),/Assumed endpoint anchors for screening/);
  contact(model,'A');
  const blocked=runIsoSolver(model,'AUTO',config);
  assert.equal(blocked.ok,false);
  assert.equal(blocked.readiness.checklist.supportsOk,false);
  assert.match(blocked.warnings.join(' '),/Only 1 of 6 independent/);
});

test('Auto never uses another member temperature as an undeclared default', () => {
  const model=doc();
  delete model.segments[1].meta.tOperate;
  const auto=runIsoSolver(model,'AUTO',config), cases=projectIsoCaseResults(auto);
  assert.equal(cases.SUS.ok,true);
  assert.equal(cases.OPE1.ok,false);
  assert.match(cases.OPE1.reason,/S2/);
  assert.equal(auto.companionChecks.modal.status,'UNAVAILABLE');
  const withDefault=runIsoSolver(model,'AUTO',{...config,tOperate:200});
  assert.equal(projectIsoCaseResults(withDefault).OPE1.ok,true);
  assert.equal(frame(withDefault,'OPE1').elementResults.S1.propertyTrace.operatingF,100);
  assert.equal(frame(withDefault,'OPE1').elementResults.S2.propertyTrace.operatingF,200);
  const receipt=JSON.parse(buildIsoResultJson({status:'DONE',raw:withDefault}));
  assert.ok(receipt.inputSources.find(group=>group.members.includes('S2')).inputs.some(input=>input.value===200&&input.source==='Project default'));
});

test('the workbench picker only dispatches the three supported methods and Auto', () => {
  const initial=createInitialIso3dState(), saved=serializeIso3dSession(initial);
  const allowed=['AUTO','ISO_CASES','spatial-frame-3d','gc3d-cantilever'];
  const menu=renderIsoSolverPanelHtml(initial).match(/<select data-iso-solver-select[^>]*>(.*?)<\/select>/s)[1];
  assert.deepEqual([...menu.matchAll(/<option value="([^"]+)"/g)].map(([,id])=>id),allowed);
  for (const solverMode of allowed) {
    const restored=restoreIso3dSession({...saved,solverMode});
    assert.equal(restored.solverMode,solverMode);
    assert.equal(restored.solverModeNotice,null);
  }
  for (const solverMode of ['contact-history','piping-stress-project','unknown-solver']) {
    const restored=restoreIso3dSession({...saved,solverMode,recovery:{baseline:{...initial.savedProject,solverMode}}});
    assert.equal(restored.solverMode,'AUTO');
    assert.match(renderIsoSolverPanelHtml(restored),/saved solver was retired/);
    assert.equal(hasIsoModelChanges(restored),false);
    assert.equal(serializeIso3dSession(restored).solverMode,'AUTO');
    const live={iso3d:{...initial,solverMode}}, job=live.iso3d.job;
    startIsoSolveJob(live,()=>assert.fail('Retired mode started a UI solve'));
    assert.equal(live.iso3d.job,job);
  }
});
