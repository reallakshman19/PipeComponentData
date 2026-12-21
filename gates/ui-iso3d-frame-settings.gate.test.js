import assert from 'node:assert/strict';
import test from 'node:test';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { createInitialIso3dState, restoreIso3dSession, serializeIso3dSession } from '../pipetools/js/iso3d/state.js';
import { renderIsoContactSettings } from '../pipetools/js/iso3d/isoContactSettingsView.js';
import { projectIsoSolveResult } from '../src/iso3d/isoResultProjection.js';
import { projectIsoCaseResults } from '../src/iso3d/isoCaseResultProjection.js';
import { projectIsoFittingFactorReport } from '../src/iso3d/isoFittingFactorReport.js';
import { isoFittingReportHtml } from '../pipetools/js/iso3d/isoFittingReportView.js';
import { renderIsoInspectorTabs } from '../pipetools/js/iso3d/isoInspectorLayout.js';
import { renderIsoSolverPanelHtml } from '../pipetools/js/iso3d/isoSolverPanel.js';
import { createIso3dEngine } from '../src/iso3d/solvers/isoSolverRegistry.js';
import { runIsoCaseSuite } from '../src/iso3d/isoCaseSolver.js';

const node = (id, x, y=0) => ({ id, x, y, z:0, meta:{} });
const member = (id, startNodeId, endNodeId, meta={}) => ({
  id, startNodeId, endNodeId, type:'PIPE', diameter:219.1, thickness:8.18, material:'Carbon Steel',
  meta:{ tOperate:100, tInstall:70, internalMPa:4.14, ...meta },
});
const doc = () => ({
  nodes:[{ ...node('A',0), restraint:'ANCHOR' }, node('B',4000), node('C',8000)],
  segments:[member('S1','A','B'), member('S2','B','C')],
});
const frame = (result, id='SUS') => result.raw.results.cases[id].frame.results;
const config = { pressureAxialBasis:'CLOSED_END_EXTENSION', bendPressureCorrection:'YES' };
const elbow = (sweepRad=Math.PI/2, meta={}) => ({
  nodes:[{...node('A',300),restraint:'ANCHOR'},node('B',300*Math.cos(sweepRad),300*Math.sin(sweepRad))],
  segments:[{...member('S1','A','B',{arc:{centerMm:[0,0,0],normal:[0,0,1],sweepRad},
    bendFactorMethod:'B31J2017_UNFLANGED_90',...meta}),type:'ELBOW'}],
});
function acceptedJob(out) {
  const cases=projectIsoCaseResults(out);
  return {status:'DONE',raw:out,result:cases?.OPE1??projectIsoSolveResult(out),cases,identity:{inputFingerprint:'test-receipt'}};
}

test('the Check setting adds pressure extension without displacing member and OPE2 choices', () => {
  const model = doc();
  model.segments[1].meta.axialBasis = 'MEMBRANE_ONLY';
  model.caseInputs = { OPE2:{ enabled:true, tOperate:180, internalMPa:0, axialBasis:'OPEN_END' } };
  const savedModel = structuredClone(model);

  const baseline = frame(runIsoSolver(model, 'ISO_CASES'));
  assert.equal(baseline.elementResults.S1.pressure.axialBasis, 'MEMBRANE_ONLY');
  assert.equal(baseline.elementResults.S1.pressure.axialBasisSource, 'PROJECT_DEFAULT');
  assert.equal(baseline.nodeResults.C.displacement[0], 0);

  const solved = runIsoSolver(model, 'ISO_CASES', config);
  const sus = frame(solved);
  assert.equal(sus.elementResults.S1.pressure.axialBasis, 'CLOSED_END_EXTENSION');
  assert.equal(sus.elementResults.S1.pressure.axialBasisSource, 'SOLVER_INPUT');
  assert.ok(sus.nodeResults.C.displacement[0] > 0);
  assert.equal(sus.elementResults.S2.pressure.axialBasis, 'MEMBRANE_ONLY');
  assert.equal(sus.elementResults.S2.pressure.axialBasisSource, 'MEMBER');
  const ope2 = frame(solved, 'OPE2');
  assert.equal(ope2.elementResults.S2.pressure.axialBasis, 'OPEN_END');
  assert.equal(ope2.elementResults.S2.pressure.axialBasisSource, 'CASE_OVERRIDE');
  assert.equal(ope2.elementResults.S2.pressure.internalMPa, 0);
  assert.deepEqual(model, savedModel);
});

test('the elbow setting changes resolved stiffness and respects an explicit fitting choice', () => {
  const model = elbow(Math.PI/2,{bendFactorMethod:undefined});
  const original=structuredClone(model);
  const bend = result => Object.values(frame(result).elementResults).find(el=>el.sourceMemberId === 'S1');
  const bare = runIsoSolver(model, 'ISO_CASES');
  assert.equal(bare.readiness.geometry.segments[0].meta.bendPressureCorrectionSource,'PROJECT_DEFAULT');
  assert.equal(bend(bare).bendFactors.pressureMPa,4.14);
  assert.ok(bend(bare).bendFactors.sifInPlane>1);
  const without = runIsoSolver(model, 'ISO_CASES', { bendPressureCorrection:'NO' });
  const withPressure = runIsoSolver(model, 'ISO_CASES', config);
  assert.equal(withPressure.readiness.geometry.segments[0].meta.bendPressureCorrectionSource, 'SOLVER_INPUT');
  assert.equal(bend(withPressure).bendFactors.pressureCorrection, 'YES');
  assert.deepEqual(bend(bare).bendFactors,bend(withPressure).bendFactors);
  assert.ok(bend(withPressure).bendFactors.flexibilityInPlane < bend(without).bendFactors.flexibilityInPlane);
  assert.ok(bend(withPressure).EIy > bend(without).EIy);
  assert.deepEqual(model,original);

  model.segments[0].meta.bendPressureCorrection = 'NO';
  const explicit = runIsoSolver(model, 'ISO_CASES', config);
  assert.equal(explicit.readiness.geometry.segments[0].meta.bendPressureCorrectionSource, 'MEMBER');
  assert.equal(bend(explicit).bendFactors.pressureCorrection, 'NO');
  assert.equal(bend(explicit).EIy, bend(without).EIy);
});

test('only a supported default elbow uses uncorrected factors when pressure is missing', () => {
  const model=elbow(Math.PI/2,{internalMPa:undefined});
  const run=config=>projectIsoFittingFactorReport(acceptedJob(runIsoSolver(model,'ISO_CASES',config))).sections[0].rows[0];
  const automatic=run({});
  const without=run({bendPressureCorrection:'NO'});
  assert.equal(automatic.basis,'Calculated B31J-2017 elbow');
  assert.equal(automatic.pressureCorrection,'NO');
  assert.equal(automatic.pressureMPa,null);
  assert.deepEqual([automatic.kIn,automatic.sifIn],[without.kIn,without.sifIn]);
  assert.match(automatic.warnings.join(' '),/Case pressure is unset/);

  model.segments[0].meta.bendPressureCorrection='YES';
  const explicit=run({});
  assert.equal(explicit.basis,'Nominal mechanics');
  assert.match(explicit.warnings.join(' '),/requires known pressure and elastic modulus/);
  model.segments[0].meta.bendPressureCorrection='INVALID';
  assert.match(run({}).warnings.join(' '),/must be Yes or No/);
});

test('the report traces the fitting factors actually applied by the selected case', () => {
  const model=elbow();
  model.caseInputs={OPE2:{enabled:true,tOperate:120,internalMPa:0}};
  const job=acceptedJob(runIsoSolver(model,'ISO_CASES',config));
  assert.ok(job.result.ok);
  const ope1=projectIsoFittingFactorReport(job), ope2=projectIsoFittingFactorReport(job,'OPE2');
  const [first]=ope1.sections[0].rows,[second]=ope2.sections[0].rows;
  assert.equal(ope1.sections[0].rows.length,1);
  assert.equal(first.pieceId,'S1');
  assert.ok(first.memberIds.length>1);
  assert.equal(first.basis,'Calculated B31J-2017 elbow');
  assert.equal(first.pressureMPa,4.14);
  assert.equal(second.pressureMPa,0);
  assert.ok(first.kIn<second.kIn);
  const witness=frame(job.raw,'OPE1').elementResults[first.memberIds[0]];
  assert.deepEqual([first.kIn,first.kOut,first.sifIn,first.sifOut],[witness.appliedFlexibility.inPlane,
    witness.appliedFlexibility.outOfPlane,witness.sectionRecovery.bendingFactors.z,witness.sectionRecovery.bendingFactors.y]);
  const h=8.18*300/((219.1-8.18)/2)**2;
  assert.ok(Math.abs(second.kIn-1.65/h)<1e-10);
  assert.ok(Math.abs(second.sifOut-.75/h**(2/3))<1e-10);
  assert.deepEqual(projectIsoFittingFactorReport(job,'EXP').sections.map(section=>section.id),['SUS','OPE1']);
  const html=isoFittingReportHtml(ope1);
  assert.match(html,/test-receipt/);
  assert.match(html,/nominal basis/);
  assert.match(html,/Calculated B31J-2017 elbow/);
  assert.doesNotMatch(isoFittingReportHtml(ope1,true),/Why elbow k = 1|data-iso-report-elbow-settings/);
});

test('Report sits beside Check and gives a way to resolve nominal elbow flexibility', () => {
  const tabs=renderIsoInspectorTabs('spec','S1',0);
  assert.match(tabs,/data-iso-open="solver">Check<\/button>\s*<button[^>]+data-iso-fitting-report[^>]*>Report<\/button>/);
  assert.doesNotMatch(renderIsoSolverPanelHtml(createInitialIso3dState()),/data-iso-fitting-report/);

  // Reproduce a retained solve from before the sketch compiler assigned a default.
  const model=elbow(), geometry={...model,unit:'mm'};
  const raw=runIsoCaseSuite(createIso3dEngine(),model,geometry,{isoMaterialMassScreening:true},[]);
  const job=acceptedJob({ok:true,solverId:'piping-load-cases',readiness:{geometry},raw});
  const report=projectIsoFittingFactorReport(job,'EXP');
  assert.deepEqual(report.sections.map(section=>section.id),['SUS','OPE1']);
  for(const {rows:[row]} of report.sections) {
    assert.deepEqual([row.kIn,row.kOut],[1,1]);
    assert.equal(row.nominalElbowFlexibility,true);
    assert.equal(row.needsPressureChoice,true);
  }
  const html=isoFittingReportHtml(report,true);
  assert.match(html,/Why elbow k = 1/);
  assert.match(html,/Default elbow pressure correction/);
  assert.match(html,/B31J pressure correction was unset for S1\./);
  assert.equal([...html.matchAll(/data-iso-report-elbow-settings/g)].length,1);
  assert.match(html,/Apply solver settings/);
  assert.doesNotMatch(isoFittingReportHtml(report),/data-iso-report-elbow-settings/);
});

test('the report identifies nominal mechanics, supplied EI and unavailable or stale cases', () => {
  const job=acceptedJob(runIsoSolver(elbow(Math.PI/4),'ISO_CASES'));
  assert.ok(job.result.ok);
  const report=projectIsoFittingFactorReport(job);
  const nominal=report.sections[0].rows[0];
  assert.equal(nominal.basis,'Nominal mechanics');
  assert.deepEqual([nominal.sifIn,nominal.sifOut,nominal.kIn,nominal.kOut],[1,1,1,1]);
  assert.match(nominal.warnings.join(' '),/90-degree/);
  assert.match(isoFittingReportHtml(report,true),/Why elbow k = 1/);
  assert.doesNotMatch(isoFittingReportHtml(report,true),/data-iso-report-elbow-settings/);
  assert.match(projectIsoFittingFactorReport(job,'OPE2').message,/Enable and configure OPE2/);
  const stale=projectIsoFittingFactorReport({...job,status:'STALE'});
  assert.match(stale.message,/Run Check/);
  assert.deepEqual(stale.sections,[]);

  const model=elbow(Math.PI/2,{componentStiffness:{EIy_Nmm2:5000000}});
  for(const mode of ['spatial-frame-3d','gc3d-cantilever']){
    const out=runIsoSolver(model,mode,config);
    assert.ok(out.ok,`${mode}: ${out.warnings}`);
    const [row]=projectIsoFittingFactorReport(acceptedJob(out)).sections[0].rows;
    assert.equal(row.kOut,null);
    assert.equal(row.eiOut,5000000);
    assert.ok(row.kIn>1);
  }
});

test('resolved port indices appear separately from branch stiffness factors',()=>{
  const out=runIsoSolver(elbow(Math.PI/2,{localEndIndices:{START:{family:'ELBOW',edition:'ASME B31J-2017',
    source:'Approved fixture',axial:1,inPlane:2,outOfPlane:3,torsion:1}}}), 'spatial-frame-3d',config);
  assert.ok(out.ok);
  const report=projectIsoFittingFactorReport(acceptedJob(out)), [row]=report.sections[0].indices;
  assert.equal(row.pieceId,'S1');
  assert.deepEqual([row.axial,row.inPlane,row.outOfPlane,row.torsion],[1,2,3,1]);
  assert.match(isoFittingReportHtml(report),/Local port stress screen/);
});

test('Check exposes the saved defaults and rejects unsupported values before solving', () => {
  const model = doc();
  assert.match(renderIsoContactSettings(createInitialIso3dState()),
    /name="bendPressureCorrection"><option value="YES" selected>/);
  const iso = { ...createInitialIso3dState(), doc:model, solverConfig:{...config, structuralWallBasis:'NOMINAL'} };
  const restored = restoreIso3dSession(serializeIso3dSession(iso));
  assert.equal(restored.solverConfig.pressureAxialBasis, 'CLOSED_END_EXTENSION');
  assert.equal(restored.solverConfig.bendPressureCorrection, 'YES');
  assert.equal(restored.solverConfig.structuralWallBasis, 'NOMINAL');
  const html = renderIsoContactSettings(restored);
  assert.match(html, /name="pressureAxialBasis"[\s\S]+value="CLOSED_END_EXTENSION" selected/);
  assert.match(html, /name="bendPressureCorrection"[\s\S]+value="YES" selected/);
  assert.match(html, /name="structuralWallBasis"[\s\S]+value="NOMINAL" selected/);
  const screenHtml=renderIsoContactSettings({...restored,solverMode:'gc3d-cantilever'});
  assert.match(screenHtml, /Elbow settings/);
  assert.match(screenHtml, /name="bendPressureCorrection"[\s\S]+value="YES" selected/);
  assert.doesNotMatch(screenHtml, /name="contactFriction"|name="pressureAxialBasis"/);

  const invalid = runIsoSolver(model, 'AUTO', { pressureAxialBasis:'RAW', bendPressureCorrection:true, structuralWallBasis:'ACTUAL' });
  assert.equal(invalid.ok, false);
  assert.match(invalid.warnings.join(' '), /Choose a supported default pressure axial basis/);
  assert.match(invalid.warnings.join(' '), /Choose Yes or No for the default elbow pressure correction/);
  assert.match(invalid.warnings.join(' '), /Choose effective or nominal wall for the structural frame/);
});

test('nominal wall matches cantilever stiffness while the code wall check retains both allowances', () => {
  const loadN = 10_000;
  const lengthMm = 4000;
  const model = {
    nodes:[{ ...node('A',0), restraint:'ANCHOR' }, { ...node('B',lengthMm), meta:{ loads:{ z:-loadN } } }],
    segments:[member('S1','A','B', { tOperate:70, corrosionMm:2, millTolerance:12.5, allowableMPa:120,
      qualityFactor:1, weldStrengthFactor:1, coefficientY:0.4, source:'Analytical fixture' })],
  };
  const config = { accelerationMmS2:[0,0,0] };
  const effective = runIsoSolver(model, 'AUTO', config);
  const nominal = runIsoSolver(model, 'AUTO', { ...config, structuralWallBasis:'NOMINAL' });
  const effFrame = frame(effective), nomFrame = frame(nominal);
  const effMember = effFrame.elementResults.S1, nomMember = nomFrame.elementResults.S1;
  const od = model.segments[0].diameter;
  const nominalWall = model.segments[0].thickness;
  const effectiveWall = nominalWall * 0.875 - 2;
  const inertia = wall => Math.PI * (od**4 - (od - 2 * wall)**4) / 64;
  const expectedRatio = inertia(nominalWall) / inertia(effectiveWall);
  assert.ok(Math.abs(nomMember.EI / effMember.EI - expectedRatio) < 1e-10);
  assert.ok(Math.abs(effFrame.nodeResults.B.displacement[2] / nomFrame.nodeResults.B.displacement[2] - expectedRatio) < 1e-10);
  assert.ok(Math.abs(nomFrame.nodeResults.B.displacement[2] + loadN * lengthMm**3 / (3 * nomMember.EI)) < 1e-10);
  assert.equal(nomMember.section.wallBasis, 'NOMINAL');
  assert.equal(nomMember.section.allowanceAdjustedWallMm, effectiveWall);
  assert.equal(nomMember.section.effectiveWall, nominalWall);
  assert.equal(nominal.readiness.geometry.segments[0].meta.corrosionMm, 2);
  assert.equal(nominal.readiness.geometry.segments[0].meta.millTolerance, 12.5);
  assert.equal(nominal.companionChecks.pressure.status, 'PASSED');
  assert.deepEqual(nominal.companionChecks.pressure, effective.companionChecks.pressure);
  assert.match(nominal.warnings.join(' '), /Code wall checks retain the specified allowances/);
});
