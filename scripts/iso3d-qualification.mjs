import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { solveContactHistoryKernel } from '../src/iso3d/solvers/engine/frame/contactHistory.js';
import { integratedCases, integratedComparisons } from '../tests/fixtures/eb20-multicontact-project.mjs';
import { difficultCases } from '../tests/fixtures/eb20-difficult-cases.mjs';

const worker = fileURLToPath(new URL('./iso3d-rack.mjs', import.meta.url));
function solve(size, start, mu = 0.3, layout = 'bays') {
  const p = spawnSync(process.execPath, [worker, size, mu, start, layout], {
    encoding: 'utf8', timeout: 360000, killSignal: 'SIGKILL',
  });
  if (p.error) throw p.error;
  assert.equal(p.status, 0, p.stderr || p.signal);
  const row = JSON.parse(p.stdout);
  const { u, ...metrics } = row;
  console.log(JSON.stringify(metrics));
  assert.equal(row.size, size);
  assert.equal(row.mu, mu);
  assert.equal(row.start, start);
  assert.equal(row.layout, layout);
  if (layout === 'bays') validate(row);
  return row;
}

function validate(row) {
  assert.equal(row.status, 'CALCULATED');
  assert.equal(row.last, 'OPE');
  assert.equal(row.converged, true);
  assert.equal(row.complete, true);
  assert.equal(row.contacts, row.layout === 'bays' ? 7 * row.size / 48 : row.size / 6);
  assert.ok(row.accepted >= 2 && row.solves > 0);
  assert.ok(row.start === 'warm' ? row.warm > 0 : row.warm === 0);
  assert.equal(row.u.length, 3 * (row.size + 1));
  assert.ok(row.u.every(Number.isFinite));
  assert.ok(Number.isFinite(row.dissipation) && row.dissipation > 0);
  for (const [key, limit] of Object.entries({ forceN: 1e-3, momentNmm: 10, contactRatio: 1 })) {
    assert.ok(Number.isFinite(row[key]) && row[key] >= 0 && row[key] <= limit, key);
  }
}

// Fixed anchors isolate identical bays. Compare each translated copy to a single bay.
function compare(base, row) {
  const deltaMm = Math.max(...row.u.map((v, i) => Math.abs(v - base.u[i % 144])));
  const relativeWork = Math.abs(row.dissipation / (base.dissipation * row.size / 48) - 1);
  console.log(JSON.stringify({ deltaMm, relativeWork }));
  assert.ok(deltaMm <= 1e-6 && relativeWork <= 1e-7);
}

function references() {
  const cases = [...integratedCases(), ...difficultCases()];
  let checks = 0;
  for (const { b, expected } of cases) {
    const { geometry, baseSettings, steps } = b;
    for (const adaptive of [undefined, { sustained: false, thermal: false }]) {
      const result = solveContactHistoryKernel({ geometry, baseSettings, steps, adaptive });
      assert.equal(result.status, 'CALCULATED', b.id);
      const rows = integratedComparisons(result, expected);
      assert.ok(rows.length > 0);
      assert.deepEqual(rows.filter(x => !x.passed), [], b.id);
      checks += rows.length;
    }
  }
  assert.equal(cases.length, 12);
  console.log(JSON.stringify({ histories: cases.length * 2, checks }));
}

// Keep failed attempts visible and finish both start modes before returning failure.
function challenge() {
  for (const size of [48, 96]) {
    const pair = ['warm', 'cold'].map(start => solve(size, start, 0.3, 'single'));
    for (const row of pair) {
      try { validate(row); }
      catch (error) {
        console.error(size, row.start, error.message);
        process.exitCode = 1;
      }
    }
    if (pair.every(row => row.last === 'OPE')) {
      const [a, b] = pair;
      console.log(JSON.stringify({
        size, deltaMm: Math.max(...a.u.map((v, i) => Math.abs(v - b.u[i]))),
        relativeWork: Math.abs(a.dissipation / b.dissipation - 1),
      }));
    }
  }
}

if (process.argv.includes('--challenge')) {
  challenge();
} else {
  references();
  const base = solve(48, 'warm');
  for (const patch of [{ last: 'SUS' }, { forceN: null }, { contactRatio: 1.01 }, { status: 'PARTIAL' }]) {
    assert.throws(() => validate({ ...base, ...patch }), assert.AssertionError);
  }
  compare(base, solve(48, 'cold'));
  if (process.argv.includes('--full')) {
    for (let i = 0; i < 2; i++) {
      for (const start of i ? ['warm', 'cold'] : ['cold', 'warm']) compare(base, solve(48, start));
    }
    const high = solve(48, 'warm', 0.85);
    compare(high, solve(48, 'cold', 0.85));
    for (const size of [144, 384, 1008]) compare(base, solve(size, 'warm'));
  }
}
