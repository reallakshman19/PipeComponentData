import assert from 'node:assert/strict';
import test from 'node:test';
import { compareFullReference } from '../scripts/iso3d-full-reference.mjs';

const fixed = ['x', 'y', 'z', 'rx', 'ry', 'rz'];
const zeros = [0, 0, 0];

function compareFixture() {
  const nodeA = { pointMm: [0, 0, 0], displacement: [0, 0, 0], reaction: [125, 0, 0, 0, 0, -20000], fixed };
  const nodeB = { pointMm: [100, 0, 0], displacement: [2, 0, 0], reaction: [0, 0, 0, 0, 0, 0] };
  const frame = { contactConverged: true, nodeResults: { A: nodeA, B: nodeB }, elementResults: {},
    equilibriumWrench: { forceResidualN: zeros, forceScaleN: [125, 0, 0], momentResidualNmm: zeros, momentScaleNmm: [0, 0, 20000] } };
  const item = { frame: { results: frame }, effectiveSettings: {} };
  const candidates = { solverId: 'piping-load-cases', raw: { results: { cases: { SUS: item, OPE1: item } } },
    readiness: { geometry: { nodes: [{ id:'A' }, { id:'B' }], segments: [] } } };
  const ground = { contactConverged: true, freeResidual_N: 0, rows: [{ supportId: 'An', nodeId: 'N1', fixedDofs: fixed,
    F_N: { X:125, Y:0, Z:0 }, M_Nm: { X:0, Y:0, Z:-20 } }],
    nodeDisplacements: { N1: { dx_mm:0, dy_mm:0, dz_mm:0 }, N2: { dx_mm:2, dy_mm:0, dz_mm:0 } } };
  const profile = { mode:'FULL', resultsStale:false, activeReportContext: { input: {
    nodes: { N1:{ pos:nodeA.pointMm }, N2:{ pos:nodeB.pointMm } }, segments: [],
  }, result: { supportLoads: { loadCases: { memberProcess:{}, cases:[{ id:'SUS', ...ground }, { id:'OPE', ...ground }] } } } } };
  return { candidates, profile, frame, ground };
}

test('Full response benchmark pairs physical locations and compares signed Nm and N with distinct acceptance', () => {
  const { candidates, profile } = compareFixture();
  const result = compareFullReference(candidates, profile, 'pinned');
  assert.equal(result.referenceRevision, 'pinned');
  assert.equal(result.responseStatus, 'PASS');
  assert.equal(result.stressStatus, 'NOT_COMPARED');
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.cases[1].moments.critical[0].components[2].actual, -20);
  assert.equal(result.cases[1].displacements.coverage.matched, 2);
  assert.equal(result.cases[2].status, 'NOT_COMPARED');
});

test('A missing terminal anchor and a rounded-off reference elbow invalidate a peak match', () => {
  const { candidates, profile, frame } = compareFixture();
  frame.nodeResults.B.fixed = fixed;
  candidates.readiness.geometry.segments.push({ id:'Bend', type:'ELBOW', meta:{ arc:{} } });
  const result = compareFullReference(candidates, profile);
  assert.equal(result.responseStatus, 'INCOMPARABLE');
  assert.equal(result.cases[0].forces.passed, true);
  assert.equal(result.cases[0].status, 'FAIL');
  assert.deepEqual(result.cases[0].extraCandidateSupports.map(row => row.id), ['B']);
  assert.match(result.causes.join(' '), /Physical elbows differ/);
});

test('A non-equilibrated frame, absent required OPE, or a stale reference cannot pass', () => {
  const { candidates, profile, frame } = compareFixture();
  frame.equilibriumWrench = { ...frame.equilibriumWrench, forceResidualN:[20, 0, 0] };
  assert.equal(compareFullReference(candidates, profile).responseStatus, 'FAIL');
  profile.activeReportContext.result.supportLoads.loadCases.cases.length = 1;
  assert.equal(compareFullReference(candidates, profile).responseStatus, 'INCOMPLETE');
  profile.resultsStale = true;
  assert.throws(() => compareFullReference(candidates, profile), /current 3D Calc Full/);
});
