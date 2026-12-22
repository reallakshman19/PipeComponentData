import assert from 'node:assert/strict';
import test from 'node:test';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { projectIsoCaseResults } from '../src/iso3d/isoCaseResultProjection.js';
import { projectIsoSolveResult } from '../src/iso3d/isoResultProjection.js';
import { buildIsoResultCsv, buildIsoResultJson } from '../pipetools/js/iso3d/isoResultReceipt.js';
import { modalCheckHtml, pressurePillHtml } from '../pipetools/js/iso3d/isoPressureCheckView.js';
import { createInitialIso3dState, restoreIso3dSession, serializeIso3dSession } from '../pipetools/js/iso3d/state.js';
import { startIsoSolveJob } from '../pipetools/js/iso3d/isoSolveJob.js';
import { massForSegment } from '../src/iso3d/solvers/engine/props/sectionProps.js';
import { isoBundleMaterialChoices, resolveMaterialProperties } from '../src/iso3d/solvers/engine/props/materialProps.js';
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

test('source pipes carry a declared screening dry-weight basis while explicit and unknown densities retain precedence',()=>{
  const model=doc();
  model.segments=model.segments.map(seg=>({...seg,material:null,meta:{...seg.meta,sourceComponentId:'file:'+seg.id,fluidDensityKgM3:0}}));
  const out=runIsoSolver(model,'AUTO',{...config,contactFriction:false});
  const sus=frame(out,'SUS'),m=sus.elementResults.S1.mass;
  const kg=Math.PI/4*(219.1**2-(219.1-2*8.18)**2)*2000e-9*7850;
  near(m.steelKg,kg);
  near(sus.nodeResults.A.reaction[2],2*kg*9.80665);
  assert.equal(m.inputBasis.density.basis,'PROJECT_SCREENING');
  assert.match(m.inputBasis.density.source,/Simplified Analysis/);
  assert.equal(sus.massProperties.complete,false);
  assert.ok(m.inputIssues.includes('DRY_DENSITY_ASSUMED'));
  const segment=model.segments[0],cfg=out.readiness.baseSettings;
  const explicit=massForSegment({...segment,meta:{...segment.meta,densityKgM3:7900}},2000,cfg);
  assert.deepEqual(explicit.inputBasis.density,{value:7900,basis:'MEMBER'});
  const unknown=massForSegment({...segment,material:'Unmapped alloy'},2000,cfg);
  assert.equal(unknown.dryMassKnown,false);
  const stainless=massForSegment({...segment,material:'A312 TP316'},2000,cfg);
  assert.equal(stainless.inputBasis.density.value,8000);
  assert.ok(isoBundleMaterialChoices().includes('A312 TP316'));
  assert.equal(resolveMaterialProperties('A312 TP316',500,70).modulusBasis,'REPOSITORY_TABLE_SCREENING');
  assert.equal(resolveMaterialProperties('A312 TP316',1800,70).E_MPa,null);
});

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

test('contact settings retain the model and compare loaded friction on both case bases', () => {
  const model=doc();
  contact(model,'B',{frictionCoefficient:0.3});
  const before=structuredClone(model);
  const withFriction=runIsoSolver(model,'AUTO',config);
  const without=runIsoSolver(model,'AUTO',{...config,contactFriction:false,contactRampSustained:false,contactThermalSteps:3});
  assert.deepEqual(model,before);
  assert.deepEqual(withFriction.contactSolve,{basis:'HISTORY',friction:true});
  assert.deepEqual(without.contactSolve,{basis:'HISTORY',friction:false});
  assert.deepEqual(without.raw.contactHistories[0].stages.map(stage=>stage.id),['SUS','OPE1@1/3','OPE1@2/3','OPE1']);
  const normal=frame(without,'OPE1').contact.records[0];
  assert.ok(normal.normalReactionN>0);
  assert.equal(normal.frictionLimitN,0);
  assert.ok(frame(withFriction,'OPE1').contact.records[0].frictionLimitN>0);
  assert.equal(without.raw.results.cases.HYD.effectiveSettings.fluidDensityOverrideKgM3,1000);
  const independent=runIsoSolver(model,'AUTO',{...config,contactBasis:'INDEPENDENT'});
  assert.deepEqual(independent.contactSolve,{basis:'INDEPENDENT',friction:true});
  assert.equal(independent.raw.contactHistories,undefined);
  const history=runIsoSolver(model,'ISO_CASES',{...config,contactBasis:'HISTORY'});
  assert.equal(history.raw.contactHistories[0].lastConvergedStep,'OPE1');
  const settings={contactFriction:false,contactBasis:'INDEPENDENT',contactMaxIterations:160,contactToleranceN:1e-5,contactToleranceMm:1e-6,contactThermalSteps:3};
  const iso={...createInitialIso3dState(),doc:model,solverConfig:settings};
  assert.deepEqual(restoreIso3dSession(serializeIso3dSession(iso)).solverConfig,{...createInitialIso3dState().solverConfig,...settings});
  const panel=renderIsoSolverPanelHtml(iso);
  assert.match(panel,/Contact settings · Without friction/);
  assert.match(panel,/value="INDEPENDENT" selected/);
  assert.match(panel,/name="contactMaxIterations" value="160"/);
  assert.match(panel,/name="contactThermalSteps"[^>]+disabled/);
});

test('a failed contact increment names the trial node and withholds operating and range results', () => {
  const model=doc();
  contact(model,'B',{frictionCoefficient:0.15});
  const manual=runIsoSolver(model,'AUTO',{...config,contactMaxIterations:1,contactThermalSteps:3});
  const cases=projectIsoCaseResults(manual);
  assert.equal(manual.raw.contactHistories[0].lastConvergedStep,'SUS');
  assert.equal(cases.SUS.ok,true);
  assert.equal(cases.OPE1.status,'UNAVAILABLE');
  assert.equal(cases.EXP.status,'UNAVAILABLE');
  assert.equal(cases.OPE1.maxDispMm,undefined);
  const failure=cases.OPE1.contactFailure;
  assert.equal(failure.iterations,1);
  assert.equal(failure.thermalFactor,1/3);
  assert.deepEqual([...new Set(failure.nodes.map(row=>row.nodeId))],['B']);
  assert.match(failure.nodes[0].message,/Friction exceeds its limit/);
  const iso={...createInitialIso3dState(),doc:model,job:{status:'DONE',result:cases.SUS,cases,raw:manual}};
  const panel=renderIsoSolverPanelHtml(iso);
  assert.match(panel,/OPE1 · Contact convergence failed/);
  assert.match(panel,/data-iso-focus-support="B"/);
  const automatic=runIsoSolver(model,'AUTO',{...config,contactRampSustained:false,contactMaxIterations:1});
  const attempts=automatic.raw.contactHistories[0].attempts;
  assert.deepEqual(attempts.map(a=>a.thermalFactor),[1,.1,.05,.025,.0125,.00625,.003125,.001562]);
  assert.ok(attempts.every(a=>!a.converged && a.referenceStep==='SUS'));
  assert.equal(attempts.at(-1).stop,'minimum increment');
  const automaticCases=projectIsoCaseResults(automatic);
  assert.equal(automaticCases.OPE1.status,'UNAVAILABLE');
  assert.equal(automaticCases.EXP.status,'UNAVAILABLE');
  const automaticPanel=renderIsoSolverPanelHtml({...iso,job:{status:'DONE',result:automaticCases.SUS,cases:automaticCases,raw:automatic}});
  assert.match(automaticPanel,/Adaptive load trials: 8. Failed trials: 8/);
  const independent=projectIsoCaseResults(runIsoSolver(model,'ISO_CASES',{...config,contactMaxIterations:1}));
  assert.equal(independent.OPE1.status,'UNAVAILABLE');
  assert.equal(independent.EXP.status,'UNAVAILABLE');
  assert.equal(independent.OPE1.contactFailure.nodes[0].nodeId,'B');
  const staticResult=projectIsoSolveResult(runIsoSolver(model,'spatial-frame-3d',{...config,contactMaxIterations:1}));
  assert.equal(staticResult.ok,false);
  assert.equal(staticResult.contactFailure.nodes[0].nodeId,'B');
  assert.deepEqual(staticResult.nodeDisplacements,{});
});

test('invalid manual contact controls block solving before any case is evaluated', () => {
  const out=runIsoSolver(doc(),'AUTO',{...config,contactMaxIterations:0,contactThermalSteps:40,
    contactToleranceN:-1,contactBasis:'unknown',contactFriction:'off'});
  assert.equal(out.ok,false);
  assert.equal(out.status,'MISSING_DATA');
  for (const label of ['support friction','load-case basis','Iterations per increment','Operating increments','Force tolerance']) {
    assert.ok(out.warnings.some(w=>w.includes(label)),label);
  }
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

test('default SUS ramp reaches full mechanical load before fixed heating and leaves HYD independent', () => {
  const model=doc();
  contact(model,'B',{frictionCoefficient:0.15,tangentialStiffnessNPerMm:1000});
  const settings={...config,contactSustainedFriction:false,contactThermalSteps:2};
  const out=runIsoSolver(model,'AUTO',settings);
  const path=out.contactAnalysis.paths[0];
  const cold=path.stages.filter(s=>s.thermalFactor===0);
  assert.deepEqual(cold.map(s=>s.mechanicalFactor),[.1,.25,.475,.725,.975,1]);
  assert.ok(cold.every(s=>s.contactConverged && !s.friction));
  assert.equal(cold.at(-1).id,'SUS');
  assert.deepEqual(path.stages.slice(-2).map(s=>[s.id,s.thermalFactor,s.friction]),
    [['OPE1@1/2',.5,true],['OPE1',1,true]]);
  assert.equal(out.contactAnalysis.cases.SUS.loadSequence,'SUSTAINED_RAMP');
  assert.equal(out.contactAnalysis.cases.HYD.loadSequence,'INDEPENDENT_CASE');
  const iso={...createInitialIso3dState(),doc:model,solverConfig:settings};
  assert.match(renderIsoSolverPanelHtml(iso),/name="contactRampSustained" checked/);
  const initial=createInitialIso3dState();
  assert.equal(initial.solverConfig.contactThermalSteps,undefined);
  assert.match(renderIsoSolverPanelHtml(initial),/name="contactRampSustained" checked/);
  const defaults=runIsoSolver(model,'AUTO',initial.solverConfig).contactAnalysis.paths[0];
  assert.equal(defaults.stages[0].mechanicalFactor,.1);
  assert.ok(defaults.attempts.some(a=>a.thermalFactor===1));
  iso.solverConfig={...settings,contactRampSustained:false};
  const restored=restoreIso3dSession(serializeIso3dSession(iso));
  assert.equal(restored.solverConfig.contactRampSustained,false);
  assert.doesNotMatch(renderIsoSolverPanelHtml(restored),/name="contactRampSustained" checked/);
  const fixed=runIsoSolver(model,'AUTO',restored.solverConfig).contactAnalysis.paths[0];
  assert.deepEqual(fixed.stages.map(s=>s.id),['SUS','OPE1@1/2','OPE1']);
  assert.equal(runIsoSolver(model,'AUTO',{...config,contactRampSustained:'yes'}).ok,false);
  assert.equal(runIsoSolver(model,'AUTO',{...settings,contactBasis:'INDEPENDENT'}).raw.contactHistories,undefined);
});
