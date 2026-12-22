import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { measureFrictionResponse } from '../src/iso3d/solvers/engine/frame/multiContactFriction.js';

const worker = fileURLToPath(new URL('../scripts/iso3d-rack.mjs', import.meta.url));

test('single-anchor N48 reaches operating load with admissible sliding forces', () => {
  const [warm, cold] = ['warm', 'cold'].map(start => {
    const row = JSON.parse(execFileSync(process.execPath, [worker, '48', '.3', start, 'single']));
    assert.equal(row.status, 'CALCULATED');
    assert.equal(row.last, 'OPE');
    assert.ok(row.complete && row.converged && row.contactRatio <= 1);
    assert.equal(row.contacts, 8);
    assert.ok(row.forceN < 1e-3 && row.momentNmm < 10);
    assert.ok(row.solves < 300);
    assert.equal(row.u.length, 147);
    return row;
  });
  assert.ok(warm.warm > 0);
  assert.equal(cold.warm, 0);
  assert.ok(warm.u.every((x, i) => Math.abs(x - cold.u[i]) < 1e-6));
  assert.ok(Math.abs(warm.dissipation / cold.dissipation - 1) < 1e-6);
});

test('a changed bearing set of equal size cannot reuse an old compliance column', () => {
  let calls = 0;
  const cache = {};
  const c = { id: 'C', tangentRows: [[[0, 1]], [[1, 1]]], slip: [0, 0], ref: [0, 0] };
  const base = { u: [1, 2], multipliers: new Map() };
  function sample(key, stiffness) {
    return measureFrictionResponse([c], 2, base, rhs => {
      calls++;
      return { u: rhs.map(x => x / stiffness), multipliers: new Map() };
    }, cache, key)[0];
  }
  assert.equal(sample('10', 2).a[0], 0.5);
  base.u[0] = 3;
  assert.equal(sample('10', 2).v0[0], 3);
  assert.equal(calls, 2);
  assert.equal(sample('01', 4).a[0], 0.25);
  assert.equal(calls, 4);
});

test('repeated failed warm probes stop within the sustained ramp and reset at heating', async () => {
  const { adaptiveContactSteps } = await import('../src/iso3d/solvers/engine/frame/adaptiveContactSteps.js');
  const targets = ['SUSTAINED', 'OPERATING'].map(category => ({ id:category, category, settings:{} }));
  const plan = adaptiveContactSteps(targets, { sustained:true, thermal:true });
  const miss = { iterations:12, converged:true, trials:[
    { warm:true, converged:false }, { warm:false, converged:true },
  ] };
  for (let i = 0; i < plan.queue.length; i++) {
    plan.start(i);
    const heating = plan.queue[i].category === 'OPERATING';
    assert.equal(plan.allowWarm(), heating || i < 2);
    plan.finish(i, i < 2 ? miss : { iterations:12, converged:true });
  }
  assert.equal(plan.attempts.at(-1).id, 'OPERATING');
});

test('96-segment single anchor avoids repeated warm retries and preserves operating response', () => {
  const [warm, cold] = ['warm', 'cold'].map(start => {
    const row = JSON.parse(execFileSync(process.execPath, [worker, '96', '.3', start, 'single']));
    assert.equal(row.status, 'CALCULATED');
    assert.equal(row.last, 'OPE');
    assert.ok(row.complete && row.converged && row.contactRatio <= 1);
    assert.equal(row.contacts, 16);
    assert.ok(row.forceN < 1e-3 && row.momentNmm < 10);
    assert.equal(row.u.length, 291);
    return row;
  });
  console.log('ISO96', [warm, cold].map(({warm, iterations, solves, ms}) => ({warm, iterations, solves, ms})));
  assert.ok(warm.warm > 0 && warm.warm < warm.accepted - 1);
  assert.equal(cold.warm, 0);
  assert.ok(warm.solves < 416, 'PR5 used 416 linear solves');
  assert.ok(warm.u.every((x, i) => Math.abs(x - cold.u[i]) < 1e-6));
  assert.ok(Math.abs(warm.dissipation / cold.dissipation - 1) < 1e-6);
});
