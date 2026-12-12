import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { rackJobInput } from '../pipetools/js/common/workspaceExecution.js';
import { runNetworkSolverJob } from '../pipetools/js/network3d/networkSolveJob.js';
import { createInitialSectionDesignerState, reduceSectionDesignerState } from '../pipetools/js/sectionDesigner/state.js';
import { isRackSupportCut, rackSectionCuts, rackSupportStationsMm, renderRackSectionBar, sectionStationMm } from '../pipetools/js/sectionDesigner/rackRouteSection.js';
import { mixedRackLineReference, REVISED_SUPPORTS_FT } from '../tests/fixtures/mixedRackReference.mjs';

const rows = name => JSON.parse(readFileSync(new URL(`../data/normalized/${name}.json`, import.meta.url))).rows;
const assets = { pipeRows: rows('pipes'), flangeRows: rows('flanges') };
const invalid = JSON.parse(readFileSync(new URL('../fixtures/negative/pipetools-rack-component-inputs.json', import.meta.url)));
const ids = ['L1', 'L2', 'L3'];
const near = (actual, expected, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) <= tolerance, `Expected ${expected}, received ${actual}`);
const vector = (actual, expected, tolerance) => expected.forEach((value, i) => near(actual[i], value, tolerance));
const solve = project => runNetworkSolverJob(rackJobInput(project, assets));
const newRack = (key = 'mixed3Tier') => createInitialSectionDesignerState(key, 'auto');
const leftPair = layout => layout.spacingBreakdowns.find(p => p.leftId === 'L1' && p.rightId === 'L2');
const bareClearance = y => Math.hypot(y, (273 - 219.1) / 2) - (273 + 219.1) / 2;

function compareLine(rack, id, reference) {
  const geometry = rack.geometries[id], frame = rack.frameResults[id], result = frame.results;
  const layout = rack.layout.layout.find(item => item.id === id);
  const { od, wall, insulation, flangeOd, points, peakStressMPa, massKg, weightN } = reference;
  assert.deepEqual([layout.odMm, layout.wallMm, layout.insulationThk, layout.flangeOdMmResolved], [od, wall, insulation, flangeOd]);
  assert.equal(geometry.nodes.length, points.length);
  for (const [index, node] of geometry.nodes.entries()) vector([node.x, node.y, node.z], points[index]);
  for (const [index, segment] of geometry.segments.entries()) {
    assert.equal(segment.startNodeId, geometry.nodes[index].id);
    assert.equal(segment.endNodeId, geometry.nodes[index + 1].id);
    assert.deepEqual([segment.diameter, segment.thickness, segment.meta.insulationMm], [od, wall, insulation]);
    assert.equal(segment.meta.fluidDensityKgM3, 0);
    near(result.inputRecords[segment.id].loads.thermalStrain, reference.thermalStrain, 1e-10);
    near(result.inputRecords[segment.id].section.E, reference.elasticMPa);
  }
  for (const [index, reaction] of Object.entries(reference.reactions)) {
    const node = geometry.nodes[index];
    assert.equal(node.meta.rackBeamTopMm, reference.beamTopMm);
    vector(result.nodeResults[node.id].reaction, reaction, 0.1);
  }
  const crown = geometry.nodes[reference.crown].id;
  near(result.nodeResults[crown].displacement[2], reference.crownZDisplacement, 0.001);
  near(Math.max(...Object.values(result.memberResults).map(member => member.nominalMaxEquivalentStressMPa)), peakStressMPa, 0.01);
  near(result.totalMassKg, massKg);
  near(Object.values(result.nodeResults).reduce((sum, node) => sum + node.reaction[2], 0), weightN, 0.01);
  assert.equal(result.massCoverage.state, 'COMPLETE');
  assert.equal(result.thermalLoadBasis, 'THERMAL_INCLUDED');
}

test('The shipped three-tier rack matches independent geometry, equilibrium, displacements and nominal stress', () => {
  const project = newRack(), whole = solve(project), rack = whole.results;
  const references = ids.map(id => mixedRackLineReference(id));
  for (const [i, id] of ids.entries()) compareLine(rack, id, references[i]);
  assert.equal(whole.status, 'PARTIAL');
  assert.match(whole.warnings.join('\n'), /family screening table/);
  assert.deepEqual(rack.layout.layout.filter(item => item.tier === 2).map(item => [item.isFutureSlot, item.gapWidth_mm]), [[true, 2200]]);
  assert.equal(rack.layout.width_mm, 2200 + 2 * 100);
  assert.equal(rack.envelope.requiredCenteredWidthMm, 2400);
  const spacing = leftPair(rack.layout);
  near(spacing.distanceMm, 900);
  near(spacing.spacing, (273 + 219.1) / 2 + 406.4 / 2 + 0.91 * 25.4 * 0.15 + 100);
  near(rack.clearancePairs.find(pair => pair.a === 'L1' && pair.b === 'L2').states.static.clearanceMm, bareClearance(900));
  near(rack.totalMassKg, references.reduce((sum, line) => sum + line.massKg, 0));
  const net = Object.values(rack.supportGroups).reduce((sum, group) => sum + group.pipeOnRackForceN[2], 0);
  near(net, -references.reduce((sum, line) => sum + line.weightN, 0), 0.01);

  const preview = { layout: rack.layout, bayResults: rack.bayResults, geometries: rack.geometries };
  near(sectionStationMm(project, preview), 3048);
  assert.equal(isRackSupportCut(project, preview), true);
  for (const cut of rackSectionCuts(project, preview)) assert.equal(cut.outsideMm, 0);
  const midBay = { ...project, ui: { ...project.ui, sectionStationMm: 15240 } };
  assert.equal(isRackSupportCut(midBay, preview), false);
  const cuts = rackSectionCuts(midBay, preview);
  vector(cuts.map(c => c.outsideMm), [1688.4, 1078.8, 933.6]);
  assert.match(renderRackSectionBar(midBay, preview, cuts), /Between modeled supports at X 3.048 m and 27.432 m \(24.384 m apart\)/);
  assert.match(renderRackSectionBar(midBay, preview, cuts), /Centerlines past column lines/);
});

test('Dropping L1 shifts solver centerlines and rack moments while editing depth changes the solved frame', () => {
  const baseline = newRack();
  const dropped = reduceSectionDesignerState(baseline, { type: 'SET_PIPE_MANUAL_POSITION', id: 'L1', x_mm: -700 });
  const edited = reduceSectionDesignerState(dropped, { type: 'UPDATE_LOOP_OVERRIDE', id: 'L1', dim: 'H_ft', value: 10 });
  const racks = [baseline, dropped, edited].map(project => solve(project).results);
  compareLine(racks[1], 'L1', mixedRackLineReference('L1', { y: -700 }));
  compareLine(racks[2], 'L1', mixedRackLineReference('L1', { y: -700, depthFt: -10 }));
  for (const id of ['L2', 'L3']) {
    assert.deepEqual(racks[2].geometries[id], racks[0].geometries[id]);
  }
  const group = rack => rack.supportGroups['S-3048-T1'];
  near(group(racks[1]).forceN[2], group(racks[0]).forceN[2]);
  near(group(racks[1]).pipeOnRackMomentNmm[0] - group(racks[0]).pipeOnRackMomentNmm[0], 250 * mixedRackLineReference('L1').reactions[1][2], 0.1);
  near(leftPair(racks[1].layout).distanceMm, 1150);
  near(racks[1].clearancePairs.find(pair => pair.a === 'L1' && pair.b === 'L2').states.static.clearanceMm, bareClearance(1150));
  for (const rack of racks) assert.equal(rack.layout.width_mm, 2400);
});

test('The shipped rack carries explicit insulation into its load basis and reports a tight manual drop', () => {
  const project = newRack();
  project.lines[0].insulationThk = 25;
  project.lines[0].insulationDensityKgM3 = 100;
  const rack = solve(project).results;
  const bare = mixedRackLineReference('L1');
  const insulationKg = Math.PI / 4 * (323 ** 2 - 273 ** 2) * bare.length * 100 / 1e9;
  near(rack.frameResults.L1.results.totalMassKg, bare.massKg + insulationKg);
  assert.equal(rack.geometries.L1.segments[0].meta.insulationMm, 25);
  const line = rack.geometries.L1.nodes[1];
  near(line.z - 136.5 - 25, 4700);
  assert.equal(line.meta.rackBeamTopMm, 4600);
  near(rack.geometries.L2.nodes[1].z - 109.55, 4600);
  compareLine(rack, 'L1', mixedRackLineReference('L1', { insulation: 25, insulationDensity: 100 }));
  near(leftPair(rack.layout).spacing, (273 + 219.1) / 2 + 25 + 406.4 / 2 + 0.91 * 25.4 * 0.15 + 100);

  const conflict = reduceSectionDesignerState(project, { type: 'SET_PIPE_MANUAL_POSITION', id: 'L1', x_mm: invalid.mixedRackOverlapOffsetMm });
  const { layout } = solve(conflict).results;
  assert.equal(layout.status, 'NOT_QUALIFIED');
  near(leftPair(layout).distanceMm, 50);
  assert.ok(layout.diagnostics.some(d => d.code === 'RACK_FIXED_SPACING_CONFLICT'));
});

test('Supported loop bay fits the three loops, preserves Tier 2 and reproduces the reference support solve', () => {
  const project = newRack('mixed3TierSupported'), rack = solve(project).results;
  assert.deepEqual(rackSupportStationsMm(rack), [0, 3048, 7620, 12192, 18288, 22860, 27432, 30480]);
  for (const id of ids) {
    compareLine(rack, id, mixedRackLineReference(id, { supportsFt: REVISED_SUPPORTS_FT, ...(id === 'L2' ? { depthFt: 7 } : {}) }));
    const interior = rack.geometries[id].nodes.filter(node => node.restraint === 'SUPPORT');
    assert.equal(interior.length, 6);
    assert.ok(interior.every(node => rack.frameResults[id].results.nodeResults[node.id].reaction[2] > 0));
  }
  assert.equal(rack.layout.width_mm, 2400);
  const { loopBay } = rack;
  assert.deepEqual([loopBay.startMm, loopBay.endMm, loopBay.widthMm, loopBay.topElevationMm, loopBay.clearanceMm], [12192, 18288, 6600, 12900, 100]);
  assert.equal(loopBay.status, 'FITS');
  assert.equal(loopBay.operating.status, 'FITS');
  const l1 = loopBay.cold.lines.find(l => l.id === 'L1'), l3 = loopBay.cold.lines.find(l => l.id === 'L3');
  near(l1.requiredWidthMm, 2 * (450 + 8 * 304.8 + 406.4 / 2 + 100));
  near(l1.margin.startMm, (20 - 12) * 304.8 / 2 - 406.4 / 2 - 100);
  near(l3.requiredTopMm, 10600 + 168.3 / 2 + 6 * 304.8 + 279.4 / 2 + 100);
  assert.ok(loopBay.operating.lines.every(l => Object.values(l.margin).every(v => v > 0)));
  assert.equal(rack.supportGroups['S-12192-T1'].elevationMm, 4600);
  const middle = { ...project, ui: { ...project.ui, sectionStationMm: 15240 } };
  assert.ok(rackSectionCuts(middle, rack).every(cut => cut.outsideMm === 0));
});

test('Undersized bay or an edge without a rack support fails the fit check', () => {
  const project = newRack('mixed3TierSupported');
  const setBay = patch => ({ ...project, structuralSettings: { ...project.structuralSettings, loopBay: { ...project.structuralSettings.loopBay, ...patch } } });
  assert.equal(solve(setBay({ widthMm: invalid.mixedRackNarrowBayMm })).results.loopBay.status, 'OUTSIDE');
  assert.equal(solve(setBay({ endFt: invalid.mixedRackUnsupportedBayEndFt })).results.loopBay.status, 'INVALID');
});
