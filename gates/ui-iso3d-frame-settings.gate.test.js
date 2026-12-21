import assert from 'node:assert/strict';
import test from 'node:test';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { createInitialIso3dState, restoreIso3dSession, serializeIso3dSession } from '../pipetools/js/iso3d/state.js';
import { renderIsoContactSettings } from '../pipetools/js/iso3d/isoContactSettingsView.js';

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
  const model = {
    nodes:[{ ...node('A',300), restraint:'ANCHOR' }, node('B',0,300)],
    segments:[{ ...member('S1','A','B', {
      arc:{ centerMm:[0,0,0], normal:[0,0,1], sweepRad:Math.PI/2 },
      bendFactorMethod:'B31J2017_UNFLANGED_90',
    }), type:'ELBOW' }],
  };
  const bend = result => Object.values(frame(result).elementResults).find(el=>el.sourceMemberId === 'S1');
  const bare = runIsoSolver(model, 'ISO_CASES');
  assert.equal(bend(bare).bendFactors, null);
  const without = runIsoSolver(model, 'ISO_CASES', { bendPressureCorrection:'NO' });
  const withPressure = runIsoSolver(model, 'ISO_CASES', config);
  assert.equal(withPressure.readiness.geometry.segments[0].meta.bendPressureCorrectionSource, 'SOLVER_INPUT');
  assert.equal(bend(withPressure).bendFactors.pressureCorrection, 'YES');
  assert.ok(bend(withPressure).bendFactors.flexibilityInPlane < bend(without).bendFactors.flexibilityInPlane);
  assert.ok(bend(withPressure).EIy > bend(without).EIy);

  model.segments[0].meta.bendPressureCorrection = 'NO';
  const explicit = runIsoSolver(model, 'ISO_CASES', config);
  assert.equal(explicit.readiness.geometry.segments[0].meta.bendPressureCorrectionSource, 'MEMBER');
  assert.equal(bend(explicit).bendFactors.pressureCorrection, 'NO');
  assert.equal(bend(explicit).EIy, bend(without).EIy);
});

test('Check exposes the saved defaults and rejects unsupported values before solving', () => {
  const model = doc();
  const iso = { ...createInitialIso3dState(), doc:model, solverConfig:{...config, structuralWallBasis:'NOMINAL'} };
  const restored = restoreIso3dSession(serializeIso3dSession(iso));
  assert.equal(restored.solverConfig.pressureAxialBasis, 'CLOSED_END_EXTENSION');
  assert.equal(restored.solverConfig.bendPressureCorrection, 'YES');
  assert.equal(restored.solverConfig.structuralWallBasis, 'NOMINAL');
  const html = renderIsoContactSettings(restored);
  assert.match(html, /name="pressureAxialBasis"[\s\S]+value="CLOSED_END_EXTENSION" selected/);
  assert.match(html, /name="bendPressureCorrection"[\s\S]+value="YES" selected/);
  assert.match(html, /name="structuralWallBasis"[\s\S]+value="NOMINAL" selected/);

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
