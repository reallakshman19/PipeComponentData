import assert from 'node:assert/strict';
import test from 'node:test';
import { compareBenchmarkVectors } from '../scripts/iso3d-benchmark-comparison.mjs';

const row = (id, value, pointMm = [0, 0, 0]) => ({ id, pointMm, value });

test('compares signed results by physical location and ignores unmatched refinement points', () => {
  const reference = [row('A', [12, -6, 0]), row('B', [0, 0, -25], [0, 40, 10])];
  const candidate = [
    row('refinement', [100, 200, 300], [0, 20, 5]),
    row('N2', [0, 0, -25], [0, 40.005, 10]),
    row('N1', [12, -5.6, 0], [0.002, 0, 0]),
  ];
  const result = compareBenchmarkVectors(candidate, reference, { criticalReferenceIds: ['A', 'B'] });
  assert.equal(result.passed, true);
  assert.deepEqual(result.coverage, { matched: 2, reference: 2, candidate: 3, fraction: 1 });
  assert.equal(result.peak.candidateId, 'N2');
  assert.equal(result.peak.referenceId, 'B');
  assert.ok(Math.abs(result.rmsError - 0.4 / Math.sqrt(2)) < 1e-12);
  assert.ok(Math.abs(result.normalizedRmsError - 0.4 / Math.hypot(12, -6, -25)) < 1e-12);
  assert.equal(result.critical[0].components[1].actual, -5.6);
});

test('a critical support fails on a signed component even when its resultant and the field pass', () => {
  const result = compareBenchmarkVectors([row('N1', [-1, 100, 0])], [row('A', [1, 100, 0])],
    { criticalReferenceIds: ['A'] });
  assert.equal(result.fieldPassed, true);
  assert.equal(result.peak.passed, true);
  assert.equal(result.critical[0].passed, false);
  assert.deepEqual(result.worstComponents[0], {
    referenceId: 'A', candidateId: 'N1', component: 0, key: 'metric', actual: -1, expected: 1,
    absError: 2, relError: 2, passed: false,
  });
  assert.equal(result.passed, false);
});

test('zero-reference checks use the declared absolute tolerance', () => {
  const reference = [row('A', [0, 0, 0])];
  const candidate = [row('N1', [0.0005, 0, 0])];
  const options = { criticalReferenceIds: ['A'], absoluteTolerance: 0.001 };
  const passing = compareBenchmarkVectors(candidate, reference, options);
  assert.equal(passing.normalizedRmsError, null);
  assert.equal(passing.passed, true);
  assert.equal(compareBenchmarkVectors(candidate, reference, { ...options, absoluteTolerance: 0.0001 }).passed, false);
  const exactZero = compareBenchmarkVectors([row('N1', [1e-14, 0, 0])], reference,
    { ...options, absoluteTolerance: 0 });
  assert.equal(exactZero.peak.passed, false);
  assert.equal(exactZero.critical[0].components[0].relError, null);
  assert.equal(exactZero.critical[0].components[0].passed, false);
});

test('missing points and unresolved critical locations disqualify perfect remaining results', () => {
  const reference = [row('A', [1]), row('B', [1], [1, 1, 1])];
  const result = compareBenchmarkVectors([row('N1', [1])], reference, { criticalReferenceIds: ['B'] });
  assert.equal(result.coverage.fraction, 0.5);
  assert.equal(result.normalizedRmsError, 0);
  assert.deepEqual(result.issues.map(issue => issue.type), ['MISSING_MATCH', 'UNVERIFIED_CRITICAL_LOCATION']);
  assert.equal(result.passed, false);
});

test('uses Euclidean distance and rejects multiple candidate or reference locations for one pair', () => {
  const diagonal = compareBenchmarkVectors([row('N1', [1], [0.008, 0.008, 0])], [row('A', [1])]);
  assert.equal(diagonal.issues[0].type, 'MISSING_MATCH');
  const twoCandidates = compareBenchmarkVectors([row('N1', [1]), row('N2', [1], [0.005, 0, 0])],
    [row('A', [1])]);
  assert.deepEqual(twoCandidates.issues[0].candidateIds, ['N1', 'N2']);
  assert.equal(twoCandidates.issues[0].type, 'AMBIGUOUS_MATCH');
  assert.equal(twoCandidates.passed, false);
  const twoReferences = compareBenchmarkVectors([row('N1', [1])],
    [row('A', [1]), row('B', [1], [0, 0, 0.004])]);
  assert.equal(twoReferences.coverage.matched, 0);
  assert.deepEqual(twoReferences.issues[0].competingReferenceIds, ['B']);
  assert.equal(twoReferences.passed, false);
});

test('invalid values, duplicate row identities and inconsistent vector sizes cannot score a pass', () => {
  const ref = [row('A', [1, 2])];
  assert.equal(compareBenchmarkVectors([row('N1', [1, Infinity])], ref).issues[0].type, 'INVALID_ROW');
  assert.equal(compareBenchmarkVectors([row('N1', [1, 2]), row('N1', [1, 2])], ref).passed, false);
  assert.equal(compareBenchmarkVectors([row('N1', [1])], ref).issues[0].type, 'INCONSISTENT_VECTOR_WIDTH');
  assert.equal(compareBenchmarkVectors([row('N1', [1, 2])], ref, { pointToleranceMm: -0.01 }).passed, false);
  const sparseReference = Array(2);
  sparseReference[0] = ref[0];
  assert.equal(compareBenchmarkVectors([row('N1', [1, 2])], sparseReference).passed, false);
});
