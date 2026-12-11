import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { rackJobInput } from '../pipetools/js/common/workspaceExecution.js';
import { runNetworkSolverJob } from '../pipetools/js/network3d/networkSolveJob.js';
import { createInitialSectionDesignerState } from '../pipetools/js/sectionDesigner/state.js';
import { buildRackProjectGeometry } from '../src/engine/rack/rackProject.js';

const readRows = name => JSON.parse(readFileSync(new URL(`../data/normalized/${name}.json`, import.meta.url), 'utf8')).rows;
const assets = { pipeRows: readRows('pipes'), flangeRows: readRows('flanges') };
const near = (actual, expected, tolerance = 1e-6) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `Expected ${expected} ± ${tolerance}, received ${actual}`);
};

function dimensionProject() {
  const project = createInitialSectionDesignerState('mixed3Tier', 'auto');
  const [left, right] = project.lines;
  Object.assign(left, { flangeOdMm: null, flangeSubtype: 'BLIND', insulationThk: 25 });
  Object.assign(right, { flangeOdMm: null, hasFlange: false, insulationThk: 75 });
  Object.assign(project.structuralSettings, {
    bowingMultiplier: 0,
    spacingMethod: 'envelope',
    emptyTierReserveMm: { 2: 900 },
  });
  return project;
}

test('Section dimensions use the selected catalog, insulation, clearance and fixed positions', () => {
  const project = dimensionProject();
  const { layout } = buildRackProjectGeometry(project, assets);
  const left = layout.layout.find(row => row.id === 'L1');
  const right = layout.layout.find(row => row.id === 'L2');
  const reserve = layout.layout.find(row => row.tier === 2);
  const pair = layout.spacingBreakdowns.find(row => row.tier === 1);

  // Independent inputs from PIPE40.csv rows for NPS 10 and 8, and Flg150.csv for NPS 10 blind.
  assert.equal(left.odMm, 273);
  assert.equal(left.wallMm, 9.27);
  assert.equal(right.odMm, 219.1);
  assert.equal(right.wallMm, 8.18);
  assert.equal(left.flangeSourceId, 'FLANGE|BLIND|NPS10|CL150|METRIC');
  assert.equal(left.flangeOdMmResolved, 405);
  near(left.envelopeRadiusMm, 405 / 2);
  near(right.envelopeRadiusMm, 219.1 / 2 + 75);
  near(pair.distanceMm, 900);
  near(pair.spacing, 405 / 2 + 219.1 / 2 + 75 + 75);
  near(layout.width_mm, 2 * (450 + 405 / 2 + 100));
  assert.equal(layout.status, 'CALCULATED');
  assert.equal(reserve.isFutureSlot, true);
  assert.equal(reserve.gapWidth_mm, 900);

  project.lines[1].spacing_override = -400;
  const conflict = buildRackProjectGeometry(project, assets).layout;
  assert.equal(conflict.status, 'NOT_QUALIFIED');
  assert.ok(conflict.diagnostics.some(item => item.code === 'RACK_ENVELOPE_CONFLICT'));
  assert.equal(conflict.layout.find(row => row.id === 'L2').x_mm, -400);
});

function cantileverProject() {
  const project = dimensionProject();
  project.lines[2].physicalRoute = {
    schema: 'rack-physical-route/v1',
    sourceCaseId: 'BASE',
    geometry: {
      unit: 'mm',
      nodes: [
        { id: 'A', x: 0, y: 0, z: 10600, restraint: 'ANCHOR', meta: { rackGroup: 'T3-PROBE' } },
        { id: 'B', x: 2000, y: 0, z: 10600, meta: { loads: { x: 0, y: 0, z: -1000 } } },
      ],
      segments: [{
        id: 'Beam', type: 'PIPE', startNodeId: 'A', endNodeId: 'B', material: 'Carbon Steel',
        diameter: 168.3, thickness: 7.11,
        meta: { modulusMPa: 200000, thermalStrain: 0, insulationMm: null, fluidDensityKgM3: 0 },
      }],
    },
    settings: { thermalEnabled: false },
  };
  Object.assign(project.globalSettings, {
    accelerationMmS2: [0, 0, 0],
    rackCases: [{ id: 'PROBE', category: 'OPERATING', settings: { caseMechanicalFactor: 0.5 } }],
  });
  return project;
}

function expectCantilever(frame, load) {
  const { A, B } = frame.results.nodeResults;
  const inertia = Math.PI / 64 * (168.3 ** 4 - (168.3 - 2 * 7.11) ** 4);
  near(A.reaction[2], load);
  near(A.reaction[4], -load * 2000);
  near(B.displacement[2], -load * 2000 ** 3 / (3 * 200000 * inertia));
  assert.deepEqual(B.pointMm, [2000, 0, 10600]);
}

test('Whole rack and linked screening transfer geometry, partial data and a named load case', () => {
  const project = cantileverProject();
  const initial = structuredClone(project);
  const whole = runNetworkSolverJob(rackJobInput(project, assets));
  const linked = runNetworkSolverJob(rackJobInput(project, assets, true, 'PROBE', 'L3'));
  assert.deepEqual(whole.results.actualLineIds, ['L3']);
  assert.deepEqual(Object.keys(whole.results.geometries).sort(), ['L1', 'L2', 'L3']);
  near(whole.results.geometries.L1.nodes[0].z, 4600 + 100 + 25 + 273 / 2);
  near(whole.results.geometries.L2.nodes[0].z, 4600 + 100 + 75 + 219.1 / 2);
  assert.equal(whole.results.geometries.L1.segments[0].meta.pipeSectionSource, 'PIPE|NPS10|SCH40');
  assert.equal(linked.id, 'L3');
  assert.equal(linked.caseId, 'PROBE');
  assert.equal(linked.resultBasis, 'INDEPENDENT_SUPPORTS');
  assert.deepEqual(linked.geometry, whole.results.geometries.L3);
  assert.deepEqual(linked.geometry.nodes, project.lines[2].physicalRoute.geometry.nodes);
  const beam = linked.geometry.segments[0];
  assert.equal(beam.meta.fluidDensityKgM3, 0);
  assert.equal(beam.meta.insulationMm, null);
  assert.equal(beam.meta.thermalStrain, 0);
  expectCantilever(whole.results.frameResults.L3, 1000);
  expectCantilever(whole.results.caseSet.lineCalculations.L3.results.cases.PROBE.frame, 500);
  expectCantilever(linked.frame, 500);
  assert.deepEqual(project, initial);
});

test('A stale line or load-case selection returns an actionable error without substitute results', () => {
  const project = cantileverProject();
  const missingLine = runNetworkSolverJob(rackJobInput(project, assets, true, 'BASE', 'DELETED-LINE'));
  assert.equal(missingLine.frame, null);
  assert.match(missingLine.error, /DELETED-LINE is unavailable/);
  const missingCase = runNetworkSolverJob(rackJobInput(project, assets, true, 'DELETED-CASE', 'L3'));
  assert.equal(missingCase.frame, null);
  assert.match(missingCase.error, /DELETED-CASE is unavailable/);
});
