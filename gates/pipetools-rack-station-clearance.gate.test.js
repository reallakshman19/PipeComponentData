import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createInitialSectionDesignerState, reduceSectionDesignerState } from '../pipetools/js/sectionDesigner/state.js';
import { buildRackJsonSnapshot, buildRackMarkdownReport } from '../pipetools/js/sectionDesigner/exports.js';
import { rackExportData } from '../pipetools/js/common/rackResultsView.js';
import { rackDecision } from '../pipetools/js/common/designDecision.js';
import { buildRackProjectGeometry, solveRackProjectKernel } from '../src/engine/rack/rackProject.js';
import { rackStationBenchmark, stationReference as expected } from '../tests/fixtures/rackStationBenchmark.mjs';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const assets = { pipeRows: read('data/normalized/pipes.json').rows, flangeRows: read('data/normalized/flanges.json').rows };
const bad = read('fixtures/negative/pipetools-rack-station-hardware.json');
const near = (actual, value) => assert.ok(Number.isFinite(actual) && Math.abs(actual - value) < 1e-6, `Expected ${value}, received ${actual}`);
const layoutPair = layout => layout.spacingBreakdowns.find(p => p.leftId === 'L1' && p.rightId === 'L2');
const stationPair = (result, stateId) => result.states.find(s => s.id === stateId).pairs.find(p => p.a === 'L1' && p.b === 'L2');
const sameKind = (pair, kind) => pair.comparisons.find(c => c.left.kind === kind && c.right.kind === kind);

test('spacing rule provenance and operand arithmetic round-trip across both export formats', () => {
  const rack = createInitialSectionDesignerState('mixed3TierSupported','auto');
  rack.structuralSettings.spacingRules = { version: 1, project: { bracketMm: 40 } };
  const { layout } = buildRackProjectGeometry(rack,assets);
  let p = layoutPair(layout);
  near(p.spacing, 567.7171);
  near(Object.values(p.audit.terms).reduce((sum,v) => sum + v, 0), p.spacing);
  assert.equal(p.audit.rules.sources.bracketMm, 'Project');
  assert.equal(p.audit.operands[0].insulation.enteredMm, 0);
  assert.ok(p.audit.operands[0].pipeOd.catalogRowId);
  const json = JSON.parse(JSON.stringify(buildRackJsonSnapshot(rack, layout)));
  const md = buildRackMarkdownReport(rack,layout);
  assert.deepEqual(json.spacingCalculation.revisions, layout.revisions);
  assert.match(md, /Bracket allowance.*40.*Project/);
  const imported = reduceSectionDesignerState(createInitialSectionDesignerState('default','auto'),{type:'IMPORT_SNAPSHOT',snapshot:json});
  assert.deepEqual(buildRackProjectGeometry(imported,assets).layout.revisions,layout.revisions);
  assert.deepEqual(layoutPair(buildRackProjectGeometry(imported,assets).layout),p);

  rack.structuralSettings.spacingRules.tiers = { 1: { bracketMm: 55, guideRule: 'maximum' } };
  rack.structuralSettings.spacingRules.pairs = [{ lineIds: ['L2','L1'], rules: { bracketMm: 0, movementRule: 'fixed', movementMm: 12 } }];
  rack.lines[0].guide_mm = 200;
  p = layoutPair(buildRackProjectGeometry(rack,assets).layout);
  near(p.spacing, (273 + 219.1) / 2 + 406.4 / 2 + 200 + 12);
  assert.equal(p.audit.rules.sources.guideRule, 'Tier 1');
  assert.equal(p.audit.rules.sources.bracketMm, 'Pair');
  assert.equal(p.audit.terms.bracketMm, 0);
  rack.structuralSettings.spacingRules = bad.invalidRules;
  const rejected = buildRackProjectGeometry(rack,assets).layout;
  assert.equal(rejected.status, 'NOT_QUALIFIED');
  assert.equal(rejected.diagnostics.filter(d => d.code === 'RACK_SPACING_RULE_INVALID').length, 3);
});

test('flange and guide checks use finite axial extents and solved movement', () => {
  const aligned = solveRackProjectKernel(rackStationBenchmark({ aligned: true }),assets).results.stationClearance;
  const coincident = stationPair(aligned,'static');
  near(sameKind(coincident,'flange').gapMm, expected.flangeAlignedMm);
  near(sameKind(coincident,'guide').gapMm, expected.guideAlignedMm);
  assert.equal(coincident.stagger.flange.status,'COINCIDENT');
  assert.equal(coincident.stagger.guide.status,'COINCIDENT');

  const solved = solveRackProjectKernel(rackStationBenchmark({movement:true}),assets);
  const cold = stationPair(solved.results.stationClearance,'static'), moved = stationPair(solved.results.stationClearance,'case:OFFSET');
  near(sameKind(cold,'flange').gapMm,expected.flangeStaggeredMm);
  near(sameKind(cold,'guide').gapMm,expected.guideStaggeredMm);
  near(cold.minimumClearanceMm,expected.coldGoverningMm);
  assert.equal(cold.stagger.flange.status,'STAGGERED');
  assert.equal(cold.stagger.guide.status,'STAGGERED');
  near(sameKind(moved,'flange').gapMm,expected.flangeMovedMm);
  near(sameKind(moved,'guide').gapMm,expected.guideStaggeredMm);
  near(moved.minimumClearanceMm,expected.movedGoverningMm);
  near(moved.marginMm,expected.movedMarginMm);
  assert.equal(moved.governing.left.kind,'pipe');
  assert.equal(moved.governing.right.kind,'guide');
  assert.equal(solved.results.stationClearance.governing[0].stagger.guide,'BELOW_LIMIT');
  assert.deepEqual(moved.movement.find(p => p.id === 'F1' && p.lineId === 'L1').displacementMm,[0,100,0]);
  assert.match(rackExportData(solved,'spacing-md').content,/OFFSET displaced[\s\S]*BELOW_LIMIT/);
  const decision = rackDecision(solved);
  near(decision.clearance.minimumClearanceMm,expected.movedGoverningMm);
  assert.equal(decision.clearanceShortfall.caseId,'OFFSET');
  assert.deepEqual(JSON.parse(rackExportData(solved,'json').content).stationClearance,JSON.parse(JSON.stringify(solved.results.stationClearance)));
});

test('unresolved or ambiguous footprints cannot certify stagger, and dragged widths use both centered column lines', () => {
  const rack = rackStationBenchmark();
  rack.lines[0].clearanceHardware = bad.invalidHardware;
  const result = solveRackProjectKernel(rack,assets).results.stationClearance;
  const pair = stationPair(result,'static');
  assert.equal(pair.stagger.flange.status,'UNASSESSED');
  assert.equal(pair.stagger.guide.status,'UNASSESSED');
  assert.ok(result.hardware[0].issues.length >= 2);
  const six = createInitialSectionDesignerState('sixLine','auto');
  six.lines[0].spacing_override = -5700;
  six.lines[1].spacing_override = 1150;
  const built = buildRackProjectGeometry(six,assets);
  near(built.layout.width_mm,expected.centeredRackWidthMm);
  near(built.layout.cantilever_mm,expected.centeredRackWidthMm);
  near(built.geometries.L1.nodes[0].y,-5700);
  near(built.geometries.L2.nodes[0].y,1150);
});
