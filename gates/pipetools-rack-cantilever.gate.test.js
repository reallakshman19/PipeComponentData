import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { rackJobInput } from '../pipetools/js/common/workspaceExecution.js';
import { rackExportData, rackResultProjection } from '../pipetools/js/common/rackResultsView.js';
import { runNetworkSolverJob } from '../pipetools/js/network3d/networkSolveJob.js';
import { buildRackProjectGeometry, resolveRackLineInput, solveRackProjectKernel } from '../src/engine/rack/rackProject.js';
import { rackCantileverFixture, cantileverReference } from '../tests/fixtures/rackCantileverReference.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const assets = { pipeRows: json('../data/normalized/pipes.json').rows, flangeRows: json('../data/normalized/flanges.json').rows };
const negative = json('../fixtures/negative/pipetools-rack-cantilever.json');
const near = (actual, expected, tol = 1e-5) => assert.ok(Math.abs(actual - expected) <= tol, `Expected ${expected}, received ${actual}`);
const solve = project => runNetworkSolverJob(rackJobInput(project, assets));

test('Outboard supports retain column width and transfer full signed base and named-case wrenches to the local columns', () => {
  const project = rackCantileverFixture();
  project.globalSettings.rackCases = [{ id: 'DOUBLE-DEAD', category: 'SUSTAINED', settings: { accelerationMmS2: [0, 0, -19613.3] } }];
  const result = solve(project), actual = result.results, ref = cantileverReference();
  assert.equal(actual.layout.width_mm, ref.columnWidthMm);
  assert.equal(actual.envelope.requiredCenteredWidthMm, ref.columnWidthMm);
  assert.equal(actual.cantileverSupports.overallSteelWidthMm, ref.overallSteelWidthMm);
  assert.equal(actual.cantileverSupports.capacity, 'UNASSESSED');
  assert.equal(actual.cantileverSupports.connections.length, ref.supports.length);
  assert.deepEqual(actual.cantileverSupports.diagnostics, []);
  assert.equal(actual.layout.layout.find(row => row.tier === 2).gapWidth_mm, 2200);
  const geometry = actual.geometries.L4;
  assert.equal(geometry.nodes.length, ref.supports.length);
  assert.equal(geometry.segments.length, ref.supports.length - 1);
  geometry.segments.forEach(member => assert.deepEqual([member.diameter, member.thickness, member.meta.insulationMm], [ref.odMm, ref.wallMm, 0]));
  for (const [i, support] of ref.supports.entries()) {
    const row = actual.supportGroups[support.id], bracket = actual.cantileverSupports.brackets[i];
    assert.equal(row.stationMm, support.stationMm);
    assert.equal(row.referenceYmm, support.rootYmm);
    assert.equal(bracket.tipYmm, support.tipYmm);
    assert.deepEqual(row.contributors[0].leverArmMm.map(Math.round), [0, support.armMm, 84]);
    assert.equal(geometry.nodes[i].meta.rackGroup, support.id);
    near(geometry.nodes[i].z, ref.centerZmm);
    near(row.pipeOnRackForceN[2], support.fzN);
    near(row.pipeOnRackMomentNmm[0], support.mxNmm);
    const named = actual.caseSet.cases['DOUBLE-DEAD'].supportGroups[support.id];
    near(named.pipeOnRackForceN[2], support.fzN * 2);
    near(named.pipeOnRackMomentNmm[0], support.mxNmm * 2, 0.001);
    assert.equal(actual.signedSupportExtrema.find(group => group.id === support.id).axes.Mx.min.case.pointMm[1], support.rootYmm);
  }
  const projection = rackResultProjection(result);
  near(projection.rows.filter(row => row.caseId === 'BASE' && row.supportKind === 'CANTILEVER').reduce((net, row) => net + row.forceN[2], 0), -ref.weightN);
  assert.match(rackExportData(result,'schedule').content, /Reference Y mm,Support kind/);
  assert.match(rackExportData(result,'schedule').content, /,3300,"CANTILEVER"/);
});

test('Insulated −Y pipe uses the shoe and reverses the column moment with unchanged gravity sign', () => {
  const input = { side: 'Y-', insulationMm: 25 }, expected = cantileverReference(input);
  const { results } = solveRackProjectKernel(rackCantileverFixture(input), assets);
  const { connections } = results.cantileverSupports;
  assert.ok(connections.every(row => row.shoeHeightMm === 100 && row.centerMm === expected.centerZmm));
  const output = results.supportGroups['CB-C2'], reference = expected.supports[1];
  near(output.pipeOnRackForceN[2], reference.fzN);
  near(output.pipeOnRackMomentNmm[0], reference.mxNmm);
  assert.ok(output.pipeOnRackMomentNmm[0] > 0);
});

test('Imported routes keep their coordinates and require an actual bearing node at the bracket', () => {
  const project = rackCantileverFixture();
  const { geometries: { L4: source } } = buildRackProjectGeometry(project, assets);
  const line = project.lines.at(-1);
  line.spacing_override = null;
  line.physicalRoute = { schema: 'rack-physical-route/v1', geometry: structuredClone(source) };
  const actual = buildRackProjectGeometry(project, assets);
  assert.deepEqual(actual.geometries.L4.nodes.map(({x,y,z})=>[x,y,z]), source.nodes.map(({x,y,z})=>[x,y,z]));
  assert.equal(actual.cantileverSupports.connections.length, 8);
  project.structuralSettings.cantilevers[1].stationMm = negative.unmappedNode.stationMm;
  const invalid = buildRackProjectGeometry(project, assets);
  assert.deepEqual(invalid.cantileverSupports.blockedLineIds, ['L4']);
  assert.ok(invalid.cantileverSupports.diagnostics.some(row => row.message.includes(negative.unmappedNode.message)));
});

test('Invalid cantilever inputs block the affected line across whole-rack and linked solves', () => {
  const invalidations = [
    [negative.outsideReach.message, project => { project.structuralSettings.cantilevers[negative.outsideReach.index].reachMm = negative.outsideReach.reachMm; }],
    [negative.blankInsulation.message, project => { project.lines.at(-1).insulationThk = negative.blankInsulation.insulationThk; }],
    [negative.duplicateId.message, project => { project.structuralSettings.cantilevers[2].id = negative.duplicateId.id; }],
    ['Declare cantilever supports', project => { project.structuralSettings.cantilevers = []; }],
  ];
  for (const [message, invalidate] of invalidations) {
    const project = rackCantileverFixture();
    project.selectedLineId = 'L4';
    invalidate(project);
    const invalid = solve(project).results;
    assert.deepEqual(invalid.cantileverSupports.blockedLineIds, ['L4']);
    assert.ok(invalid.cantileverSupports.diagnostics.some(row => row.message.includes(message)));
    assert.deepEqual(Object.keys(invalid.frameResults), ['L1','L2','L3']);
    assert.ok(!Object.values(invalid.supportGroups).some(group => group.contributors.some(row => row.lineId === 'L4')));
    assert.equal(resolveRackLineInput(project, assets).geometry, null);
  }
});
