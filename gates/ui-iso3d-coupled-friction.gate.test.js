import assert from 'node:assert/strict';
import test from 'node:test';
import './ui-iso3d-rack-friction.gate.test.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { projectIsoCaseResults } from '../src/iso3d/isoCaseResultProjection.js';
import { integratedCases, integratedComparisons } from '../tests/fixtures/eb20-multicontact-project.mjs';
import { solveContactHistoryKernel } from '../src/iso3d/solvers/engine/frame/contactHistory.js';
import { requiresGeneralContact, solveGeneralContactStep } from '../src/iso3d/solvers/engine/frame/generalContact.js';

const tolN = 1e-6;
const tolMm = 1e-7;
const mu = 0.3;
const gravity = [0, 0, -9806.65];

function rest(id) {
  return { id: id + ':rest', nodeId: id, axis: 'z', sign: 1, gapMm: 0, frictionCoefficient: mu };
}

function nearVector(actual, expected, tolerance, label) {
  assert.equal(actual.length, expected.length, label);
  for (const [i, value] of actual.entries()) {
    assert.ok(Math.abs(value - expected[i]) <= tolerance, `${label} component ${i}: ${value} vs ${expected[i]}`);
  }
}

function equilibriumFixture(stiffness = []) {
  const nodes = ['A', 'B', 'C', 'D', 'E'].map((id, i) => ({ id, x: 1000 * i, y: 0, z: 0 }));
  const dimension = 6 * nodes.length;
  const fixed = new Map([[7, 0], [12, 0], [13, 0]]); // B is guided in Y. C has a guide and line stop.
  const K = Array.from({ length: dimension }, (_, i) =>
    Array.from({ length: dimension }, (_, j) => i === j ? [3, 8, 15, 1, 1, 1][i % 6] : 0));
  const spring = (terms, stiffness) => {
    for (const [i, a] of terms) for (const [j, b] of terms) K[i][j] += stiffness * a * b;
  };
  for (let k = 1; k < nodes.length; k++) {
    const i = 6 * k, j = i - 6;
    spring([[i, 1], [j, -1]], 22);
    spring([[i + 1, 1], [j + 1, -1]], 25);
    spring([[i, 0.6], [i + 1, 0.8], [j, -0.6], [j + 1, -0.8]], 11);
    spring([[i, 0.3], [i + 1, 0.4], [i + 2, 0.7], [j, -0.3], [j + 1, -0.4], [j + 2, -0.7]], 125);
  }
  // Back-substitute an exact solution of the assembled spring system.
  // A, B and D slide; E sticks; C's guide/stop take its tangent reactions.
  const travel = [[0.35, -0.2], [0.25, 0], [0, 0], [-0.15, 0.3], [0, 0]];
  const normal = [100, 200, 300, 150, 175];
  const tangent = ([x, y], i) => {
    if (i === 2) return [-40, -35];
    if (i === 4) return [8, -11];
    const load = -mu * normal[i] / Math.hypot(x, y);
    return [x * load, y * load];
  };
  const reaction = travel.flatMap((v, i) => [...tangent(v, i), normal[i], 0, 0, 0]);
  const displacement = travel.flatMap((v,i) => [...v.map((x,j) =>
    stiffness[i] == null ? x : x - reaction[6*i+j]/stiffness[i]), 0, 0, 0, 0]);
  const rhs = K.map((row, i) => row.reduce((load, stiffness, j) => load + stiffness * displacement[j], 0) - reaction[i]);
  return { problem: { K, rhs, fixed, spring: Array(dimension).fill(0), nodes },
    contacts: nodes.map((n,i) => ({...rest(n.id),tangentialStiffnessNPerMm:stiffness[i]??null})),
    expected: { displacement, reaction, normal } };
}

function assertCoupledEquilibrium(stiffness) {
  const { problem, contacts, expected } = equilibriumFixture(stiffness);
  for (const [order, ordered] of [['forward', contacts], ['reverse', contacts.toReversed()]]) {
    const result = solveGeneralContactStep({ ...problem, settings: {
      contacts: ordered, contactMaxIterations: 55, contactToleranceN: tolN, contactToleranceMm: tolMm,
    } });
    assert.equal(result.contact.converged, true, `${order} order: ${result.contact.warnings.join('\n')}`);
    nearVector(result.u, expected.displacement, tolMm, 'displacement');
    nearVector(result.reactions, expected.reaction, tolN, 'total reaction including the guide and stop');
    const records = new Map(result.contact.records.map(record => [record.nodeId, record]));
    for (const [i, node] of problem.nodes.entries()) {
      const current = records.get(node.id);
      assert.ok(current.active);
      nearVector([current.clearanceMm], [0], tolMm, node.id + ' bearing clearance');
      nearVector([current.normalReactionN], [expected.normal[i]], tolN, node.id + ' normal reaction');
      assert.ok(Math.hypot(...current.frictionN) <= current.frictionLimitN + tolN);
      if (stiffness[i] != null) {
        nearVector(current.tangentialElasticDisplacementMm, [...current.frictionN.map(f => -f/stiffness[i]),0],tolMm,'pre-slip compliance');
      }
      const slip = Math.hypot(...current.slipMm);
      if (['A', 'B', 'D'].includes(node.id)) {
        assert.equal(current.mode, 'SLIP');
        assert.ok(slip > tolMm);
        const frictionResidual = Math.hypot(...current.frictionN.map((f, j) => f + current.frictionLimitN * current.slipMm[j] / slip));
        assert.ok(frictionResidual <= tolN, `${node.id} directional friction residual ${frictionResidual} N`);
      } else {
        assert.equal(current.mode, 'STICK');
        nearVector([slip], [0], tolMm, node.id + ' sticking displacement');
      }
    }
  }
}

test('coupled ideal friction satisfies equilibrium and every contact law in both support orders', () => {
  assertCoupledEquilibrium([]);
});

test('coupled finite and ideal contacts converge with the same signed force and clearance checks', () => {
  assertCoupledEquilibrium([1600,3100,null,null,2700]);
});

function pipingFixture(guided = false) {
  const nodes = [{ id: 'A', x: 0, y: 0, z: 0, restraint: 'ANCHOR', meta: {} }];
  for (let i = 1; i <= 4; i++) {
    const id = 'N' + i;
    nodes.push({ id, x: i * 1500, y: i > 2 ? 800 : 0, z: 0, meta: {
      ...(guided && i === 2 ? { sketcherSupport: { restraint: { y: true } } } : {}),
      contacts: [rest(id)],
    } });
  }
  const segments = nodes.slice(1).map(({ id }, i) => ({
    id: 'S' + i, startNodeId: nodes[i].id, endNodeId: id, type: 'PIPE',
    diameter: 219.1, thickness: 8.18, material: 'Carbon Steel',
    meta: { tOperate: 450, tInstall: 70, internalMPa: 1.5, fluidDensityKgM3: 1000, allowFamilyScreening: true },
  }));
  return { nodes, segments };
}

test('independent Auto solves ordinary axis-aligned friction contacts through the coupled kernel', () => {
  const model = pipingFixture();
  const before = structuredClone(model);
  const solve = runIsoSolver(model, 'AUTO', { accelerationMmS2: gravity, contactBasis: 'INDEPENDENT' });
  assert.deepEqual(model, before);
  assert.equal(solve.raw.contactHistories, undefined);
  const operating = solve.raw.results.cases.OPE1.frame.results;
  assert.equal(operating.contact.model, 'GENERAL_CONSTRAINT_COUPLED_COULOMB');
  assert.equal(operating.contactConverged, true);
  assert.equal(operating.contact.records.length, 4);
  assert.ok(operating.contact.records.some(row => row.mode === 'SLIP'));
  assert.ok(operating.contact.records.every(row => Math.hypot(...row.frictionN) <= row.frictionLimitN + tolN));
});

test('Auto withholds an operating trial and its range when the contact budget is exhausted', () => {
  const model = pipingFixture(true);
  const before = structuredClone(model);
  const solve = runIsoSolver(model, 'AUTO', { accelerationMmS2: gravity, contactMaxIterations: 1, contactThermalSteps: 1 });
  const cases = projectIsoCaseResults(solve);
  assert.deepEqual(model, before);
  assert.equal(cases.SUS.ok, true);
  assert.equal(cases.OPE1.status, 'UNAVAILABLE');
  assert.equal(cases.EXP.status, 'UNAVAILABLE');
  assert.equal(cases.OPE1.maxDispMm, undefined);
  assert.equal(cases.OPE1.contactFailure.iterations, 1);
  assert.equal(cases.OPE1.contactFailure.loadStep, 'OPE1');
  const contactNodes = new Set(model.nodes.slice(1).map(node => node.id));
  const violations = cases.OPE1.contactFailure.nodes;
  const frictionViolation = violations.find(row => contactNodes.has(row.nodeId) && Number.isFinite(row.value) &&
    row.value > tolN && row.unit === 'N' && ['Friction exceeds its limit by', 'Sliding friction imbalance'].includes(row.message));
  assert.ok(frictionViolation, JSON.stringify(violations));
  assert.equal(frictionViolation.tolerance,tolN);
  assert.equal(frictionViolation.trial.previousAcceptedMode,'STICK');
  const {frictionGlobalN,frictionLimitN,slipGlobalMm}=frictionViolation.trial;
  const actualResidual = frictionViolation.message==='Friction exceeds its limit by'
    ? Math.hypot(...frictionGlobalN)-frictionLimitN
    : Math.hypot(...frictionGlobalN.map((f,i)=>f+frictionLimitN*slipGlobalMm[i]/Math.hypot(...slipGlobalMm)));
  nearVector([actualResidual],[frictionViolation.value],tolN,'named friction residual');
});

// Back-substitute two oblique sliding forces with opposing normal redistribution.
function slidingPair() {
  const nodes = [{id:'A'}, {id:'B'}];
  const v = [1,0,-1,0,0,0,1,0,1,0,0,0];
  const K = v.map((a,i) => v.map((b,j) => (i === j ? 1000 : 0) + 400*a*b));
  const u = [0.03,0.04,0,0,0,0,0.04,-0.03,0,0,0,0];
  const reaction = [-18,-24,100,0,0,0,-72,54,300,0,0,0];
  const rhs = K.map((row,i) => row.reduce((sum,k,j) => sum+k*u[j],0)-reaction[i]);
  const settings = {contacts:nodes.map(n => rest(n.id))};
  return {problem:{nodes,K,rhs,fixed:new Map(),spring:Array(12).fill(0),settings},u,reaction};
}

test('two ideal rests use coupled projection in either order and reproduce the exact reactions', () => {
  const {problem,u,reaction} = slidingPair();
  const {settings,nodes} = problem;
  assert.equal(requiresGeneralContact(nodes,settings),true);
  assert.equal(requiresGeneralContact(nodes,{...settings,contactFriction:false}),false);
  assert.equal(requiresGeneralContact(nodes,{contacts:settings.contacts.slice(0,1)}),false);
  for (const contacts of [settings.contacts,settings.contacts.toReversed()]) {
    const result = solveGeneralContactStep({...problem,settings:{contacts}});
    assert.equal(result.contact.model,'GENERAL_CONSTRAINT_COUPLED_COULOMB');
    assert.ok(result.contact.converged && result.contact.iterations <= 16);
    nearVector(result.u,u,tolMm,'pair displacement');
    nearVector(result.reactions,reaction,tolN,'pair reaction');
  }
});

test('a two-iteration limit leaves exactly one sequential trial and cannot accept sliding imbalance', () => {
  const {problem} = slidingPair();
  problem.settings.contactMaxIterations = 2;
  const result = solveGeneralContactStep(problem);
  assert.equal(result.contact.converged,false);
  assert.equal(result.contact.iterations,2);
  assert.equal(result.contact.model,'GENERAL_CONSTRAINT_SINGLE_INCREMENT_COULOMB');
  assert.match(result.contact.warnings.join(' '),/sequential contact recovery/);
  assert.ok(result.statistics.linearSolves >= 6);
  problem.settings.contactMaxIterations = 0;
  assert.throws(() => solveGeneralContactStep(problem), /Invalid contact/);
});

test('ISO recovery preserves the independent EB20 recontact history and rejects an exhausted retry', () => {
  const {b,expected} = integratedCases().find(c => c.b.id === 'EB20-LONG-OPEN-FRICTION');
  const run = () => solveContactHistoryKernel({geometry:b.geometry,baseSettings:b.baseSettings,steps:b.steps});
  const before = structuredClone(b);
  const solved = run();
  assert.deepEqual(b,before);
  assert.deepEqual(integratedComparisons(solved,expected).filter(row => !row.passed),[]);
  const recovered = solved.results.steps[3].frame.results.contact;
  assert.match(recovered.warnings.join(' '),/sequential contact recovery/);
  assert.ok(recovered.iterations <= 80);
  b.steps[3].settings.contactMaxIterations = 2;
  const failed = run().results;
  assert.equal(failed.lastConvergedStep,'STEP3');
  assert.equal(failed.steps.length,4);
  assert.equal(failed.steps[3].frame.results.contact.iterations,2);
  assert.equal(failed.steps[3].totalDissipationNmm,null);
});

test('adaptive heating recovers mid-path and matches replay of accepted steps only', () => {
  const model = pipingFixture(true);
  for (const s of model.segments) s.meta.tOperate = 100;
  for (const n of model.nodes.slice(1)) n.meta.contacts[0].tangentialStiffnessNPerMm = 100;
  const config = {accelerationMmS2:gravity,contactMaxIterations:4};
  const manual = runIsoSolver(model,'AUTO',{...config,contactThermalSteps:1});
  assert.equal(projectIsoCaseResults(manual).OPE1.status,'UNAVAILABLE');
  const auto = runIsoSolver(model,'AUTO',config);
  assert.equal(projectIsoCaseResults(auto).OPE1.ok,true);
  const {raw,readiness} = runIsoSolver(model,'contact-history',config);
  assert.equal(raw.results.lastConvergedStep,'OPE');
  assert.equal(raw.attempts.find(a=>a.thermalFactor>0).converged,false);
  assert.ok(raw.attempts.every(a=>a.iterations<=4));
  const rejected = raw.attempts.findIndex(a=>!a.converged && a.referenceStep!=='SUS');
  assert.ok(rejected>0);
  const retry = raw.attempts[rejected+1], failed = raw.attempts[rejected];
  assert.equal(retry.referenceStep,failed.referenceStep);
  const prior = raw.stages.find(s=>s.id===failed.referenceStep);
  nearVector([retry.thermalFactor],[(prior.thermalFactor+failed.thermalFactor)/2],1e-6,'cutback');
  assert.deepEqual(raw.stages.map(s=>s.id),raw.attempts.filter(a=>a.converged).map(a=>a.id));
  const steps = raw.stages.map(({id,thermalFactor,mechanicalFactor})=>({id,category:thermalFactor===0?'SUSTAINED':'OPERATING',
    settings:{caseMechanicalFactor:mechanicalFactor,caseThermalFactor:thermalFactor}}));
  const replay = solveContactHistoryKernel({geometry:readiness.geometry,baseSettings:readiness.baseSettings,steps});
  assert.equal(replay.results.lastConvergedStep,'OPE');
  assert.deepEqual(replay.results.steps.map(s=>s.transitions),raw.results.steps.map(s=>s.transitions));
  assert.equal(replay.results.totalDissipationNmm,raw.results.totalDissipationNmm);
});

test('warm and cold heating agree on reactions, slip history and work with fewer iterations', () => {
  for (const stiffness of [null,1000]) {
    const model = pipingFixture(true);
    for (const node of model.nodes.slice(1)) node.meta.contacts[0].tangentialStiffnessNPerMm = stiffness;
    const run = contactWarmStart => runIsoSolver(model,'contact-history',{
      accelerationMmS2:gravity,contactThermalSteps:6,contactWarmStart
    }).raw.results;
    const warm=run(true),cold=run(false);
    assert.equal(warm.lastConvergedStep,'OPE');
    assert.equal(cold.lastConvergedStep,'OPE');
    assert.equal(warm.convergence[0].start,'cold');
    assert.ok(warm.convergence.slice(1).every(row=>row.start==='warm'));
    assert.ok(cold.convergence.every(row=>row.start==='cold'));
    const cost = run=>run.convergence.reduce((total,row)=>total+row.iterations,0);
    assert.ok(cost(warm)<cost(cold));
    nearVector([warm.totalDissipationNmm],[cold.totalDissipationNmm],1e-6,'work');
    for (const [i,step] of warm.steps.entries()) {
      for (const [j,a] of step.transitions.entries()) {
        const b = cold.steps[i].transitions[j];
        assert.equal(a.to,b.to);
        nearVector(a.displacementMm,b.displacementMm,tolMm,'motion');
        nearVector([a.normalReactionN,...a.frictionGlobalN],[b.normalReactionN,...b.frictionGlobalN],tolN,'reaction');
        if (stiffness) nearVector(a.plasticReferenceMm,b.plasticReferenceMm,tolMm,'plastic reference');
      }
    }
  }
});

test('failed warm projection restarts from physical references within the same limit', () => {
  const model=pipingFixture(true);
  const run=runIsoSolver(model,'contact-history',{accelerationMmS2:gravity,contactMaxIterations:8});
  const last=run.raw.results.convergence.at(-1);
  assert.equal(last.start,'warm retry');
  assert.equal(last.accepted,true);
  assert.deepEqual(last.trials.map(t=>[t.warm,t.converged]),[[true,false],[false,true]]);
  assert.equal(last.iterations,last.trials.reduce((n,t)=>n+t.iterations,0));
  assert.ok(last.iterations<=8);
});

test('warm EB20 recontact follows the reference through opening and reversal', () => {
  const {b,expected}=integratedCases().find(c=>c.b.id==='EB20-LONG-OPEN-FRICTION');
  const run=solveContactHistoryKernel({geometry:b.geometry,steps:b.steps,
    baseSettings:{...b.baseSettings,trackContactTrials:true},
    adaptive:{sustained:false,thermal:false}});
  assert.ok(run.results.convergence.some(row=>row.trials.some(t=>t.warm)));
  assert.deepEqual(integratedComparisons(run,expected).filter(c=>!c.passed),[]);
});
